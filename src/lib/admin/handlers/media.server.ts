// Album, ảnh trong album, ảnh chân dung, ảnh banner, ảnh chèn trong bài viết. Ảnh đã được nén ở trình duyệt
// (cạnh dài ≤ 2000px, thumbnail 480px); server chỉ kiểm tra định dạng (MIME + magic bytes),
// dung lượng (≤ 10 MB), đọc kích thước thật từ tệp, rồi lưu R2 với key mới (cache lâu dài được).
import { and, asc, eq, inArray, max, sql } from 'drizzle-orm';

import { ALBUM_OCCASIONS, albums, persons, photos, siteSettings } from '~/db/schema';
import { changedFields } from '~/lib/audit.server';
import { imageSize, readImageField } from '~/lib/image-upload';
import { mediaUrl } from '~/lib/media';
import {
  cleanFileName,
  contentDisposition,
  isPostFileKind,
  matchesPostFile,
  POST_FILE_SPECS,
} from '~/lib/post-files';
import { smallImageKey } from '~/lib/post-images';
import { formatBytes } from '~/lib/rich-html';
import {
  checkShareImage,
  SHARE_IMAGE_FIELD,
  SHARE_IMAGE_PREFIX,
  shareImageKey,
} from '~/lib/share-image';
import { SITE_SETTING_KEYS } from '~/lib/site-settings';

import type { AdminCtx, AdminHandler } from '../context.server';
import { FieldErrors, id as idField, int, isUuid, oneOf, slugField, text } from '../form-utils';
import { done, fail, json } from '../respond';

const MAX_PHOTOS_PER_ALBUM = 500;

async function putImage(ctx: AdminCtx, key: string, bytes: Uint8Array, contentType: string) {
  // Content-Type theo magic bytes, KHÔNG theo khai báo của trình duyệt
  await ctx.media.put(key, bytes, { httpMetadata: { contentType } });
}

const deleteKeys = (ctx: AdminCtx, keys: (string | null | undefined)[]) => {
  const list = keys.filter((k): k is string => Boolean(k));
  return list.length ? ctx.media.delete(list).catch(() => undefined) : Promise.resolve();
};

// ---------- Album ----------
const saveAlbum: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const e = new FieldErrors();
  const existingId = idField(form, 'id');
  const title = text(form, 'tieu_de', e, { label: 'Tên album', max: 200, required: true });
  const slug = slugField(form, 'slug', title, e);
  const values = {
    title: title ?? '',
    slug,
    year:
      int(form, 'nam', e, { label: 'Năm', min: 1900, max: 2200, required: true }) ??
      new Date().getFullYear(),
    occasion: oneOf(form, 'dip', ALBUM_OCCASIONS, 'khac'),
    dateSolar: text(form, 'ngay_duong', e, { label: 'Ngày dương', max: 10 }),
    dateLunar: text(form, 'ngay_am', e, { label: 'Ngày âm', max: 10 }),
    location: text(form, 'dia_diem', e, { label: 'Địa điểm', max: 300 }),
    description: text(form, 'mo_ta', e, { label: 'Mô tả', max: 2000, multiline: true }),
  };
  for (const [field, label] of [
    ['dateSolar', 'Ngày dương'],
    ['dateLunar', 'Ngày âm'],
  ] as const) {
    const v = values[field];
    if (v && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(v))
      e.add(`${label}: ghi dạng yyyy, yyyy-mm hoặc yyyy-mm-dd.`);
  }
  const dup = slug
    ? await ctx.db.select({ id: albums.id }).from(albums).where(eq(albums.slug, slug))
    : [];
  if (dup.some((d) => d.id !== existingId)) e.add('Đường dẫn (slug) này đã có album khác dùng.');
  if (!e.ok) return fail(ctx.request, 400, e.message);

  if (existingId) {
    const [before] = await ctx.db.select().from(albums).where(eq(albums.id, existingId));
    if (!before) return fail(ctx.request, 404, 'Không tìm thấy album.');
    await ctx.db.update(albums).set(values).where(eq(albums.id, existingId));
    await ctx.audit({
      entity: 'album',
      entityId: existingId,
      action: 'update',
      diff: changedFields(before, values),
    });
    await ctx.refreshPublicCache();
    return done(ctx.request, `/quan-tri/album/${existingId}?tb=da-luu`);
  }
  const id = crypto.randomUUID();
  await ctx.db.insert(albums).values({ ...values, id });
  await ctx.audit({ entity: 'album', entityId: id, action: 'create', diff: values });
  await ctx.refreshPublicCache();
  return done(ctx.request, `/quan-tri/album/${id}?tb=da-tao`);
};

