// Gọn trang quản trị (sau M7) — chạy handler thật trên D1 (Miniflare, bộ nhớ trong), dữ liệu HƯ CẤU:
//  - migration 0004: đợt công đức cũ → bài Công đức có khung bảng, chữ được thoát HTML;
//  - lưu tin: lọc HTML, slug tự tạo không trùng, tóm tắt tự lấy, Lưu nháp / Đăng bài, xoá file;
//  - sửa nhanh một người: chỉ đổi tình trạng / ngày mất / ngày giỗ, kiểm tra như form đầy đủ.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { Db } from '~/db/client';
import * as schema from '~/db/schema';
import { persons, posts, type User, users } from '~/db/schema';
import { audit } from '~/lib/audit.server';

import type { AdminCtx } from '../context.server';
import { contentHandlers } from './content.server';
import { personHandlers } from './persons.server';

const ROOT = resolve(import.meta.dirname, '../../../..');
let mf: Miniflare;
let d1: D1Database;
let db: Db;
const deleted: string[] = [];

const migrations = () =>
  readdirSync(resolve(ROOT, 'migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort();
async function apply(file: string) {
  const sql = readFileSync(resolve(ROOT, 'migrations', file), 'utf8');
  for (const stmt of sql.split('--> statement-breakpoint')) {
    if (stmt.trim()) await d1.prepare(stmt).run();
  }
}

const U1 = '11111111-1111-4111-8111-111111111111';

beforeAll(async () => {
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default { fetch() { return new Response(null) } }',
      compatibilityDate: '2026-12-01',
      d1Databases: { DB: 'test-content' },
    }),
  );
  d1 = (await mf.getD1Database('DB')) as unknown as D1Database;
  // Áp tới 0003, tạo đợt công đức kiểu cũ, rồi áp 0004 (chuyển thành bài)
  const all = migrations();
  for (const f of all.filter((f) => f < '0004')) await apply(f);
  await d1
    .prepare(
      "INSERT INTO donation_batches (id, title, total_amount, row_count, source_file, created_at, updated_at) VALUES ('b0000001-0000-4000-8000-000000000000', 'Đợt <thử> & mẫu', 6500000, 2, 'cong duc \"mau\".xlsx', 1735689600000, 1735689600000)",
    )
    .run();
  await d1
    .prepare(
      "INSERT INTO donations (id, batch_id, position, stt, full_name, branch, amount, in_kind, note, created_at, updated_at) VALUES ('d1', 'b0000001-0000-4000-8000-000000000000', 2, '2', 'Nguyễn <b>B</b>', NULL, NULL, '2 bộ đỉnh', NULL, 0, 0), ('d2', 'b0000001-0000-4000-8000-000000000000', 1, '1', 'Nguyễn A', 'Chi Cả', 6500000, NULL, 'x & y', 0, 0)",
    )
    .run();
  for (const f of all.filter((f) => f >= '0004')) await apply(f);
  db = drizzle(d1, { schema }) as unknown as Db;
}, 60_000);

afterAll(() => mf?.dispose());

const EDITOR: User = {
  id: 'u-bien-tap',
  email: 'bien-tap@vi-du.test',
  name: null,
  role: 'editor',
  banned: false,
  createdAt: new Date(),
  updatedAt: new Date(),
} as User;

beforeEach(async () => {
  deleted.length = 0;
  await db.delete(users);
  await db.insert(users).values(EDITOR);
});

async function call(
  handler: (ctx: AdminCtx) => Promise<Response>,
  fields: Record<string, string>,
  url = 'http://localhost/api/quan-tri/x',
) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  const request = new Request(url, { method: 'POST', headers: { Accept: 'application/json' } });
  const ctx: AdminCtx = {
    request,
    url: new URL(request.url),
    db,
    media: {
      delete: async (keys: string | string[]) => {
        deleted.push(...(Array.isArray(keys) ? keys : [keys]));
      },
    } as unknown as R2Bucket,
    user: EDITOR,
    form: async () => form,
    audit: (entry) => audit(db, { ...entry, userId: EDITOR.id, actorEmail: EDITOR.email }),
    refreshPublicCache: async () => {},
  };
  const res = await handler(ctx);
  return {
    status: res.status,
    body: (await res.json()) as { ok: boolean; message?: string; id?: string; redirect?: string },
  };
}

