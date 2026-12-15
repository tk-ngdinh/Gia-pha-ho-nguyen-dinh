import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { imageSize, sniffImageType } from './image-upload';
import { OG_HEIGHT, OG_IMAGES, OG_WIDTH } from './seo';
import { checkShareImage, SHARE_IMAGE_PREFIX, shareImageKey } from './share-image';

const PUBLIC = resolve(import.meta.dirname, '../../public');

/** JPEG tối thiểu: SOI + SOF0 khai báo kích thước (đủ cho bộ đọc kích thước) */
function jpegHeader(width: number, height: number): Uint8Array {
  const b = new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
    0xff,
    0xd9,
  ]);
  return b;
}

describe('ảnh chia sẻ từ banner', () => {
  it('chỉ nhận JPEG đúng 1200×630', () => {
    expect(checkShareImage(jpegHeader(1200, 630))).toBeNull();
    expect(checkShareImage(jpegHeader(1200, 600))).toMatch(/1200×630/);
    expect(checkShareImage(readFileSync(resolve(PUBLIC, 'og/trang-chu.png')))).toMatch(/JPEG/);
  });

  it('key theo mã băm nội dung: cùng ảnh cùng key, khác ảnh khác key', async () => {
    const a = await shareImageKey(jpegHeader(1200, 630));
    expect(a).toMatch(new RegExp(`^${SHARE_IMAGE_PREFIX}[0-9a-f]{16}\\.jpg$`));
    expect(await shareImageKey(jpegHeader(1200, 630))).toBe(a);
    expect(await shareImageKey(jpegHeader(1201, 630))).not.toBe(a);
  });
});

describe('ảnh tĩnh trong public/', () => {
  it('mọi ảnh OG tĩnh là PNG đúng 1200×630', () => {
    const files = readdirSync(resolve(PUBLIC, 'og'));
    expect(files.sort()).toEqual(
      Object.values(OG_IMAGES)
        .map((p) => p.replace('/og/', ''))
        .sort(),
    );
    for (const f of files) {
      const bytes = readFileSync(resolve(PUBLIC, 'og', f));
      expect(sniffImageType(bytes), f).toBe('image/png');
      expect(imageSize(bytes), f).toEqual({ width: OG_WIDTH, height: OG_HEIGHT });
    }
  });

  it('biểu tượng: favicon 32px, apple-touch-icon 180px', () => {
    expect(imageSize(readFileSync(resolve(PUBLIC, 'favicon-32.png')))).toEqual({
      width: 32,
      height: 32,
    });
    expect(imageSize(readFileSync(resolve(PUBLIC, 'apple-touch-icon.png')))).toEqual({
      width: 180,
      height: 180,
    });
  });
});
