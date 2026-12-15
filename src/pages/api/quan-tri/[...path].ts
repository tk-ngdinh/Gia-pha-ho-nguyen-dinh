// Bộ điều phối MỌI API quản trị. Middleware đã kiểm tra đăng nhập theo đường dẫn; ở đây kiểm tra
// LẠI vai trò theo bảng route (phòng khi quy tắc đường dẫn bị sửa sai) rồi mới gọi handler.
import type { APIRoute } from 'astro';

import { createAdminCtx, type AdminHandler } from '~/lib/admin/context.server';
import { accountHandlers } from '~/lib/admin/handlers/accounts.server';
import { contentHandlers } from '~/lib/admin/handlers/content.server';
import { donationHandlers } from '~/lib/admin/handlers/donations.server';
import { importExportHandlers } from '~/lib/admin/handlers/import-export.server';
import { mediaHandlers } from '~/lib/admin/handlers/media.server';
import { personHandlers } from '~/lib/admin/handlers/persons.server';
import { fail, forbidden, json, unauthorized } from '~/lib/admin/respond';
import { ADMIN_ROUTES, type AdminRouteKey, isAdminRouteKey } from '~/lib/admin/route-table';
import { hasRole, normalizePath } from '~/lib/auth/access';
import { invalidate } from '~/lib/edge-cache.server';
import { SITEMAP_CACHE_KEY } from '~/lib/sitemap';

/** Kiểu buộc mỗi khoá trong bảng route có đúng một handler và ngược lại. */
const HANDLERS: Record<AdminRouteKey, AdminHandler> = {
  ...accountHandlers,
  ...contentHandlers,
  ...donationHandlers,
  ...importExportHandlers,
  ...mediaHandlers,
  ...personHandlers,
};

export const ALL: APIRoute = async ({ params, request, locals }) => {
  const key = normalizePath(`/${params.path ?? ''}`).slice(1);
  if (!isAdminRouteKey(key)) return json({ ok: false, message: 'Không có chức năng này.' }, 404);
  const spec = ADMIN_ROUTES[key];
  const user = locals.user;
  if (!user || user.banned) return unauthorized();
  if (!hasRole(user, spec.role)) return forbidden();
  if (request.method !== spec.method) {
    return new Response(`Chỉ nhận ${spec.method}.`, {
      status: 405,
      headers: { Allow: spec.method },
    });
  }
  try {
    const res = await HANDLERS[key](createAdminCtx(request, user));
    // Mọi thao tác ghi thành công đều có thể đổi danh sách URL công khai → làm mới sitemap
    if (spec.method === 'POST' && res.status < 400) await invalidate(SITEMAP_CACHE_KEY);
    return res;
  } catch (error) {
    // Không in dữ liệu người dùng nhập; chỉ tên lỗi + thông điệp hệ thống
    console.error(
      `[quan-tri/${key}]`,
      error instanceof Error ? `${error.name}: ${error.message.slice(0, 300)}` : 'lỗi',
    );
    return fail(request, 500, 'Lỗi hệ thống, chưa lưu được. Xin thử lại sau.');
  }
};
