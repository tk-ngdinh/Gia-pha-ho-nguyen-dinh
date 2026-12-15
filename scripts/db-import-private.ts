// pnpm db:import-private — nạp phả hệ THẬT từ data/private/ vào D1 LOCAL.
//
//   pnpm db:import-private                 # nhập file mặc định
//   pnpm db:import-private -- --dry-run    # chỉ kiểm tra, không ghi
//   pnpm db:import-private -- --file data/private/khac.csv
//
// - Chỉ ghi vào D1/R2 local (.cloudflare/state). Không có chế độ remote.
// - Thay toàn bộ thành viên + hôn nhân; văn thơ đang gắn với tác giả cũ sẽ mất liên kết tác giả.
// - Nếu có data/private/bia_nha_tho_ho.webp: nạp vào R2 local làm ảnh banner (kèm bản ~1000px).
// - Chỉ in số lượng, mã và tên cột — KHÔNG in họ tên hay nội dung riêng tư.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

import { formatCsvIssue, validatePersonCsv } from '../src/lib/person-csv';
import { SITE_SETTING_KEYS } from '../src/lib/site-settings';
import { resizeWithBrowser } from './lib/browser-resize';
import { openLocalDb, ROOT } from './lib/local-d1';
import { replacePersons, upsertSettings } from './lib/write-db';

const DEFAULT_CSV = 'data/private/pha_do_tieu_chi_III.csv';
const BANNER_FILE = 'data/private/bia_nha_tho_ho.webp';
const MAX_LISTED = 30;

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const fileArgIndex = args.indexOf('--file');
const csvPath = resolve(ROOT, fileArgIndex >= 0 ? (args[fileArgIndex + 1] ?? '') : DEFAULT_CSV);

const relToPrivate = relative(resolve(ROOT, 'data/private'), csvPath);
if (relToPrivate === '' || relToPrivate.startsWith('..') || isAbsolute(relToPrivate)) {
  console.error('File nhập phải nằm trong data/private/ (thư mục không commit).');
  process.exit(1);
}
if (!existsSync(csvPath)) {
  console.error(`Không tìm thấy file: ${relative(ROOT, csvPath)}`);
  console.error('Đặt file CSV phả hệ vào data/private/ rồi chạy lại. Dừng, không ghi gì.');
  process.exit(1);
}

const result = validatePersonCsv(readFileSync(csvPath, 'utf8'));
const list = (title: string, issues: typeof result.errors) => {
  if (issues.length === 0) return;
  console.log(`\n${title} (${issues.length}):`);
  issues.slice(0, MAX_LISTED).forEach((i) => console.log('  ' + formatCsvIssue(i)));
  if (issues.length > MAX_LISTED) console.log(`  … và ${issues.length - MAX_LISTED} mục khác`);
};

console.log(`Kiểm tra ${relative(ROOT, csvPath)}…`);
list('LỖI', result.errors);
list('Cảnh báo', result.warnings);
if (!result.ok) {
  console.error('\nFile còn lỗi → không ghi gì vào DB. Sửa file rồi chạy lại.');
  process.exit(1);
}

const count = <T>(arr: T[], fn: (x: T) => unknown) => arr.filter(fn).length;
const generations = new Set(result.persons.map((p) => p.values.generation));
console.log(
  `\nHợp lệ: ${result.persons.length} người, ${generations.size} đời, ${result.marriages.length} hôn nhân; ` +
    `${count(result.persons, (p) => !p.values.isInFamilyLine)} dâu/rể, ` +
    `${count(result.persons, (p) => p.values.isLiving === null)} chưa rõ còn sống, ` +
    `${count(result.persons, (p) => p.values.internalNote)} có ghi chú nội bộ.`,
);

if (dryRun) {
  console.log('--dry-run: không ghi gì.');
  process.exit(0);
}

const { db, media, dispose } = await openLocalDb();
try {
  const rows = await replacePersons(db, result);
  console.log(
    `Đã ghi vào D1 LOCAL: ${rows.persons.length} người, ${rows.marriages.length} hôn nhân.`,
  );

  const bannerPath = resolve(ROOT, BANNER_FILE);
  if (existsSync(bannerPath)) {
    const bytes = readFileSync(bannerPath);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    const key = `site/banner-${hash}.webp`;
    await media.put(key, bytes, { httpMetadata: { contentType: 'image/webp' } });
    // Bản ~1000px cho điện thoại (giống khi admin tải banner lên); lỗi trình duyệt thì bỏ qua
    let smallKey = '';
    try {
      const small = await resizeWithBrowser(bytes, 'image/webp', 1000);
      smallKey = `site/banner-${hash}-vua.webp`;
      await media.put(smallKey, small, { httpMetadata: { contentType: 'image/webp' } });
      console.log(`Bản banner cho điện thoại: ${Math.round(small.length / 1024)} KiB.`);
    } catch (error) {
      console.warn('Không tạo được bản banner nhỏ (cần Edge/Chrome):', (error as Error).message);
    }
    await upsertSettings(db, [
      { key: SITE_SETTING_KEYS.bannerKey, value: key },
      { key: SITE_SETTING_KEYS.bannerSmallKey, value: smallKey },
      // Ảnh chia sẻ vẽ từ banner cũ không còn đúng: bỏ, admin bấm "Tạo lại ảnh chia sẻ"
      { key: SITE_SETTING_KEYS.bannerOgKey, value: '' },
    ]);
    console.log(`Đã nạp ảnh banner vào R2 LOCAL (${Math.round(bytes.length / 1024)} KiB).`);
  } else {
    console.log(`Không có ${BANNER_FILE} → giữ nguyên banner hiện tại.`);
  }
} catch (error) {
  console.error('Nhập thất bại. Đã chạy `pnpm db:migrate` chưa?');
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
