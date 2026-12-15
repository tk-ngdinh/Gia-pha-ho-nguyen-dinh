// Xoá tài khoản đã khoá (góp ý mục 8) — chạy handler thật trên D1 (Miniflare, bộ nhớ trong),
// dữ liệu HƯ CẤU (email miền .test).
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { Db } from '~/db/client';
import * as schema from '~/db/schema';
import { auditLog, donationBatches, posts, type User, users } from '~/db/schema';
import { audit } from '~/lib/audit.server';

import type { AdminCtx } from '../context.server';
import { accountHandlers } from './accounts.server';

const ROOT = resolve(import.meta.dirname, '../../../..');
let mf: Miniflare;
let db: Db;

beforeAll(async () => {
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default { fetch() { return new Response(null) } }',
      compatibilityDate: '2026-12-01',
      d1Databases: { DB: 'test-accounts' },
    }),
  );
  const d1 = (await mf.getD1Database('DB')) as unknown as D1Database;
  const dir = resolve(ROOT, 'migrations');
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    for (const stmt of readFileSync(resolve(dir, file), 'utf8').split('--> statement-breakpoint')) {
      if (stmt.trim()) await d1.prepare(stmt).run();
    }
  }
  db = drizzle(d1, { schema }) as unknown as Db;
}, 60_000);

afterAll(() => mf?.dispose());

const ADMIN = { id: 'u-admin', email: 'quan-tri@vi-du.test', role: 'admin' as const };

beforeEach(async () => {
  await db.delete(auditLog);
  await db.delete(posts);
  await db.delete(donationBatches);
  await db.delete(users);
  await db
    .insert(users)
    .values([
      ADMIN,
      { id: 'u-khoa', email: 'da-khoa@vi-du.test', role: 'editor', banned: true },
      { id: 'u-hoat-dong', email: 'hoat-dong@vi-du.test', role: 'editor' },
    ]);
});

async function actor(id = ADMIN.id): Promise<User> {
  const [row] = await db.select().from(users).where(eq(users.id, id));
  return row ?? ({ ...ADMIN, id, name: null, banned: false } as User);
}

/** Gọi handler `tai-khoan/xoa` như trình duyệt gửi bằng fetch (nhận JSON). */
async function removeUser(userId: string, as?: User) {
  const user = as ?? (await actor());
  const form = new FormData();
  form.set('user_id', userId);
  const request = new Request('http://localhost/api/quan-tri/tai-khoan/xoa', {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });
  const ctx: AdminCtx = {
    request,
    url: new URL(request.url),
    db,
    media: null as unknown as R2Bucket,
    user,
    form: async () => form,
    audit: (entry) => audit(db, { ...entry, userId: user.id, actorEmail: user.email }),
    refreshPublicCache: async () => {},
  };
  const res = await accountHandlers['tai-khoan/xoa'](ctx);
  return { status: res.status, body: (await res.json()) as { ok: boolean; message?: string } };
}

const exists = async (id: string) =>
  (await db.select({ id: users.id }).from(users).where(eq(users.id, id))).length > 0;

describe('tai-khoan/xoa', () => {
  it('xoá được tài khoản đã khoá; bài viết, đợt công đức, nhật ký cũ vẫn còn (khoá ngoại → NULL)', async () => {
    await db.insert(posts).values({
      id: 'p1',
      slug: 'bai-thu',
      title: 'Bài thử',
      category: 'tin-tuc',
      authorUserId: 'u-khoa',
    });
    await db
      .insert(donationBatches)
      .values({ id: 'd1', title: 'Đợt thử', createdByUserId: 'u-khoa' });
    await audit(db, {
      userId: 'u-khoa',
      actorEmail: 'da-khoa@vi-du.test',
      entity: 'post',
      entityId: 'p1',
      action: 'create',
    });

    const r = await removeUser('u-khoa');
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    expect(await exists('u-khoa')).toBe(false);

    const [post] = await db.select().from(posts).where(eq(posts.id, 'p1'));
    expect(post?.authorUserId).toBeNull();
    const [batch] = await db.select().from(donationBatches).where(eq(donationBatches.id, 'd1'));
    expect(batch?.createdByUserId).toBeNull();
    const logs = await db.select().from(auditLog);
    const old = logs.find((l) => l.entity === 'post');
    expect(old?.userId).toBeNull();
    expect(old?.actorEmail).toBe('da-khoa@vi-du.test');
    const del = logs.find((l) => l.entity === 'user' && l.action === 'delete');
    expect(del?.entityId).toBe('u-khoa');
    expect(del?.actorEmail).toBe(ADMIN.email);
    expect(JSON.parse(del?.diff ?? '{}')).toMatchObject({ email: 'da-khoa@vi-du.test' });
  });

  it('từ chối tài khoản chưa khoá', async () => {
    const r = await removeUser('u-hoat-dong');
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/đã khoá/);
    expect(await exists('u-hoat-dong')).toBe(true);
  });

  it('từ chối tự xoá chính mình', async () => {
    await db.update(users).set({ banned: true }).where(eq(users.id, ADMIN.id));
    const r = await removeUser(ADMIN.id, { ...(await actor()), banned: false });
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/chính mình|của mình/);
    expect(await exists(ADMIN.id)).toBe(true);
  });

  it('từ chối xoá quản trị viên khi không còn quản trị viên hoạt động nào khác', async () => {
    // Chỉ còn một admin (đã khoá); người thao tác không còn trong bảng (ví dụ phiên cũ)
    await db.delete(users).where(eq(users.id, ADMIN.id));
    await db.insert(users).values({
      id: 'u-admin-khoa',
      email: 'admin-khoa@vi-du.test',
      role: 'admin',
      banned: true,
    });
    const r = await removeUser('u-admin-khoa', await actor('u-ngoai'));
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/cuối cùng/);
    expect(await exists('u-admin-khoa')).toBe(true);
  });

  it('không có tài khoản → 404', async () => {
    const r = await removeUser('khong-co');
    expect(r.status).toBe(404);
  });
});
