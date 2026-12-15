// Nhật ký thay đổi (audit_log): ai (email từ Cloudflare Access) làm gì, lúc nào. Ghi mọi
// thêm/sửa/xoá, nhập/xuất, khoá/mở tài khoản, đổi vai trò, và lần bị từ chối vào trang quản trị
// (email hợp lệ với Access nhưng chưa được cấp quyền / bị khoá).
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
  | 'access_denied'
  | 'ban'
  | 'unban'
  | 'role_change';

export interface AuditEntry {
  userId: string | null;
  /** Email người thao tác (giữ lại kể cả khi tài khoản bị xoá) */
  actorEmail?: string | null;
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
    actorEmail: entry.actorEmail ?? null,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    action: entry.action,
    diff: entry.diff === undefined ? null : JSON.stringify(sanitizeDiff(entry.diff)),
  });
}

export async function audit(db: Db, entry: AuditEntry) {
  await auditInsert(db, entry);
}
