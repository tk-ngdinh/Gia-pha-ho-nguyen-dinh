// Middleware: (1) CSRF — request ghi phải cùng origin; (2) đọc phiên và phân quyền cho
// /quan-tri/* và /api/quan-tri/* ở server. Trang công khai chỉ đọc phiên khi trình duyệt có
// cookie phiên (khách vãng lai không tốn truy vấn D1), để người đã đăng nhập thấy liên lạc.
import { defineMiddleware } from 'astro:middleware';

import { forbidden, unauthorized } from '~/lib/admin/respond';
import { decideAccess, isSameOriginWrite, normalizePath, routeAccess } from '~/lib/auth/access';
import { readSession } from '~/lib/auth/auth.server';

const isApi = (path: string) => path.startsWith('/api/');
// Tên cookie phiên của Better Auth (thêm tiền tố __Secure- khi chạy https)
const hasSessionCookie = (request: Request) =>
  /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=/.test(request.headers.get('Cookie') ?? '');

export const onRequest = defineMiddleware(async (ctx, next) => {
  const { request, url } = ctx;
  if (!isSameOriginWrite(request)) {
    return new Response('Yêu cầu bị từ chối: không cùng nguồn gốc (CSRF).', {
      status: 403,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  const access = routeAccess(url.pathname);
  ctx.locals.user = null;
  ctx.locals.session = null;
  if (access === 'public') {
    if (!hasSessionCookie(request)) return next();
    let publicCookies: string[] = [];
    try {
      const result = await readSession(request);
      const user = result.data?.user;
      if (user && !user.banned && !user.mustChangePassword) {
        ctx.locals.user = user;
        ctx.locals.session = result.data?.session ?? null;
      }
      publicCookies = result.setCookie;
    } catch {
      // Lỗi đọc phiên ở trang công khai: coi như khách
    }
    const response = await next();
    for (const c of publicCookies) response.headers.append('Set-Cookie', c);
    if (ctx.locals.user) response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }

  let setCookie: string[] = [];
  try {
    const result = await readSession(request);
    ctx.locals.user = result.data?.user ?? null;
    ctx.locals.session = result.data?.session ?? null;
    setCookie = result.setCookie;
  } catch (error) {
    console.error('[auth] Không đọc được phiên:', error instanceof Error ? error.message : error);
    if (access === 'user' || access === 'admin') {
      return new Response('Lỗi máy chủ khi kiểm tra đăng nhập.', { status: 500 });
    }
  }

  const path = normalizePath(url.pathname);
  const decision = decideAccess(access, ctx.locals.user, path);
  if (decision === 'unauthenticated') {
    if (isApi(path)) return unauthorized();
    return ctx.redirect(`/dang-nhap?tiep=${encodeURIComponent(url.pathname + url.search)}`, 303);
  }
  if (decision === 'must-change-password') {
    if (isApi(path)) return forbidden('Cần đổi mật khẩu tạm trước khi tiếp tục.');
    return ctx.redirect('/quan-tri/doi-mat-khau', 303);
  }
  if (decision === 'forbidden') {
    if (isApi(path)) return forbidden();
    return ctx.redirect('/quan-tri?loi=khong-du-quyen', 303);
  }

  const response = await next();
  for (const c of setCookie) response.headers.append('Set-Cookie', c);
  if (access === 'user' || access === 'admin' || path === '/dang-nhap') {
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Referrer-Policy', 'same-origin');
  }
  return response;
});
