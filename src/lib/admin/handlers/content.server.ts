// Tin tức (mọi chuyên mục), sự kiện, tin nhắn liên hệ, cài đặt chung.
import { and, eq, like, ne, sql } from 'drizzle-orm';

import {
  CALENDARS,
  contactMessages,
  events,
  POST_CATEGORIES,
  posts,
  PUBLISH_STATUSES,
  siteSettings,
} from '~/db/schema';
import { changedFields } from '~/lib/audit.server';
import { coverKeyFromBody, uploadedPostImageKeys } from '~/lib/post-images';
import { htmlToPlainText, isBlankHtml, MAX_RICH_HTML, sanitizeRichHtml } from '~/lib/rich-html';
import { SITE_SETTING_KEYS, SITE_SETTING_LABELS, type SiteSettingField } from '~/lib/site-settings';

import type { AdminCtx, AdminHandler } from '../context.server';
import { checkbox, FieldErrors, id as idField, int, oneOf, slugify, text } from '../form-utils';
import { done, fail } from '../respond';

type Table = typeof posts | typeof events;

/** Lưu chung: thêm mới khi chưa có id, sửa khi có; audit kèm trường đổi. */
async function upsert<T extends Table>(
  ctx: AdminCtx,
  table: T,
  entity: string,
  existingId: string | null,
  values: Record<string, unknown>,
  listPath: string,
) {
  if (existingId) {
    const [before] = (await ctx.db
      .select()
      .from(table as typeof posts)
      .where(eq((table as typeof posts).id, existingId))) as Record<string, unknown>[];
    if (!before) return fail(ctx.request, 404, 'Không tìm thấy mục cần sửa (có thể đã bị xoá).');
    await ctx.db
      .update(table as typeof posts)
      .set(values)
      .where(eq((table as typeof posts).id, existingId));
    await ctx.audit({
      entity,
      entityId: existingId,
      action: 'update',
      diff: changedFields(before, values),
    });
    await ctx.refreshPublicCache();
    return done(ctx.request, `${listPath}/${existingId}?tb=da-luu`);
  }
  const id = crypto.randomUUID();
  await ctx.db
    .insert(table as typeof posts)
    .values({ ...(values as typeof posts.$inferInsert), id });
  await ctx.audit({ entity, entityId: id, action: 'create', diff: values });
  await ctx.refreshPublicCache();
  return done(ctx.request, `${listPath}/${id}?tb=da-tao`);
}

async function removeRow(ctx: AdminCtx, table: Table, entity: string, listPath: string) {
  const rowId = idField(await ctx.form(), 'id');
  const t = table as typeof posts;
  const [row] = rowId ? await ctx.db.select().from(t).where(eq(t.id, rowId)) : [];
  if (!row) return fail(ctx.request, 404, 'Không tìm thấy mục cần xoá.');
  await ctx.db.delete(t).where(eq(t.id, row.id));
  await ctx.audit({ entity, entityId: row.id, action: 'delete', diff: row });
  await ctx.refreshPublicCache();
  return done(ctx.request, `${listPath}?tb=da-xoa`);
}

async function slugTaken(ctx: AdminCtx, slug: string, exceptId: string | null) {
  const rows = await ctx.db
    .select({ id: posts.id })
    .from(posts)
    .where(exceptId ? and(eq(posts.slug, slug), ne(posts.id, exceptId)) : eq(posts.slug, slug))
    .limit(1);
  return rows.length > 0;
}

/** Slug chưa ai dùng: "tieu-de", "tieu-de-2", "tieu-de-3"… */
async function freeSlug(ctx: AdminCtx, base: string) {
  for (let n = 1; n < 50; n++) {
    const slug = n === 1 ? base : `${base.slice(0, 110)}-${n}`;
    if (!(await slugTaken(ctx, slug, null))) return slug;
  }
  return `${base.slice(0, 100)}-${crypto.randomUUID().slice(0, 8)}`;
}

/**
 * Xoá khỏi R2 các file do trình soạn thảo tải lên (ảnh, video, PDF/Word/Excel, ảnh trang PDF) mà
 * KHÔNG bài nào khác còn dùng (người soạn có thể chép sang bài khác). Tải lên rồi bỏ, không lưu
 * bài → mồ côi, xem DECISIONS.
 */
async function deleteUnusedPostImages(ctx: AdminCtx, candidates: string[], postId: string) {
  if (candidates.length === 0) return [];
  const others = await ctx.db
    .select({ body: posts.body, bodyFormat: posts.bodyFormat })
    .from(posts)
    .where(and(ne(posts.id, postId), like(posts.body, '%posts/%')));
  const used = new Set(others.flatMap((o) => uploadedPostImageKeys(o.body, o.bodyFormat)));
  const stale = candidates.filter((k) => !used.has(k));
  for (let i = 0; i < stale.length; i += 1000)
    await ctx.media.delete(stale.slice(i, i + 1000)).catch(() => undefined);
  return stale;
}

