// Nội dung bài viết soạn bằng trình soạn thảo kiểu Word (sau M7 — trang quản trị gọn lại).
// Bài lưu dạng HTML; MỌI lần lưu đều lọc lại ở server bằng danh sách cho phép (allowlist) dưới đây,
// nên trang công khai chèn thẳng HTML đã lưu (`set:html`) mà không sợ mã độc:
//  - Chỉ các thẻ trong ALLOW; thẻ lạ bị bỏ (giữ chữ bên trong), <script>/<style>… bỏ cả nội dung.
//  - Thuộc tính kiểm từng cái: link chỉ http(s)/mailto/tel/đường dẫn trong site; ảnh chỉ /media/…
//    hoặc https; video chỉ file đã tải lên (/media/posts/tep/…); iframe chỉ YouTube / Facebook.
//  - `style` chỉ giữ vài thuộc tính định dạng chữ (phông trong danh sách, cỡ chữ, màu, căn lề,
//    in hoa, gạch chân); mọi thứ khác (url(), expression, position…) bị bỏ.
//  - `class` chỉ nhận các lớp do trình soạn thảo tạo (KHOI_CLASSES).
// Module thuần (không DOM) — chạy được trong Worker, trình duyệt và Vitest.
import { FilterXSS } from 'xss';

import { isSafeUrl } from './markdown';
import { isValidMediaKey } from './media';

// ------------------------------------------------------------------ phông, cỡ chữ

/** Phông cho phép. `css` là giá trị font-family chuẩn; Tinos/Arimo (tự host) thay cho Times New
 *  Roman/Arial trên máy không có sẵn (Android) — cùng số đo chữ nên bố cục không đổi. */
export const FONT_FAMILIES = [
  { label: 'Times New Roman', css: '"Times New Roman", Tinos, serif' },
  { label: 'Arial', css: 'Arial, Arimo, sans-serif' },
  { label: 'Noto Serif', css: '"Noto Serif Variable", "Noto Serif", serif' },
  { label: 'Be Vietnam Pro', css: '"Be Vietnam Pro", sans-serif' },
] as const;

/** Phông mặc định của bài soạn bằng trình soạn thảo mới (chủ dự án chốt: Times New Roman). */
export const DEFAULT_FONT = FONT_FAMILIES[0];

/** Cỡ chữ (pt, như Word). Thân bài mặc định 13pt ≈ 17px — cỡ tối thiểu SPEC mục 9 trên điện thoại. */
export const FONT_SIZES_PT = [10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36] as const;
export const DEFAULT_FONT_SIZE_PT = 13;

/** Lớp CSS do trình soạn thảo tạo (khung file, video, nhúng, căn ảnh). */
export const KHOI_CLASSES = [
  'tep',
  'tep-dau',
  'tep-ten',
  'tep-loai',
  'tep-tai',
  'tep-xem',
  'tep-trang',
  'tep-sheet',
  'tep-bang',
  'tep-ghi-chu',
  'video',
  'nhung',
  'nhung-khung',
  'anh-giua',
  'anh-trai',
  'anh-phai',
] as const;
const CLASS_SET = new Set<string>(KHOI_CLASSES);

/** Loại file đính kèm (khung xem). */
export const FILE_KINDS = ['xlsx', 'docx', 'pdf'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

// ------------------------------------------------------------------ URL

/** Key R2 của file tải lên qua trình soạn thảo: posts/tep/<uuid>.<đuôi> */
export const POST_FILE_KEY =
  /^posts\/tep\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|pdf|docx|xlsx)$/;

const YOUTUBE_EMBED =
  /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{6,20}(\?start=\d{1,6})?$/;
const FACEBOOK_EMBED =
  /^https:\/\/www\.facebook\.com\/plugins\/video\.php\?href=https%3A%2F%2F(www|m|web)\.facebook\.com%2F[A-Za-z0-9._%-]+&show_text=false$/;

