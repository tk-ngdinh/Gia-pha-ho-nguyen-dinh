// pnpm lighthouse [-- --url http://localhost:4393] — chấm Lighthouse (mobile, mặc định của
// Lighthouse: Moto G Power, mạng 4G chậm, CPU chậm 4×) cho các trang công khai chính.
// Chạy trên bản build gần production: `pnpm exec astro build --mode perf` rồi
// `pnpm preview --port 4393` (dữ liệu HƯ CẤU sau `pnpm db:reset`). Báo cáo JSON để ở
// .cache/lighthouse/ (không commit). Dùng Edge/Chrome có sẵn: đặt CHROME_PATH nếu không tìm thấy.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';

const args = process.argv.slice(2);
const argOf = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1]! : fallback;
};
const BASE = argOf('--url', 'http://localhost:4393');
const MIN = 90;

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const chromePath = process.env.CHROME_PATH ?? (existsSync(EDGE) ? EDGE : undefined);

// --pages "/,/pha-do": chỉ chấm các trang này (vd. khi thử với dữ liệu thật: không in slug/ID)
const only = argOf('--pages', '');
// Lấy đường dẫn chi tiết từ sitemap để không phụ thuộc slug cụ thể
const xml = await (await fetch(`${BASE}/sitemap.xml`)).text();
const all = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
const first = (prefix: string) => all.find((p) => p.startsWith(prefix));
const paths = [
  '/',
  '/pha-do',
  '/thu-vien',
  first('/thu-vien/'),
  '/su-kien',
  '/tin-tuc',
  '/tin-tuc?muc=van-tho',
  '/tin-tuc?muc=cong-duc',
  first('/bai-viet/'),
  first('/thanh-vien/'),
].filter((p): p is string => Boolean(p));
if (only) paths.splice(0, paths.length, ...only.split(',').map((p) => p.trim()));

// Làm nóng máy chủ (lần tải đầu của workerd + cache) để điểm không phụ thuộc thứ tự chấm
for (const path of paths) await fetch(`${BASE}${path}`).then((r) => r.arrayBuffer());

const outDir = resolve(import.meta.dirname, '../.cache/lighthouse');
mkdirSync(outDir, { recursive: true });

const chrome = await launch({
  chromePath,
  chromeFlags: ['--headless=new', '--no-first-run', '--disable-extensions'],
});
let failed = false;
try {
  console.log(`Lighthouse mobile — ${BASE} (ngưỡng ${MIN})`);
  for (const path of paths) {
    const result = await lighthouse(`${BASE}${path}`, {
      port: chrome.port,
      output: 'json',
      logLevel: 'error',
      onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
    });
    if (!result) throw new Error(`Không chấm được ${path}`);
    const c = result.lhr.categories;
    const score = (k: string) => Math.round((c[k]?.score ?? 0) * 100);
    const perf = score('performance');
    const a11y = score('accessibility');
    const lcp = result.lhr.audits['largest-contentful-paint']?.displayValue ?? '';
    const tbt = result.lhr.audits['total-blocking-time']?.displayValue ?? '';
    const cls = result.lhr.audits['cumulative-layout-shift']?.displayValue ?? '';
    const ok = perf >= MIN && a11y >= MIN;
    if (!ok) failed = true;
    console.log(
      `${ok ? 'ĐẠT ' : 'CHƯA'} ${path.padEnd(28)} Hiệu năng ${perf} · Tiếp cận ${a11y} · ` +
        `Thực hành ${score('best-practices')} · SEO ${score('seo')} | LCP ${lcp}, TBT ${tbt}, CLS ${cls}`,
    );
    const name = path === '/' ? 'trang-chu' : path.replace(/^\//, '').replace(/[^a-z0-9-]+/gi, '_');
    writeFileSync(resolve(outDir, `${name}.json`), result.report as string);
  }
} finally {
  chrome.kill();
}
if (failed) {
  console.error(`Có trang dưới ${MIN} điểm. Xem chi tiết trong .cache/lighthouse/*.json`);
  process.exitCode = 1;
}
