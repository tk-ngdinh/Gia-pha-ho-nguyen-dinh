// Định dạng thông tin hồ sơ thành viên (SPEC 5.3). Thuần, test được.
import {
  formatLunarDate,
  formatSolarDate,
  memorialInLunarYear,
  type MemorialOccurrence,
  nextMemorialDate,
  type SolarDate,
  solarToLunar,
  yearCanChi,
} from './lunar';

/** "1950" | "03/1950" | "04/03/1950" từ ISO đầy đủ hoặc thiếu */
export function formatPartialSolar(iso: string | null): string | null {
  if (!iso) return null;
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(iso);
  if (!m) return iso;
  const [, y, mo, d] = m;
  if (d) return `${d}/${mo}/${y}`;
  if (mo) return `${mo}/${y}`;
  return y!;
}

/** Ngày âm lưu dạng "YYYY-MM-DD" → "Mùng 5 tháng Bảy năm Ất Dậu" */
export function formatStoredLunar(iso: string | null, isLeap: boolean): string | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return formatLunarDate({ year: Number(m[1]), month: Number(m[2]), day: Number(m[3]), isLeap });
}

export interface MemorialInfo {
  /** "Mùng 5 tháng Bảy" */
  label: string;
  /** Ngày giỗ trong năm âm hiện tại */
  thisYear: (MemorialOccurrence & { text: string; canChi: string }) | null;
  /** Lần giỗ kế tiếp (có thể là năm nay nếu chưa qua) */
  next: (MemorialOccurrence & { text: string }) | null;
}

export function memorialInfo(
  month: number | null,
  day: number | null,
  today: SolarDate,
): MemorialInfo | null {
  if (!month || !day) return null;
  const lunarYear = solarToLunar(today).year;
  const thisYear = memorialInLunarYear(lunarYear, month, day);
  const next = nextMemorialDate(month, day, today);
  return {
    label: formatLunarDate({ month, day }, { withYear: false }),
    thisYear: thisYear
      ? { ...thisYear, text: formatSolarDate(thisYear.solar), canChi: yearCanChi(lunarYear) }
      : null,
    next: next ? { ...next, text: formatSolarDate(next.solar) } : null,
  };
}

export const RELATION_LABELS = { adopted: 'con nuôi', step: 'con riêng' } as const;