const deleteAlbum: AdminHandler = async (ctx) => {
  const albumId = idField(await ctx.form(), 'id');
  const [row] = albumId ? await ctx.db.select().from(albums).where(eq(albums.id, albumId)) : [];
  if (!row) return fail(ctx.request, 404, 'Không tìm thấy album.');
  const list = await ctx.db.select().from(photos).where(eq(photos.albumId, row.id));
  await ctx.db.delete(albums).where(eq(albums.id, row.id)); // ảnh xoá theo (CASCADE)
  // R2 delete nhận tối đa 1000 key mỗi lần
  const keys = list.flatMap((p) => [p.r2Key, p.thumbR2Key]);
  for (let i = 0; i < keys.length; i += 1000) await deleteKeys(ctx, keys.slice(i, i + 1000));
  await ctx.audit({
    entity: 'album',
    entityId: row.id,
    action: 'delete',
    diff: { ...row, photoCount: list.length },
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, '/quan-tri/album?tb=da-xoa');
};

const setCover: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const photoId = idField(form, 'photo_id');
  const [photo] = photoId ? await ctx.db.select().from(photos).where(eq(photos.id, photoId)) : [];
  if (!photo) return fail(ctx.request, 404, 'Không tìm thấy ảnh.');
  await ctx.db.update(albums).set({ coverPhotoId: photo.id }).where(eq(albums.id, photo.albumId));
  await ctx.audit({
    entity: 'album',
    entityId: photo.albumId,
    action: 'update',
    diff: { coverPhotoId: photo.id },
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, `/quan-tri/album/${photo.albumId}?tb=da-luu`);
};

// ---------- Ảnh trong album ----------
const uploadPhoto: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const albumId = idField(form, 'album_id');
  const [album] = albumId ? await ctx.db.select().from(albums).where(eq(albums.id, albumId)) : [];
  if (!album) return fail(ctx.request, 404, 'Không tìm thấy album.');
  const [{ n, top } = { n: 0, top: null }] = await ctx.db
    .select({ n: sql<number>`count(*)`, top: max(photos.sortOrder) })
    .from(photos)
    .where(eq(photos.albumId, album.id));
  if (n >= MAX_PHOTOS_PER_ALBUM)
    return fail(ctx.request, 400, `Mỗi album tối đa ${MAX_PHOTOS_PER_ALBUM} ảnh.`);

  const main = await readImageField(form, 'anh');
  if (!main.ok) return fail(ctx.request, 400, main.message);
  const thumb = await readImageField(form, 'anh_nho');
  if (!thumb.ok) return fail(ctx.request, 400, `Ảnh thu nhỏ: ${thumb.message}`);
  const size = imageSize(main.bytes);
  if (!size) return fail(ctx.request, 400, 'Không đọc được kích thước ảnh.');

  const e = new FieldErrors();
  const caption = text(form, 'chu_thich', e, { label: 'Chú thích', max: 500 });
  if (!e.ok) return fail(ctx.request, 400, e.message);

  const photoId = crypto.randomUUID();
  const base = `albums/${album.id}/${photoId}`;
  const r2Key = `${base}.${main.ext}`;
  const thumbR2Key = `${base}-thumb.${thumb.ext}`;
  await putImage(ctx, r2Key, main.bytes, main.contentType);
  await putImage(ctx, thumbR2Key, thumb.bytes, thumb.contentType);
  await ctx.db.insert(photos).values({
    id: photoId,
    albumId: album.id,
    r2Key,
    thumbR2Key,
    width: size.width,
    height: size.height,
    caption,
    sortOrder: (top ?? -1) + 1,
  });
  if (!album.coverPhotoId)
    await ctx.db.update(albums).set({ coverPhotoId: photoId }).where(eq(albums.id, album.id));
  await ctx.audit({
    entity: 'photo',
    entityId: photoId,
    action: 'upload',
    diff: {
      albumId: album.id,
      r2Key,
      width: size.width,
      height: size.height,
      bytes: main.bytes.length,
      caption,
    },
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, `/quan-tri/album/${album.id}?tb=da-tai-len`, { photoId });
};

const editPhoto: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const photoId = idField(form, 'id');
  const [photo] = photoId ? await ctx.db.select().from(photos).where(eq(photos.id, photoId)) : [];
  if (!photo) return fail(ctx.request, 404, 'Không tìm thấy ảnh.');
  const e = new FieldErrors();
  const caption = text(form, 'chu_thich', e, { label: 'Chú thích', max: 500 });
  if (!e.ok) return fail(ctx.request, 400, e.message);
  await ctx.db.update(photos).set({ caption }).where(eq(photos.id, photo.id));
  await ctx.audit({
    entity: 'photo',
    entityId: photo.id,
    action: 'update',
    diff: { caption: [photo.caption, caption] },
  });
  return done(ctx.request, `/quan-tri/album/${photo.albumId}?tb=da-luu`);
};

