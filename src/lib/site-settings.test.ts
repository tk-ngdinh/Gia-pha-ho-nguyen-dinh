import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SITE_SETTINGS,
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

  it('phoneDigits', () => {
    expect(phoneDigits('0900 000 000')).toBe('0900000000');
    expect(phoneDigits('+84 (90) 000-000')).toBe('+8490000000');
  });
});
