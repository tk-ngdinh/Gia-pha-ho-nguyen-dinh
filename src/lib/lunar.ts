// Âm lịch Việt Nam — cài đặt thuật toán của Hồ Ngọc Đức
// (https://www.informatik.uni-leipzig.de/~duc/amlich/calrules.html), múi giờ UTC+7.
// Không dùng thư viện lịch Trung Quốc (UTC+8): một số năm lệch ngày/tháng (vd. Tết 1985).
// Module thuần, dùng được ở Worker, trình duyệt và Node. Phạm vi chính xác: ~1800–2199.

export const VIETNAM_TIME_ZONE = 7;

export interface SolarDate {
  year: number;
  /** 1–12 */
  month: number;
  day: number;
}

export interface LunarDate {
  /** Năm âm lịch (năm có Tết của năm đó) */
  year: number;
  /** 1–12 */
  month: number;
  /** 1–30 */
  day: number;
  isLeap: boolean;
}

const floor = Math.floor;
const PI = Math.PI;
const DR = PI / 180;
const SYNODIC_MONTH = 29.530588853;
const NEW_MOON_1900 = 2415021.076998695;

// ---------- Ngày Julius ----------

/** Số ngày Julius của một ngày dương lịch (lịch Gregory từ 15/10/1582, trước đó lịch Julius). */
export function jdFromDate(day: number, month: number, year: number): number {
  const a = floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  let jd =
    day +
    floor((153 * m + 2) / 5) +
    365 * y +
    floor(y / 4) -
    floor(y / 100) +
    floor(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = day + floor((153 * m + 2) / 5) + 365 * y + floor(y / 4) - 32083;
  }
  return jd;
}

export function jdToDate(jd: number): SolarDate {
  let b: number;
  let c: number;
  if (jd > 2299160) {
    const a = jd + 32044;
    b = floor((4 * a + 3) / 146097);
    c = a - floor((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = floor((4 * c + 3) / 1461);
  const e = c - floor((1461 * d) / 4);
  const m = floor((5 * e + 2) / 153);
  return {
    day: e - floor((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * floor(m / 10),
    year: b * 100 + d - 4800 + floor(m / 10),
  };
}

// ---------- Thiên văn ----------

/** Thời điểm sóc (trăng mới) thứ k tính từ 1/1/1900, theo ngày Julius (UTC). */
function newMoon(k: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  let jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * DR);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let c1 = (0.1734 - 0.000393 * T) * Math.sin(M * DR) + 0.0021 * Math.sin(2 * DR * M);
  c1 = c1 - 0.4068 * Math.sin(Mpr * DR) + 0.0161 * Math.sin(DR * 2 * Mpr);
  c1 = c1 - 0.0004 * Math.sin(DR * 3 * Mpr);
  c1 = c1 + 0.0104 * Math.sin(DR * 2 * F) - 0.0051 * Math.sin(DR * (M + Mpr));
  c1 = c1 - 0.0074 * Math.sin(DR * (M - Mpr)) + 0.0004 * Math.sin(DR * (2 * F + M));
  c1 = c1 - 0.0004 * Math.sin(DR * (2 * F - M)) - 0.0006 * Math.sin(DR * (2 * F + Mpr));
  c1 = c1 + 0.001 * Math.sin(DR * (2 * F - Mpr)) + 0.0005 * Math.sin(DR * (2 * Mpr + M));
  const deltaT =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return jd1 + c1 - deltaT;
}

/** Kinh độ mặt trời (radian, 0..2π) tại ngày Julius jdn. */
function sunLongitude(jdn: number): number {
  const T = (jdn - 2451545.0) / 36525;
  const T2 = T * T;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let dl = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(DR * M);
  dl += (0.019993 - 0.000101 * T) * Math.sin(DR * 2 * M) + 0.00029 * Math.sin(DR * 3 * M);
  let l = (L0 + dl) * DR;
  l -= PI * 2 * floor(l / (PI * 2));
  return l;
}

const getNewMoonDay = (k: number, tz: number) => floor(newMoon(k) + 0.5 + tz / 24);

/** Cung hoàng đạo (0..11) chứa mặt trời lúc 0h ngày dayNumber theo giờ địa phương. */
const getSunLongitude = (dayNumber: number, tz: number) =>
  floor((sunLongitude(dayNumber - 0.5 - tz / 24) / PI) * 6);

/** Ngày bắt đầu tháng 11 âm lịch (tháng chứa Đông chí) của năm dương yy. */
function getLunarMonth11(yy: number, tz: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = floor(off / SYNODIC_MONTH);
  let nm = getNewMoonDay(k, tz);
  if (getSunLongitude(nm, tz) >= 9) nm = getNewMoonDay(k - 1, tz);
  return nm;
}

/** Vị trí tháng nhuận tính từ tháng 11 (a11): tháng đầu tiên không chứa trung khí. */
function getLeapMonthOffset(a11: number, tz: number): number {
  const k = floor((a11 - NEW_MOON_1900) / SYNODIC_MONTH + 0.5);
  let last: number;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, tz), tz);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, tz), tz);
  } while (arc !== last && i < 14);
  return i - 1;
}

