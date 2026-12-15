import { describe, expect, it } from 'vitest';

import {
  clanTitle,
  DEFAULT_SITE_SETTINGS,
  mottoParts,
  parseSiteSettings,
  phoneDigits,
  toSiteSettingRows,
} from './site-settings';

describe('site settings', () => {
  it('DB trống → giá trị mặc định', () => {
    expect(parseSiteSettings([])).toEqual(DEFAULT_SITE_SETTINGS);
  });

  it('ghi đè theo key, bỏ qua key lạ và giá trị rỗng', () => {
    const s = parseSiteSettings([
      { key: 'clan_name', value: ' Họ Nguyễn Đình ' },
      { key: 'motto', value: '   ' },
      { key: 'unknown', value: 'x' },
    ]);
    expect(s.clanName).toBe('Họ Nguyễn Đình');
    expect(s.motto).toBe(DEFAULT_SITE_SETTINGS.motto);
  });

  it('khứ hồi rows ↔ settings', () => {
    const rows = toSiteSettingRows({ clanName: 'A', zaloPhone: '0900' });
    expect(rows).toEqual([
      { key: 'clan_name', value: 'A' },
      { key: 'zalo_phone', value: '0900' },
    ]);
    expect(parseSiteSettings(rows).zaloPhone).toBe('0900');
  });

  it('tên hiển thị "Dòng họ …": không lặp chữ khi đã gõ sẵn "Họ"/"Dòng họ"/"Gia phả họ"', () => {
    expect(clanTitle(DEFAULT_SITE_SETTINGS.clanName)).toBe('Dòng họ Nguyễn Đình');
    expect(clanTitle('Nguyễn Đình')).toBe('Dòng họ Nguyễn Đình');
    expect(clanTitle(' Họ Nguyễn Đình ')).toBe('Dòng họ Nguyễn Đình');
    expect(clanTitle('dòng họ Nguyễn Đình')).toBe('Dòng họ Nguyễn Đình');
    expect(clanTitle('Gia phả dòng họ Nguyễn Đình')).toBe('Dòng họ Nguyễn Đình');
    expect(clanTitle('Gia phả họ Nguyễn Đình')).toBe('Dòng họ Nguyễn Đình');
    // "Hồ" là họ, không phải chữ "họ"
    expect(clanTitle('Hồ Đắc')).toBe('Dòng họ Hồ Đắc');
    // Chuỗi dạng tổ hợp (NFD) vẫn nhận ra
    expect(clanTitle('Họ Lê'.normalize('NFD'))).toBe('Dòng họ Lê');
    expect(clanTitle('Gia phả dòng họ')).toBe('Dòng họ');
  });

  it('phoneDigits', () => {
    expect(phoneDigits('0900 000 000')).toBe('0900000000');
    expect(phoneDigits('+84 (90) 000-000')).toBe('+8490000000');
  });
});

describe('mottoParts', () => {
  it('tách sau dấu gạch có khoảng trắng hai bên, giữ dấu ở cuối vế trước', () => {
    expect(mottoParts('Nhân sinh do tổ – Uống nước nhớ nguồn')).toEqual([
      'Nhân sinh do tổ –',
      'Uống nước nhớ nguồn',
    ]);
    expect(mottoParts('A — B - C')).toEqual(['A —', 'B -', 'C']);
  });
  it('không tách dấu gạch trong từ, khẩu hiệu một vế giữ nguyên, rỗng → []', () => {
    expect(mottoParts('Tiên-tổ nhớ ơn')).toEqual(['Tiên-tổ nhớ ơn']);
    expect(mottoParts('Uống nước nhớ nguồn')).toEqual(['Uống nước nhớ nguồn']);
    expect(mottoParts('  ')).toEqual([]);
  });
});