const deletePhoto: AdminHandler = async (ctx) => {
  const photoId = idField(await ctx.form(), 'id');
  const [photo] = photoId ? await ctx.db.select().from(photos).where(eq(photos.id, photoId)) : [];
  if (!photo) return fail(ctx.request, 404, 'Không tìm thấy ảnh.');
  await ctx.db.delete(photos).where(eq(photos.id, photo.id));
  // Ảnh bìa bị xoá → chọn ảnh đầu tiên còn lại
  const [album] = await ctx.db.select().from(albums).where(eq(albums.id, photo.albumId));
  if (album?.coverPhotoId === photo.id) {
    const [first] = await ctx.db
      .select({ id: photos.id })
      .from(photos)
      .where(eq(photos.albumId, photo.albumId))
      .orderBy(asc(photos.sortOrder))
      .limit(1);
    await ctx.db
      .update(albums)
      .set({ coverPhotoId: first?.id ?? null })
      .where(eq(albums.id, photo.albumId));
  }
  await deleteKeys(ctx, [photo.r2Key, photo.thumbR2Key]);
  await ctx.audit({ entity: 'photo', entityId: photo.id, action: 'delete', diff: photo });
  await ctx.refreshPublicCache();
  return done(ctx.request, `/quan-tri/album/${photo.albumId}?tb=da-xoa`);
};

/** Form: album_id + thu_tu = danh sách id ảnh theo thứ tự mới (ngăn bằng dấu phẩy). */
const reorderPhotos: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const albumId = idField(form, 'album_id');
  const order = String(form.get('thu_tu') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(isUuid);
  if (!albumId || order.length === 0 || order.length > MAX_PHOTOS_PER_ALBUM) {
    return fail(ctx.request, 400, 'Thứ tự ảnh không hợp lệ.');
  }
  // Danh sách id đi bằng MỘT tham số JSON (không dùng IN (?, ?, …) — D1 giới hạn 100 tham số)
  const ids = JSON.stringify([...new Set(order)]);
  const inOrder = sql`${photos.id} IN (SELECT value FROM json_each(${ids}))`;
  const existing = await ctx.db
    .select({ id: photos.id })
    .from(photos)
    .where(and(eq(photos.albumId, albumId), inOrder));
  if (existing.length !== new Set(order).size)
    return fail(ctx.request, 400, 'Có ảnh không thuộc album này.');
  await ctx.db
    .update(photos)
    .set({
      sortOrder: sql`(SELECT CAST(key AS INTEGER) FROM json_each(${ids}) WHERE value = ${photos.id})`,
    })
    .where(and(eq(photos.albumId, albumId), inOrder));
  await ctx.audit({ entity: 'album', entityId: albumId, action: 'reorder', diff: { order } });
  await ctx.refreshPublicCache();
  return done(ctx.request, `/quan-tri/album/${albumId}?tb=da-luu`);
};