describe('migration 0004: đợt công đức cũ → bài Công đức', () => {
  it('một bài đã đăng, khung bảng theo thứ tự dòng, chữ được thoát, tổng cộng kiểu Việt Nam', async () => {
    const [p] = await db
      .select()
      .from(posts)
      .where(eq(posts.id, 'b0000001-0000-4000-8000-000000000000'));
    expect(p).toMatchObject({
      slug: 'cong-duc-b0000001',
      title: 'Đợt <thử> & mẫu',
      category: 'cong-duc',
      bodyFormat: 'html',
      status: 'published',
    });
    expect(p!.publishedAt?.getTime()).toBe(1735689600000);
    const body = p!.body;
    expect(body).toContain('data-ten="cong duc &quot;mau&quot;.xlsx"');
    expect(body).toContain('<td>Nguyễn &lt;b&gt;B&lt;/b&gt;</td>');
    expect(body).toContain('<td>x &amp; y</td>');
    expect(body.indexOf('Nguyễn A')).toBeLessThan(body.indexOf('Nguyễn &lt;b&gt;'));
    expect(body).toContain('<td style="text-align: right">6.500.000</td>');
    expect(body).toMatch(/Tổng cộng<\/th><td style="text-align: right">6\.500\.000<\/td>/);
    // Bảng công đức cũ đã bỏ
    const tables = await d1
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'donation%'")
      .all();
    expect(tables.results).toHaveLength(0);
  });
});

describe('bai-viet/luu (Tin tức)', () => {
  const save = (fields: Record<string, string>) => call(contentHandlers['bai-viet/luu'], fields);

  it('Lưu nháp: lọc HTML, slug từ tiêu đề, tóm tắt tự lấy, chưa có ngày đăng', async () => {
    const r = await save({
      tieu_de: 'Thư mời họp họ',
      muc: 'tin-tuc',
      noi_dung: `<p>Kính mời <strong>cả họ</strong></p><script>alert(1)</script><img src="/media/posts/${U1}.webp" onerror="x">`,
      hanh_dong: 'nhap',
    });
    expect(r.body.ok).toBe(true);
    const [p] = await db.select().from(posts).where(eq(posts.id, r.body.id!));
    expect(p).toMatchObject({
      slug: 'thu-moi-hop-ho',
      status: 'draft',
      publishedAt: null,
      bodyFormat: 'html',
      excerpt: 'Kính mời cả họ',
      coverKey: `posts/${U1}.webp`,
      isFeatured: false,
    });
    expect(p!.body).not.toMatch(/script|onerror/);
  });

  it('Đăng bài: ngày đăng = lần đầu đăng; sửa tiêu đề không đổi slug; trùng tiêu đề → slug -2', async () => {
    const first = await save({
      tieu_de: 'Giỗ Tổ',
      muc: 'tin-tuc',
      noi_dung: '<p>a</p>',
      hanh_dong: 'dang',
      ghim: '1',
    });
    const [p1] = await db.select().from(posts).where(eq(posts.id, first.body.id!));
    expect(p1).toMatchObject({ slug: 'gio-to', status: 'published', isFeatured: true });
    const at = p1!.publishedAt!.getTime();

    await save({
      id: p1!.id,
      tieu_de: 'Giỗ Tổ năm nay',
      muc: 'pha-ky',
      noi_dung: '<p>b</p>',
      hanh_dong: 'dang',
    });
    const [p2] = await db.select().from(posts).where(eq(posts.id, p1!.id));
    expect(p2).toMatchObject({
      slug: 'gio-to',
      title: 'Giỗ Tổ năm nay',
      category: 'pha-ky',
      isFeatured: false,
    });
    expect(p2!.publishedAt!.getTime()).toBe(at);

    const second = await save({
      tieu_de: 'Giỗ Tổ',
      muc: 'tin-tuc',
      noi_dung: '<p>c</p>',
      hanh_dong: 'nhap',
    });
    const [p3] = await db.select().from(posts).where(eq(posts.id, second.body.id!));
    expect(p3!.slug).toBe('gio-to-2');
  });

  it('Đăng bài trống bị từ chối; thiếu tiêu đề bị từ chối', async () => {
    expect((await save({ tieu_de: 'Trống', noi_dung: '<p></p>', hanh_dong: 'dang' })).status).toBe(
      400,
    );
    expect((await save({ tieu_de: '', noi_dung: '<p>x</p>', hanh_dong: 'nhap' })).status).toBe(400);
  });

  it('bỏ file khỏi bài / xoá bài → xoá file trên R2 (nếu bài khác không dùng)', async () => {
    const file = `<figure class="tep" data-tep="pdf" data-key="posts/tep/${U1}.pdf"><div class="tep-xem"></div></figure>`;
    const r = await save({ tieu_de: 'Có file', noi_dung: `<p>x</p>${file}`, hanh_dong: 'nhap' });
    await save({ id: r.body.id!, tieu_de: 'Có file', noi_dung: '<p>x</p>', hanh_dong: 'nhap' });
    expect(deleted).toEqual([`posts/tep/${U1}.pdf`]);

    deleted.length = 0;
    const video = `<figure class="video"><video src="/media/posts/tep/${U1}.mp4" controls></video></figure>`;
    const v = await save({ tieu_de: 'Có video', noi_dung: video, hanh_dong: 'nhap' });
    const del = await call(contentHandlers['bai-viet/xoa'], { id: v.body.id! });
    expect(del.body.ok).toBe(true);
    expect(deleted).toEqual([`posts/tep/${U1}.mp4`]);
  });
});

