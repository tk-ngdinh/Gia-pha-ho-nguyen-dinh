// pnpm fonts:han -- --src <thư mục có NotoSerifTC_400Regular.ttf và NotoSerifTC_700Bold.ttf>
//
// Tạo phông con (subset) chữ Hán trang trí: public/fonts/han-trang-tri-400.woff2 và -700.woff2,
// chỉ gồm các chữ khai báo trong src/lib/han-decor.ts. Phông gốc Noto Serif TC (giấy phép SIL OFL
// 1.1) lấy bản TTF đầy đủ, ví dụ từ gói npm @expo-google-fonts/noto-serif-tc (tải vào thư mục
// tạm, KHÔNG thêm vào repo):
//   npm pack @expo-google-fonts/noto-serif-tc   → giải nén → thư mục package/700Bold, 400Regular…
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import subsetFont from 'subset-font';

import { decorBoldChars, decorChars } from '../src/lib/han-decor';

const args = process.argv.slice(2);
const srcIndex = args.indexOf('--src');
const src = srcIndex >= 0 ? args[srcIndex + 1] : undefined;
if (!src) {
  console.error('Thiếu --src <thư mục chứa NotoSerifTC_400Regular.ttf, NotoSerifTC_700Bold.ttf>');
  process.exit(1);
}

/** Tìm file theo tên trong thư mục (đệ quy) */
function find(dir: string, name: string): string | null {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      const hit = find(path, name);
      if (hit) return hit;
    } else if (entry === name) return path;
  }
  return null;
}

const OUT = resolve(import.meta.dirname, '../public/fonts');
const jobs = [
  { file: 'NotoSerifTC_400Regular.ttf', out: 'han-trang-tri-400.woff2', chars: decorChars() },
  { file: 'NotoSerifTC_700Bold.ttf', out: 'han-trang-tri-700.woff2', chars: decorBoldChars() },
];

for (const job of jobs) {
  const path = find(resolve(src), job.file);
  if (!path) throw new Error(`Không thấy ${job.file} trong ${src}`);
  const woff2 = await subsetFont(readFileSync(path), job.chars, { targetFormat: 'woff2' });
  writeFileSync(join(OUT, job.out), woff2);
  console.log(`${job.out}: ${[...job.chars].length} chữ, ${(woff2.length / 1024).toFixed(1)} KiB`);
}
