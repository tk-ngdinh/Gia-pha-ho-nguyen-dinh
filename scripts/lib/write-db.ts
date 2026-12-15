// Ghi dữ liệu vào D1 theo lô cho script Node. Thay phả hệ dùng chung src/db/write.ts với trang quản trị.
import { sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';

import { siteSettings } from '../../src/db/schema';
import type { LocalDb } from './local-d1';

export { replacePersons } from '../../src/db/write';

const BATCH_SIZE = 50;

export async function runBatches(db: LocalDb, statements: BatchItem<'sqlite'>[]) {
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    const chunk = statements.slice(i, i + BATCH_SIZE);
    if (chunk.length > 0) await db.batch(chunk as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
  }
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
