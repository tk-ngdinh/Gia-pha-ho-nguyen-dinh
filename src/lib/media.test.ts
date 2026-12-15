import { describe, expect, it } from 'vitest';

import { isValidMediaKey, mediaUrl } from './media';

describe('media', () => {
  it('chấp nhận key hợp lệ', () => {
    expect(isValidMediaKey('site/banner-ab12cd.webp')).toBe(true);
    // Bản sao lưu DB nằm dưới private/ — không bao giờ phục vụ qua /media
    expect(isValidMediaKey('private/sao-luu/2026-12-15T09-00-00Z-truoc-nhap-csv.json')).toBe(false);
    expect(isValidMediaKey('Private/sao-luu/x.json')).toBe(false);
    expect(isValidMediaKey('seed/albums/gio-to-2025/1-thumb.svg')).toBe(true);
  });
  it('từ chối key nguy hiểm', () => {
    for (const key of [
      '',
      '../secret',
      'a/../b',
      '/abs',
      'a//b',
      'a b.jpg',
      'a\\b',
      'x/',
      '.hidden',
    ]) {
      expect(isValidMediaKey(key), key).toBe(false);
    }
    expect(isValidMediaKey('a'.repeat(301))).toBe(false);
  });
  it('tạo URL', () => expect(mediaUrl('site/banner.webp')).toBe('/media/site/banner.webp'));
});
