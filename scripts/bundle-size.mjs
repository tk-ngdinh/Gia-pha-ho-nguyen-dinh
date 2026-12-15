// Báo kích thước mã Worker sau khi build (gói miễn phí giới hạn ~3 MiB sau nén gzip).
// Chạy tự động sau `pnpm build`, hoặc riêng: `pnpm bundle-size`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUNDLE_DIR = '.cloudflare/output/v1/workers/default/bundle';
const LIMIT_BYTES = 3 * 1024 * 1024; // gói Workers Free
const WARN_RATIO = 0.8;

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

const kib = (bytes) => `${(bytes / 1024).toFixed(1)} KiB`;

let files;
try {
  files = listFiles(BUNDLE_DIR);
} catch {
  console.error(`Không thấy ${BUNDLE_DIR}. Hãy chạy \`pnpm build\` trước.`);
  process.exit(1);
}

const rows = files
  .map((path) => {
    const content = readFileSync(path);
    return { path: relative(BUNDLE_DIR, path), raw: content.length, content };
  })
  .sort((a, b) => b.raw - a.raw);

const rawTotal = rows.reduce((sum, r) => sum + r.raw, 0);
// Ước lượng kích thước nén như khi tải lên: gzip toàn bộ mã nối lại.
const gzipTotal = gzipSync(Buffer.concat(rows.map((r) => r.content)), { level: 9 }).length;
const ratio = gzipTotal / LIMIT_BYTES;

console.log('\nKích thước bundle Worker:');
for (const r of rows.slice(0, 8)) console.log(`  ${kib(r.raw).padStart(10)}  ${r.path}`);
if (rows.length > 8) console.log(`  … và ${rows.length - 8} file khác`);
console.log(`  Tổng: ${kib(rawTotal)} chưa nén, ~${kib(gzipTotal)} gzip`);
console.log(
  `  Giới hạn gói Free: ${kib(LIMIT_BYTES)} gzip → đang dùng ${(ratio * 100).toFixed(1)}%\n`,
);

if (ratio > 1) {
  console.error('VƯỢT giới hạn kích thước Worker của gói miễn phí!');
  process.exit(1);
} else if (ratio > WARN_RATIO) {
  console.warn(`Cảnh báo: đã dùng hơn ${WARN_RATIO * 100}% giới hạn.`);
}
