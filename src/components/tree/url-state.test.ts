import { describe, expect, it } from 'vitest';

import { DEFAULT_TREE_STATE, parseTreeUrl, serializeTreeUrl } from './url-state';

describe('trạng thái URL phả đồ', () => {
  it('mặc định: cây, 3 đời, hiện con gái và vợ chồng, link gọn', () => {
    expect(parseTreeUrl('')).toEqual(DEFAULT_TREE_STATE);
    expect(serializeTreeUrl(DEFAULT_TREE_STATE)).toBe('');
  });

  it('khứ hồi', () => {
    const s = {
      view: 'dir' as const,
      focus: '0b9f-12ab',
      root: 'abc',
      depth: Infinity,
      showDaughters: false,
      showSpouses: false,
      direction: 'horizontal' as const,
    };
    expect(parseTreeUrl(serializeTreeUrl(s))).toEqual(s);
    expect(serializeTreeUrl(s)).toContain('daughters=0');
  });

  it('bỏ qua giá trị lạ', () => {
    const s = parseTreeUrl('?view=x&focus=<script>&depth=-1&dir=z');
    expect(s).toEqual(DEFAULT_TREE_STATE);
  });
});
