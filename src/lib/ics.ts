// Xuất lịch iCalendar (RFC 5545) cho /su-kien.ics.
// Ngày giỗ âm lịch không lặp được bằng RRULE dương lịch → sinh sẵn từng sự kiện cả ngày
// (3 năm tới). UID cố định theo người/sự kiện + năm, nên tải lại / đăng ký lịch không bị nhân đôi.
import type { CalendarEntry } from './calendar';
import { addDays, lunarLabel } from './calendar';
import { type SolarDate, yearCanChi } from './lunar';

/** Hậu tố UID cố định (không theo tên miền) để đổi tên miền không làm nhân đôi sự kiện. */
export const ICS_UID_DOMAIN = 'gia-pha-nguyen-dinh';
/** Giờ nhắc: 9 giờ sáng hôm trước (sự kiện cả ngày bắt đầu 0 giờ → trước 15 tiếng). */
export const ICS_REMINDER = '-PT15H';

export interface IcsOptions {
  calendarName: string;
  /** Gốc URL tuyệt đối của site, ví dụ https://giapha.example — để gắn link hồ sơ */
  siteUrl: string;
  /** Thời điểm tạo (DTSTAMP) */
  now: Date;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const icsDate = (d: SolarDate) => `${pad(d.year, 4)}${pad(d.month)}${pad(d.day)}`;
const icsStamp = (d: Date) =>
  `${pad(d.getUTCFullYear(), 4)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

/** Thoát ký tự đặc biệt của giá trị TEXT (RFC 5545 §3.3.11). */
export function escapeIcsText(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

const encoder = new TextEncoder();

/** Gập dòng dài quá 75 octet (UTF-8), không cắt giữa một ký tự nhiều byte. */
export function foldIcsLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
      limit = 74; // dòng tiếp theo bắt đầu bằng một dấu cách
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

function describe(entry: CalendarEntry, siteUrl: string): string {
  const lines = [`Ngày âm lịch: ${lunarLabel(entry)} năm ${yearCanChi(entry.lunar.year)}`];
  if (entry.adjusted) lines.push('Tháng này thiếu nên giỗ vào ngày 29.');
  if (entry.kind === 'memorial') {
    if (entry.generation) lines.push(`Đời thứ ${entry.generation}`);
    if (entry.personId) lines.push(`Hồ sơ: ${siteUrl}/thanh-vien/${entry.personId}`);
  } else if (entry.description) {
    lines.push(entry.description);
  }
  return lines.join('\n');
}

export function buildIcs(entries: readonly CalendarEntry[], options: IcsOptions): string {
  const stamp = icsStamp(options.now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gia pha ho Nguyen Dinh//Lich gio//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(options.calendarName)}`,
    'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
    'REFRESH-INTERVAL;VALUE=DURATION:P1D',
    'X-PUBLISHED-TTL:P1D',
  ];
  for (const e of entries) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.key}@${ICS_UID_DOMAIN}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(e.solar)}`,
      `DTEND;VALUE=DATE:${icsDate(addDays(e.solar, 1))}`,
      `SUMMARY:${escapeIcsText(e.title)}`,
      `DESCRIPTION:${escapeIcsText(describe(e, options.siteUrl))}`,
      ...(e.location ? [`LOCATION:${escapeIcsText(e.location)}`] : []),
      ...(e.personId ? [`URL:${options.siteUrl}/thanh-vien/${e.personId}`] : []),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Ngày mai: ${e.title}`)}`,
      `TRIGGER:${ICS_REMINDER}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}
