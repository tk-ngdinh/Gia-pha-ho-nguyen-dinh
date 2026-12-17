// Trang "Sửa cây" (góp ý mục 11) — chạy handler thật trên D1 (Miniflare, bộ nhớ trong), dữ liệu
// HƯ CẤU: sửa mọi trường, thêm người kèm quan hệ (con / vợ chồng / cha mẹ), chặn vòng lặp, xoá,
// vợ chồng, dữ liệu cây; mọi lần ghi có audit_log.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { Db } from '~/db/client';
import * as schema from '~/db/schema';
import { auditLog, marriages, persons, type User, users } from '~/db/schema';
import { audit } from '~/lib/audit.server';

import type { AdminCtx, AdminHandler } from '../context.server';
import { personHandlers } from './persons.server';

const ROOT = resolve(import.meta.dirname, '../../../..');
let mf: Miniflare;
let db: Db;

beforeAll(async () => {
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default { fetch() { return new Response(null) } }',
      compatibilityDate: '2026-12-01',
      d1Databases: { DB: 'test-persons' },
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
  await db.insert(users).values({ id: EDITOR.id, email: EDITOR.email, role: 'editor' });
}, 60_000);

afterAll(() => mf?.dispose());

const EDITOR = {
  id: 'u-bien-tap',
  email: 'bien-tap@vi-du.test',
  name: null,
  role: 'editor',
  banned: false,
} as unknown as User;

// A (đời 1) — vợ B; con C (đời 2); cháu G (đời 3, con C)
const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'aaaaaaaa-0000-4000-8000-000000000002';
const C = 'aaaaaaaa-0000-4000-8000-000000000003';
const G = 'aaaaaaaa-0000-4000-8000-000000000004';

beforeEach(async () => {
  await db.delete(auditLog);
  await db.delete(marriages);
  await db.delete(persons);
  await db.insert(persons).values([
    { id: A, fullName: 'Nguyễn Mẫu Tổ', gender: 'male', generation: 1, branch: 'Chi Cả' },
    { id: B, fullName: 'Trần Thị Bà', gender: 'female', generation: 1, isInFamilyLine: false },
    {
      id: C,
      fullName: 'Nguyễn Mẫu Con',
      gender: 'male',
      generation: 2,
      fatherId: A,
      motherId: B,
      birthOrder: 1,
    },
    { id: G, fullName: 'Nguyễn Mẫu Cháu', gender: 'male', generation: 3, fatherId: C },
  ]);
  await db.insert(marriages).values({ id: 'm-ab', personAId: A, personBId: B, marriageOrder: 1 });
});

type Body = {
  ok: boolean;
  id?: string;
  message?: string;
  needConfirm?: boolean;
  warnings?: string[];
  fieldErrors?: Record<string, string[]>;
  person?: Record<string, unknown> & { form: Record<string, string>; marriages: unknown[] };
  data?: { persons: { id: string; name: string }[]; marriages: unknown[] };
};

async function call(handler: AdminHandler, fields: Record<string, string>, query = '') {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  const request = new Request(`http://localhost/api/quan-tri/x${query}`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });
  const deletedKeys: string[] = [];
  const ctx: AdminCtx = {
    request,
    url: new URL(request.url),
    db,
    media: {
      delete: async (k: string) => void deletedKeys.push(k),
    } as unknown as R2Bucket,
    user: EDITOR,
    form: async () => form,
    audit: (entry) => audit(db, { ...entry, userId: EDITOR.id, actorEmail: EDITOR.email }),
    refreshPublicCache: async () => {},
  };
  const res = await handler(ctx);
  return { status: res.status, body: (await res.json()) as Body, deletedKeys };
}

const save = (fields: Record<string, string>) => call(personHandlers['thanh-vien/luu'], fields);
const get = async (id: string) => (await db.select().from(persons).where(eq(persons.id, id)))[0];
const audits = () => db.select().from(auditLog);

