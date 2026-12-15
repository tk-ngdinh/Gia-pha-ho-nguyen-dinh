import { describe, expect, it } from 'vitest';

import { decorBoldChars, decorChars, generationHan, hanNumber, NAV_HAN } from './han-decor';
import { MAIN_NAV } from './nav';

describe('chữ Hán trang trí', () => {
  it('số đời bằng chữ Hán', () => {
    expect(hanNumber(1)).toBe('一');
    expect(hanNumber(9)).toBe('九');
    expect(hanNumber(10)).toBe('十');
    expect(hanNumber(12)).toBe('十二');
    expect(hanNumber(20)).toBe('二十');
    expect(hanNumber(37)).toBe('三十七');
    expect(hanNumber(0)).toBe('0');
    expect(generationHan(2)).toBe('世二');
  });

  it('phông subset có đủ chữ cho mọi nhãn đời 1–99 và mọi mục menu', () => {
    const set = new Set(decorChars());
    for (let g = 1; g < 100; g++) for (const ch of generationHan(g)) expect(set.has(ch)).toBe(true);
    for (const item of MAIN_NAV) expect(NAV_HAN[item.href]).toBeTruthy();
    for (const ch of decorBoldChars()) expect(set.has(ch)).toBe(true);
  });
});
