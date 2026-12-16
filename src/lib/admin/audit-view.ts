// Diễn giải một dòng nhật ký (audit_log) thành câu tiếng Việt cho trang quản trị.
import type { auditLog } from '~/db/schema';

type AuditRow = typeof auditLog.$inferSelect;

export const ENTITY_LABELS: Record<string, string> = {
  person: 'thành viên',
  marriage: 'hôn nhân',
  poem: 'văn thơ (cũ)',
  post: 'bài viết',
  donation_batch: 'đợt công đức',
  post_file: 'file trong bài',
  event: 'sự kiện',
  album: 'album',
  photo: 'ảnh',
  post_image: 'ảnh trong bài viết',
  contact_message: 'tin nhắn',
  site_settings: 'cài đặt',
  user: 'tài khoản',
  auth: 'trang quản trị',
  database: 'cơ sở dữ liệu',
};

export const ACTION_LABELS: Record<string, string> = {
  create: 'thêm',
  update: 'sửa',
  delete: 'xoá',
  import: 'nhập file',
  export: 'xuất / sao lưu',
  reorder: 'sắp xếp',
  upload: 'tải ảnh',
  access_denied: 'bị từ chối vào (email chưa được cấp quyền hoặc đã bị khoá)',
  ban: 'khoá tài khoản',
  unban: 'mở khoá tài khoản',
  role_change: 'đổi vai trò',
  mark_read: 'đánh dấu đã đọc',
};

export function formatDateTime(d: Date | number | null | undefined): string {
  if (d === null || d === undefined) return '';
  const ms = typeof d === 'number' ? d : d.getTime();
  const vn = new Date(ms + 7 * 3600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(vn.getUTCHours())}:${pad(vn.getUTCMinutes())} ${pad(vn.getUTCDate())}/${pad(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()}`;
}

/** Tên/tiêu đề trong diff (nếu có) để dòng nhật ký dễ đọc. */
function subject(diff: Record<string, unknown> | null): string {
  if (!diff) return '';
  for (const k of ['fullName', 'title', 'name', 'email']) {
    const v = diff[k];
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object' && 'to' in v && typeof (v as { to: unknown }).to === 'string') {
      return (v as { to: string }).to;
    }
  }
  return '';
}

export function parseDiff(row: Pick<AuditRow, 'diff'>): Record<string, unknown> | null {
  if (!row.diff) return null;
  try {
    const v: unknown = JSON.parse(row.diff);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Người thao tác hiện bằng email (Cloudflare Access xác nhận), lưu sẵn trong dòng nhật ký. */
export function describeAudit(
  row: Pick<AuditRow, 'actorEmail' | 'action' | 'entity' | 'diff' | 'createdAt'>,
): string {
  const who = row.actorEmail ?? 'Không rõ';
  const action = ACTION_LABELS[row.action] ?? row.action;
  const entity = ENTITY_LABELS[row.entity] ?? row.entity;
  const what = subject(parseDiff(row));
  const isAuth = row.entity === 'auth';
  return `${formatDateTime(row.createdAt)} · ${who}: ${action}${isAuth ? '' : ` ${entity}`}${what ? ` "${what}"` : ''}`;
}
