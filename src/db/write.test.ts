// Ghi hàng loạt + thay phả hệ trên D1 thật (Miniflare, bộ nhớ trong) với dữ liệu HƯ CẤU.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { asc, count, eq } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { drizzle } from 'drizzle-orm/d1';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { validatePersonCsv } from '~/lib/person-csv';
import { personsToCsv } from '~/lib/person-csv-export';

import { seedPersonsCsv } from '../../scripts/seed/persons';
import { bulkInsertStatements, chunkByJsonSize } from './bulk';
import * as schema from './schema';
import { marriages, persons, poems } from './schema';
import { replacePersons, replacePersonsStatements } from './write';

const ROOT = resolve(import.meta.dirname, '../..');
let mf: Miniflare;
let db: ReturnType<typeof drizzle<typeof schema>>;

beforeAll(async () => {
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default { fetch() { return new Response(null) } }',
      compatibilityDate: '2026-12-01',
      d1Databases: { DB: 'test-db' },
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
  db = drizzle(d1, { schema });
}, 60_000);

afterAll(() => mf?.dispose());

const seed = () => {
  const r = validatePersonCsv(seedPersonsCsv());
  expect(r.ok).toBe(true);
  return r;
};

describe('replacePersons (json_each, một batch)', () => {
  it('ghi đủ người + hôn nhân, giữ đúng kiểu (bool, null, ngày âm, nhuận)', async () => {
    const result = seed();
    const rows = await replacePersons(db, result);
    const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(persons);
    expect(n).toBe(rows.persons.length);
    const [{ m } = { m: 0 }] = await db.select({ m: count() }).from(marriages);
    expect(m).toBe(rows.marriages.length);

    const stored = await db.select().from(persons).orderBy(asc(persons.id));
    const expected = [...rows.persons].sort((a, b) => a.id!.localeCompare(b.id!));
    for (const [i, s] of stored.entries()) {
      const e = expected[i]!;
      expect(s.id).toBe(e.id);
      expect(s.fullName).toBe(e.fullName);
      expect(s.fatherId).toBe(e.fatherId ?? null);
      expect(s.isLiving).toBe(e.isLiving ?? null);
      expect(s.isInFamilyLine).toBe(e.isInFamilyLine ?? true);
      expect(s.deathLunarLeap).toBe(e.deathLunarLeap ?? false);
      expect(s.deathDateLunar).toBe(e.deathDateLunar ?? null);
      expect(s.memorialLunarDay).toBe(e.memorialLunarDay ?? null);
      expect(s.gender).toBe(e.gender ?? 'unknown');
      expect(s.showContact).toBe(false);
      expect(s.createdAt).toBeInstanceOf(Date);
    }
  });

  it('chạy lại thay toàn bộ (không nhân đôi)', async () => {
    const rows = await replacePersons(db, seed());
    const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(persons);
    expect(n).toBe(rows.persons.length);
  });

  it('lỗi giữa batch → không mất dữ liệu cũ (D1 batch là một giao dịch)', async () => {
    const before = await db.select({ id: persons.id }).from(persons);
    const { statements } = replacePersonsStatements(db, seed());
    // Câu lệnh cuối cố tình lỗi: trùng khoá chính
    const bad = db.insert(poems).values([
      { id: 'trung', slug: 'a', title: 'a', genre: 'thơ' },
      { id: 'trung', slug: 'b', title: 'b', genre: 'thơ' },
    ]);
    await expect(
      db.batch([...statements, bad] as unknown as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]),
    ).rejects.toThrow();
    const after = await db.select({ id: persons.id }).from(persons);
    expect(after.map((r) => r.id).sort()).toEqual(before.map((r) => r.id).sort());
  });

  it('chia nhóm theo kích thước JSON; ký tự đặc biệt / dấu nháy không phá câu lệnh', async () => {
    expect(chunkByJsonSize([{ a: 'x'.repeat(10) }, { a: 'y'.repeat(10) }], 30)).toHaveLength(2);
    const tricky = `Tiểu sử có ' " \\ ; DROP TABLE persons; -- và 汉字`;
    const [first] = await db.select().from(persons).limit(1);
    await db.batch(
      bulkInsertStatements(db, persons, [
        { ...first!, id: 'dac-biet', fatherId: null, motherId: null, biography: tricky },
      ]) as [BatchItem<'sqlite'>],
    );
    const [row] = await db.select().from(persons).where(eq(persons.id, 'dac-biet'));
    expect(row?.biography).toBe(tricky);
    await db.delete(persons).where(eq(persons.id, 'dac-biet'));
  });
});

describe('xuất CSV → nhập lại (khứ hồi)', () => {
  it('đủ người, quan hệ, ngày mất/giỗ, trạng thái còn sống', async () => {
    const people = await db.select().from(persons);
    const ms = await db.select().from(marriages);
    const csv = personsToCsv(people, ms);
    const again = validatePersonCsv(csv);
    expect(again.errors).toEqual([]);
    expect(again.persons).toHaveLength(people.length);
    expect(again.marriages).toHaveLength(ms.length);

    const nameOf = new Map(people.map((p) => [p.id, p.fullName]));
    const key = (p: {
      fullName: string;
      generation: number;
      father: string | null;
      isLiving: boolean | null;
      deathDateSolar: string | null;
      memorial: string;
      inLine: boolean;
    }) => JSON.stringify(p);
    const original = people.map((p) =>
      key({
        fullName: p.fullName,
        generation: p.generation,
        father: p.fatherId ? nameOf.get(p.fatherId)! : null,
        isLiving: p.isLiving,
        deathDateSolar: p.deathDateSolar,
        memorial: `${p.memorialLunarMonth}/${p.memorialLunarDay}`,
        inLine: p.isInFamilyLine,
      }),
    );
    const byCode = new Map(again.persons.map((p) => [p.code, p.values.fullName]));
    const reimported = again.persons.map((p) =>
      key({
        fullName: p.values.fullName,
        generation: p.values.generation,
        father: p.fatherCode ? byCode.get(p.fatherCode)! : null,
        isLiving: p.values.isLiving ?? null,
        deathDateSolar: p.values.deathDateSolar ?? null,
        memorial: `${p.values.memorialLunarMonth ?? null}/${p.values.memorialLunarDay ?? null}`,
        inLine: p.values.isInFamilyLine ?? true,
      }),
    );
    expect(reimported.sort()).toEqual(original.sort());
  });
});