/** Link YouTube / Facebook (người soạn dán) → địa chỉ khung nhúng; null nếu không nhận ra. */
export function embedUrl(raw: string): { src: string; kind: 'youtube' | 'facebook' } | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else {
      const m = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(url.pathname);
      id = m?.[1] ?? null;
    }
  }
  if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) {
    const t = url.searchParams.get('t') ?? url.searchParams.get('start');
    const sec = t ? /^(\d{1,6})s?$/.exec(t)?.[1] : undefined;
    return {
      kind: 'youtube',
      src: `https://www.youtube-nocookie.com/embed/${id}${sec ? `?start=${sec}` : ''}`,
    };
  }
  if (host === 'facebook.com' || host === 'fb.watch' || host === 'web.facebook.com') {
    if (host === 'fb.watch') return null; // link rút gọn: không biết bài gốc, nhờ dán link đầy đủ
    const clean = `https://www.facebook.com${url.pathname}${
      url.pathname.startsWith('/watch') && url.searchParams.get('v')
        ? `?v=${url.searchParams.get('v')}`
        : ''
    }`;
    if (!/^\/[A-Za-z0-9._/-]+$/.test(url.pathname) && !url.pathname.startsWith('/watch'))
      return null;
    const src = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
      clean,
    ).replace(
      /[!'()*]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    )}&show_text=false`;
    return FACEBOOK_EMBED.test(src) ? { kind: 'facebook', src } : null;
  }
  return null;
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
/** Giải mã thực thể HTML trong giá trị thuộc tính (để kiểm tra "&#106;avascript:" đúng). */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code =
        e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}

