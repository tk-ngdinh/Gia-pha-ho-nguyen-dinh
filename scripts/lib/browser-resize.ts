// Thu nhỏ ảnh bằng trình duyệt của Playwright (Edge/Chrome) — cùng cách nén với trang quản trị
// (canvas → WebP 0,82), không cần thư viện ảnh gốc C cho Node. Dùng trong script local.
import { chromium } from '@playwright/test';

import { IMAGE_QUALITY } from '../../src/lib/image-upload';

export async function resizeWithBrowser(
  bytes: Uint8Array,
  contentType: string,
  maxEdge: number,
): Promise<Buffer> {
  const channel = process.env.PW_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');
  const browser = await chromium.launch(channel === 'chromium' ? {} : { channel });
  try {
    const page = await browser.newPage();
    const out = await page.evaluate(
      async ({ b64, type, edge, quality }) => {
        const blob = await (await fetch(`data:${type};base64,${b64}`)).blob();
        const bitmap = await createImageBitmap(blob);
        const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
        const canvas = new OffscreenCanvas(
          Math.round(bitmap.width * scale),
          Math.round(bitmap.height * scale),
        );
        const g = canvas.getContext('2d')!;
        g.imageSmoothingQuality = 'high';
        g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const result = await canvas.convertToBlob({ type: 'image/webp', quality });
        const buf = new Uint8Array(await result.arrayBuffer());
        let bin = '';
        for (let i = 0; i < buf.length; i += 0x8000) {
          bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        }
        return btoa(bin);
      },
      {
        b64: Buffer.from(bytes).toString('base64'),
        type: contentType,
        edge: maxEdge,
        quality: IMAGE_QUALITY,
      },
    );
    return Buffer.from(out, 'base64');
  } finally {
    await browser.close();
  }
}