describe('thanh-vien/chi-tiet + luu: sửa mọi trường', () => {
  it('chi-tiet trả đủ ô form, ngày sinh cả âm lẫn dương, vợ chồng, số con', async () => {
    await db
      .update(persons)
      .set({ birthDateSolar: '1880-03-05', internalNote: 'nội bộ', tabooName: 'Huý' })
      .where(eq(persons.id, A));
    const r = await call(personHandlers['thanh-vien/chi-tiet'], {}, `?id=${A}`);
    expect(r.body.ok).toBe(true);
    const p = r.body.person!;
    expect(p.form).toMatchObject({
      ho_ten: 'Nguyễn Mẫu Tổ',
      ten_huy: 'Huý',
      ghi_chu_noi_bo: 'nội bộ',
      trong_ho: '1',
      doi: '1',
    });
    expect(p.ngaySinh).toBe('05/03/1880');
    expect(p.ngaySinhAm).toBe(''); // dữ liệu mẫu chỉ có ngày dương
    expect(p.childrenCount).toBe(1);
    expect(p.marriages).toEqual([
      { id: 'm-ab', spouseId: B, spouseLabel: 'Trần Thị Bà (đời 1)', order: 1 },
    ]);
  });

  it('sửa tên + ghi chú nội bộ + ngày mất âm → tự quy đổi; ghi audit', async () => {
    const r = await save({
      id: C,
      ho_ten: 'Nguyễn Mẫu Con Sửa',
      gioi_tinh: 'male',
      doi: '2',
      cha_id: A,
      me_id: B,
      trong_ho: '1',
      con_song: 'da-mat',
      ngay_mat_am: '10/3/2020',
      ghi_chu_noi_bo: 'đã sửa',
    });
    expect(r.body).toMatchObject({ ok: true, id: C });
    const p = await get(C);
    expect(p).toMatchObject({
      fullName: 'Nguyễn Mẫu Con Sửa',
      internalNote: 'đã sửa',
      deathDateLunar: '2020-03-10',
      memorialLunarMonth: 3,
      isLiving: false,
    });
    expect(p!.deathDateSolar).toBe('2020-04-02');
    const log = await audits();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ entity: 'person', entityId: C, action: 'update' });
  });

  it('lỗi gắn đúng ô: thiếu họ tên, đời sai, chọn cháu làm cha (vòng lặp)', async () => {
    const r = await save({ id: A, ho_ten: '', doi: '0' });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.fieldErrors!)).toEqual(expect.arrayContaining(['ho_ten', 'doi']));
    const loop = await save({ id: A, ho_ten: 'Nguyễn Mẫu Tổ', doi: '1', cha_id: G });
    expect(loop.status).toBe(400);
    expect(loop.body.fieldErrors!.cha_id![0]).toContain('vòng lặp');
  });

  it('đời lệch → 409 cần xác nhận (cảnh báo gắn ô Đời); xác nhận thì lưu', async () => {
    const fields = { id: G, ho_ten: 'Nguyễn Mẫu Cháu', doi: '5', cha_id: C, trong_ho: '1' };
    const r = await save(fields);
    expect(r.status).toBe(409);
    expect(r.body.needConfirm).toBe(true);
    expect(
      (r.body as { fieldWarnings?: Record<string, string[]> }).fieldWarnings!.doi,
    ).toHaveLength(1);
    expect((await get(G))!.generation).toBe(3);
    const ok = await save({ ...fields, xac_nhan: '1' });
    expect(ok.body.ok).toBe(true);
    expect((await get(G))!.generation).toBe(5);
  });
});