/** "/media/posts/a.webp?w=1&h=2" → "posts/a.webp" (null nếu không phải media trong site). */
export function mediaKeyOf(src: string): string | null {
  if (!src.startsWith('/media/')) return null;
  const path = src.slice('/media/'.length).split(/[?#]/)[0]!;
  try {
    const key = path.split('/').map(decodeURIComponent).join('/');
    return isValidMediaKey(key) ? key : null;
  } catch {
    return null;
  }
}

const isSiteMedia = (url: string) => mediaKeyOf(url) !== null;
const isHttps = (url: string) => /^https:\/\/[^\s"'<>]+$/i.test(url);

// ------------------------------------------------------------------ style

const COLOR =
  /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\))$/i;

/** Giữ lại các khai báo style được phép, chuẩn hoá giá trị; '' nếu không còn gì. */
export function cleanStyle(raw: string): string {
  const out: string[] = [];
  for (const decl of decodeEntities(raw).split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim().toLowerCase();
    const value = decl
      .slice(i + 1)
      .trim()
      .replace(/\s*!important$/i, '');
    if (!value || /[<>\\]|url\(|expression|@import|javascript/i.test(value)) continue;
    switch (prop) {
      case 'text-align':
        if (/^(left|right|center|justify)$/i.test(value))
          out.push(`text-align: ${value.toLowerCase()}`);
        break;
      case 'font-family': {
        const first = value
          .split(',')[0]!
          .trim()
          .replace(/^["']|["']$/g, '')
          .toLowerCase();
        const f = FONT_FAMILIES.find(
          (x) => x.label.toLowerCase() === first || x.css.toLowerCase().startsWith(`"${first}"`),
        );
        if (f) out.push(`font-family: ${f.css}`);
        break;
      }
      case 'font-size': {
        const m = /^(\d{1,2}(?:\.\d{1,2})?)(pt|px)$/i.exec(value);
        if (m) {
          const n = Number(m[1]);
          const unit = m[2]!.toLowerCase();
          const ok = unit === 'pt' ? n >= 8 && n <= 48 : n >= 10 && n <= 64;
          if (ok) out.push(`font-size: ${n}${unit}`);
        }
        break;
      }
      case 'color':
        if (COLOR.test(value)) out.push(`color: ${value.toLowerCase()}`);
        break;
      case 'text-transform':
        if (/^(uppercase|none)$/i.test(value)) out.push(`text-transform: ${value.toLowerCase()}`);
        break;
      case 'text-decoration':
      case 'text-decoration-line':
        if (/^(underline|line-through|underline line-through|line-through underline)$/i.test(value))
          out.push(`text-decoration: ${value.toLowerCase()}`);
        break;
      case 'font-weight':
        if (/^(bold|700|normal|400)$/i.test(value)) out.push(`font-weight: ${value.toLowerCase()}`);
        break;
      case 'font-style':
        if (/^(italic|normal)$/i.test(value)) out.push(`font-style: ${value.toLowerCase()}`);
        break;
      case 'width':
        // Chỉ ảnh thu nhỏ theo phần trăm khung bài (trình soạn thảo đặt 25/50/75/100%)
        if (/^(25|33|50|66|75|100)%$/.test(value)) out.push(`width: ${value}`);
        break;
    }
  }
  return out.join('; ');
}

// ------------------------------------------------------------------ allowlist

const TEXT = ['style'];
const ALLOW: Record<string, string[]> = {
  p: ['style', 'class'],
  h2: TEXT,
  h3: TEXT,
  h4: TEXT,
  span: ['style', 'class'],
  strong: [],
  b: [],
  em: [],
  i: [],
  u: [],
  s: [],
  sub: [],
  sup: [],
  mark: [],
  code: [],
  pre: [],
  br: [],
  hr: [],
  blockquote: TEXT,
  ul: TEXT,
  ol: ['start', 'style'],
  li: TEXT,
  a: ['href', 'target', 'rel', 'download', 'class'],
  img: ['src', 'alt', 'width', 'height', 'loading', 'decoding', 'class', 'style'],
  table: ['class', 'style'],
  colgroup: [],
  col: ['span'],
  thead: [],
  tbody: [],
  tfoot: [],
  tr: [],
  th: ['colspan', 'rowspan', 'style', 'scope'],
  td: ['colspan', 'rowspan', 'style'],
  caption: [],
  figure: ['class', 'data-tep', 'data-key', 'data-ten', 'data-co'],
  figcaption: ['class'],
  div: ['class', 'style', 'role', 'aria-label', 'tabindex'],
  details: ['class', 'open'],
  summary: ['class'],
  video: ['src', 'controls', 'preload', 'playsinline', 'width', 'height', 'class'],
  iframe: [
    'src',
    'title',
    'allow',
    'allowfullscreen',
    'loading',
    'width',
    'height',
    'referrerpolicy',
  ],
};

const STRIP_BODY = [
  'script',
  'style',
  'noscript',
  'template',
  'object',
  'embed',
  'svg',
  'math',
  'textarea',
  'select',
  'button',
  'form',
];

/** Giá trị đã giải mã thực thể → thoát lại đủ & < > " để ghép vào thuộc tính. */
const escapeAttr = (v: string) =>
  v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const attr = (name: string, value: string) => `${name}="${escapeAttr(value)}"`;

function onTagAttr(tag: string, name: string, rawValue: string): string {
  const value = decodeEntities(rawValue).trim();
  // Thuộc tính boolean
  if (['controls', 'playsinline', 'allowfullscreen', 'open', 'download'].includes(name)) {
    return name;
  }
  switch (name) {
    case 'style': {
      const s = cleanStyle(value);
      return s ? attr('style', s) : '';
    }
    case 'class': {
      const list = value.split(/\s+/).filter((c) => CLASS_SET.has(c));
      return list.length ? attr('class', list.join(' ')) : '';
    }
    case 'href':
      return isSafeUrl(value) ? attr('href', value) : '';
    case 'target':
      return value === '_blank' ? attr('target', '_blank') : '';
    case 'rel':
      return attr('rel', 'noopener nofollow');
    case 'src':
      if (tag === 'img') return isSiteMedia(value) || isHttps(value) ? attr('src', value) : '';
      if (tag === 'video') {
        const key = mediaKeyOf(value);
        return key && POST_FILE_KEY.test(key) && key.endsWith('.mp4') ? attr('src', value) : '';
      }
      if (tag === 'iframe')
        return YOUTUBE_EMBED.test(value) || FACEBOOK_EMBED.test(value) ? attr('src', value) : '';
      return '';
    case 'width':
    case 'height':
      return /^\d{1,5}$/.test(value) ? attr(name, value) : '';
    case 'colspan':
    case 'rowspan':
    case 'start':
    case 'span':
      return /^\d{1,4}$/.test(value) ? attr(name, value) : '';
    case 'alt':
    case 'title':
    case 'aria-label':
      return attr(name, value.slice(0, 300));
    case 'loading':
      return value === 'lazy' ? attr('loading', 'lazy') : '';
    case 'decoding':
      return value === 'async' ? attr('decoding', 'async') : '';
    case 'preload':
      return attr('preload', 'metadata');
    case 'scope':
      return /^(col|row)$/.test(value) ? attr('scope', value) : '';
    case 'role':
      return value === 'region' ? attr('role', 'region') : '';
    case 'tabindex':
      return value === '0' ? attr('tabindex', '0') : '';
    case 'allow':
      return attr('allow', 'encrypted-media; picture-in-picture; fullscreen');
    case 'referrerpolicy':
      return attr('referrerpolicy', 'strict-origin-when-cross-origin');
    case 'data-tep':
      return (FILE_KINDS as readonly string[]).includes(value) ? attr(name, value) : '';
    case 'data-key':
      return POST_FILE_KEY.test(value) ? attr(name, value) : '';
    case 'data-ten':
      return attr(name, value.slice(0, 200));
    case 'data-co':
      return /^\d{1,10}$/.test(value) ? attr(name, value) : '';
    default:
      return '';
  }
}

const filter = new FilterXSS({
  whiteList: ALLOW,
  stripIgnoreTag: true,
  stripIgnoreTagBody: STRIP_BODY,
  allowCommentTag: false,
  css: false,
  onTagAttr: (tag, name, value, isWhite) => (isWhite ? onTagAttr(tag, name, value) : ''),
  // Thuộc tính không có trong danh sách: bỏ (on*, srcdoc, formaction…)
  onIgnoreTagAttr: () => '',
});

/** Giới hạn dung lượng bài (có bảng Excel / văn bản Word chuyển sẵn bên trong). */
export const MAX_RICH_HTML = 1_500_000;

/** Lọc HTML do trình soạn thảo gửi lên. Thêm sandbox cho iframe nhúng, rel cho link ra ngoài. */
export function sanitizeRichHtml(input: string): string {
  let html = filter.process(input ?? '');
  // iframe / video không còn địa chỉ hợp lệ (bị lọc) → bỏ hẳn khung trống
  html = html
    .replace(/<iframe\b(?![^>]*\ssrc=)[^>]*>(?:\s*<\/iframe>)?/g, '')
    .replace(/<video\b(?![^>]*\ssrc=)[^>]*>(?:\s*<\/video>)?/g, '');
  // iframe: luôn có sandbox + tải lười (thuộc tính sandbox không nhận từ người soạn)
  html = html.replace(
    /<iframe\b([^>]*)>/g,
    (_m, attrs: string) =>
      `<iframe${attrs.replace(/\s(sandbox|loading)="[^"]*"/g, '')} loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation">`,
  );
  // Link ra ngoài site: mở tab mới, không chuyển referrer/opener
  html = html.replace(/<a\b([^>]*)>/g, (m, attrs: string) => {
    const href = /\shref="([^"]*)"/.exec(attrs)?.[1] ?? '';
    if (!/^(?:https?:)?\/\//i.test(decodeEntities(href))) return m;
    const clean = attrs.replace(/\s(target|rel)="[^"]*"/g, '');
    return `<a${clean} target="_blank" rel="noopener nofollow">`;
  });
  // Ảnh: tải lười
  html = html.replace(/<img\b([^>]*?)\s*\/?>/g, (_m, attrs: string) => {
    let a = attrs;
    if (!/\sloading=/.test(a)) a += ' loading="lazy"';
    if (!/\sdecoding=/.test(a)) a += ' decoding="async"';
    return `<img${a} />`;
  });
  return html.trim();
}

// ------------------------------------------------------------------ trích xuất

/** Bỏ phần xem trước của các khung file (ảnh trang PDF, bảng Excel… không phải nội dung chính). */
const withoutFilePreviews = (html: string) =>
  html.replace(/<figure\b[^>]*\bdata-tep="[^"]*"[^>]*>[\s\S]*?<\/figure>/g, ' ');

/** Địa chỉ ảnh (theo thứ tự) trong nội dung chính, KHÔNG tính ảnh trang PDF trong khung file. */
export function htmlImageSources(html: string | null | undefined): string[] {
  if (!html) return [];
  return [...withoutFilePreviews(html).matchAll(/<img\b[^>]*?\ssrc="([^"]*)"/g)].map((m) =>
    decodeEntities(m[1]!),
  );
}

/** Mọi key R2 trong site mà bài dùng (ảnh, ảnh trang PDF, video, file đính kèm). */
export function htmlMediaKeys(html: string | null | undefined): string[] {
  if (!html) return [];
  const keys = new Set<string>();
  for (const m of html.matchAll(/\s(?:src|href)="(\/media\/[^"]*)"/g)) {
    const key = mediaKeyOf(decodeEntities(m[1]!));
    if (key) keys.add(key);
  }
  for (const m of html.matchAll(/\sdata-key="([^"]*)"/g)) {
    if (POST_FILE_KEY.test(m[1]!)) keys.add(m[1]!);
  }
  return [...keys];
}

/** Văn bản thuần (bỏ thẻ, bỏ phần xem trước của khung file) để làm tóm tắt / mô tả meta. */
export function htmlToPlainText(html: string | null | undefined, maxLength = 200): string {
  if (!html) return '';
  const text = decodeEntities(
    withoutFilePreviews(html)
      .replace(/<(br|\/p|\/h\d|\/li|\/div|\/blockquote)\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

/** Bài trống (chỉ có thẻ rỗng)? */
export const isBlankHtml = (html: string) =>
  htmlToPlainText(html, 10) === '' && !/<(img|video|iframe|figure|table)\b/.test(html);

/** Có dùng phông Tinos/Arimo (Times New Roman/Arial) không — để nạp CSS phông tự host khi cần. */
export const DEFAULT_RICH_STYLE = `font-family: ${DEFAULT_FONT.css}; font-size: ${DEFAULT_FONT_SIZE_PT}pt`;

/** Định dạng dung lượng file: 1234567 → "1,2 MB". */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB`;
}
