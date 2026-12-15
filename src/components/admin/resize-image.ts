// Nén + thu nhỏ ảnh NGAY TRÊN TRÌNH DUYỆT trước khi tải lên (SPEC mục 6): cạnh dài ≤ 2000px,
// WebP (dự phòng JPEG nếu trình duyệt không mã hoá được WebP) chất lượng 0,82; thumbnail 480px.
// Kiểm tra định dạng và giới hạn 10 MB của ảnh GỐC trước khi nén.
import {
  ALLOWED_IMAGE_TYPES,
  IMAGE_MAX_EDGE,
  IMAGE_QUALITY,
  MAX_IMAGE_BYTES,
  THUMB_MAX_EDGE,
} from '~/lib/image-upload';

export function checkOriginal(file: File): string | null {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return `"${file.name}": chỉ nhận ảnh JPEG, PNG hoặc WebP.`;
  }
  if (file.size > MAX_IMAGE_BYTES) return `"${file.name}": ảnh quá lớn (tối đa 10 MB mỗi ảnh).`;
  return null;
}

let webpOk: boolean | null = null;
function canEncodeWebp(): boolean {
  if (webpOk === null) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    webpOk = c.toDataURL('image/webp').startsWith('data:image/webp');
  }
  return webpOk;
}

async function encode(
  bitmap: ImageBitmap,
  maxEdge: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bitmap, 0, 0, width, height);
  const type = canEncodeWebp() ? 'image/webp' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type, IMAGE_QUALITY),
  );
  if (!blob) throw new Error('Không nén được ảnh.');
  return { blob, width, height };
}

export interface Resized {
  main: Blob;
  thumb: Blob;
  /** Bản cỡ vừa (chỉ khi gọi với `mediumEdge`), vd. banner cho điện thoại */
  medium: Blob | null;
  width: number;
  height: number;
  ext: string;
}

export async function resizeImage(
  file: File,
  maxEdge = IMAGE_MAX_EDGE,
  mediumEdge?: number,
): Promise<Resized> {
  // imageOrientation: xoay đúng theo EXIF của ảnh chụp điện thoại
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const main = await encode(bitmap, maxEdge);
    const thumb = await encode(bitmap, THUMB_MAX_EDGE);
    const medium = mediumEdge ? await encode(bitmap, mediumEdge) : null;
    return {
      main: main.blob,
      thumb: thumb.blob,
      medium: medium?.blob ?? null,
      width: main.width,
      height: main.height,
      ext: main.blob.type === 'image/webp' ? 'webp' : 'jpg',
    };
  } finally {
    bitmap.close();
  }
}

export interface ApiResult {
  ok: boolean;
  message?: string;
  redirect?: string;
  [key: string]: unknown;
}

/** POST form tới API quản trị, luôn nhận JSON. */
export async function postForm(url: string, data: FormData): Promise<ApiResult> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      body: data,
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
    });
    const body = (await res.json().catch(() => null)) as ApiResult | null;
    if (body) return body;
    return {
      ok: false,
      message: res.status === 401 ? 'Phiên đăng nhập đã hết.' : `Lỗi ${res.status}.`,
    };
  } catch {
    return { ok: false, message: 'Mất kết nối mạng, xin thử lại.' };
  }
}