// ---------- Chuyển đổi ----------

/** Ngày dương lịch (theo giờ Việt Nam) của một đối tượng Date. */
export function toSolarDate(input: SolarDate | Date, tz = VIETNAM_TIME_ZONE): SolarDate {
  if (!(input instanceof Date)) return input;
  const shifted = new Date(input.getTime() + tz * 3600_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/** Hôm nay theo giờ Việt Nam. */
export const todayInVietnam = (now = new Date()) => toSolarDate(now);

export function solarToLunar(input: SolarDate | Date, tz = VIETNAM_TIME_ZONE): LunarDate {
  const { day, month, year } = toSolarDate(input, tz);
  const dayNumber = jdFromDate(day, month, year);
  // Bản gốc chỉ thử k+1 rồi k; với 07/05/2054 và 09/04/2062 ước lượng k lệch nên ra "ngày 0".
  // Dò đến khi mùng 1 ≤ dayNumber < mùng 1 tháng sau.
  let k = floor((dayNumber - NEW_MOON_1900) / SYNODIC_MONTH) + 1;
  let monthStart = getNewMoonDay(k, tz);
  while (monthStart > dayNumber) monthStart = getNewMoonDay(--k, tz);
  while (getNewMoonDay(k + 1, tz) <= dayNumber) monthStart = getNewMoonDay(++k, tz);

  let a11 = getLunarMonth11(year, tz);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = year;
    a11 = getLunarMonth11(year - 1, tz);
  } else {
    lunarYear = year + 1;
    b11 = getLunarMonth11(year + 1, tz);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = floor((monthStart - a11) / 29);
  let isLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, tz);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) isLeap = true;
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12;
  if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;
  return { year: lunarYear, month: lunarMonth, day: lunarDay, isLeap };
}

/** Ngày Julius của mùng 1 và số ngày (29/30) của một tháng âm; null nếu tháng nhuận không tồn tại. */
function lunarMonthInfo(
  lunarYear: number,
  lunarMonth: number,
  isLeap: boolean,
  tz: number,
): { start: number; length: number } | null {
  if (!Number.isInteger(lunarMonth) || lunarMonth < 1 || lunarMonth > 12) return null;
  let a11: number;
  let b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, tz);
    b11 = getLunarMonth11(lunarYear, tz);
  } else {
    a11 = getLunarMonth11(lunarYear, tz);
    b11 = getLunarMonth11(lunarYear + 1, tz);
  }
  const k = floor(0.5 + (a11 - NEW_MOON_1900) / SYNODIC_MONTH);
  let off = lunarMonth - 11;
  if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, tz);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) leapMonth += 12;
    if (isLeap && lunarMonth !== leapMonth) return null;
    if (isLeap || off >= leapOff) off += 1;
  } else if (isLeap) {
    return null;
  }
  const start = getNewMoonDay(k + off, tz);
  return { start, length: getNewMoonDay(k + off + 1, tz) - start };
}

/** Số ngày (29 hoặc 30) của tháng âm; null nếu tháng (nhuận) không tồn tại. */
export function lunarMonthLength(
  lunarYear: number,
  lunarMonth: number,
  isLeap = false,
  tz = VIETNAM_TIME_ZONE,
) {
  return lunarMonthInfo(lunarYear, lunarMonth, isLeap, tz)?.length ?? null;
}

/** Tháng nhuận của năm âm (1–12), hoặc 0 nếu năm không nhuận. */
export function leapMonthOf(lunarYear: number, tz = VIETNAM_TIME_ZONE): number {
  for (let m = 1; m <= 12; m++) {
    if (lunarMonthInfo(lunarYear, m, true, tz)) return m;
  }
  return 0;
}

/** Đổi âm → dương. Trả null nếu ngày không tồn tại (tháng nhuận sai, ngày 30 của tháng thiếu…). */
export function lunarToSolar(
  lunarYear: number,
  lunarMonth: number,
  lunarDay: number,
  isLeap = false,
  tz = VIETNAM_TIME_ZONE,
): SolarDate | null {
  if (!Number.isInteger(lunarDay) || lunarDay < 1 || lunarDay > 30) return null;
  const info = lunarMonthInfo(lunarYear, lunarMonth, isLeap, tz);
  if (!info || lunarDay > info.length) return null;
  return jdToDate(info.start + lunarDay - 1);
}

// ---------- Ngày giỗ ----------

