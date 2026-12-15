// Middleware: (1) CSRF — request ghi phải cùng origin; (2) xác thực + phân quyền cho
// /quan-tri/* và /api/quan-tri/* ở server.
//
// Đăng nhập do Cloudflare Access đảm nhận (mã PIN qua email). Access gắn JWT vào header
// `Cf-Access-Jwt-Assertion`; ở đây kiểm tra chữ ký (JWKS của team domain), aud, iss, exp —
// không tin header nào khác. Thiếu/sai JWT → 401, kể cả khi request đi thẳng tới *.workers.dev
// (bỏ qua Access). Email hợp lệ nhưng không có trong bảng users hoặc bị khoá → 403.
// Trang công khai không cần đăng nhập và không tốn truy vấn xác thực nào.
import { defineMiddleware } from 'astro:middleware';
import { eq } from 'drizzle-orm';

import { getDb } from '~/db/client';
import { users } from '~/db/schema';
import { forbidden, json } from '~/lib/admin/respond';
import { audit } from '~/lib/audit.server';
import { decideAccess, isSameOriginWrite, normalizePath, routeAccess } from '~/lib/auth/access';
import { resolveIdentity } from '~/lib/auth/identity';
import { getIdentitySettings } from '~/lib/secrets.server';

const isApi = (path: string) => path.startsWith('/api/');

const PRIVATE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'same-origin',
};

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Trang báo lỗi ngắn cho trình duyệt (API thì trả JSON). */
function denied(path: string, status: 401 | 403 | 500, title: string, message: string) {
  if (isApi(path)) return json({ ok: false, message }, status, PRIVATE_HEADERS);
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title><style>body{font:19px/1.6 system-ui,sans-serif;background:#FBF7EF;color:#2b1d14;max-width:40rem;margin:3rem auto;padding:0 1rem}a{display:inline-block;min-height:48px;padding:.6rem 1.2rem;border-radius:.6rem;background:#8B1E1E;color:#fff;text-decoration:none}</style></head><body><h1>${escapeHtml(title)}</h1><p role="alert">${escapeHtml(message)}</p><p><a href="/">Về trang chủ</a></p></body></html>`;
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...PRIVATE_HEADERS },
  });
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  const { request, url } = ctx;
  if (!isSameOriginWrite(request)) {
    return new Response('Yêu cầu bị từ chối: không cùng nguồn gốc (CSRF).', {
      status: 403,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  ctx.locals.user = null;
  const access = routeAccess(url.pathname);
  if (access === 'public') return next();

  const path = normalizePath(url.pathname);
  const identity = await resolveIdentity(request, getIdentitySettings());
  if (identity.kind === 'misconfigured') {
    console.error(`[access] Thiếu cấu hình: ${identity.missing.join(', ')}`);
    return denied(
      path,
      500,
      'Chưa cấu hình đăng nhập',
      `Máy chủ chưa được cấu hình Cloudflare Access (thiếu ${identity.missing.join(', ')}). Xem docs/DEPLOY.md.`,
    );
  }

  let user = null;
  if (identity.kind === 'ok') {
    const db = getDb();
    [user] = await db.select().from(users).where(eq(users.email, identity.email)).limit(1);
    if (!user || user.banned) {
      try {
        await audit(db, {
          userId: user?.id ?? null,
          actorEmail: identity.email,
          entity: 'auth',
          action: 'access_denied',
          diff: { path, reason: user ? 'banned' : 'not_registered' },
        });
      } catch {
        // không chặn phản hồi vì lỗi ghi nhật ký
      }
    }
  }

  const decision = decideAccess(access, identity.kind === 'ok', user);
  if (decision === 'unauthenticated') {
    return denied(
      path,
      401,
      'Cần đăng nhập',
      'Trang quản trị chỉ mở qua địa chỉ chính thức của website (đăng nhập bằng mã PIN gửi qua email).',
    );
  }
  if (decision === 'not-registered') {
    return denied(
      path,
      403,
      'Chưa được cấp quyền',
      'Email này chưa được cấp quyền quản trị hoặc đã bị khoá. Vui lòng liên hệ quản trị viên của dòng họ.',
    );
  }
  ctx.locals.user = user ?? null;
  if (decision === 'forbidden') {
    if (isApi(path)) return forbidden();
    return ctx.redirect('/quan-tri?loi=khong-du-quyen', 303);
  }

  const response = await next();
  for (const [k, v] of Object.entries(PRIVATE_HEADERS)) response.headers.set(k, v);
  return response;
});
