// Văn thơ, bài viết, sự kiện, tin nhắn liên hệ, cài đặt chung, xem trước markdown.
import { and, eq, ne, sql } from 'drizzle-orm';

import {
  CALENDARS,
  contactMessages,
  events,
  persons,
  poems,
  POST_CATEGORIES,
  posts,
  PUBLISH_STATUSES,
  siteSettings,
} from '~/db/schema';
import { changedFields } from '~/lib/audit.server';
import { renderMarkdown } from '~/lib/markdown';
import { SITE_SETTING_KEYS, SITE_SETTING_LABELS, type SiteSettingField } from '~/lib/site-settings';

import type { AdminCtx, AdminHandler } from '../context.server';
import {
  checkbox,
  FieldErrors,
  id as idField,
  int,
  isoDate,
  oneOf,
  slugField,
  text,
} from '../form-utils';
import { done, fail, json } from '../respond';

type Table = typeof poems | typeof posts | typeof events;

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
      .from(table as typeof poems)
      .where(eq((table as typeof poems).id, existingId))) as Record<string, unknown>[];
    if (!before) return fail(ctx.request, 404, 'Không tìm thấy mục cần sửa (có thể đã bị xoá).');
    await ctx.db
      .update(table as typeof poems)
      .set(values)
      .where(eq((table as typeof poems).id, existingId));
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
    .insert(table as typeof poems)
    .values({ ...(values as typeof poems.$inferInsert), id });
  await ctx.audit({ entity, entityId: id, action: 'create', diff: values });
  await ctx.refreshPublicCache();
  return done(ctx.request, `${listPath}/${id}?tb=da-tao`);
}

async function removeRow(ctx: AdminCtx, table: Table, entity: string, listPath: string) {
  const rowId = idField(await ctx.form(), 'id');
  const t = table as typeof poems;
  const [row] = rowId ? await ctx.db.select().from(t).where(eq(t.id, rowId)) : [];
  if (!row) return fail(ctx.request, 404, 'Không tìm thấy mục cần xoá.');
  await ctx.db.delete(t).where(eq(t.id, row.id));
  await ctx.audit({ entity, entityId: row.id, action: 'delete', diff: row });
  await ctx.refreshPublicCache();
  return done(ctx.request, `${listPath}?tb=da-xoa`);
}

async function slugTaken(
  ctx: AdminCtx,
  table: typeof poems | typeof posts,
  slug: string,
  exceptId: string | null,
) {
  const rows = await ctx.db
    .select({ id: table.id })
    .from(table)
    .where(exceptId ? and(eq(table.slug, slug), ne(table.id, exceptId)) : eq(table.slug, slug))
    .limit(1);
  return rows.length > 0;
}

