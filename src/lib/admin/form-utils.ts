// Đọc trường form có kiểm tra (gom lỗi thành danh sách tiếng Việt). Module thuần.
import { foldVietnamese } from '~/lib/vn-text';

export class FieldErrors {
  readonly list: string[] = [];
  add(message: string) {
    this.list.push(message);
  }
  get ok() {
    return this.list.length === 0;
  }
  get message() {
    return this.list.join(' ');
  }
}

const raw = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === 'string' ? v.normalize('NFC') : '';
};

export function text(
  form: FormData,
  name: string,
  errors: FieldErrors,
  opts: { label: string; max: number; required?: boolean; multiline?: boolean },
): string | null {
  let v = raw(form, name);
  v = opts.multiline ? v.replace(/\r\n?/g, '\n').trim() : v.replace(/\s+/g, ' ').trim();
  if (!v) {
    if (opts.required) errors.add(`Cần nhập ${opts.label.toLowerCase()}.`);
    return null;
  }
  if (v.length > opts.max) errors.add(`${opts.label} quá dài (tối đa ${opts.max} ký tự).`);
  return v;
}

export function int(
  form: FormData,
  name: string,
  errors: FieldErrors,
  opts: { label: string; min: number; max: number; required?: boolean },
): number | null {
  const v = raw(form, name).trim();
  if (v === '') {
    if (opts.required) errors.add(`Cần nhập ${opts.label.toLowerCase()}.`);
    return null;
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n < opts.min || n > opts.max) {
    errors.add(`${opts.label} phải là số nguyên từ ${opts.min} đến ${opts.max}.`);
    return null;
  }
  return n;
}

export function oneOf<T extends string>(
  form: FormData,
  name: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const v = raw(form, name);
  return (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

export const checkbox = (form: FormData, name: string) => {
  const v = raw(form, name);
  return v === '1' || v === 'on' || v === 'true';
};

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** id dạng UUID (khoá chính) hoặc null */
export function id(form: FormData, name: string): string | null {
  const v = raw(form, name).trim();
  return ID_PATTERN.test(v) ? v : null;
}
export const isUuid = (v: string) => ID_PATTERN.test(v);

/** Tiêu đề → slug không dấu (`Giỗ Tổ 2025` → `gio-to-2025`). */
export function slugify(value: string): string {
  return foldVietnamese(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

export function slugField(
  form: FormData,
  name: string,
  title: string | null,
  errors: FieldErrors,
): string {
  const given = raw(form, name).trim();
  const slug = given ? slugify(given) : slugify(title ?? '');
  if (!slug) errors.add('Cần có đường dẫn (slug) gồm chữ không dấu hoặc số.');
  return slug;
}

/** Ngày dương `dd/mm/yyyy` hoặc `yyyy-mm-dd` → `yyyy-mm-dd`; trống → null */
export function isoDate(
  form: FormData,
  name: string,
  errors: FieldErrors,
  label: string,
): string | null {
  const v = raw(form, name).trim();
  if (!v) return null;
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let y: number, mo: number, d: number;
  if (m) [y, mo, d] = [+m[1]!, +m[2]!, +m[3]!];
  else if ((m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)))
    [d, mo, y] = [+m[1]!, +m[2]!, +m[3]!];
  else {
    errors.add(`${label}: ghi theo dạng dd/mm/yyyy.`);
    return null;
  }
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    errors.add(`${label}: ngày không có thật.`);
    return null;
  }
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
