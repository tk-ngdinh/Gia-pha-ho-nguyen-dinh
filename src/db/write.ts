// Thay toàn bộ phả hệ từ kết quả CSV đã kiểm tra — dùng chung cho script Node (seed, nhập dữ liệu
// thật vào D1 local) và trang quản trị. Mọi câu lệnh chạy trong MỘT `db.batch` (D1 chạy batch như
// một giao dịch): lỗi giữa chừng thì không mất dữ liệu cũ.
import type { BatchItem } from 'drizzle-orm/batch';
import type { DrizzleD1Database } from 'drizzle-orm/d1';

import { type PersonCsvResult, toPersonInsertRows } from '~/lib/person-csv';

import { bulkInsertStatements } from './bulk';
import { marriages, persons } from './schema';

type AnyDb = DrizzleD1Database<Record<string, unknown>>;

export function replacePersonsStatements(db: AnyDb, result: PersonCsvResult) {
  const rows = toPersonInsertRows(result);
  const statements: BatchItem<'sqlite'>[] = [
    db.delete(marriages),
    db.delete(persons),
    // Thứ tự đã sắp cha mẹ trước con → khoá ngoại luôn thoả
    ...bulkInsertStatements(db, persons, rows.persons as Record<string, unknown>[]),
    ...bulkInsertStatements(db, marriages, rows.marriages as Record<string, unknown>[]),
  ];
  return { rows, statements };
}

export async function replacePersons(db: AnyDb, result: PersonCsvResult) {
  const { rows, statements } = replacePersonsStatements(db, result);
  await db.batch(statements as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
  return rows;
}