// ---------- Văn thơ ----------
const savePoem: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const e = new FieldErrors();
  const existingId = idField(form, 'id');
  const title = text(form, 'tieu_de', e, { label: 'Tiêu đề', max: 200, required: true });
  const slug = slugField(form, 'slug', title, e);
  const authorPersonId = idField(form, 'tac_gia_id');
  const values = {
    title: title ?? '',
    slug,
    genre: text(form, 'the_loai', e, { label: 'Thể loại', max: 60, required: true }) ?? '',
    authorPersonId,
    authorNameText: text(form, 'tac_gia_ten', e, { label: 'Tên tác giả', max: 150 }),
    originalText: text(form, 'nguyen_tac', e, {
      label: 'Nguyên tác',
      max: 20_000,
      multiline: true,
    }),
    transliteration: text(form, 'phien_am', e, { label: 'Phiên âm', max: 20_000, multiline: true }),
    translation: text(form, 'dich_nghia', e, { label: 'Dịch nghĩa', max: 20_000, multiline: true }),
    context: text(form, 'hoan_canh', e, {
      label: 'Hoàn cảnh sáng tác',
      max: 20_000,
      multiline: true,
    }),
    composedYear: int(form, 'nam_sang_tac', e, { label: 'Năm sáng tác', min: 1, max: 2200 }),
    sortOrder: int(form, 'thu_tu', e, { label: 'Thứ tự', min: 0, max: 100_000 }) ?? 0,
    isFeatured: checkbox(form, 'noi_bat'),
    status: oneOf(form, 'trang_thai', PUBLISH_STATUSES, 'draft'),
  };
  if (!values.originalText && !values.transliteration && !values.translation) {
    e.add('Cần ít nhất một trong: nguyên tác, phiên âm, dịch nghĩa.');
  }
  if (authorPersonId) {
    const [p] = await ctx.db
      .select({ id: persons.id })
      .from(persons)
      .where(eq(persons.id, authorPersonId));
    if (!p) e.add('Không tìm thấy tác giả được chọn trong phả hệ.');
  }
  if (slug && (await slugTaken(ctx, poems, slug, existingId)))
    e.add('Đường dẫn (slug) này đã có bài khác dùng.');
  if (!e.ok) return fail(ctx.request, 400, e.message);
  return upsert(ctx, poems, 'poem', existingId, values, '/quan-tri/van-tho');
};

// ---------- Bài viết ----------
const savePost: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const e = new FieldErrors();
  const existingId = idField(form, 'id');
  const title = text(form, 'tieu_de', e, { label: 'Tiêu đề', max: 200, required: true });
  const slug = slugField(form, 'slug', title, e);
  const status = oneOf(form, 'trang_thai', PUBLISH_STATUSES, 'draft');
  const date = isoDate(form, 'ngay_dang', e, 'Ngày đăng');
  let publishedAt: Date | null = date ? new Date(`${date}T08:00:00+07:00`) : null;
  if (status === 'published' && !publishedAt) publishedAt = new Date();
  const values = {
    title: title ?? '',
    slug,
    category: oneOf(form, 'muc', POST_CATEGORIES, 'tin-tuc'),
    excerpt: text(form, 'tom_tat', e, { label: 'Tóm tắt', max: 500 }),
    body: text(form, 'noi_dung', e, { label: 'Nội dung', max: 100_000, multiline: true }) ?? '',
    isFeatured: checkbox(form, 'noi_bat'),
    status,
    publishedAt,
    ...(existingId ? {} : { authorUserId: ctx.user.id }),
  };
  if (slug && (await slugTaken(ctx, posts, slug, existingId)))
    e.add('Đường dẫn (slug) này đã có bài khác dùng.');
  if (!e.ok) return fail(ctx.request, 400, e.message);
  return upsert(ctx, posts, 'post', existingId, values, '/quan-tri/bai-viet');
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

// ---------- Xem trước markdown (dùng cùng bộ render an toàn với trang công khai) ----------
const previewMarkdown: AdminHandler = async (ctx) => {
  const source = String((await ctx.form()).get('markdown') ?? '').slice(0, 100_000);
  return json({ ok: true, html: renderMarkdown(source) });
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
  (f) => f !== 'bannerKey' && f !== 'bannerSmallKey',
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
  'van-tho/luu': savePoem,
  'van-tho/xoa': (ctx) => removeRow(ctx, poems, 'poem', '/quan-tri/van-tho'),
  'bai-viet/luu': savePost,
  'bai-viet/xoa': (ctx) => removeRow(ctx, posts, 'post', '/quan-tri/bai-viet'),
  'su-kien/luu': saveEvent,
  'su-kien/xoa': (ctx) => removeRow(ctx, events, 'event', '/quan-tri/su-kien'),
  'xem-truoc-markdown': previewMarkdown,
  'lien-he/da-doc': markRead,
  'lien-he/xoa': deleteMessage,
  'cai-dat/luu': saveSettings,
} satisfies Record<string, AdminHandler>;

export { EDITABLE_SETTINGS, LONG_SETTINGS };