describe('thêm thành viên theo quan hệ', () => {
  it('con của A và B: lưu cha mẹ, thứ tự con', async () => {
    const r = await save({
      ho_ten: 'Nguyễn Mẫu Út',
      gioi_tinh: 'female',
      doi: '2',
      cha_id: A,
      me_id: B,
      quan_he_cha: 'biological',
      thu_tu_con: '2',
      trong_ho: '1',
      quan_he: 'con',
    });
    expect(r.body.ok).toBe(true);
    expect(await get(r.body.id!)).toMatchObject({ fatherId: A, motherId: B, birthOrder: 2 });
  });

  it('vợ của C: tạo người + hôn nhân (A = chồng, B = vợ) trong một lần, 2 dòng nhật ký', async () => {
    const r = await save({
      ho_ten: 'Lê Thị Dâu',
      gioi_tinh: 'female',
      doi: '2',
      quan_he: 'vo-chong',
      lien_quan_id: C,
      thu_tu_vo_chong: '1',
    });
    expect(r.body.ok).toBe(true);
    const id = r.body.id!;
    expect(await get(id)).toMatchObject({ isInFamilyLine: false, generation: 2 });
    const m = await db.select().from(marriages).where(eq(marriages.personBId, id));
    expect(m).toEqual([expect.objectContaining({ personAId: C, personBId: id, marriageOrder: 1 })]);
    expect((await audits()).map((a) => a.entity).sort()).toEqual(['marriage', 'person']);
  });

  it('cha của A (bổ sung tổ tiên): A nhận cha mới', async () => {
    const r = await save({
      ho_ten: 'Nguyễn Mẫu Cao Tổ',
      gioi_tinh: 'male',
      doi: '1',
      trong_ho: '1',
      quan_he: 'cha-me',
      lien_quan_id: A,
      xac_nhan: '1',
    });
    expect(r.body.ok).toBe(true);
    expect((await get(A))!.fatherId).toBe(r.body.id);
  });

  it('cha/mẹ: chặn khi người con đã có cha, khi tạo vòng lặp, khi chưa chọn giới tính', async () => {
    const has = await save({
      ho_ten: 'Người Thử',
      gioi_tinh: 'male',
      doi: '1',
      quan_he: 'cha-me',
      lien_quan_id: C,
    });
    expect(has.status).toBe(400);
    expect(has.body.message).toContain('đã có cha');
    // Người mới làm cha của A, mà cha của người mới lại là G (cháu của A) → vòng lặp
    const loop = await save({
      ho_ten: 'Người Thử',
      gioi_tinh: 'male',
      doi: '4',
      cha_id: G,
      quan_he: 'cha-me',
      lien_quan_id: A,
    });
    expect(loop.status).toBe(400);
    expect(loop.body.message).toContain('vòng lặp');
    const noGender = await save({
      ho_ten: 'Người Thử',
      doi: '1',
      quan_he: 'cha-me',
      lien_quan_id: A,
    });
    expect(noGender.status).toBe(400);
    expect(await db.select().from(persons)).toHaveLength(4);
  });

  it('vợ/chồng của người không tồn tại → lỗi, không tạo gì', async () => {
    const r = await save({
      ho_ten: 'Người Thử',
      doi: '1',
      quan_he: 'vo-chong',
      lien_quan_id: 'aaaaaaaa-0000-4000-8000-00000000ffff',
    });
    expect(r.status).toBe(400);
    expect(await db.select().from(persons)).toHaveLength(4);
  });
});

describe('xoá, vợ chồng, dữ liệu cây', () => {
  it('xoá C: G mất liên kết cha, ảnh trong R2 bị xoá, có nhật ký', async () => {
    await db.update(persons).set({ photoKey: 'persons/c/anh.webp' }).where(eq(persons.id, C));
    const r = await call(personHandlers['thanh-vien/xoa'], { id: C });
    expect(r.body.ok).toBe(true);
    expect(await get(C)).toBeUndefined();
    expect((await get(G))!.fatherId).toBeNull();
    expect(r.deletedKeys).toEqual(['persons/c/anh.webp']);
    expect((await audits())[0]).toMatchObject({ action: 'delete', entityId: C });
  });

  it('thêm vợ thứ hai, đổi thứ tự, bỏ quan hệ', async () => {
    const r = await save({ ho_ten: 'Phạm Thị Hai', gioi_tinh: 'female', doi: '1' });
    const add = await call(personHandlers['hon-nhan/them'], {
      person_id: A,
      spouse_id: r.body.id!,
      thu_tu: '2',
    });
    expect(add.body.ok).toBe(true);
    const dup = await call(personHandlers['hon-nhan/them'], {
      person_id: r.body.id!,
      spouse_id: A,
    });
    expect(dup.status).toBe(409);
    const order = await call(personHandlers['hon-nhan/thu-tu'], { id: add.body.id!, thu_tu: '3' });
    expect(order.body.ok).toBe(true);
    const [m] = await db.select().from(marriages).where(eq(marriages.id, add.body.id!));
    expect(m).toMatchObject({ personAId: A, personBId: r.body.id, marriageOrder: 3 });
    const del = await call(personHandlers['hon-nhan/xoa'], { id: add.body.id! });
    expect(del.body.ok).toBe(true);
    expect(await db.select().from(marriages)).toHaveLength(1);
  });

  it('cay/du-lieu: cùng dạng /pha-do, không có ghi chú nội bộ', async () => {
    await db.update(persons).set({ internalNote: 'BI-MAT' }).where(eq(persons.id, A));
    const r = await call(personHandlers['cay/du-lieu'], {});
    expect(r.body.data!.persons).toHaveLength(4);
    expect(r.body.data!.marriages).toHaveLength(1);
    expect(JSON.stringify(r.body)).not.toContain('BI-MAT');
  });
});
