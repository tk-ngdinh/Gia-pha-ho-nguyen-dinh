import { describe, expect, it } from 'vitest';

import {
  formatLunarDate,
  jdFromDate,
  jdToDate,
  leapMonthOf,
  lunarMonthLength,
  lunarToSolar,
  memorialInLunarYear,
  nextMemorialDate,
  solarToIso,
  solarToLunar,
  toSolarDate,
  yearCanChi,
} from './lunar';

const solar = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number) as [number, number, number];
  return { year, month, day };
};
const iso = (d: { year: number; month: number; day: number } | null) => (d ? solarToIso(d) : null);

describe('Tết theo SPEC mục 7', () => {
  it.each([
    [2025, '2025-01-29', 'Ất Tỵ'],
    [2026, '2026-02-17', 'Bính Ngọ'],
    [2027, '2027-02-06', 'Đinh Mùi'],
  ])('Mùng 1 Tết năm %i (%s)', (year, expected, canChi) => {
    expect(iso(lunarToSolar(year, 1, 1))).toBe(expected);
    expect(solarToLunar(solar(expected))).toEqual({ year, month: 1, day: 1, isLeap: false });
    expect(yearCanChi(year)).toBe(canChi);
  });
});

/**
 * Đối chiếu với lịch Việt Nam đã công bố. Nguồn:
 * - [NN] Lịch nghỉ Tết Nguyên đán, Giỗ Tổ Hùng Vương (10/3 âm) hằng năm theo thông báo của
 *   Bộ Lao động – Thương binh và Xã hội / Bộ Nội vụ (Bộ luật Lao động 2012 và 2019, điều nghỉ lễ).
 * - [HND] Bảng âm lịch Việt Nam 1800–2199 của Hồ Ngọc Đức:
 *   https://www.informatik.uni-leipzig.de/~duc/amlich/ (lịch theo UTC+7, dùng làm chuẩn ở Việt Nam).
 * - [LS] Các mốc lịch sử: Tết Mậu Thân miền Bắc 29/01/1968 (miền Bắc dùng lịch UTC+7 từ 1968,
 *   miền Nam đón Tết 30/01/1968); Tết Ất Sửu ở Việt Nam 21/01/1985 trong khi Trung Quốc
 *   (UTC+8) đón Tết 20/02/1985 — trường hợp lệch tháng thường dẫn để phân biệt hai lịch.
 * Ngày được chọn rải rác các năm, gồm Tết, Giỗ Tổ (10/3), Trung thu (15/8), ông Công ông Táo
 * (23/12) và ngày đầu tháng nhuận.
 */
const REFERENCE: [solarIso: string, lunar: [number, number, number, boolean], source: string][] = [
  ['1968-01-29', [1968, 1, 1, false], 'LS'],
  ['1985-01-21', [1985, 1, 1, false], 'LS'],
  ['2000-02-05', [2000, 1, 1, false], 'HND'],
  ['2006-01-29', [2006, 1, 1, false], 'HND'],
  ['2012-01-23', [2012, 1, 1, false], 'NN'],
  ['2014-01-31', [2014, 1, 1, false], 'NN'],
  ['2016-02-08', [2016, 1, 1, false], 'NN'],
  ['2017-01-28', [2017, 1, 1, false], 'NN'],
  ['2018-02-16', [2018, 1, 1, false], 'NN'],
  ['2019-02-05', [2019, 1, 1, false], 'NN'],
  ['2020-01-25', [2020, 1, 1, false], 'NN'],
  ['2021-02-12', [2021, 1, 1, false], 'NN'],
  ['2022-02-01', [2022, 1, 1, false], 'NN'],
  ['2023-01-22', [2023, 1, 1, false], 'NN'],
  ['2024-02-10', [2024, 1, 1, false], 'NN'],
  ['2019-04-14', [2019, 3, 10, false], 'NN'],
  ['2020-04-02', [2020, 3, 10, false], 'NN'],
  ['2021-04-21', [2021, 3, 10, false], 'NN'],
  ['2022-04-10', [2022, 3, 10, false], 'NN'],
  ['2023-04-29', [2023, 3, 10, false], 'NN'],
  ['2024-04-18', [2024, 3, 10, false], 'NN'],
  ['2025-04-07', [2025, 3, 10, false], 'NN'],
  ['2026-04-26', [2026, 3, 10, false], 'NN'],
  ['2022-09-10', [2022, 8, 15, false], 'HND'],
  ['2023-09-29', [2023, 8, 15, false], 'HND'],
  ['2024-09-17', [2024, 8, 15, false], 'HND'],
  ['2025-10-06', [2025, 8, 15, false], 'HND'],
  ['2025-01-22', [2024, 12, 23, false], 'HND'],
  ['2020-05-23', [2020, 4, 1, true], 'HND'],
  ['2023-03-22', [2023, 2, 1, true], 'HND'],
  ['2025-07-25', [2025, 6, 1, true], 'HND'],
];

