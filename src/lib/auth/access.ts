// Phân quyền theo đường dẫn — kiểm tra ở SERVER (middleware), không chỉ ẩn nút.
// Từng API quản trị còn tự kiểm tra lại vai trò (src/lib/admin/route-table.ts).
// Danh tính đến từ Cloudflare Access (src/lib/auth/identity.ts), vai trò từ bảng users.

import type { UserRole } from '~/db/schema';

/** public: không cần đăng nhập; user: editor/admin; admin: chỉ admin */
export type Access = 'public' | 'user' | 'admin';

export const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function normalizePath(pathname: string): string {
  let p = pathname;
  try {
    p = decodeURIComponent(p);
  } catch {
    // giữ nguyên nếu mã hoá hỏng
  }
  p = p.toLowerCase().replace(/\/{2,}/g, '/');
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

const under = (p: string, prefix: string) => p === prefix || p.startsWith(`${prefix}/`);

export function routeAccess(pathname: string): Access {
  const p = normalizePath(pathname);
  if (under(p, '/quan-tri/tai-khoan') || under(p, '/api/quan-tri/tai-khoan')) return 'admin';
  if (under(p, '/quan-tri') || under(p, '/api/quan-tri')) return 'user';
  return 'public';
}

export interface AccessUser {
  role?: UserRole | string | null;
  banned?: boolean | null;
}

/**
 * unauthenticated: không có danh tính (thiếu/sai JWT của Cloudflare Access) → 401.
 * not-registered: email hợp lệ với Access nhưng không có trong bảng users hoặc bị khoá → 403.
 * forbidden: có tài khoản nhưng vai trò không đủ → 403.
 */
export type AccessDecision = 'ok' | 'unauthenticated' | 'not-registered' | 'forbidden';

export function decideAccess(
  access: Access,
  identified: boolean,
  user: AccessUser | null | undefined,
): AccessDecision {
  if (access === 'public') return 'ok';
  if (!identified) return 'unauthenticated';
  if (!user || user.banned) return 'not-registered';
  if (user.role !== 'admin' && user.role !== 'editor') return 'forbidden';
  if (access === 'admin' && user.role !== 'admin') return 'forbidden';
  return 'ok';
}

export const hasRole = (user: AccessUser | null | undefined, role: UserRole) =>
  Boolean(
    user &&
    !user.banned &&
    (user.role === 'admin' || (role === 'editor' && user.role === 'editor')),
  );

/**
 * CSRF: request ghi phải có Origin trùng site. Trình duyệt hiện đại luôn gửi Origin cho POST;
 * thiếu Origin thì chấp nhận `Sec-Fetch-Site: same-origin`, còn lại từ chối.
 */
export function isSameOriginWrite(request: Request): boolean {
  if (!WRITE_METHODS.has(request.method.toUpperCase())) return true;
  const site = new URL(request.url).origin;
  const origin = request.headers.get('Origin');
  if (origin !== null) return origin === site;
  return request.headers.get('Sec-Fetch-Site') === 'same-origin';
}
