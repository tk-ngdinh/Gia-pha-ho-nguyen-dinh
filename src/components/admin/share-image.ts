// Vẽ ảnh chia sẻ trang chủ (og:image, 1200×630 JPEG) NGAY TRÊN TRÌNH DUYỆT của admin từ ảnh
// banner: cắt giữa, phủ lớp tối phía dưới, ghi tên dòng họ + khẩu hiệu (site_settings). Dùng
// phông đã tự host của site (Noto Serif, Be Vietnam Pro — đủ dấu tiếng Việt); Worker không vẽ ảnh.
import { OG_HEIGHT, OG_WIDTH } from '~/lib/seo';
import { SHARE_IMAGE_FIELD } from '~/lib/share-image';

export { SHARE_IMAGE_FIELD };

export interface ShareText {
  /** Tên hiển thị, vd. "Dòng họ Nguyễn Đình" (clanTitle) */
  title: string;
  motto: string;
}

const SERIF = '"Noto Serif Variable", "Noto Serif", Georgia, serif';
const SANS = '"Be Vietnam Pro", system-ui, sans-serif';
const PAD = 72;

/** Cỡ chữ lớn nhất (≤ max) để dòng chữ vừa bề ngang. */
function fitFont(
  g: CanvasRenderingContext2D,
  text: string,
  weight: string,
  family: string,
  max: number,
  min: number,
) {
  for (let size = max; size > min; size -= 2) {
    g.font = `${weight} ${size}px ${family}`;
    if (g.measureText(text).width <= OG_WIDTH - PAD * 2) return size;
  }
  g.font = `${weight} ${min}px ${family}`;
  return min;
}

export async function renderShareImage(source: ImageBitmap, text: ShareText): Promise<Blob> {
  const title = text.title.normalize('NFC').toLocaleUpperCase('vi');
  const motto = text.motto.normalize('NFC');
  // Nạp đúng phần phông (unicode-range) chứa các chữ cần vẽ trước khi vẽ lên canvas
  await Promise.all([
    document.fonts.load(`700 64px ${SERIF}`, title),
    document.fonts.load(`600 32px ${SANS}`, motto || 'a'),
  ]).catch(() => undefined);

  const canvas = document.createElement('canvas');
  canvas.width = OG_WIDTH;
  canvas.height = OG_HEIGHT;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  g.fillStyle = '#1b1310';
  g.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);

  // Cắt giữa (object-fit: cover)
  const scale = Math.max(OG_WIDTH / source.width, OG_HEIGHT / source.height);
  const w = source.width * scale;
  const h = source.height * scale;
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, (OG_WIDTH - w) / 2, (OG_HEIGHT - h) / 2, w, h);

  // Lớp tối phía dưới để chữ ngà đủ tương phản trên mọi ảnh
  const shade = g.createLinearGradient(0, OG_HEIGHT * 0.3, 0, OG_HEIGHT);
  shade.addColorStop(0, 'rgba(27,19,16,0)');
  shade.addColorStop(0.55, 'rgba(27,19,16,0.72)');
  shade.addColorStop(1, 'rgba(27,19,16,0.92)');
  g.fillStyle = shade;
  g.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);

  // Khung vàng mảnh như hero trang chủ
  g.strokeStyle = 'rgba(217,184,114,0.7)';
  g.lineWidth = 2;
  g.strokeRect(24, 24, OG_WIDTH - 48, OG_HEIGHT - 48);

  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  const mottoY = OG_HEIGHT - 84;
  const titleY = motto ? mottoY - 62 : mottoY;
  const titleSize = fitFont(g, title, '700', SERIF, 72, 40);
  // Gạch vàng phía trên tên
  g.fillStyle = '#d9b872';
  g.fillRect(PAD, titleY - titleSize - 18, 96, 4);
  g.fillStyle = '#fbf8f0';
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = 8;
  g.fillText(title, PAD, titleY);
  if (motto) {
    fitFont(g, motto, '600', SANS, 34, 22);
    g.fillStyle = '#efe0bc';
    g.fillText(motto, PAD, mottoY);
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.86),
  );
  if (!blob) throw new Error('Không tạo được ảnh chia sẻ.');
  return blob;
}

/** Vẽ ảnh chia sẻ từ một file ảnh (lúc tải banner) hoặc URL (banner hiện tại, cùng origin). */
export async function shareImageFrom(input: Blob, text: ShareText): Promise<Blob> {
  const bitmap = await createImageBitmap(input, { imageOrientation: 'from-image' });
  try {
    return await renderShareImage(bitmap, text);
  } finally {
    bitmap.close();
  }
}
