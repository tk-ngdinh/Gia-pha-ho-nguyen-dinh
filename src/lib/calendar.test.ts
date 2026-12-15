// Dữ liệu hư cấu.
import { describe, expect, it } from 'vitest';

import {
  addYears,
  countdownLabel,
  daysBetween,
  type EventSource,
  type MemorialSource,
  monthGrid,
  occurrencesBetween,
} from './calendar';
import { buildIcs, escapeIcsText, foldIcsLine, ICS_REMINDER } from './ics';
import { lunarToSolar, memorialInLunarYear, solarToIso } from './lunar';

const memorials: MemorialSource[] = [
  { personId: 'p1', name: 'Nguyễn Mẫu Cả', generation: 1, month: 7, day: 5 },
  // ngày 30: năm nào tháng Chạp thiếu thì giỗ ngày 29
  { personId: 'p2', name: 'Nguyễn Mẫu Hai', generation: 2, month: 12, day: 30 },
];
const events: EventSource[] = [
  {
    id: 'e1',
    title: 'Giỗ Tổ',
    description: 'Tại nhà thờ, hai buổi',
    calendar: 'lunar',
    month: 3,
    day: 10,
    year: null,
    location: 'Nhà thờ họ; thôn Mẫu',
  },
  {
    id: 'e2',
    title: 'Họp họ',
    description: null,
    calendar: 'solar',
    month: 2,
    day: 29,
    year: null,
    location: null,
  },
  {
    id: 'e3',
    title: 'Khuyến học 2026',
    description: null,
    calendar: 'solar',
    month: 8,
    day: 22,
    year: 2026,
    location: null,
  },
];

const from = { year: 2026, month: 1, day: 1 };
const to = { year: 2028, month: 12, day: 31 };

describe('occurrencesBetween', () => {
  const list = occurrencesBetween(memorials, events, from, to);

  it('giỗ âm lịch rơi đúng ngày dương mỗi năm', () => {
    const p1 = list.filter((e) => e.personId === 'p1');
    expect(p1.map((e) => e.key)).toEqual(['gio-p1-2026', 'gio-p1-2027', 'gio-p1-2028']);
    for (const e of p1) {
      expect(solarToIso(e.solar)).toBe(solarToIso(lunarToSolar(e.lunar.year, 7, 5)!));
      expect(e.lunar).toMatchObject({ month: 7, day: 5, isLeap: false });
    }
    expect(p1[0]!.title).toBe('Giỗ Nguyễn Mẫu Cả');
  });

  it('ngày 30 dùng ngày 29 khi tháng thiếu (đánh dấu adjusted)', () => {
    for (const e of list.filter((x) => x.personId === 'p2')) {
      const expected = memorialInLunarYear(e.lunar.year, 12, 30)!;
      expect(e.solar).toEqual(expected.solar);
      expect(e.adjusted).toBe(expected.adjusted);
    }
  });

  it('sự kiện âm lặp hằng năm, sự kiện dương có năm chỉ xuất hiện một lần, 29/02 chỉ năm nhuận', () => {
    expect(list.filter((e) => e.key.startsWith('su-kien-e1-'))).toHaveLength(3);
    expect(list.filter((e) => e.key.startsWith('su-kien-e3-')).map((e) => e.key)).toEqual([
      'su-kien-e3-2026',
    ]);
    expect(list.filter((e) => e.key.startsWith('su-kien-e2-')).map((e) => e.key)).toEqual([
      'su-kien-e2-2028',
    ]);
  });

  it('sắp theo ngày, chỉ trong khoảng, khoá không trùng', () => {
    for (let i = 1; i < list.length; i++)
      expect(list[i]!.jd).toBeGreaterThanOrEqual(list[i - 1]!.jd);
    expect(new Set(list.map((e) => e.key)).size).toBe(list.length);
    const short = occurrencesBetween(
      memorials,
      events,
      { year: 2026, month: 8, day: 22 },
      {
        year: 2026,
        month: 8,
        day: 22,
      },
    );
    expect(short.map((e) => e.key)).toEqual(['su-kien-e3-2026']);
  });

  it('không có dữ liệu → rỗng', () => {
    expect(occurrencesBetween([], [], from, to)).toEqual([]);
  });
});

