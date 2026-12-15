// Tiện ích SEO/Open Graph thuần (test được).
import { mediaUrl } from './media';

/** Kích thước mọi ảnh OG do site tự tạo (ảnh tĩnh + ảnh chia sẻ sinh từ banner). */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** Ảnh OG tĩnh theo loại trang (public/og/*.png, 1200×630, tạo bằng `pnpm og:images`). */
export const OG_IMAGES = {
  'trang-chu': '/og/trang-chu.png',
  'pha-do': '/og/pha-do.png',
  /** Bài viết chuyên mục Văn thơ không có ảnh (src/pages/bai-viet/[slug].astro) */
  'van-tho': '/og/van-tho.png',
  'thu-vien': '/og/thu-vien.png',
  'su-kien': '/og/su-kien.png',
  'tin-tuc': '/og/tin-tuc.png',
} as const;

export type OgKind = keyof typeof OG_IMAGES;

export function ogKindFor(pathname: string): OgKind {
  const p = pathname.toLowerCase();
  const under = (prefix: string) => p === prefix || p.startsWith(`${prefix}/`);
  if (under('/pha-do') || under('/thanh-vien')) return 'pha-do';
  if (under('/thu-vien')) return 'thu-vien';
  if (under('/su-kien')) return 'su-kien';
  if (under('/tin-tuc') || under('/bai-viet')) return 'tin-tuc';
  return 'trang-chu';
}

export const ogImageFor = (pathname: string) => OG_IMAGES[ogKindFor(pathname)];

export interface OgImage {
  url: string;
  /** null khi là ảnh riêng của trang (bìa album, ảnh trong bài) — kích thước tuỳ ảnh */
  width: number | null;
  height: number | null;
}

/**
 * Ảnh xem trước khi chia sẻ: ảnh riêng của trang nếu có; trang chủ dùng ảnh chia sẻ sinh từ
 * banner (R2, qua /media — key có mã băm nội dung nên đổi banner là đổi URL); còn lại ảnh tĩnh.
 */
export function resolveOgImage(opts: {
  origin: string;
  pathname: string;
  image?: string | null;
  homeShareKey?: string | null;
}): OgImage {
  const { origin, pathname, image, homeShareKey } = opts;
  if (image) return { url: absoluteUrl(origin, image), width: null, height: null };
  const isHome = pathname === '/' || pathname === '';
  const path = isHome && homeShareKey ? mediaUrl(homeShareKey) : ogImageFor(pathname);
  return { url: absoluteUrl(origin, path), width: OG_WIDTH, height: OG_HEIGHT };
}

/** URL tuyệt đối; giữ nguyên nếu đã tuyệt đối. Mã hoá từng đoạn đường dẫn chưa mã hoá. */
export function absoluteUrl(origin: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(path.startsWith('/') ? path : `/${path}`, origin).toString();
}

/** Mô tả ngắn cho thẻ meta (~160 ký tự), cắt ở ranh giới từ, bỏ xuống dòng / markdown thô. */
export function truncateDescription(text: string, max = 160): string {
  const clean = text
    .replace(/[#*_`>[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}
