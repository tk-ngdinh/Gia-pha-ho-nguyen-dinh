// pnpm db:seed — nạp dữ liệu mẫu vào D1 local. Chạy lại nhiều lần được (upsert).
// M1: chỉ site_settings. Dữ liệu mẫu đầy đủ bổ sung ở M2.
import { sql } from 'drizzle-orm';

import { siteSettings } from '../src/db/schema';
import { toSiteSettingRows } from '../src/lib/site-settings';
import { openLocalDb } from './lib/local-d1';
import { SEED_SITE_SETTINGS } from './seed/site-settings';

const { db, dispose } = await openLocalDb();
try {
  const rows = toSiteSettingRows(SEED_SITE_SETTINGS);
  await db
    .insert(siteSettings)
    .values(rows)
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: { value: sql`excluded.value`, updatedAt: new Date() },
    });
  console.log(`Đã nạp ${rows.length} mục site_settings.`);
} catch (error) {
  console.error('Seed thất bại. Đã chạy `pnpm db:migrate` chưa?');
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
