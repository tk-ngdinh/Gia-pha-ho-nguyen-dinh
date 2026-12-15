// Nhật ký thay đổi (audit_log): ai làm gì, lúc nào. Ghi cho mọi thêm/sửa/xoá, đăng nhập
// thành công/thất bại, khoá/mở tài khoản. Không bao giờ ghi mật khẩu hay chuỗi băm.
import type { Db } from '~/db/client';
import { auditLog } from '~/db/schema';

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'import'
  | 'export'
  | 'upload'
  | 'reorder'
  | 'login_success'
  | 'login_failed'
  | 'login_blocked'
  | 'logout'
  | 'password_change'
  | 'password_reset'
  | 'ban'
  | 'unban'
  | 'role_change';

export interface AuditEntry {
  userId: string | null;
  entity: string;
  entityId?: string | null;
  action: AuditAction;
  diff?: unknown;
}

const SECRET_FIELDS = new Set(['password', 'token', 'accessToken', 'refreshToken', 'idToken']);

/** Bỏ trường nhạy cảm và giá trị quá dài trước khi ghi. */
export function sanitizeDiff(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value.length > 2000 ? `${value.slice(0, 2000)}…` : value;
  if (Array.isArray(value))
    return depth > 4 ? '[…]' : value.slice(0, 200).map((v) => sanitizeDiff(v, depth + 1));
  if (typeof value === 'object') {
    if (depth > 4) return '{…}';
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([k]) => !SECRET_FIELDS.has(k))
        .map(([k, v]) => [k, sanitizeDiff(v, depth + 1)]),
    );
  }
  return value;
}

/** Các trường đổi giá trị: `{ field: [cũ, mới] }`. */
export function changedFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const key of Object.keys(after)) {
    if (key === 'updatedAt' || key === 'createdAt') continue;
    const a = before[key] instanceof Date ? (before[key] as Date).getTime() : before[key];
    const b = after[key] instanceof Date ? (after[key] as Date).getTime() : after[key];
    if ((a ?? null) !== (b ?? null)) out[key] = [before[key] ?? null, after[key] ?? null];
  }
  return out;
}

export function auditInsert(db: Db, entry: AuditEntry) {
  return db.insert(auditLog).values({
    userId: entry.userId,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    action: entry.action,
    diff: entry.diff === undefined ? null : JSON.stringify(sanitizeDiff(entry.diff)),
  });
}

export async function audit(db: Db, entry: AuditEntry) {
  await auditInsert(db, entry);
}
