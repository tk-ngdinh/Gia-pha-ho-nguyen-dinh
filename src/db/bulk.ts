// Ghi hàng loạt vào D1 bằng ÍT câu lệnh: một câu `INSERT … SELECT … FROM json_each(?)` cho cả
// trăm dòng, chỉ MỘT tham số (chuỗi JSON) → không vướng giới hạn 100 tham số mỗi câu lệnh và
// giới hạn số truy vấn mỗi request của gói Free; không tự nối giá trị vào SQL (không SQL injection).
import { getTableColumns, is, SQL, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

// Mỗi câu lệnh giữ JSON dưới ~400 KB (D1 giới hạn 2 MB mỗi giá trị, 100 KB độ dài SQL — JSON
// đi bằng tham số nên chỉ vướng giới hạn giá trị)
const MAX_JSON_BYTES = 400_000;

type AnyDb = DrizzleD1Database<Record<string, unknown>>;

/** Đổi một dòng (thuộc tính TS) thành bản ghi theo tên cột DB, điền mặc định như Drizzle. */
export function toDbRecord(table: SQLiteTable, row: Record<string, unknown>, now = new Date()) {
  const out: Record<string, unknown> = {};
  for (const [prop, col] of Object.entries(getTableColumns(table))) {
    let v = row[prop];
    if (v === undefined) {
      if (col.defaultFn) v = col.defaultFn();
      else if (col.default !== undefined && !is(col.default, SQL)) v = col.default;
      // createdAt/updatedAt (mặc định là biểu thức SQL) → giờ hiện tại; còn lại → NULL
      else v = prop === 'createdAt' || prop === 'updatedAt' ? now : null;
    }
    if (v instanceof Date) v = v.getTime();
    else if (typeof v === 'boolean') v = v ? 1 : 0;
    out[col.name] = v;
  }
  return out;
}

/** Chia các bản ghi thành nhóm sao cho JSON mỗi nhóm không quá giới hạn. */
export function chunkByJsonSize<T>(rows: T[], maxBytes = MAX_JSON_BYTES): T[][] {
  const chunks: T[][] = [];
  let cur: T[] = [];
  let size = 2;
  for (const r of rows) {
    const s = new TextEncoder().encode(JSON.stringify(r)).length + 1;
    if (cur.length && size + s > maxBytes) {
      chunks.push(cur);
      cur = [];
      size = 2;
    }
    cur.push(r);
    size += s;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

/** Các câu lệnh INSERT hàng loạt (đưa vào `db.batch` để chạy nguyên tử cùng câu lệnh khác). */
export function bulkInsertStatements(
  db: AnyDb,
  table: SQLiteTable,
  rows: Record<string, unknown>[],
): BatchItem<'sqlite'>[] {
  if (rows.length === 0) return [];
  const now = new Date();
  const records = rows.map((r) => toDbRecord(table, r, now));
  // `insert().select()` của Drizzle liệt kê MỌI cột của bảng theo thứ tự khai báo — toDbRecord
  // trả bản ghi đúng thứ tự đó
  const columns = Object.keys(records[0]!);
  const selects = sql.raw(
    columns.map((c) => `json_extract(value, '$."${c.replace(/["'\\]/g, '')}"')`).join(', '),
  );
  return chunkByJsonSize(records).map((chunk) =>
    db.insert(table).select(sql`SELECT ${selects} FROM json_each(${JSON.stringify(chunk)})`),
  );
}
