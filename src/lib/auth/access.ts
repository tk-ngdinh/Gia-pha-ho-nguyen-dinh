// Phân quyền theo đường dẫn — kiểm tra ở SERVER (middleware), không chỉ ẩn nút.
// Từng API quản trị còn tự kiểm tra lại vai trò (src/lib/admin/route-table.ts).

import type { UserRole } from '~/db/schema';

/** public: không cần phiên; optional: đọc phiên nếu có; user: editor/admin; admin: chỉ admin */
export type Access = 'public' | 'optional' | 'user' | 'admin';

export const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Đường dẫn vẫn dùng được khi tài khoản đang buộc đổi mật khẩu */
const ALLOWED_WHEN_MUST_CHANGE = new Set([
  '/quan-tri/doi-mat-khau',
  '/api/auth/doi-mat-khau',
  '/api/auth/dang-xuat',
]);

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
  if (p === '/api/auth/doi-mat-khau' || p === '/api/auth/dang-xuat') return 'user';
  if (p === '/dang-nhap' || under(p, '/api/auth')) return 'optional';
  return 'public';
}

export interface AccessUser {
  role?: UserRole | string | null;
  banned?: boolean | null;
  mustChangePassword?: boolean | null;
}

export type AccessDecision = 'ok' | 'unauthenticated' | 'forbidden' | 'must-change-password';

export function decideAccess(
  access: Access,
  user: AccessUser | null | undefined,
  pathname: string,
): AccessDecision {
  if (access === 'public' || access === 'optional') return 'ok';
  if (!user || user.banned) return 'unauthenticated';
  if (user.role !== 'admin' && user.role !== 'editor') return 'forbidden';
  if (user.mustChangePassword && !ALLOWED_WHEN_MUST_CHANGE.has(normalizePath(pathname))) {
    return 'must-change-password';
  }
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

/** Chỉ cho chuyển hướng tới đường dẫn nội bộ (chống open redirect). */
// eslint-disable-next-line no-control-regex -- cố ý tìm ký tự điều khiển trong đường dẫn
const CONTROL_CHARS = /[\u0000-\u001f]/;

export function safeNextPath(value: string | null | undefined, fallback = '/quan-tri'): string {
  if (!value) return fallback;
  const v = value.trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\') || CONTROL_CHARS.test(v)) {
    return fallback;
  }
  return v;
}
