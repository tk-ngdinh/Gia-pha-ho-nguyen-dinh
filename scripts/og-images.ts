// pnpm og:images — tạo ảnh Open Graph TĨNH theo loại trang (public/og/*.png, 1200×630) và biểu
// tượng trang (public/favicon-32.png, public/apple-touch-icon.png từ public/favicon.svg) bằng
// trình duyệt của Playwright (Edge). Chỉ chạy lại khi đổi thiết kế; ảnh được commit vào repo.
// KHÔNG ghi tên dòng họ vào ảnh (tên lấy từ site_settings, có thể đổi trong trang quản trị);
// trang chủ có banner thì dùng ảnh chia sẻ vẽ từ banner (src/components/admin/share-image.ts).
// Không dùng ảnh thật của dòng họ: chỉ chữ + ấn triện chữ Hán (phông subset của site).
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

import { chromium } from '@playwright/test';

import { OG_HEIGHT, OG_IMAGES, OG_WIDTH, type OgKind } from '../src/lib/seo';

const PAGES: Record<OgKind, { title: string; line: string; seal: string }> = {
  'trang-chu': {
    title: 'Gia phả dòng họ',
    line: 'Uống nước nhớ nguồn · Phả đồ · Lịch giỗ · Tin tức',
    seal: '家譜',
  },
  'pha-do': {
    title: 'Phả đồ',
    line: 'Cây gia phả các đời, tra cứu theo đời và chi phái',
    seal: '世系',
  },
  'van-tho': {
    title: 'Văn thơ',
    line: 'Thơ, gia huấn, câu đối, văn tế truyền đời',
    seal: '詩文',
  },
  'thu-vien': {
    title: 'Thư viện ảnh',
    line: 'Giỗ Tổ, Thanh Minh, họp họ, khuyến học',
    seal: '影集',
  },
  'su-kien': {
    title: 'Lịch giỗ & Sự kiện',
    line: 'Ngày giỗ theo âm lịch và dương lịch',
    seal: '祭祀',
  },
  'tin-tuc': {
    title: 'Tin tức',
    line: 'Tin dòng họ, phả ký, văn thơ và công đức',
    seal: '族誌',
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
const ROOT = resolve(import.meta.dirname, '..');
const HAN = `data:font/woff2;base64,${readFileSync(resolve(ROOT, 'public/fonts/han-trang-tri-700.woff2')).toString('base64')}`;

// Dải hồi văn vàng như đầu trang (PatternBand)
const band = (y: number) =>
  `<svg width="${OG_WIDTH}" height="12" style="position:absolute;left:0;top:${y}px"><defs><pattern id="p${y}" width="28" height="12" patternUnits="userSpaceOnUse">
  <path d="M0 6h6V2h8v8h8V6h6" stroke="#b5893e" stroke-opacity=".75" stroke-width="1.6" fill="none"/></pattern></defs>
  <rect width="${OG_WIDTH}" height="12" fill="url(#p${y})"/></svg>`;

const html = (kind: OgKind) => {
  const p = PAGES[kind];
  const size = p.title.length > 16 ? 76 : 92;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>
@font-face{font-family:OgSerif;font-weight:100 900;src:url(${SERIF}) format('woff2');unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB}
@font-face{font-family:OgSerif;font-weight:100 900;src:url(${SERIF_LATIN}) format('woff2')}
@font-face{font-family:OgSans;font-weight:600;src:url(${SANS}) format('woff2');unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB}
@font-face{font-family:OgSans;font-weight:600;src:url(${SANS_LATIN}) format('woff2')}
@font-face{font-family:OgHan;font-weight:700;src:url(${HAN}) format('woff2')}
html,body{margin:0;width:${OG_WIDTH}px;height:${OG_HEIGHT}px;overflow:hidden}
body{position:relative;color:#1f1915;font-family:OgSans,sans-serif;
background:radial-gradient(ellipse at 20% 0%,#fbf8f0 0%,transparent 60%),linear-gradient(#f6f0e3,#efe6d3)}
.frame{position:absolute;inset:40px;background:#fbf8f0;border:1px solid rgba(181,137,62,.6);
box-shadow:inset 0 0 0 6px #fbf8f0,inset 0 0 0 7px rgba(181,137,62,.45),0 6px 20px rgba(31,25,21,.08);
display:flex;align-items:center;gap:60px;padding:0 84px}
.seal{flex:none;width:200px;height:200px;background:#96261d;border-radius:4px;display:grid;place-items:center;
box-shadow:inset 0 0 0 8px #96261d,inset 0 0 0 11px #d9b872}
.seal span{font-family:OgHan;font-weight:700;color:#fbf8f0;font-size:76px;line-height:1;writing-mode:vertical-rl;letter-spacing:6px}
h1{font-family:OgSerif;font-weight:700;color:#1f1915;font-size:${size}px;line-height:1.1;margin:0;text-wrap:balance}
.rule{width:96px;height:4px;background:#b5893e;margin:28px 0 24px}
.line{font-size:34px;color:#4c3f35;margin:0;line-height:1.35}
</style></head><body>${band(10)}${band(OG_HEIGHT - 22)}
<div class="frame"><div class="seal"><span>${p.seal}</span></div>
<div><h1>${p.title}</h1><div class="rule"></div><p class="line">${p.line}</p></div></div></body></html>`;
};

// Biểu tượng PNG từ favicon.svg: 32px (trình duyệt cũ, một số ứng dụng chat) và 180px cho iOS
// (apple-touch-icon: nền kín, iOS tự bo góc).
const FAVICON = readFileSync(resolve(ROOT, 'public/favicon.svg'), 'utf8');
const iconHtml = (px: number, bg: string, inset: number) =>
  `<!doctype html><html><head><style>html,body{margin:0;width:${px}px;height:${px}px;overflow:hidden;background:${bg}}
svg{position:absolute;left:${inset}px;top:${inset}px;width:${px - inset * 2}px;height:${px - inset * 2}px}</style></head>
<body>${FAVICON}</body></html>`;
const ICONS = [
  { file: 'favicon-32.png', px: 32, bg: 'transparent', inset: 0 },
  { file: 'apple-touch-icon.png', px: 180, bg: '#f6f0e3', inset: 18 },
];

const outDir = resolve(ROOT, 'public/og');
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage({ viewport: { width: OG_WIDTH, height: OG_HEIGHT } });
  for (const kind of Object.keys(OG_IMAGES) as OgKind[]) {
    await page.setContent(html(kind), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: resolve(outDir, `${kind}.png`), type: 'png' });
    console.log(`Đã tạo ${OG_IMAGES[kind]}`);
  }
  for (const icon of ICONS) {
    await page.setViewportSize({ width: icon.px, height: icon.px });
    await page.setContent(iconHtml(icon.px, icon.bg, icon.inset), { waitUntil: 'load' });
    await page.screenshot({
      path: resolve(ROOT, 'public', icon.file),
      type: 'png',
      omitBackground: icon.bg === 'transparent',
    });
    console.log(`Đã tạo /${icon.file}`);
  }
} finally {
  await browser.close();
}
