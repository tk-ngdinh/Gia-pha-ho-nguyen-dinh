// Nhãn tiếng Việt cho các giá trị liệt kê trong DB.
import type { AlbumOccasion, PostCategory } from '~/db/schema';

export const OCCASION_LABELS: Record<AlbumOccasion, string> = {
  'gio-to': 'Giỗ Tổ',
  'thanh-minh': 'Thanh Minh',
  'hop-ho': 'Họp họ',
  'khuyen-hoc': 'Khuyến học',
  khac: 'Khác',
};

export const CATEGORY_LABELS: Record<PostCategory, string> = {
  'tin-tuc': 'Tin tức',
  'pha-ky': 'Phả ký',
  'van-tho': 'Văn thơ',
  'cong-duc': 'Công đức',
};

/** Tab chuyên mục ở /tin-tuc (góp ý mục 4: Phả ký, Văn thơ gộp vào Tin tức). */
export const categoryHref = (c: PostCategory) =>
  c === 'tin-tuc' ? '/tin-tuc' : `/tin-tuc?muc=${c}`;

/** Ngày đăng bài: "15/01/2025" theo giờ Việt Nam. */
export function formatPostDate(ms: number | Date | null | undefined): string {
  if (ms === null || ms === undefined) return '';
  const d = new Date(typeof ms === 'number' ? ms : ms.getTime());
  const vn = new Date(d.getTime() + 7 * 3600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(vn.getUTCDate())}/${pad(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()}`;
}

/** Kích thước thumbnail giữ đúng tỉ lệ ảnh gốc (thiếu số đo thì coi là 3:2). */
export function thumbSize(width: number | null, height: number | null, target = 480) {
  if (!width || !height) return { width: target, height: Math.round((target * 2) / 3) };
  return { width: target, height: Math.max(1, Math.round((target * height) / width)) };
}