describe('tiện ích ngày', () => {
  it('countdownLabel', () => {
    expect(countdownLabel(0)).toBe('Hôm nay');
    expect(countdownLabel(1)).toBe('Ngày mai');
    expect(countdownLabel(12)).toBe('Còn 12 ngày');
  });
  it('addYears 29/02 → 28/02', () => {
    expect(addYears({ year: 2028, month: 2, day: 29 }, 1)).toEqual({
      year: 2029,
      month: 2,
      day: 28,
    });
    expect(daysBetween({ year: 2026, month: 12, day: 31 }, { year: 2027, month: 1, day: 1 })).toBe(
      1,
    );
  });
});

describe('monthGrid', () => {
  it('tháng 2/2026: tuần bắt đầu thứ Hai, có ngày âm, đánh dấu hôm nay', () => {
    const weeks = monthGrid(2026, 2, memorials, events, { year: 2026, month: 2, day: 17 });
    // 01/02/2026 là Chủ nhật → ô đầu là thứ Hai 26/01
    expect(weeks[0]![0]!.solar).toEqual({ year: 2026, month: 1, day: 26 });
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    const tet = weeks.flat().find((c) => c.solar.day === 17 && c.inMonth)!;
    expect(tet.isToday).toBe(true);
    expect(tet.lunar).toMatchObject({ day: 1, month: 1, year: 2026 }); // Mùng 1 Tết Bính Ngọ
    expect(weeks.flat().filter((c) => c.inMonth)).toHaveLength(28);
  });
});

describe('buildIcs', () => {
  const entries = occurrencesBetween(memorials, events, from, to);
  const ics = buildIcs(entries, {
    calendarName: 'Lịch giỗ họ Nguyễn Mẫu',
    siteUrl: 'https://gia-pha.example',
    now: new Date('2026-12-15T01:02:03Z'),
  });
  const unfolded = ics.replace(/\r\n /g, '');

  it('đúng khung RFC 5545: CRLF, mỗi sự kiện cả ngày có UID cố định + nhắc trước', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    expect(unfolded.match(/BEGIN:VEVENT/g)).toHaveLength(entries.length);
    expect(unfolded.match(/BEGIN:VALARM/g)).toHaveLength(entries.length);
    expect(unfolded).toContain(`TRIGGER:${ICS_REMINDER}`);
    expect(unfolded).toContain('UID:gio-p1-2027@gia-pha-nguyen-dinh');
    expect(unfolded).toContain('DTSTAMP:20261215T010203Z');
    const p1 = entries.find((e) => e.key === 'gio-p1-2027')!;
    const start = solarToIso(p1.solar).replace(/-/g, '');
    expect(unfolded).toContain(`DTSTART;VALUE=DATE:${start}`);
    expect(unfolded).toContain('URL:https://gia-pha.example/thanh-vien/p1');
  });

  it('tạo lại vào hôm khác: UID giữ nguyên (không nhân đôi khi đăng ký lịch)', () => {
    const again = buildIcs(entries, {
      calendarName: 'x',
      siteUrl: 'https://khac.example',
      now: new Date('2027-01-01T00:00:00Z'),
    });
    const uids = (s: string) => s.match(/^UID:.*$/gm);
    expect(uids(again)).toEqual(uids(ics));
  });

  it('thoát ký tự đặc biệt và gập dòng theo byte UTF-8', () => {
    expect(escapeIcsText('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne');
    expect(unfolded).toContain('LOCATION:Nhà thờ họ\\; thôn Mẫu');
    const long = foldIcsLine(`SUMMARY:${'Giỗ cụ Nguyễn Mẫu Trưởng '.repeat(6)}`);
    const enc = new TextEncoder();
    for (const line of long.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75);
    expect(long.replace(/\r\n /g, '')).toBe(`SUMMARY:${'Giỗ cụ Nguyễn Mẫu Trưởng '.repeat(6)}`);
    for (const line of ics.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75);
  });
});
