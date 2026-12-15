// Ảnh chia sẻ trang chủ (og:image) sinh từ banner — phần thuần, dùng ở server và test.
// Trình duyệt của admin vẽ ảnh (src/components/admin/share-image.ts); server chỉ kiểm tra và lưu.
import { imageSize, sniffImageType } from './image-upload';
import { OG_HEIGHT, OG_WIDTH } from './seo';

export const SHARE_IMAGE_FIELD = 'anh_chia_se';
export const SHARE_IMAGE_PREFIX = 'site/og-';

/** Ảnh chia sẻ hợp lệ: JPEG đúng 1200×630. Trả về thông báo lỗi hoặc null. */
export function checkShareImage(bytes: Uint8Array): string | null {
  if (sniffImageType(bytes) !== 'image/jpeg') return 'Ảnh chia sẻ phải là JPEG.';
  const size = imageSize(bytes);
  if (!size || size.width !== OG_WIDTH || size.height !== OG_HEIGHT) {
    return `Ảnh chia sẻ phải đúng ${OG_WIDTH}×${OG_HEIGHT}px.`;
  }
  return null;
}

/** Key R2 theo mã băm nội dung (SHA-256, 16 ký tự hex): đổi ảnh là đổi URL, ứng dụng chat nhận ảnh mới. */
export async function shareImageKey(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>),
  );
  const hex = [...digest.subarray(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${SHARE_IMAGE_PREFIX}${hex}.jpg`;
}
