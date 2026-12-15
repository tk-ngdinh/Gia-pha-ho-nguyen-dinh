// pnpm og:images — tạo ảnh Open Graph TĨNH theo loại trang (public/og/*.png, 1200×630) bằng
// trình duyệt của Playwright (Edge). Chỉ chạy lại khi đổi thiết kế; ảnh được commit vào repo.
// Không dùng ảnh thật của dòng họ: chỉ chữ + hoạ tiết SVG tự vẽ (SPEC 5.8: không tạo ảnh động
// trên Worker). Tên dòng họ lấy theo tên dự án.
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

import { chromium } from '@playwright/test';

import { OG_IMAGES, type OgKind } from '../src/lib/seo';

const CLAN = 'Dòng họ Nguyễn Đình';
const PAGES: Record<OgKind, { title: string; line: string; icon: string }> = {
  'trang-chu': {
    title: CLAN,
    line: 'Uống nước nhớ nguồn · Phả đồ · Lịch giỗ · Tin tức',
    icon: 'seal',
  },
  'pha-do': {
    title: 'Phả đồ',
    line: 'Cây gia phả các đời, tra cứu theo đời và chi phái',
    icon: 'tree',
  },
  'van-tho': {
    title: 'Văn thơ',
    line: 'Thơ, gia huấn, câu đối, văn tế truyền đời',
    icon: 'scroll',
  },
  'thu-vien': {
    title: 'Thư viện ảnh',
    line: 'Giỗ Tổ, Thanh Minh, họp họ, khuyến học',
    icon: 'photo',
  },
  'su-kien': {
    title: 'Lịch giỗ & Sự kiện',
    line: 'Ngày giỗ theo âm lịch và dương lịch',
    icon: 'calendar',
  },
  'tin-tuc': {
    title: 'Tin tức',
    line: 'Tin dòng họ, phả ký, văn thơ và công đức',
    icon: 'scroll',
  },
};

const require = createRequire(import.meta.url);
// Nhúng phông dạng data URL (trang setContent là about:blank, không nạp được file://)
const fontFile = (pkg: string, file: string) =>
  `data:font/woff2;base64,${readFileSync(resolve(dirname(require.resolve(`${pkg}/package.json`)), 'files', file)).toString('base64')}`;
const SERIF = fontFile(
  '@fontsource-variable/noto-serif',
  'noto-serif-vietnamese-wght-normal.woff2',
);
const SERIF_LATIN = fontFile(
  '@fontsource-variable/noto-serif',
  'noto-serif-latin-wght-normal.woff2',
);
const SANS = fontFile('@fontsource/be-vietnam-pro', 'be-vietnam-pro-vietnamese-600-normal.woff2');
const SANS_LATIN = fontFile('@fontsource/be-vietnam-pro', 'be-vietnam-pro-latin-600-normal.woff2');

