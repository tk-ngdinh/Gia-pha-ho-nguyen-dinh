// Kiểm tra ảnh tải lên (SPEC mục 6): chỉ JPEG, PNG, WebP; MIME khai báo và magic bytes phải khớp;
// Content-Type lưu vào R2 lấy theo magic bytes. Không nhận SVG hay định dạng nào khác.

/** Giới hạn mỗi ảnh (trình duyệt kiểm tra trước khi nén, server kiểm tra lại) */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
/** Kích thước sau nén ở trình duyệt (SPEC: cạnh dài tối đa 2000px, thumbnail 480px) */
export const IMAGE_MAX_EDGE = 2000;
export const THUMB_MAX_EDGE = 480;
export const IMAGE_QUALITY = 0.82;
/** Ảnh chèn trong bài viết (góp ý mục 5): bản chính và bản vừa (ảnh bìa ở danh sách/trang chủ) */
export const POST_IMAGE_EDGE = 1600;
export const POST_IMAGE_SMALL_EDGE = 800;

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

const EXT: Record<ImageType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** Đoán định dạng từ các byte đầu; null nếu không phải JPEG/PNG/WebP. */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 8 && png.every((v, i) => b[i] === v)) return 'image/png';
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Đọc kích thước ảnh từ phần đầu tệp (JPEG SOFn, PNG IHDR, WebP VP8/VP8L/VP8X); null nếu không đọc được. */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const type = sniffImageType(bytes);
  const u16be = (i: number) => (bytes[i]! << 8) | bytes[i + 1]!;
  const u32be = (i: number) =>
    ((bytes[i]! << 24) >>> 0) + (bytes[i + 1]! << 16) + (bytes[i + 2]! << 8) + bytes[i + 3]!;
  const u16le = (i: number) => bytes[i]! | (bytes[i + 1]! << 8);
  const u24le = (i: number) => bytes[i]! | (bytes[i + 1]! << 8) | (bytes[i + 2]! << 16);
  const ok = (width: number, height: number) =>
    width > 0 && height > 0 ? { width, height } : null;
  if (type === 'image/png') return bytes.length >= 24 ? ok(u32be(16), u32be(20)) : null;
  if (type === 'image/webp') {
    if (bytes.length < 30) return null;
    const chunk = String.fromCharCode(...bytes.subarray(12, 16));
    if (chunk === 'VP8 ') return ok(u16le(26) & 0x3fff, u16le(28) & 0x3fff);
    if (chunk === 'VP8L') {
      const b = bytes;
      return ok(
        1 + (((b[22]! & 0x3f) << 8) | b[21]!),
        1 + (((b[24]! & 0x0f) << 10) | (b[23]! << 2) | ((b[22]! & 0xc0) >> 6)),
      );
    }
    if (chunk === 'VP8X') return ok(1 + u24le(24), 1 + u24le(27));
    return null;
  }
  if (type === 'image/jpeg') {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1]!;
      if (
        marker === 0xd8 ||
        (marker >= 0xd0 && marker <= 0xd7) ||
        marker === 0x01 ||
        marker === 0xff
      ) {
        i += marker === 0xff ? 1 : 2;
        continue;
      }
      const len = u16be(i + 2);
      // SOF0–SOF15 trừ DHT (C4), JPG (C8), DAC (CC)
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return ok(u16be(i + 7), u16be(i + 5));
      }
      i += 2 + len;
    }
  }
  return null;
}

/** Chuẩn hoá MIME khai báo (`image/jpg`, `image/pjpeg` → `image/jpeg`). */
function normalizeDeclared(type: string): string {
  const t = type.split(';')[0]!.trim().toLowerCase();
  return t === 'image/jpg' || t === 'image/pjpeg' ? 'image/jpeg' : t;
}

export type ImageCheck =
  { ok: true; contentType: ImageType; ext: string } | { ok: false; message: string };

export function checkImage(declaredType: string, bytes: Uint8Array): ImageCheck {
  if (bytes.length === 0) return { ok: false, message: 'Tệp ảnh rỗng.' };
  if (bytes.length > MAX_IMAGE_BYTES) {
    return { ok: false, message: 'Ảnh quá lớn (tối đa 10 MB mỗi ảnh).' };
  }
  const declared = normalizeDeclared(declaredType);
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(declared)) {
    return { ok: false, message: 'Chỉ nhận ảnh JPEG, PNG hoặc WebP.' };
  }
  const sniffed = sniffImageType(bytes);
  if (!sniffed) return { ok: false, message: 'Nội dung tệp không phải ảnh JPEG, PNG hoặc WebP.' };
  if (sniffed !== declared) {
    return { ok: false, message: 'Định dạng khai báo không khớp nội dung ảnh.' };
  }
  return { ok: true, contentType: sniffed, ext: EXT[sniffed] };
}

/** Đọc tệp ảnh từ FormData và kiểm tra; trả bytes + Content-Type theo magic bytes. */
export async function readImageField(
  form: FormData,
  name: string,
): Promise<
  | { ok: true; bytes: Uint8Array; contentType: ImageType; ext: string }
  | { ok: false; message: string }
> {
  const file = form.get(name);
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: 'Chưa chọn ảnh.' };
  if (file.size > MAX_IMAGE_BYTES)
    return { ok: false, message: 'Ảnh quá lớn (tối đa 10 MB mỗi ảnh).' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkImage(file.type, bytes);
  return check.ok ? { ...check, bytes } : check;
}