describe('thanh-vien/sua-nhanh', () => {
  const P = '22222222-2222-4222-8222-222222222222';
  beforeEach(async () => {
    await db.delete(persons);
    await db.insert(persons).values({
      id: P,
      fullName: 'Nguyễn Mẫu Thử',
      gender: 'male',
      generation: 3,
      birthDateSolar: '1920',
      biography: 'Tiểu sử giữ nguyên',
      internalNote: 'ghi chú giữ nguyên',
    });
  });
  const quick = (fields: Record<string, string>) =>
    call(personHandlers['thanh-vien/sua-nhanh'], { id: P, ...fields });

  it('đánh dấu đã mất + ngày mất dương → tự tính âm lịch và ngày giỗ; trường khác giữ nguyên', async () => {
    const r = await quick({ con_song: 'da-mat', ngay_mat: '17/02/2026' });
    expect(r.body.ok).toBe(true);
    const [p] = await db.select().from(persons).where(eq(persons.id, P));
    expect(p).toMatchObject({
      isLiving: false,
      deathDateSolar: '2026-02-17',
      deathDateLunar: '2026-01-01',
      memorialLunarMonth: 1,
      memorialLunarDay: 1,
      biography: 'Tiểu sử giữ nguyên',
      internalNote: 'ghi chú giữ nguyên',
      birthDateSolar: '1920',
    });
  });

  it('chỉ ghi ngày giỗ → coi là đã mất; "còn sống" mà có ngày giỗ → lỗi', async () => {
    await quick({ con_song: 'chua-ro', gio_thang: '3', gio_ngay: '10' });
    const [p] = await db.select().from(persons).where(eq(persons.id, P));
    expect(p).toMatchObject({ isLiving: false, memorialLunarMonth: 3, memorialLunarDay: 10 });
    const bad = await quick({ con_song: 'con-song', gio_thang: '3', gio_ngay: '10' });
    expect(bad.status).toBe(400);
  });

  it('chi-tiet trả thông tin để điền form', async () => {
    await quick({ con_song: 'da-mat', ngay_mat_am: '10/3/2020' });
    const form = new FormData();
    const request = new Request(`http://localhost/api/quan-tri/thanh-vien/chi-tiet?id=${P}`, {
      headers: { Accept: 'application/json' },
    });
    const res = await personHandlers['thanh-vien/chi-tiet']({
      request,
      url: new URL(request.url),
      db,
      media: null as unknown as R2Bucket,
      user: EDITOR,
      form: async () => form,
      audit: async () => {},
      refreshPublicCache: async () => {},
    });
    const body = (await res.json()) as { person: Record<string, unknown> };
    expect(body.person).toMatchObject({
      fullName: 'Nguyễn Mẫu Thử',
      conSong: 'da-mat',
      ngayMatAm: '10/3/2020',
      gioThang: 3,
      gioNgay: 10,
    });
  });
});