const ICONS: Record<string, string> = {
  seal: `<circle cx="60" cy="60" r="56" fill="#8b1e1e" stroke="#b8860b" stroke-width="5"/>
    <circle cx="60" cy="60" r="45" fill="none" stroke="#e9d9a6" stroke-width="2" stroke-dasharray="5 6"/>
    <text x="60" y="76" text-anchor="middle" font-family="OgSerif" font-weight="700" font-size="44" fill="#fbf7ef">NĐ</text>`,
  tree: `<circle cx="60" cy="22" r="14" fill="#8b1e1e"/><circle cx="26" cy="66" r="12" fill="#5b3a29"/>
    <circle cx="94" cy="66" r="12" fill="#5b3a29"/><circle cx="12" cy="104" r="9" fill="#b8860b"/>
    <circle cx="40" cy="104" r="9" fill="#b8860b"/><circle cx="94" cy="104" r="9" fill="#b8860b"/>
    <path d="M60 36v12M26 48h68M26 48v6M94 48v6M26 78v12M12 90h28M12 90v5M40 90v5M94 78v17" stroke="#5b3a29" stroke-width="4" fill="none"/>`,
  scroll: `<rect x="18" y="14" width="84" height="92" rx="6" fill="#f3ead8" stroke="#5b3a29" stroke-width="4"/>
    <rect x="10" y="8" width="100" height="12" rx="6" fill="#8b1e1e"/><rect x="10" y="100" width="100" height="12" rx="6" fill="#8b1e1e"/>
    <path d="M36 38h48M36 56h48M36 74h32" stroke="#5b3a29" stroke-width="5" stroke-linecap="round"/>`,
  photo: `<rect x="8" y="20" width="104" height="80" rx="8" fill="#f3ead8" stroke="#5b3a29" stroke-width="4"/>
    <circle cx="38" cy="46" r="10" fill="#b8860b"/><path d="M14 92l30-30 20 18 16-14 28 26z" fill="#8b1e1e"/>`,
  calendar: `<rect x="10" y="18" width="100" height="92" rx="8" fill="#f3ead8" stroke="#5b3a29" stroke-width="4"/>
    <rect x="10" y="18" width="100" height="24" rx="8" fill="#8b1e1e"/><path d="M34 10v18M86 10v18" stroke="#5b3a29" stroke-width="6" stroke-linecap="round"/>
    <circle cx="60" cy="76" r="18" fill="none" stroke="#b8860b" stroke-width="5"/>`,
};

const band = (y: number) =>
  `<svg width="1200" height="28" style="position:absolute;left:0;top:${y}px"><defs><pattern id="p${y}" width="40" height="28" patternUnits="userSpaceOnUse">
  <path d="M0 14h8l6-8 6 8 6-8 6 8h8" stroke="#b8860b" stroke-width="2.5" fill="none"/></pattern></defs>
  <rect width="1200" height="28" fill="url(#p${y})"/></svg>`;

const html = (kind: OgKind) => {
  const p = PAGES[kind];
  const showClan = kind !== 'trang-chu';
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>
@font-face{font-family:OgSerif;font-weight:100 900;src:url(${SERIF}) format('woff2');unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB}
@font-face{font-family:OgSerif;font-weight:100 900;src:url(${SERIF_LATIN}) format('woff2')}
@font-face{font-family:OgSans;font-weight:600;src:url(${SANS}) format('woff2');unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB}
@font-face{font-family:OgSans;font-weight:600;src:url(${SANS_LATIN}) format('woff2')}
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{position:relative;background:#fbf7ef;color:#2a1d16;font-family:OgSans,sans-serif}
.frame{position:absolute;inset:44px 36px;border:4px solid #8b1e1e;outline:2px solid #b8860b;outline-offset:6px;border-radius:10px;
display:flex;align-items:center;gap:56px;padding:0 72px}
h1{text-wrap:balance;font-family:OgSerif;font-weight:700;color:#8b1e1e;font-size:${p.title.length > 20 ? 68 : p.title.length > 14 ? 80 : 92}px;line-height:1.1;margin:0}
.clan{font-family:OgSerif;font-weight:600;color:#5b3a29;font-size:34px;margin:0 0 14px}
.line{font-size:34px;color:#5b3a29;margin:22px 0 0;line-height:1.35}
</style></head><body>${band(4)}${band(598)}
<div class="frame"><svg width="220" height="220" viewBox="0 0 120 120" style="flex:none">${ICONS[p.icon]}</svg>
<div>${showClan ? `<p class="clan">${CLAN}</p>` : ''}<h1>${p.title}</h1><p class="line">${p.line}</p></div></div></body></html>`;
};

const outDir = resolve(import.meta.dirname, '../public/og');
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const kind of Object.keys(OG_IMAGES) as OgKind[]) {
    await page.setContent(html(kind), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const file = resolve(outDir, `${kind}.png`);
    await page.screenshot({ path: file, type: 'png' });
    console.log(`Đã tạo ${OG_IMAGES[kind]}`);
  }
} finally {
  await browser.close();
}
