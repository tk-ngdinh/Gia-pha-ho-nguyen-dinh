// Form liên hệ công khai (SPEC 5.1 mục 9, mục 6): kiểm tra dữ liệu + chống spam đơn giản.
// Module thuần, test được; phần ghi DB ở src/pages/api/lien-he.ts.

export const CONTACT_LIMITS = { name: 100, contact: 150, message: 2000 } as const;
/** Tối đa số tin trong một khoảng thời gian, theo mã băm IP */
export const CONTACT_RATE = { max: 3, windowMs: 10 * 60_000 } as const;
/** Tên ô bẫy (ẩn với người, bot hay điền) */
export const HONEYPOT_FIELD = 'website';

export type ContactStatus = 'da-gui' | 'thieu' | 'qua-dai' | 'qua-nhieu' | 'loi';

export const CONTACT_MESSAGES: Record<ContactStatus, string> = {
  'da-gui': 'Đã gửi. Cảm ơn anh/chị, Ban tộc biểu sẽ đọc và liên hệ lại nếu cần.',
  thieu: 'Xin nhập họ tên và nội dung tin nhắn.',
  'qua-dai': 'Nội dung quá dài, xin rút gọn (tối đa 2000 ký tự).',
  'qua-nhieu': 'Anh/chị vừa gửi nhiều tin. Xin đợi khoảng 10 phút rồi gửi tiếp.',
  loi: 'Chưa gửi được do lỗi hệ thống. Xin thử lại sau hoặc gọi điện cho Ban tộc biểu.',
};

export interface ContactInput {
  name: string;
  contact: string | null;
  message: string;
}

// Ký tự điều khiển (trừ xuống dòng và tab)
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

const clean = (v: FormDataEntryValue | null) =>
  typeof v === 'string' ? v.normalize('NFC').replace(CONTROL_CHARS, '').trim() : '';

export type ParsedContact =
  | { kind: 'spam' }
  | { kind: 'invalid'; status: ContactStatus }
  | { kind: 'ok'; value: ContactInput };

export function parseContactForm(form: FormData): ParsedContact {
  if (clean(form.get(HONEYPOT_FIELD)) !== '') return { kind: 'spam' };
  const name = clean(form.get('name'));
  const contact = clean(form.get('contact'));
  const message = clean(form.get('message'));
  if (!name || !message) return { kind: 'invalid', status: 'thieu' };
  if (
    name.length > CONTACT_LIMITS.name ||
    contact.length > CONTACT_LIMITS.contact ||
    message.length > CONTACT_LIMITS.message
  )
    return { kind: 'invalid', status: 'qua-dai' };
  return { kind: 'ok', value: { name, contact: contact || null, message } };
}

/**
 * Mã băm IP để giới hạn tần suất, KHÔNG lưu IP thô. Muối đổi theo ngày (giờ VN) nên mã của cùng
 * một IP không nối được qua nhiều ngày.
 */
export async function hashIp(ip: string, now = new Date()): Promise<string> {
  const day = new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`lien-he|${day}|${ip}`),
  );
  return [...new Uint8Array(bytes)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isContactStatus(v: string | null): v is ContactStatus {
  return v !== null && v in CONTACT_MESSAGES;
}