// ---------- Ảnh chân dung ----------
const uploadPortrait: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const personId = idField(form, 'id');
  const [person] = personId
    ? await ctx.db.select().from(persons).where(eq(persons.id, personId))
    : [];
  if (!person) return fail(ctx.request, 404, 'Không tìm thấy thành viên.');
  const img = await readImageField(form, 'anh');
  if (!img.ok) return fail(ctx.request, 400, img.message);
  const key = `persons/${person.id}/${crypto.randomUUID()}.${img.ext}`;
  await putImage(ctx, key, img.bytes, img.contentType);
  await ctx.db.update(persons).set({ photoKey: key }).where(eq(persons.id, person.id));
  await deleteKeys(ctx, [person.photoKey]);
  await ctx.audit({
    entity: 'person',
    entityId: person.id,
    action: 'upload',
    diff: { photoKey: [person.photoKey, key] },
  });
  return done(ctx.request, `/quan-tri/sua-cay?nguoi=${person.id}&tb=da-tai-len`, {
    photoUrl: mediaUrl(key),
  });
};

const removePortrait: AdminHandler = async (ctx) => {
  const personId = idField(await ctx.form(), 'id');
  const [person] = personId
    ? await ctx.db.select().from(persons).where(eq(persons.id, personId))
    : [];
  if (!person) return fail(ctx.request, 404, 'Không tìm thấy thành viên.');
  await ctx.db.update(persons).set({ photoKey: null }).where(eq(persons.id, person.id));
  await deleteKeys(ctx, [person.photoKey]);
  await ctx.audit({
    entity: 'person',
    entityId: person.id,
    action: 'update',
    diff: { photoKey: [person.photoKey, null] },
  });
  return done(ctx.request, `/quan-tri/sua-cay?nguoi=${person.id}&tb=da-xoa`);
};

// ---------- Ảnh banner + ảnh chia sẻ (og:image trang chủ) ----------
/** Đọc ảnh chia sẻ 1200×630 JPEG do trình duyệt vẽ từ banner. null = không gửi. */
async function readShareImage(
  form: FormData,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; message: string } | null> {
  if (!(form.get(SHARE_IMAGE_FIELD) instanceof File)) return null;
  const img = await readImageField(form, SHARE_IMAGE_FIELD);
  if (!img.ok) return { ok: false, message: `Ảnh chia sẻ: ${img.message}` };
  const problem = checkShareImage(img.bytes);
  return problem ? { ok: false, message: problem } : { ok: true, bytes: img.bytes };
}

/** Lưu ảnh chia sẻ (hoặc xoá khi bytes = null), ghi site_settings, xoá ảnh cũ. Trả về [cũ, mới]. */
async function saveShareImage(
  ctx: AdminCtx,
  bytes: Uint8Array | null,
): Promise<[string | null, string | null]> {
  const key = bytes ? await shareImageKey(bytes) : '';
  if (bytes) await putImage(ctx, key, bytes, 'image/jpeg');
  const [old] = await ctx.db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, SITE_SETTING_KEYS.bannerOgKey));
  await ctx.db
    .insert(siteSettings)
    .values({ key: SITE_SETTING_KEYS.bannerOgKey, value: key })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value: key, updatedAt: new Date() } });
  const oldKey = old?.value || null;
  if (oldKey && oldKey !== key && oldKey.startsWith(SHARE_IMAGE_PREFIX)) {
    await deleteKeys(ctx, [oldKey]);
  }
  return [oldKey, key || null];
}

