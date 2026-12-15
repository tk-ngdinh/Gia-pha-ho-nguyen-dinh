// Tài khoản (CHỈ admin — bảng route + middleware + bộ điều phối đều kiểm tra).
// Đăng nhập do Cloudflare Access lo (mã PIN qua email); ở đây chỉ quản lý email nào được vào
// trang quản trị, với vai trò gì, và khoá/mở. Khoá có hiệu lực ngay ở request kế tiếp (mỗi
// request đều tra bảng users). Không có mật khẩu, không có phiên.
import { and, eq, ne } from 'drizzle-orm';

import { users, USER_ROLES, type UserRole } from '~/db/schema';

import type { AdminCtx, AdminHandler } from '../context.server';
import { FieldErrors, oneOf, text } from '../form-utils';
import { done, fail } from '../respond';

const BACK = '/quan-tri/tai-khoan';
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function targetUser(ctx: AdminCtx) {
  const id = String((await ctx.form()).get('user_id') ?? '');
  const [row] = await ctx.db.select().from(users).where(eq(users.id, id));
  return row ?? null;
}

/** Còn ít nhất một admin khác đang hoạt động (không bị khoá)? */
async function hasOtherActiveAdmin(ctx: AdminCtx, exceptId: string) {
  const rows = await ctx.db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'admin'), eq(users.banned, false), ne(users.id, exceptId)))
    .limit(1);
  return rows.length > 0;
}

const create: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const errors = new FieldErrors();
  const name = text(form, 'ten', errors, { label: 'Tên hiển thị', max: 100 });
  const email = (
    text(form, 'email', errors, { label: 'Email', max: 254, required: true }) ?? ''
  ).toLowerCase();
  if (email && !EMAIL_PATTERN.test(email)) errors.add('Email không đúng dạng.');
  const role = oneOf<UserRole>(form, 'vai_tro', USER_ROLES, 'editor');
  if (!errors.ok) return fail(ctx.request, 400, errors.message);

  const [exists] = await ctx.db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (exists) return fail(ctx.request, 409, 'Email này đã có trong danh sách.');
  const id = crypto.randomUUID();
  await ctx.db.insert(users).values({ id, email, name, role });
  await ctx.audit({ entity: 'user', entityId: id, action: 'create', diff: { email, name, role } });
  return done(ctx.request, `${BACK}?tb=da-tao`);
};

const ban: AdminHandler = async (ctx) => {
  const target = await targetUser(ctx);
  if (!target) return fail(ctx.request, 404, 'Không tìm thấy tài khoản.');
  if (target.id === ctx.user.id) {
    return fail(ctx.request, 400, 'Không thể tự khoá tài khoản của mình.');
  }
  if (target.role === 'admin' && !(await hasOtherActiveAdmin(ctx, target.id))) {
    return fail(ctx.request, 400, 'Không thể khoá quản trị viên cuối cùng.');
  }
  await ctx.db.update(users).set({ banned: true }).where(eq(users.id, target.id));
  await ctx.audit({
    entity: 'user',
    entityId: target.id,
    action: 'ban',
    diff: { email: target.email },
  });
  return done(ctx.request, `${BACK}?tb=da-khoa`);
};

const unban: AdminHandler = async (ctx) => {
  const target = await targetUser(ctx);
  if (!target) return fail(ctx.request, 404, 'Không tìm thấy tài khoản.');
  await ctx.db.update(users).set({ banned: false }).where(eq(users.id, target.id));
  await ctx.audit({
    entity: 'user',
    entityId: target.id,
    action: 'unban',
    diff: { email: target.email },
  });
  return done(ctx.request, `${BACK}?tb=da-mo-khoa`);
};

const changeRole: AdminHandler = async (ctx) => {
  const target = await targetUser(ctx);
  if (!target) return fail(ctx.request, 404, 'Không tìm thấy tài khoản.');
  const role = oneOf<UserRole>(await ctx.form(), 'vai_tro', USER_ROLES, target.role);
  if (role === target.role) return done(ctx.request, BACK);
  if (target.id === ctx.user.id) {
    return fail(ctx.request, 400, 'Không thể tự đổi vai trò của mình.');
  }
  if (target.role === 'admin' && !(await hasOtherActiveAdmin(ctx, target.id))) {
    return fail(ctx.request, 400, 'Không thể hạ quyền quản trị viên cuối cùng.');
  }
  await ctx.db.update(users).set({ role }).where(eq(users.id, target.id));
  await ctx.audit({
    entity: 'user',
    entityId: target.id,
    action: 'role_change',
    diff: { email: target.email, role: [target.role, role] },
  });
  return done(ctx.request, `${BACK}?tb=da-doi-vai-tro`);
};

/**
 * Xoá hẳn một tài khoản (góp ý mục 8). Chỉ tài khoản ĐÃ KHOÁ (khoá trước rồi mới xoá, tránh bấm
 * nhầm), không tự xoá mình, không xoá quản trị viên đang hoạt động cuối cùng. Khoá ngoại tới
 * `users.id` (audit_log, posts, donation_batches) đều ON DELETE SET NULL; audit_log còn giữ
 * `actor_email` nên nhật ký và bài viết cũ không mất.
 */
const remove: AdminHandler = async (ctx) => {
  const target = await targetUser(ctx);
  if (!target) return fail(ctx.request, 404, 'Không tìm thấy tài khoản.');
  if (target.id === ctx.user.id) {
    return fail(ctx.request, 400, 'Không thể tự xoá tài khoản của mình.');
  }
  if (!target.banned) {
    return fail(ctx.request, 400, 'Chỉ xoá được tài khoản đã khoá. Hãy khoá tài khoản trước.');
  }
  if (target.role === 'admin' && !(await hasOtherActiveAdmin(ctx, target.id))) {
    return fail(ctx.request, 400, 'Không thể xoá quản trị viên cuối cùng.');
  }
  await ctx.db.delete(users).where(eq(users.id, target.id));
  await ctx.audit({
    entity: 'user',
    entityId: target.id,
    action: 'delete',
    diff: { email: target.email, name: target.name, role: target.role },
  });
  return done(ctx.request, `${BACK}?tb=da-xoa-tai-khoan`);
};

export const accountHandlers = {
  'tai-khoan/tao': create,
  'tai-khoan/khoa': ban,
  'tai-khoan/mo-khoa': unban,
  'tai-khoan/doi-vai-tro': changeRole,
  'tai-khoan/xoa': remove,
} satisfies Record<string, AdminHandler>;
