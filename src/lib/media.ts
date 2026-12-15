// Ảnh lưu trong R2 (binding MEDIA), phục vụ qua route /media/<key> của Worker.
// Quy ước: mỗi lần tải lên dùng key mới (có mã băm/ngẫu nhiên) → cache lâu dài được.

export const MEDIA_PREFIX = '/media/';
export const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

/** Gắn vào MỌI phản hồi của /media (kể cả 304, 404). */
export const MEDIA_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
} as const;

const KEY_PATTERN = /^[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$/i;

/** Key hợp lệ: chữ/số/`._-`, phân cách bằng `/`, không có `..`, không quá 300 ký tự. */
export function isValidMediaKey(key: string): boolean {
  return (
    key.length > 0 &&
    key.length <= 300 &&
    KEY_PATTERN.test(key) &&
    !key.includes('..') &&
    // Tiền tố private/ (bản sao lưu DB…) KHÔNG BAO GIỜ phục vụ công khai
    !/^private\//i.test(key)
  );
}

export function mediaUrl(key: string): string {
  return MEDIA_PREFIX + key.split('/').map(encodeURIComponent).join('/');
}