const uploadBanner: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const img = await readImageField(form, 'anh');
  if (!img.ok) return fail(ctx.request, 400, img.message);
  const share = await readShareImage(form);
  if (share && !share.ok) return fail(ctx.request, 400, share.message);
  // Bản cỡ vừa cho điện thoại (tuỳ chọn): kiểm tra như ảnh chính
  const hasSmall = form.get('anh_vua') instanceof File;
  const small = hasSmall ? await readImageField(form, 'anh_vua') : null;
  if (small && !small.ok) return fail(ctx.request, 400, small.message);
  const id = crypto.randomUUID();
  const key = `site/banner-${id}.${img.ext}`;
  const smallKey = small?.ok ? `site/banner-${id}-vua.${small.ext}` : '';
  await putImage(ctx, key, img.bytes, img.contentType);
  if (small?.ok) await putImage(ctx, smallKey, small.bytes, small.contentType);
  const old = await ctx.db
    .select()
    .from(siteSettings)
    .where(
      inArray(siteSettings.key, [SITE_SETTING_KEYS.bannerKey, SITE_SETTING_KEYS.bannerSmallKey]),
    );
  const oldKey = old.find((o) => o.key === SITE_SETTING_KEYS.bannerKey)?.value ?? null;
  const oldSmall = old.find((o) => o.key === SITE_SETTING_KEYS.bannerSmallKey)?.value ?? null;
  await ctx.db.batch([
    ctx.db
      .insert(siteSettings)
      .values({ key: SITE_SETTING_KEYS.bannerKey, value: key })
      .onConflictDoUpdate({ target: siteSettings.key, set: { value: key, updatedAt: new Date() } }),
    ctx.db
      .insert(siteSettings)
      .values({ key: SITE_SETTING_KEYS.bannerSmallKey, value: smallKey })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: { value: smallKey, updatedAt: new Date() },
      }),
  ]);
  // Ảnh banner cũ do admin tải lên thì xoá; ảnh mẫu/ảnh nạp từ script giữ nguyên
  const stale = [oldKey, oldSmall].filter(
    (k): k is string => !!k && k.startsWith('site/banner-') && k !== key && k !== smallKey,
  );
  if (stale.length) await deleteKeys(ctx, stale);
  // Không gửi ảnh chia sẻ (trình duyệt không vẽ được) → bỏ ảnh cũ vì nó vẽ từ banner cũ;
  // trang chủ dùng lại ảnh OG tĩnh.
  const shareDiff = await saveShareImage(ctx, share?.ok ? share.bytes : null);
  await ctx.audit({
    entity: 'site_settings',
    entityId: SITE_SETTING_KEYS.bannerKey,
    action: 'upload',
    diff: {
      bannerKey: [oldKey, key],
      bannerSmallKey: [oldSmall, smallKey || null],
      bannerOgKey: shareDiff,
    },
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, '/quan-tri/cai-dat?tb=da-tai-len');
};

/** Vẽ lại ảnh chia sẻ từ banner hiện tại (sau khi đổi tên dòng họ / khẩu hiệu). */
const regenerateShareImage: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const [banner] = await ctx.db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, SITE_SETTING_KEYS.bannerKey));
  if (!banner?.value) return fail(ctx.request, 400, 'Chưa có ảnh banner.');
  const share = await readShareImage(form);
  if (!share) return fail(ctx.request, 400, 'Chưa có ảnh chia sẻ.');
  if (!share.ok) return fail(ctx.request, 400, share.message);
  const diff = await saveShareImage(ctx, share.bytes);
  await ctx.audit({
    entity: 'site_settings',
    entityId: SITE_SETTING_KEYS.bannerOgKey,
    action: 'upload',
    diff: { bannerOgKey: diff },
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, '/quan-tri/cai-dat?tb=da-tai-len');
};

// ---------- Ảnh chèn trong bài viết (góp ý mục 5) ----------
/**
 * Form: anh (≤ 1600px) + anh_vua (≤ 800px, cùng định dạng), đã nén ở trình duyệt. Trả về markdown
 * để chèn vào nội dung tại con trỏ. Bài chưa lưu cũng tải được (ảnh mồ côi nếu bỏ — xem DECISIONS).
 */
