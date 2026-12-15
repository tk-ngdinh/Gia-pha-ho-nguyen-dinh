// POST /api/auth/dang-xuat — xoá phiên hiện tại (cần đăng nhập, middleware đã kiểm tra).
import type { APIRoute } from 'astro';

import { getDb } from '~/db/client';
import { done } from '~/lib/admin/respond';
import { audit } from '~/lib/audit.server';
import { getAuth } from '~/lib/auth/auth.server';

export const POST: APIRoute = async ({ request, locals }) => {
  const { headers } = await getAuth(request).api.signOut({
    headers: request.headers,
    returnHeaders: true,
  });
  if (locals.user) {
    await audit(getDb(), {
      userId: locals.user.id,
      entity: 'auth',
      entityId: locals.user.id,
      action: 'logout',
    });
  }
  return done(request, '/dang-nhap?tb=da-dang-xuat', {}, headers);
};

export const ALL: APIRoute = () =>
  new Response('Chỉ nhận POST.', { status: 405, headers: { Allow: 'POST' } });