describe('đối chiếu bảng âm lịch Việt Nam', () => {
  it.each(REFERENCE)('%s ↔ %j [%s]', (solarIso, [year, month, day, isLeap]) => {
    expect(solarToLunar(solar(solarIso))).toEqual({ year, month, day, isLeap });
    expect(iso(lunarToSolar(year, month, day, isLeap))).toBe(solarIso);
  });

  it('có ít nhất 20 ngày đối chiếu', () => expect(REFERENCE.length).toBeGreaterThanOrEqual(20));

  it('tháng nhuận các năm', () => {
    expect(leapMonthOf(2020)).toBe(4);
    expect(leapMonthOf(2023)).toBe(2);
    expect(leapMonthOf(2025)).toBe(6);
    expect(leapMonthOf(2024)).toBe(0);
    expect(leapMonthOf(2026)).toBe(0);
  });
});

describe('khứ hồi', () => {
  it('dương → âm → dương đúng cho mọi ngày 1900–2100', () => {
    const start = jdFromDate(1, 1, 1900);
    const end = jdFromDate(31, 12, 2100);
    let failures = 0;
    let lastLunar = solarToLunar(jdToDate(start - 1));
    for (let jd = start; jd <= end; jd++) {
      const s = jdToDate(jd);
      const l = solarToLunar(s);
      const back = lunarToSolar(l.year, l.month, l.day, l.isLeap);
      if (!back || back.year !== s.year || back.month !== s.month || back.day !== s.day) failures++;
      // Ngày âm tăng liên tục: hoặc +1 ngày, hoặc sang mùng 1 tháng mới
      const continuous = l.day === lastLunar.day + 1 || (l.day === 1 && lastLunar.day >= 29);
      if (!continuous) failures++;
      lastLunar = l;
    }
    expect(failures).toBe(0);
  });

  it('hồi quy: ngày mà thuật toán gốc ra "ngày 0"', () => {
    expect(solarToLunar(solar('2054-05-07'))).toEqual({
      year: 2054,
      month: 3,
      day: 30,
      isLeap: false,
    });
    expect(solarToLunar(solar('2062-04-09'))).toEqual({
      year: 2062,
      month: 2,
      day: 30,
      isLeap: false,
    });
  });

  it('âm → dương trả null cho ngày không tồn tại', () => {
    expect(lunarToSolar(2024, 6, 1, true)).toBeNull(); // 2024 không nhuận
    expect(lunarToSolar(2025, 5, 1, true)).toBeNull(); // 2025 nhuận tháng 6, không phải 5
    expect(lunarToSolar(2024, 12, 30)).toBeNull(); // tháng Chạp Giáp Thìn chỉ có 29 ngày
    expect(lunarToSolar(2025, 13, 1)).toBeNull();
    expect(lunarToSolar(2025, 1, 31)).toBeNull();
  });

  it('Date được hiểu theo giờ Việt Nam', () => {
    // 17:30 UTC ngày 16/02/2026 = 00:30 ngày 17/02/2026 giờ Việt Nam = mùng 1 Tết
    expect(toSolarDate(new Date('2026-02-16T17:30:00Z'))).toEqual(solar('2026-02-17'));
    expect(solarToLunar(new Date('2026-02-16T17:30:00Z')).day).toBe(1);
  });
});

