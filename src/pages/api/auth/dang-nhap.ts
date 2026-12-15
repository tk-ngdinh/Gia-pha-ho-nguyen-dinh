// POST /api/auth/dang-nhap — đăng nhập bằng email + mật khẩu (form thường hoặc fetch).
// Thứ tự: kiểm tra khoá (email + IP, trong D1) → Better Auth kiểm tra mật khẩu → ghi lần sai /
// xoá lần sai → audit log. Thông báo lỗi GIỐNG NHAU dù sai email hay sai mật khẩu.
import type { APIRoute } from 'astro';
import { APIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';

import { getDb } from '~/db/client';
import { user as userTable } from '~/db/schema';
import { done, fail } from '~/lib/admin/respond';
import { audit } from '~/lib/audit.server';
import { safeNextPath } from '~/lib/auth/access';
import { clientIp, getAuth } from '~/lib/auth/auth.server';
import {
  LOGIN_ERROR_MESSAGE,
  LOGIN_LOCKED_MESSAGE,
  normalizeEmail,
} from '~/lib/auth/login-throttle';
import {
  checkLoginLock,
  clearEmailFailures,
  recordLoginFailure,
  throttleKeys,
} from '~/lib/auth/login-throttle.server';
import { PASSWORD_MAX_LENGTH } from '~/lib/auth/options';

const back = (request: Request, error: 'sai' | 'tam-khoa' | 'bi-khoa' | 'loi', next: string) => {
  const message = {
    sai: LOGIN_ERROR_MESSAGE,
    'tam-khoa': LOGIN_LOCKED_MESSAGE,
    'bi-khoa': 'Tài khoản này đã bị khoá. Xin liên hệ quản trị viên.',
    loi: 'Lỗi hệ thống, xin thử lại sau.',
  }[error];
  const status = { sai: 401, 'tam-khoa': 429, 'bi-khoa': 403, loi: 500 }[error];
  const target = `/dang-nhap?loi=${error}${next !== '/quan-tri' ? `&tiep=${encodeURIComponent(next)}` : ''}`;
  if ((request.headers.get('Accept') ?? '').includes('application/json')) {
    return fail(request, status, message, { error });
  }
  return new Response(null, {
    status: 303,
    headers: { Location: target, 'Cache-Control': 'no-store' },
  });
};

export const POST: APIRoute = async ({ request, clientAddress }) => {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return back(request, 'sai', '/quan-tri');
  }
  const email = normalizeEmail(String(form.get('email') ?? ''));
  const password = String(form.get('password') ?? '');
  const next = safeNextPath(String(form.get('tiep') ?? ''));
  const db = getDb();

  try {
    const keys = await throttleKeys(email, clientIp(request, clientAddress));
    const lock = await checkLoginLock(db, keys);
    if (lock.locked) {
      await audit(db, {
        userId: null,
        entity: 'auth',
        action: 'login_blocked',
        diff: { email, until: new Date(lock.until!).toISOString() },
      });
      return back(request, 'tam-khoa', next);
    }

    // Dữ liệu vô lý: vẫn tính là một lần sai (không gọi băm để khỏi tốn CPU)
    if (!email || !password || email.length > 254 || password.length > PASSWORD_MAX_LENGTH) {
      await recordLoginFailure(db, keys);
      await audit(db, { userId: null, entity: 'auth', action: 'login_failed', diff: { email } });
      return back(request, 'sai', next);
    }

    let result;
    try {
      result = await getAuth(request).api.signInEmail({
        body: { email, password, rememberMe: true },
        headers: request.headers,
        returnHeaders: true,
      });
    } catch (error) {
      if (error instanceof APIError && (error.body as { code?: string })?.code === 'BANNED_USER') {
        // Chỉ tới được đây khi mật khẩu ĐÚNG → không làm lộ tài khoản với người không biết mật khẩu
        await audit(db, {
          userId: null,
          entity: 'auth',
          action: 'login_failed',
          diff: { email, reason: 'banned' },
        });
        return back(request, 'bi-khoa', next);
      }
      if (error instanceof APIError) {
        await recordLoginFailure(db, keys);
        await audit(db, { userId: null, entity: 'auth', action: 'login_failed', diff: { email } });
        return back(request, 'sai', next);
      }
      throw error;
    }

    const signedIn = result.response.user;
    await clearEmailFailures(db, keys);
    await audit(db, {
      userId: signedIn.id,
      entity: 'auth',
      entityId: signedIn.id,
      action: 'login_success',
    });
    const [row] = await db
      .select({ mustChange: userTable.mustChangePassword })
      .from(userTable)
      .where(eq(userTable.id, signedIn.id));
    const target = row?.mustChange ? '/quan-tri/doi-mat-khau' : next;
    return done(request, target, {}, result.headers);
  } catch (error) {
    console.error(
      '[dang-nhap]',
      error instanceof Error ? `${error.name}: ${error.message}` : error,
    );
    return back(request, 'loi', next);
  }
};

export const ALL: APIRoute = () =>
  new Response('Chỉ nhận POST.', { status: 405, headers: { Allow: 'POST' } });
