import { describe, expect, it } from 'vitest';

import { DEFAULT_TREE_STATE, parseTreeUrl, serializeTreeUrl } from './url-state';

describe('trạng thái URL phả đồ', () => {
  it('mặc định: chế độ cây, link gọn', () => {
    expect(parseTreeUrl('')).toEqual(DEFAULT_TREE_STATE);
    expect(serializeTreeUrl(DEFAULT_TREE_STATE)).toBe('');
  });

  it('khứ hồi view / focus / root', () => {
    const s = { view: 'dir' as const, focus: '0b9f-12ab', root: 'abc' };
    expect(parseTreeUrl(serializeTreeUrl(s))).toEqual(s);
  });

  it('bỏ qua giá trị lạ', () => {
    expect(parseTreeUrl('?view=x&focus=<script>&root=a%20b')).toEqual(DEFAULT_TREE_STATE);
  });

  it('link cũ có depth / daughters / spouses / dir vẫn đọc được, các tham số đó bị bỏ', () => {
    const s = parseTreeUrl('?view=list&focus=abc&depth=all&daughters=0&spouses=0&dir=h');
    expect(s).toEqual({ view: 'list', focus: 'abc', root: null });
    expect(serializeTreeUrl(s)).toBe('?view=list&focus=abc');
  });
});