describe('quy tắc ngày giỗ', () => {
  it('người mất tháng nhuận: giỗ theo tháng thường', () => {
    // Mất ngày 10 tháng 6 NHUẬN Ất Tỵ (2025) → giỗ ngày 10 tháng 6 thường hằng năm
    const deathSolar = lunarToSolar(2025, 6, 10, true);
    expect(iso(deathSolar)).toBe('2025-08-03');
    const death = solarToLunar(deathSolar!);
    expect(death).toEqual({ year: 2025, month: 6, day: 10, isLeap: true });

    const next = nextMemorialDate(death.month, death.day, solar('2026-01-01'))!;
    expect(next.lunar).toEqual({ year: 2026, month: 6, day: 10, isLeap: false });
    expect(iso(next.solar)).toBe(iso(lunarToSolar(2026, 6, 10, false)));
  });

  it('năm có tháng nhuận trùng tháng giỗ: chỉ cúng ở tháng thường', () => {
    // 2025: tháng 6 thường bắt đầu 25/06, tháng 6 nhuận bắt đầu 25/07
    expect(iso(nextMemorialDate(6, 10, solar('2025-07-01'))!.solar)).toBe('2025-07-04');
    // Qua ngày 10 tháng 6 thường rồi thì sang năm sau, KHÔNG lấy ngày 10 tháng 6 nhuận (03/08)
    const after = nextMemorialDate(6, 10, solar('2025-07-05'))!;
    expect(after.lunar.year).toBe(2026);
    expect(after.lunar.isLeap).toBe(false);
  });

  it('tháng không có ngày 30 thì giỗ ngày 29', () => {
    expect(lunarMonthLength(2024, 12)).toBe(29);
    const m = memorialInLunarYear(2024, 12, 30)!;
    expect(m).toMatchObject({ adjusted: true, lunar: { year: 2024, month: 12, day: 29 } });
    expect(iso(m.solar)).toBe('2025-01-28'); // 29 tháng Chạp = ngay trước Tết Ất Tỵ
    expect(iso(nextMemorialDate(12, 30, solar('2025-01-01'))!.solar)).toBe('2025-01-28');
  });

  it('tháng đủ 30 ngày thì giữ ngày 30', () => {
    // Tìm một tháng đủ trong năm 2025 rồi kiểm tra
    const month = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find(
      (m) => lunarMonthLength(2025, m) === 30,
    )!;
    const m = memorialInLunarYear(2025, month, 30)!;
    expect(m.adjusted).toBe(false);
    expect(solarToLunar(m.solar)).toEqual({ year: 2025, month, day: 30, isLeap: false });
  });

  it('tính cả chính ngày bắt đầu; năm âm chưa sang khi đầu năm dương', () => {
    expect(iso(nextMemorialDate(3, 10, solar('2025-04-07'))!.solar)).toBe('2025-04-07');
    expect(iso(nextMemorialDate(3, 10, solar('2025-04-08'))!.solar)).toBe('2026-04-26');
    // 10/01/2025 vẫn là năm Giáp Thìn → giỗ 23 tháng Chạp là 22/01/2025
    expect(iso(nextMemorialDate(12, 23, solar('2025-01-10'))!.solar)).toBe('2025-01-22');
  });

  it('tham số sai trả null', () => {
    expect(nextMemorialDate(0, 1, solar('2025-01-01'))).toBeNull();
    expect(nextMemorialDate(1, 31, solar('2025-01-01'))).toBeNull();
  });
});

describe('hiển thị', () => {
  it('Can Chi', () => {
    expect(yearCanChi(1945)).toBe('Ất Dậu');
    expect(yearCanChi(1968)).toBe('Mậu Thân');
    expect(yearCanChi(1985)).toBe('Ất Sửu');
    expect(yearCanChi(2000)).toBe('Canh Thìn');
    expect(yearCanChi(2024)).toBe('Giáp Thìn');
  });

  it('ngày âm dạng chữ', () => {
    expect(formatLunarDate({ year: 2026, month: 1, day: 5, isLeap: false })).toBe(
      'Mùng 5 tháng Giêng năm Bính Ngọ',
    );
    expect(formatLunarDate(solarToLunar(solar('2025-10-06')))).toBe('Ngày 15 tháng Tám năm Ất Tỵ');
    expect(formatLunarDate({ year: 2025, month: 6, day: 10, isLeap: true })).toBe(
      'Mùng 10 tháng Sáu nhuận năm Ất Tỵ',
    );
    expect(formatLunarDate({ year: 2024, month: 12, day: 23, isLeap: false })).toBe(
      'Ngày 23 tháng Chạp năm Giáp Thìn',
    );
    expect(formatLunarDate({ month: 11, day: 1 }, { withYear: false })).toBe(
      'Mùng 1 tháng Mười Một',
    );
    expect(formatLunarDate({ month: 4, day: 30 })).toBe('Ngày 30 tháng Tư');
  });
});
