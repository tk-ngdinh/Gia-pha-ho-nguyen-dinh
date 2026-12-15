// POST /api/auth/doi-mat-khau — người dùng tự đổi mật khẩu (kể cả khi đang buộc đổi mật khẩu tạm).
// Better Auth kiểm tra mật khẩu hiện tại; revokeOtherSessions → huỷ MỌI phiên cũ của người này
// (phiên hiện tại được cấp lại bằng cookie mới).
import type { APIRoute } from 'astro';
import { APIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';

import { getDb } from '~/db/client';
import { user as userTable } from '~/db/schema';
import { done, fail } from '~/lib/admin/respond';
import { audit } from '~/lib/audit.server';
import { getAuth } from '~/lib/auth/auth.server';
import { checkNewPassword } from '~/lib/auth/password-policy';

export const POST: APIRoute = async ({ request, locals }) => {
  const me = locals.user;
  if (!me) return fail(request, 401, 'Cần đăng nhập.');
  const form = await request.formData();
  const current = String(form.get('mat_khau_cu') ?? '');
  const next = String(form.get('mat_khau_moi') ?? '');
  const repeat = String(form.get('nhap_lai') ?? '');

  const problem = checkNewPassword(next, repeat, { email: me.email, current });
  if (problem) return fail(request, 400, problem);

  let result;
  try {
    result = await getAuth(request).api.changePassword({
      body: { currentPassword: current, newPassword: next, revokeOtherSessions: true },
      headers: request.headers,
      returnHeaders: true,
    });
  } catch (error) {
    if (error instanceof APIError) return fail(request, 400, 'Mật khẩu hiện tại không đúng.');
    throw error;
  }
  const db = getDb();
  await db.update(userTable).set({ mustChangePassword: false }).where(eq(userTable.id, me.id));
  await audit(db, { userId: me.id, entity: 'user', entityId: me.id, action: 'password_change' });
  return done(request, '/quan-tri?tb=da-doi-mat-khau', {}, result.headers);
};

export const ALL: APIRoute = () =>
  new Response('Chỉ nhận POST.', { status: 405, headers: { Allow: 'POST' } });
