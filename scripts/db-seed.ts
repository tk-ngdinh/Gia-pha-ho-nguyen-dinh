// pnpm db:seed — nạp dữ liệu mẫu HƯ CẤU vào D1/R2 local. Chạy lại nhiều lần được:
// xoá và ghi lại thành viên, văn thơ, album, ảnh mẫu, bài viết, sự kiện; cập nhật site_settings
// (giữ nguyên banner). Dữ liệu thật: dùng `pnpm db:import-private` sau lệnh này.
import { inArray } from 'drizzle-orm';

import {
  account,
  albums,
  events,
  loginFailures,
  photos,
  poems,
  posts,
  user,
} from '../src/db/schema';
import { hashPassword } from '../src/lib/password';
import { formatCsvIssue, validatePersonCsv } from '../src/lib/person-csv';
import { toSiteSettingRows } from '../src/lib/site-settings';
import { openLocalDb } from './lib/local-d1';
import { replacePersons, runBatches, upsertSettings } from './lib/write-db';
import { SEED_ACCOUNTS } from './seed/accounts';
import { SEED_ALBUMS, SEED_EVENTS, SEED_POEMS, SEED_POSTS } from './seed/content';
import { seedPersonsCsv } from './seed/persons';
import { placeholderSvg } from './seed/placeholder-svg';
import { SEED_SITE_SETTINGS } from './seed/site-settings';

const SEED_MEDIA_PREFIX = 'seed/';

const result = validatePersonCsv(seedPersonsCsv());
if (!result.ok) {
  console.error('Dữ liệu mẫu phả hệ không hợp lệ:');
  result.errors.forEach((e) => console.error('  ' + formatCsvIssue(e)));
  process.exit(1);
}

const { db, media, dispose } = await openLocalDb();
try {
  await upsertSettings(db, toSiteSettingRows(SEED_SITE_SETTINGS));

  // Xoá nội dung cũ (thứ tự theo khoá ngoại)
  await db.delete(photos);
  await db.delete(albums);
  await db.delete(poems);
  await db.delete(posts);
  await db.delete(events);

  const { persons: personRows, marriages, idByCode } = await replacePersons(db, result);

  await runBatches(
    db,
    SEED_POEMS.map((p, i) =>
      db.insert(poems).values({
        slug: p.slug,
        title: p.title,
        genre: p.genre,
        authorPersonId: p.authorCode ? (idByCode.get(p.authorCode) ?? null) : null,
        authorNameText: p.authorNameText ?? null,
        originalText: p.originalText ?? null,
        transliteration: p.transliteration ?? null,
        translation: p.translation ?? null,
        context: p.context ?? null,
        composedYear: p.composedYear ?? null,
        sortOrder: i,
        isFeatured: p.isFeatured ?? false,
        status: 'published',
      }),
    ),
  );

  // Ảnh mẫu: xoá ảnh mẫu cũ trong R2 rồi tạo lại placeholder SVG
  let cursor: string | undefined;
  do {
    const listed = await media.list({ prefix: SEED_MEDIA_PREFIX, cursor });
    if (listed.objects.length > 0) await media.delete(listed.objects.map((o) => o.key));
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);

  let photoCount = 0;
  for (const album of SEED_ALBUMS) {
    const albumId = crypto.randomUUID();
    const photoRows = [];
    for (const [i, caption] of album.captions.entries()) {
      const base = `${SEED_MEDIA_PREFIX}albums/${album.slug}/${i + 1}`;
      const meta = { httpMetadata: { contentType: 'image/svg+xml' } };
      await media.put(
        `${base}.svg`,
        placeholderSvg({
          width: 1600,
          height: 1067,
          title: album.title,
          caption,
          palette: album.palette,
        }),
        meta,
      );
      await media.put(
        `${base}-thumb.svg`,
        placeholderSvg({
          width: 480,
          height: 320,
          title: album.title,
          caption,
          palette: album.palette,
        }),
        meta,
      );
      photoRows.push({
        id: crypto.randomUUID(),
        albumId,
        r2Key: `${base}.svg`,
        thumbR2Key: `${base}-thumb.svg`,
        width: 1600,
        height: 1067,
        caption,
        sortOrder: i,
      });
    }
    photoCount += photoRows.length;
    await db.insert(albums).values({
      id: albumId,
      slug: album.slug,
      title: album.title,
      year: album.year,
      occasion: album.occasion,
      dateSolar: album.dateSolar ?? null,
      dateLunar: album.dateLunar ?? null,
      location: album.location ?? null,
      description: album.description ?? null,
      coverPhotoId: photoRows[0]?.id ?? null,
    });
    await runBatches(
      db,
      photoRows.map((p) => db.insert(photos).values(p)),
    );
  }

  await runBatches(db, [
    ...SEED_POSTS.map((p) =>
      db.insert(posts).values({
        slug: p.slug,
        title: p.title,
        category: p.category,
        excerpt: p.excerpt,
        body: p.body,
        isFeatured: p.isFeatured ?? false,
        status: p.status,
        publishedAt: p.publishedAt ? new Date(`${p.publishedAt}T08:00:00+07:00`) : null,
      }),
    ),
    ...SEED_EVENTS.map((e) => db.insert(events).values({ ...e, status: 'published' })),
  ]);

  // Tài khoản mẫu (xoá rồi tạo lại để mật khẩu/vai trò luôn đúng như trong scripts/seed/accounts.ts)
  const emails = SEED_ACCOUNTS.map((a) => a.email);
  await db.delete(user).where(inArray(user.email, emails)); // phiên + account xoá theo (CASCADE)
  await db.delete(loginFailures);
  for (const a of SEED_ACCOUNTS) {
    const id = crypto.randomUUID();
    await db
      .insert(user)
      .values({ id, name: a.name, email: a.email, emailVerified: true, role: a.role });
    await db.insert(account).values({
      id: crypto.randomUUID(),
      accountId: id,
      providerId: 'credential',
      userId: id,
      password: await hashPassword(a.password),
    });
  }

  console.log(
    `Tài khoản mẫu: ${SEED_ACCOUNTS.map((a) => `${a.email} (${a.role})`).join(', ')} — mật khẩu trong scripts/seed/accounts.ts.`,
  );
  console.log(
    `Đã nạp dữ liệu mẫu: ${personRows.length} thành viên, ${marriages.length} hôn nhân, ` +
      `${SEED_POEMS.length} văn thơ, ${SEED_ALBUMS.length} album (${photoCount} ảnh), ` +
      `${SEED_POSTS.length} bài viết, ${SEED_EVENTS.length} sự kiện.`,
  );
} catch (error) {
  console.error('Seed thất bại. Đã chạy `pnpm db:migrate` chưa?');
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