// ---------- Tin tức (mọi chuyên mục: Tin tức · Phả ký · Văn thơ · Công đức) ----------
/**
 * Form gọn (chủ dự án chốt): tiêu đề, mục, nội dung (HTML từ trình soạn thảo), ô "Ghim lên trang
 * chủ", và nút Lưu nháp (hanh_dong=nhap) / Đăng bài (hanh_dong=dang). Đường dẫn tự tạo từ tiêu đề
 * lúc tạo bài (sửa tiêu đề sau đó KHÔNG đổi đường dẫn để link đã gửi không chết); tóm tắt tự lấy
 * từ đầu nội dung; ngày đăng = lần đầu bấm Đăng bài.
 */
const savePost: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const e = new FieldErrors();
  const existingId = idField(form, 'id');
  const title = text(form, 'tieu_de', e, { label: 'Tiêu đề', max: 200, required: true });
  const rawBody = String(form.get('noi_dung') ?? '');
  if (rawBody.length > MAX_RICH_HTML * 2) e.add('Nội dung quá dài.');
  const body = sanitizeRichHtml(rawBody.slice(0, MAX_RICH_HTML * 2));
  if (body.length > MAX_RICH_HTML)
    e.add('Nội dung quá dài (bảng/văn bản chèn vào quá lớn). Hãy tách thành nhiều bài.');
  const publish = form.get('hanh_dong') === 'dang';
  if (publish && isBlankHtml(body)) e.add('Bài chưa có nội dung.');

  const [before] = existingId
    ? await ctx.db.select().from(posts).where(eq(posts.id, existingId))
    : [];
  if (existingId && !before) e.add('Không tìm thấy bài (có thể đã bị xoá).');
  const base = slugify(title ?? '') || 'bai-viet';
  if (!e.ok) return fail(ctx.request, before || !existingId ? 400 : 404, e.message);

  const values = {
    title: title ?? '',
    category: oneOf(form, 'muc', POST_CATEGORIES, 'tin-tuc'),
    body,
    bodyFormat: 'html' as const,
    excerpt: htmlToPlainText(body, 200) || null,
    coverKey: coverKeyFromBody(body, 'html'),
    isFeatured: checkbox(form, 'ghim'),
    status: publish ? ('published' as const) : ('draft' as const),
    publishedAt: publish ? (before?.publishedAt ?? new Date()) : (before?.publishedAt ?? null),
  };

  if (before) {
    await ctx.db.update(posts).set(values).where(eq(posts.id, before.id));
    await ctx.audit({
      entity: 'post',
      entityId: before.id,
      action: 'update',
      diff: changedFields(before, values),
    });
    const now = new Set(uploadedPostImageKeys(body, 'html'));
    const removed = uploadedPostImageKeys(before.body, before.bodyFormat).filter(
      (k) => !now.has(k),
    );
    await deleteUnusedPostImages(ctx, removed, before.id);
    await ctx.refreshPublicCache();
    return done(
      ctx.request,
      `/quan-tri/tin-tuc/${before.id}?tb=${publish ? 'da-dang' : 'da-luu-nhap'}`,
    );
  }
  const id = crypto.randomUUID();
  const slug = await freeSlug(ctx, base);
  await ctx.db.insert(posts).values({ ...values, id, slug, authorUserId: ctx.user.id });
  await ctx.audit({ entity: 'post', entityId: id, action: 'create', diff: { ...values, slug } });
  await ctx.refreshPublicCache();
  return done(ctx.request, `/quan-tri/tin-tuc/${id}?tb=${publish ? 'da-dang' : 'da-luu-nhap'}`, {
    id,
  });
};

const removePost: AdminHandler = async (ctx) => {
  const rowId = idField(await ctx.form(), 'id');
  const [row] = rowId ? await ctx.db.select().from(posts).where(eq(posts.id, rowId)) : [];
  if (!row) return fail(ctx.request, 404, 'Không tìm thấy bài cần xoá.');
  await ctx.db.delete(posts).where(eq(posts.id, row.id));
  const deletedImages = await deleteUnusedPostImages(
    ctx,
    uploadedPostImageKeys(row.body, row.bodyFormat),
    row.id,
  );
  await ctx.audit({
    entity: 'post',
    entityId: row.id,
    action: 'delete',
    diff: { ...row, deletedImages },
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, '/quan-tri/tin-tuc?tb=da-xoa');
};

// ---------- Sự kiện ----------
const DAYS_IN_SOLAR_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const saveEvent: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const e = new FieldErrors();
  const existingId = idField(form, 'id');
  const calendar = oneOf(form, 'lich', CALENDARS, 'lunar');
  const month = int(form, 'thang', e, { label: 'Tháng', min: 1, max: 12, required: true });
  const day = int(form, 'ngay', e, {
    label: 'Ngày',
    min: 1,
    max: calendar === 'lunar' ? 30 : 31,
    required: true,
  });
  if (calendar === 'solar' && month && day && day > DAYS_IN_SOLAR_MONTH[month - 1]!) {
    e.add(`Tháng ${month} dương lịch không có ngày ${day}.`);
  }
  const values = {
    title: text(form, 'tieu_de', e, { label: 'Tên sự kiện', max: 200, required: true }) ?? '',
    description: text(form, 'mo_ta', e, { label: 'Mô tả', max: 2000, multiline: true }),
    calendar,
    month: month ?? 1,
    day: day ?? 1,
    year: int(form, 'nam', e, { label: 'Năm', min: 1900, max: 2200 }),
    location: text(form, 'dia_diem', e, { label: 'Địa điểm', max: 300 }),
    status: oneOf(form, 'trang_thai', PUBLISH_STATUSES, 'published'),
  };
  if (!e.ok) return fail(ctx.request, 400, e.message);
  return upsert(ctx, events, 'event', existingId, values, '/quan-tri/su-kien');
};

