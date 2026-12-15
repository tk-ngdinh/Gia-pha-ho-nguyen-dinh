// Ghi dữ liệu vào D1 theo lô (giới hạn D1: tối đa 100 tham số mỗi câu lệnh → mỗi dòng một lệnh).
import { sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';

import { marriages, persons, siteSettings } from '../../src/db/schema';
import { type PersonCsvResult, toPersonInsertRows } from '../../src/lib/person-csv';
import type { LocalDb } from './local-d1';

const BATCH_SIZE = 50;

export async function runBatches(db: LocalDb, statements: BatchItem<'sqlite'>[]) {
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    const chunk = statements.slice(i, i + BATCH_SIZE);
    if (chunk.length > 0) await db.batch(chunk as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
  }
}

/** Xoá toàn bộ thành viên + hôn nhân rồi ghi lại từ kết quả CSV đã kiểm tra. */
export async function replacePersons(db: LocalDb, result: PersonCsvResult) {
  const rows = toPersonInsertRows(result);
  await db.delete(marriages);
  await db.delete(persons);
  await runBatches(db, [
    ...rows.persons.map((p) => db.insert(persons).values(p)),
    ...rows.marriages.map((m) => db.insert(marriages).values(m)),
  ]);
  return rows;
}

export async function upsertSettings(db: LocalDb, rows: { key: string; value: string }[]) {
  if (rows.length === 0) return;
  await runBatches(
    db,
    rows.map((row) =>
      db
        .insert(siteSettings)
        .values(row)
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: sql`excluded.value`, updatedAt: new Date() },
        }),
    ),
  );
}
