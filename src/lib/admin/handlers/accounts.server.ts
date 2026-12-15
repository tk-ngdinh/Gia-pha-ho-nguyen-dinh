// Tài khoản (CHỈ admin — bảng route + middleware + bộ điều phối đều kiểm tra).
// Không có email nên không có "quên mật khẩu": admin đặt mật khẩu tạm, người dùng buộc đổi.
import { and, eq, ne } from 'drizzle-orm';

import { account, session, user, USER_ROLES, type UserRole } from '~/db/schema';
import { checkNewPassword } from '~/lib/auth/password-policy';
import { hashPassword } from '~/lib/password';

import type { AdminCtx, AdminHandler } from '../context.server';
import { FieldErrors, oneOf, text } from '../form-utils';
import { done, fail } from '../respond';

const BACK = '/quan-tri/tai-khoan';

async function targetUser(ctx: AdminCtx) {
  const form = await ctx.form();
  const id = String(form.get('user_id') ?? '');
  const [row] = await ctx.db.select().from(user).where(eq(user.id, id));
  return row ?? null;
}

/** Còn ít nhất một admin khác đang hoạt động (không bị khoá)? */
async function hasOtherActiveAdmin(ctx: AdminCtx, exceptId: string) {
  const rows = await ctx.db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.role, 'admin'), eq(user.banned, false), ne(user.id, exceptId)))
    .limit(1);
  return rows.length > 0;
}

/** Huỷ mọi phiên của một người (khoá tài khoản, đặt lại mật khẩu). */
const revokeSessions = (ctx: AdminCtx, userId: string) =>
  ctx.db.delete(session).where(eq(session.userId, userId));

const create: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const errors = new FieldErrors();
  const name = text(form, 'ten', errors, { label: 'Tên hiển thị', max: 100, required: true });
  const email = (
    text(form, 'email', errors, { label: 'Email', max: 254, required: true }) ?? ''
  ).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.add('Email không đúng dạng.');
  const role = oneOf<UserRole>(form, 'vai_tro', USER_ROLES, 'editor');
  const password = String(form.get('mat_khau') ?? '');
  const problem = checkNewPassword(password, null, { email });
  if (problem) errors.add(problem);
  if (!errors.ok) return fail(ctx.request, 400, errors.message);

  const [exists] = await ctx.db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (exists) return fail(ctx.request, 409, 'Email này đã có tài khoản.');

  const id = crypto.randomUUID();
  const hash = await hashPassword(password);
  await ctx.db.batch([
    ctx.db.insert(user).values({
      id,
      name: name!,
      email,
      emailVerified: true,
      role,
      mustChangePassword: true,
    }),
    ctx.db.insert(account).values({
      id: crypto.randomUUID(),
      accountId: id,
      providerId: 'credential',
      userId: id,
      password: hash,
    }),
  ]);
  await ctx.audit({ entity: 'user', entityId: id, action: 'create', diff: { name, email, role } });
  return done(ctx.request, `${BACK}?tb=da-tao`);
};

const ban: AdminHandler = async (ctx) => {
  const target = await targetUser(ctx);
  if (!target) return fail(ctx.request, 404, 'Không tìm thấy tài khoản.');
  if (target.id === ctx.user.id)
    return fail(ctx.request, 400, 'Không thể tự khoá tài khoản của mình.');
  if (target.role === 'admin' && !(await hasOtherActiveAdmin(ctx, target.id))) {
    return fail(ctx.request, 400, 'Không thể khoá quản trị viên cuối cùng.');
  }
  const reason = text(await ctx.form(), 'ly_do', new FieldErrors(), { label: 'Lý do', max: 300 });
  await ctx.db.batch([
    ctx.db
      .update(user)
      .set({ banned: true, banReason: reason, banExpires: null })
      .where(eq(user.id, target.id)),
    revokeSessions(ctx, target.id),
  ]);
  await ctx.audit({
    entity: 'user',
    entityId: target.id,
    action: 'ban',
    diff: { email: target.email, reason },
  });
  return done(ctx.request, `${BACK}?tb=da-khoa`);
};

const unban: AdminHandler = async (ctx) => {
  const target = await targetUser(ctx);
  if (!target) return fail(ctx.request, 404, 'Không tìm thấy tài khoản.');
  await ctx.db
    .update(user)
    .set({ banned: false, banReason: null, banExpires: null })
    .where(eq(user.id, target.id));
  await ctx.audit({
    entity: 'user',
    entityId: target.id,
    action: 'unban',
    diff: { email: target.email },
  });
  return done(ctx.request, `${BACK}?tb=da-mo-khoa`);
};

const resetPassword: AdminHandler = async (ctx) => {
  const target = await targetUser(ctx);
  if (!target) return fail(ctx.request, 404, 'Không tìm thấy tài khoản.');
  const password = String((await ctx.form()).get('mat_khau') ?? '');
  const problem = checkNewPassword(password, null, { email: target.email });
  if (problem) return fail(ctx.request, 400, problem);
  const hash = await hashPassword(password);
  const [cred] = await ctx.db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, target.id), eq(account.providerId, 'credential')));
  await ctx.db.batch([
    cred
      ? ctx.db.update(account).set({ password: hash }).where(eq(account.id, cred.id))
      : ctx.db.insert(account).values({
          id: crypto.randomUUID(),
          accountId: target.id,
          providerId: 'credential',
          userId: target.id,
          password: hash,
        }),
    ctx.db.update(user).set({ mustChangePassword: true }).where(eq(user.id, target.id)),
    revokeSessions(ctx, target.id),
  ]);
  await ctx.audit({
    entity: 'user',
    entityId: target.id,
    action: 'password_reset',
    diff: { email: target.email },
  });
  return done(ctx.request, `${BACK}?tb=da-dat-lai`);
};

const changeRole: AdminHandler = async (ctx) => {
  const target = await targetUser(ctx);
  if (!target) return fail(ctx.request, 404, 'Không tìm thấy tài khoản.');
  const role = oneOf<UserRole>(await ctx.form(), 'vai_tro', USER_ROLES, target.role);
  if (role === target.role) return done(ctx.request, BACK);
  if (target.id === ctx.user.id)
    return fail(ctx.request, 400, 'Không thể tự đổi vai trò của mình.');
  if (target.role === 'admin' && !(await hasOtherActiveAdmin(ctx, target.id))) {
    return fail(ctx.request, 400, 'Không thể hạ quyền quản trị viên cuối cùng.');
  }
  await ctx.db.update(user).set({ role }).where(eq(user.id, target.id));
  await ctx.audit({
    entity: 'user',
    entityId: target.id,
    action: 'role_change',
    diff: { email: target.email, role: [target.role, role] },
  });
  return done(ctx.request, `${BACK}?tb=da-doi-vai-tro`);
};

export const accountHandlers = {
  'tai-khoan/tao': create,
  'tai-khoan/khoa': ban,
  'tai-khoan/mo-khoa': unban,
  'tai-khoan/dat-lai-mat-khau': resetPassword,
  'tai-khoan/doi-vai-tro': changeRole,
} as const;