// ---------- Tin nhắn liên hệ ----------
const markRead: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const msgId = idField(form, 'id');
  const read = form.get('da_doc') !== '0';
  if (!msgId) return fail(ctx.request, 400, 'Thiếu tin nhắn.');
  const res = await ctx.db
    .update(contactMessages)
    .set({ isRead: read })
    .where(eq(contactMessages.id, msgId))
    .returning({ id: contactMessages.id });
  if (res.length === 0) return fail(ctx.request, 404, 'Không tìm thấy tin nhắn.');
  await ctx.audit({
    entity: 'contact_message',
    entityId: msgId,
    action: 'update',
    diff: { isRead: read },
  });
  return done(ctx.request, '/quan-tri/lien-he');
};

const deleteMessage: AdminHandler = async (ctx) => {
  const msgId = idField(await ctx.form(), 'id');
  const [row] = msgId
    ? await ctx.db.select().from(contactMessages).where(eq(contactMessages.id, msgId))
    : [];
  if (!row) return fail(ctx.request, 404, 'Không tìm thấy tin nhắn.');
  await ctx.db.delete(contactMessages).where(eq(contactMessages.id, row.id));
  const { ipHash: _ip, ...snapshot } = row;
  await ctx.audit({
    entity: 'contact_message',
    entityId: row.id,
    action: 'delete',
    diff: snapshot,
  });
  return done(ctx.request, '/quan-tri/lien-he?tb=da-xoa');
};

// ---------- Cài đặt chung ----------
const EDITABLE_SETTINGS = (Object.keys(SITE_SETTING_KEYS) as SiteSettingField[]).filter(
  (f) => f !== 'bannerKey' && f !== 'bannerSmallKey' && f !== 'bannerOgKey',
);
const LONG_SETTINGS = new Set<SiteSettingField>(['intro']);

const saveSettings: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const e = new FieldErrors();
  const rows = EDITABLE_SETTINGS.map((field) => ({
    key: SITE_SETTING_KEYS[field],
    value:
      text(form, field, e, {
        label: SITE_SETTING_LABELS[field],
        max: LONG_SETTINGS.has(field) ? 2000 : 200,
        multiline: LONG_SETTINGS.has(field),
      }) ?? '',
  }));
  const num = (field: SiteSettingField, min: number, max: number) => {
    const v = rows.find((r) => r.key === SITE_SETTING_KEYS[field])!.value;
    if (v && !(Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max)) {
      e.add(`${SITE_SETTING_LABELS[field]} phải là số từ ${min} đến ${max}.`);
    }
  };
  num('mapLat', -90, 90);
  num('mapLng', -180, 180);
  if (!e.ok) return fail(ctx.request, 400, e.message);
  const before = await ctx.db.select().from(siteSettings);
  const old = Object.fromEntries(before.map((r) => [r.key, r.value]));
  await ctx.db.batch(
    rows.map((row) =>
      ctx.db
        .insert(siteSettings)
        .values(row)
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: sql`excluded.value`, updatedAt: new Date() },
        }),
    ) as unknown as [never],
  );
  await ctx.audit({
    entity: 'site_settings',
    action: 'update',
    diff: changedFields(old, Object.fromEntries(rows.map((r) => [r.key, r.value]))),
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, '/quan-tri/cai-dat?tb=da-luu');
};

export const contentHandlers = {
  'bai-viet/luu': savePost,
  'bai-viet/xoa': removePost,
  'su-kien/luu': saveEvent,
  'su-kien/xoa': (ctx) => removeRow(ctx, events, 'event', '/quan-tri/su-kien'),
  'lien-he/da-doc': markRead,
  'lien-he/xoa': deleteMessage,
  'cai-dat/luu': saveSettings,
} satisfies Record<string, AdminHandler>;

export { EDITABLE_SETTINGS, LONG_SETTINGS };
