// Lịch giỗ & sự kiện (SPEC 5.6) — module thuần, dùng cho trang /su-kien, trang chủ và /su-kien.ics.
// Ngày giỗ sinh từ persons.memorial_lunar_* (tháng thường; tháng thiếu thì ngày 30 → 29).
import {
  formatLunarDate,
  jdFromDate,
  jdToDate,
  type LunarDate,
  memorialInLunarYear,
  type SolarDate,
  solarToLunar,
} from './lunar';

export interface MemorialSource {
  personId: string;
  name: string;
  generation: number;
  month: number;
  day: number;
}

export interface EventSource {
  id: string;
  title: string;
  description: string | null;
  calendar: 'lunar' | 'solar';
  month: number;
  day: number;
  /** null = lặp lại hằng năm */
  year: number | null;
  location: string | null;
}

export interface CalendarEntry {
  kind: 'memorial' | 'event';
  /** Khoá ổn định theo người/sự kiện + năm: dùng làm UID trong .ics */
  key: string;
  title: string;
  solar: SolarDate;
  /** Số ngày Julius của `solar` (để so sánh, đếm ngày) */
  jd: number;
  /** Ngày âm của chính ngày dương đó */
  lunar: LunarDate;
  /** Ngày 30 đổi thành 29 vì tháng năm đó thiếu */
  adjusted: boolean;
  calendar: 'lunar' | 'solar';
  personId?: string;
  generation?: number;
  description?: string | null;
  location?: string | null;
}

export const jdOf = (d: SolarDate) => jdFromDate(d.day, d.month, d.year);

export function addDays(d: SolarDate, days: number): SolarDate {
  return jdToDate(jdOf(d) + days);
}

/** Cộng năm dương lịch (29/02 → 28/02 nếu năm đích không nhuận). */
export function addYears(d: SolarDate, years: number): SolarDate {
  const target = { ...d, year: d.year + years };
  return isValidSolar(target) ? target : { ...target, day: 28 };
}

function isValidSolar(d: SolarDate): boolean {
  const back = jdToDate(jdOf(d));
  return back.day === d.day && back.month === d.month && back.year === d.year;
}

export const daysBetween = (from: SolarDate, to: SolarDate) => jdOf(to) - jdOf(from);

/** Mọi lần giỗ/sự kiện trong khoảng [from, to] (tính cả hai đầu), sắp theo ngày. */
export function occurrencesBetween(
  memorials: readonly MemorialSource[],
  events: readonly EventSource[],
  from: SolarDate,
  to: SolarDate,
): CalendarEntry[] {
  const fromJd = jdOf(from);
  const toJd = jdOf(to);
  const firstLunarYear = solarToLunar(from).year;
  const lastLunarYear = solarToLunar(to).year;
  const out: CalendarEntry[] = [];
  const inRange = (jd: number) => jd >= fromJd && jd <= toJd;

  const lunarOccurrence = (lunarYear: number, month: number, day: number) => {
    const occ = memorialInLunarYear(lunarYear, month, day);
    if (!occ) return null;
    const jd = jdOf(occ.solar);
    return inRange(jd) ? { ...occ, jd } : null;
  };

  for (const m of memorials) {
    for (let y = firstLunarYear; y <= lastLunarYear; y++) {
      const occ = lunarOccurrence(y, m.month, m.day);
      if (!occ) continue;
      out.push({
        kind: 'memorial',
        key: `gio-${m.personId}-${y}`,
        title: `Giỗ ${m.name}`,
        solar: occ.solar,
        jd: occ.jd,
        lunar: occ.lunar,
        adjusted: occ.adjusted,
        calendar: 'lunar',
        personId: m.personId,
        generation: m.generation,
      });
    }
  }

  for (const e of events) {
    const base = {
      kind: 'event' as const,
      title: e.title,
      calendar: e.calendar,
      description: e.description,
      location: e.location,
    };
    if (e.calendar === 'lunar') {
      for (let y = firstLunarYear; y <= lastLunarYear; y++) {
        if (e.year !== null && e.year !== y) continue;
        const occ = lunarOccurrence(y, e.month, e.day);
        if (occ)
          out.push({
            ...base,
            key: `su-kien-${e.id}-${y}`,
            solar: occ.solar,
            jd: occ.jd,
            lunar: occ.lunar,
            adjusted: occ.adjusted,
          });
      }
    } else {
      for (let y = from.year; y <= to.year; y++) {
        if (e.year !== null && e.year !== y) continue;
        const solar = { year: y, month: e.month, day: e.day };
        if (!isValidSolar(solar)) continue; // 29/02 năm không nhuận, ngày sai
        const jd = jdOf(solar);
        if (!inRange(jd)) continue;
        out.push({
          ...base,
          key: `su-kien-${e.id}-${y}`,
          solar,
          jd,
          lunar: solarToLunar(solar),
          adjusted: false,
        });
      }
    }
  }

  return out.sort(
    (a, b) =>
      a.jd - b.jd ||
      (a.kind === b.kind ? 0 : a.kind === 'event' ? -1 : 1) ||
      a.title.localeCompare(b.title, 'vi'),
  );
}

/** "Hôm nay", "Ngày mai", "Còn 12 ngày" */
export function countdownLabel(days: number): string {
  if (days <= 0) return 'Hôm nay';
  if (days === 1) return 'Ngày mai';
  return `Còn ${days} ngày`;
}

/** Ngày âm hiển thị cho một mục: "Mùng 5 tháng Bảy" (không kèm năm). */
export function lunarLabel(entry: Pick<CalendarEntry, 'lunar'>): string {
  return formatLunarDate(entry.lunar, { withYear: false });
}

export interface MonthCell {
  solar: SolarDate;
  lunar: LunarDate;
  inMonth: boolean;
  isToday: boolean;
  entries: CalendarEntry[];
}

/** Lưới lịch tháng (tuần bắt đầu thứ Hai), mỗi ô có ngày dương + ngày âm + các mục trong ngày. */
export function monthGrid(
  year: number,
  month: number,
  memorials: readonly MemorialSource[],
  events: readonly EventSource[],
  today: SolarDate,
): MonthCell[][] {
  const first = { year, month, day: 1 };
  // jd mod 7: 0 = thứ Hai
  const offset = ((jdOf(first) % 7) + 7) % 7;
  const start = addDays(first, -offset);
  const nextMonthFirst =
    month === 12 ? { year: year + 1, month: 1, day: 1 } : { year, month: month + 1, day: 1 };
  const daysInView = Math.ceil((offset + daysBetween(first, nextMonthFirst)) / 7) * 7;
  const end = addDays(start, daysInView - 1);
  const entries = occurrencesBetween(memorials, events, start, end);
  const todayJd = jdOf(today);

  const weeks: MonthCell[][] = [];
  for (let i = 0; i < daysInView; i++) {
    const solar = addDays(start, i);
    const jd = jdOf(solar);
    if (i % 7 === 0) weeks.push([]);
    weeks.at(-1)!.push({
      solar,
      lunar: solarToLunar(solar),
      inMonth: solar.month === month,
      isToday: jd === todayJd,
      entries: entries.filter((e) => e.jd === jd),
    });
  }
  return weeks;
}