const uploadPostImage: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const main = await readImageField(form, 'anh');
  if (!main.ok) return fail(ctx.request, 400, main.message);
  const small = await readImageField(form, 'anh_vua');
  if (!small.ok) return fail(ctx.request, 400, `Ảnh cỡ vừa: ${small.message}`);
  if (small.ext !== main.ext) return fail(ctx.request, 400, 'Hai bản ảnh phải cùng định dạng.');
  const size = imageSize(main.bytes);
  if (!size) return fail(ctx.request, 400, 'Không đọc được kích thước ảnh.');
  const key = `posts/${crypto.randomUUID()}.${main.ext}`;
  const smallKey = smallImageKey(key);
  await putImage(ctx, key, main.bytes, main.contentType);
  await putImage(ctx, smallKey, small.bytes, small.contentType);
  await ctx.audit({
    entity: 'post_image',
    entityId: key,
    action: 'upload',
    diff: { key, width: size.width, height: size.height, bytes: main.bytes.length },
  });
  return json({
    ok: true,
    key,
    url: mediaUrl(key),
    width: size.width,
    height: size.height,
  });
};

// ---------- File đính kèm trong bài (video MP4, PDF, Word, Excel) ----------
/**
 * POST thân là NỘI DUNG FILE (không phải form) — ?loai=mp4|pdf|docx|xlsx&ten=<tên gốc>.
 * Video tới ~95 MB không nạp hết vào bộ nhớ Worker: chuyển thẳng luồng request vào R2 (cần
 * Content-Length), rồi đọc lại vài byte đầu để kiểm tra đúng loại; sai thì xoá ngay.
 * Content-Type lưu theo loại đã kiểm tra; file tài liệu tải về kèm tên gốc (Content-Disposition).
 */
const uploadPostFile: AdminHandler = async (ctx) => {
  const kind = ctx.url.searchParams.get('loai') ?? '';
  if (!isPostFileKind(kind))
    return fail(ctx.request, 400, 'Chỉ nhận video MP4, file PDF, Word (.docx), Excel (.xlsx).');
  const spec = POST_FILE_SPECS[kind];
  const name = cleanFileName(ctx.url.searchParams.get('ten') ?? '', kind);
  const length = Number(ctx.request.headers.get('Content-Length') ?? '');
  if (!Number.isInteger(length) || length <= 0 || !ctx.request.body)
    return fail(ctx.request, 411, 'Thiếu dung lượng file (Content-Length).');
  if (length > spec.maxBytes)
    return fail(ctx.request, 413, `${spec.label} quá lớn (tối đa ${formatBytes(spec.maxBytes)}).`);
  const key = `posts/tep/${crypto.randomUUID()}.${kind}`;
  await ctx.media.put(key, ctx.request.body, {
    httpMetadata: {
      contentType: spec.contentType,
      ...(kind === 'mp4' ? {} : { contentDisposition: contentDisposition(name) }),
    },
    customMetadata: { ten: encodeURIComponent(name) },
  });
  const head = await ctx.media.get(key, { range: { offset: 0, length: 16 } });
  const bytes = head ? new Uint8Array(await head.arrayBuffer()) : new Uint8Array();
  if (!matchesPostFile(kind, bytes)) {
    await ctx.media.delete(key).catch(() => undefined);
    return fail(ctx.request, 400, `Nội dung file không phải ${spec.label}.`);
  }
  await ctx.audit({
    entity: 'post_file',
    entityId: key,
    action: 'upload',
    diff: { key, name, bytes: length },
  });
  return json({ ok: true, key, url: mediaUrl(key), name, size: length });
};

export const mediaHandlers = {
  'bai-viet/anh': uploadPostImage,
  'bai-viet/tep': uploadPostFile,
  'album/luu': saveAlbum,
  'album/xoa': deleteAlbum,
  'album/anh-bia': setCover,
  'anh/tai-len': uploadPhoto,
  'anh/sua': editPhoto,
  'anh/xoa': deletePhoto,
  'anh/sap-xep': reorderPhotos,
  'thanh-vien/anh': uploadPortrait,
  'thanh-vien/xoa-anh': removePortrait,
  'cai-dat/banner': uploadBanner,
  'cai-dat/anh-chia-se': regenerateShareImage,
} satisfies Record<string, AdminHandler>;