export interface MemorialOccurrence {
  solar: SolarDate;
  /** Ngày âm thực tế dùng để cúng giỗ (luôn là tháng thường) */
  lunar: LunarDate;
  /** true nếu ngày 30 được đổi thành 29 vì tháng năm đó thiếu */
  adjusted: boolean;
}

/** Ngày giỗ (theo tháng thường) trong năm âm cho trước. */
export function memorialInLunarYear(
  lunarYear: number,
  lunarMonth: number,
  lunarDay: number,
  tz = VIETNAM_TIME_ZONE,
): MemorialOccurrence | null {
  if (!Number.isInteger(lunarDay) || lunarDay < 1 || lunarDay > 30) return null;
  const info = lunarMonthInfo(lunarYear, lunarMonth, false, tz);
  if (!info) return null;
  const day = Math.min(lunarDay, info.length);
  return {
    solar: jdToDate(info.start + day - 1),
    lunar: { year: lunarYear, month: lunarMonth, day, isLeap: false },
    adjusted: day !== lunarDay,
  };
}

/**
 * Lần giỗ kế tiếp tính từ `fromDate` (tính cả chính ngày đó).
 * Quy tắc (SPEC mục 7): giỗ theo tháng THƯỜNG kể cả khi người mất trong tháng nhuận — tham số
 * chỉ có tháng/ngày, không có cờ nhuận; tháng không có ngày 30 thì dùng ngày 29.
 */
export function nextMemorialDate(
  lunarMonth: number,
  lunarDay: number,
  fromDate: SolarDate | Date,
  tz = VIETNAM_TIME_ZONE,
): MemorialOccurrence | null {
  const from = toSolarDate(fromDate, tz);
  const fromJd = jdFromDate(from.day, from.month, from.year);
  const startYear = solarToLunar(from, tz).year;
  for (let y = startYear; y <= startYear + 1; y++) {
    const occurrence = memorialInLunarYear(y, lunarMonth, lunarDay, tz);
    if (!occurrence) return null;
    const { day, month, year } = occurrence.solar;
    if (jdFromDate(day, month, year) >= fromJd) return occurrence;
  }
  return null;
}

// ---------- Can Chi & hiển thị ----------

export const HEAVENLY_STEMS = [
  'Giáp',
  'Ất',
  'Bính',
  'Đinh',
  'Mậu',
  'Kỷ',
  'Canh',
  'Tân',
  'Nhâm',
  'Quý',
] as const;
export const EARTHLY_BRANCHES = [
  'Tý',
  'Sửu',
  'Dần',
  'Mão',
  'Thìn',
  'Tỵ',
  'Ngọ',
  'Mùi',
  'Thân',
  'Dậu',
  'Tuất',
  'Hợi',
] as const;

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** Tên Can Chi của năm âm lịch, vd. 2026 → "Bính Ngọ". */
export function yearCanChi(lunarYear: number): string {
  return `${HEAVENLY_STEMS[mod(lunarYear + 6, 10)]} ${EARTHLY_BRANCHES[mod(lunarYear + 8, 12)]}`;
}

export const LUNAR_MONTH_NAMES = [
  'Giêng',
  'Hai',
  'Ba',
  'Tư',
  'Năm',
  'Sáu',
  'Bảy',
  'Tám',
  'Chín',
  'Mười',
  'Mười Một',
  'Chạp',
] as const;

/** "tháng Giêng", "tháng Tư nhuận", "tháng Chạp" */
export function lunarMonthLabel(month: number, isLeap = false): string {
  return `tháng ${LUNAR_MONTH_NAMES[month - 1] ?? month}${isLeap ? ' nhuận' : ''}`;
}

/** "Mùng 5" (ngày 1–10), "Ngày 15" */
export function lunarDayLabel(day: number): string {
  return day <= 10 ? `Mùng ${day}` : `Ngày ${day}`;
}

/**
 * Ngày âm dạng chữ cho giao diện: "Mùng 5 tháng Giêng năm Bính Ngọ".
 * `withYear: false` → "Mùng 5 tháng Giêng" (dùng cho ngày giỗ lặp lại hằng năm).
 */
export function formatLunarDate(
  date: Pick<LunarDate, 'month' | 'day'> & Partial<Pick<LunarDate, 'year' | 'isLeap'>>,
  options: { withYear?: boolean } = {},
): string {
  const { withYear = true } = options;
  let text = `${lunarDayLabel(date.day)} ${lunarMonthLabel(date.month, date.isLeap ?? false)}`;
  if (withYear && date.year !== undefined) text += ` năm ${yearCanChi(date.year)}`;
  return text;
}

/** "29/01/2025" */
export function formatSolarDate({ day, month, year }: SolarDate): string {
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

/** "2025-01-29" */
export function solarToIso({ day, month, year }: SolarDate): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
