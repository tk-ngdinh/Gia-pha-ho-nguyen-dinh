// Thành viên + hôn nhân.
import { and, eq, or } from 'drizzle-orm';

import { marriages, persons } from '~/db/schema';
import { changedFields } from '~/lib/audit.server';
import { foldVietnamese } from '~/lib/vn-text';

import type { AdminCtx, AdminHandler } from '../context.server';
import { FieldErrors, id as idField, int } from '../form-utils';
import { checkParents, type ParentInfo, parsePersonForm } from '../person-form';
import { done, fail, json } from '../respond';

async function parentIndex(ctx: AdminCtx) {
  const rows = await ctx.db
    .select({
      id: persons.id,
      fatherId: persons.fatherId,
      motherId: persons.motherId,
      generation: persons.generation,
      fullName: persons.fullName,
    })
    .from(persons);
  return new Map<string, ParentInfo>(rows.map((r) => [r.id, r]));
}

const save: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const existingId = idField(form, 'id');
  const parsed = parsePersonForm(form);
  if (!parsed.values)
    return fail(ctx.request, 400, parsed.errors.join(' '), { errors: parsed.errors });
  const values = parsed.values;

  let before: typeof persons.$inferSelect | undefined;
  if (existingId) {
    [before] = await ctx.db.select().from(persons).where(eq(persons.id, existingId));
    if (!before) return fail(ctx.request, 404, 'Không tìm thấy thành viên (có thể đã bị xoá).');
  }
  const rel = checkParents(existingId, values, await parentIndex(ctx));
  if (rel.errors.length)
    return fail(ctx.request, 400, rel.errors.join(' '), { errors: rel.errors });
  const warnings = [...parsed.warnings, ...rel.warnings];
  if (warnings.length && form.get('xac_nhan') !== '1') {
    return fail(ctx.request, 409, 'Xin kiểm tra lại trước khi lưu:', {
      needConfirm: true,
      warnings,
    });
  }

  if (before) {
    await ctx.db.update(persons).set(values).where(eq(persons.id, before.id));
    await ctx.audit({
      entity: 'person',
      entityId: before.id,
      action: 'update',
      diff: changedFields(before, values),
    });
    await ctx.refreshPublicCache();
    return done(ctx.request, `/quan-tri/thanh-vien/${before.id}?tb=da-luu`);
  }
  const id = crypto.randomUUID();
  await ctx.db.insert(persons).values({ ...values, id });
  await ctx.audit({ entity: 'person', entityId: id, action: 'create', diff: values });
  await ctx.refreshPublicCache();
  return done(ctx.request, `/quan-tri/thanh-vien/${id}?tb=da-tao`);
};

const remove: AdminHandler = async (ctx) => {
  const personId = idField(await ctx.form(), 'id');
  const [row] = personId ? await ctx.db.select().from(persons).where(eq(persons.id, personId)) : [];
  if (!row) return fail(ctx.request, 404, 'Không tìm thấy thành viên.');
  // Con cái: cha/mẹ tự về trống (ON DELETE SET NULL); hôn nhân xoá theo (CASCADE)
  await ctx.db.delete(persons).where(eq(persons.id, row.id));
  if (row.photoKey) await ctx.media.delete(row.photoKey).catch(() => undefined);
  await ctx.audit({ entity: 'person', entityId: row.id, action: 'delete', diff: row });
  await ctx.refreshPublicCache();
  return done(ctx.request, '/quan-tri/thanh-vien?tb=da-xoa');
};

/** GET ?q=…: tối đa 20 người khớp tên (không dấu), kèm đời và tên cha để phân biệt trùng tên. */
const search: AdminHandler = async (ctx) => {
  const q = foldVietnamese(ctx.url.searchParams.get('q') ?? '').slice(0, 60);
  if (q.length < 1) return json({ ok: true, items: [] });
  const rows = await ctx.db
    .select({
      id: persons.id,
      fullName: persons.fullName,
      generation: persons.generation,
      gender: persons.gender,
      fatherId: persons.fatherId,
      birth: persons.birthDateSolar,
    })
    .from(persons);
  const words = q.split(' ');
  const matched = rows
    .filter((r) => {
      const name = foldVietnamese(r.fullName);
      return words.every((w) => name.includes(w));
    })
    .slice(0, 20);
  const names = new Map(rows.map((r) => [r.id, r.fullName]));
  return json({
    ok: true,
    items: matched.map((r) => ({
      id: r.id,
      fullName: r.fullName,
      generation: r.generation,
      gender: r.gender,
      fatherName: r.fatherId ? (names.get(r.fatherId) ?? null) : null,
      birthYear: r.birth?.slice(0, 4) ?? null,
    })),
  });
};

const addMarriage: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const errors = new FieldErrors();
  const personId = idField(form, 'person_id');
  const spouseId = idField(form, 'spouse_id');
  const order = int(form, 'thu_tu', errors, { label: 'Thứ tự vợ/chồng', min: 1, max: 20 }) ?? 1;
  if (!personId || !spouseId) errors.add('Cần chọn người vợ/chồng.');
  if (personId && personId === spouseId) errors.add('Không thể kết hôn với chính mình.');
  if (!errors.ok) return fail(ctx.request, 400, errors.message);
  const found = await ctx.db
    .select({ id: persons.id, gender: persons.gender })
    .from(persons)
    .where(or(eq(persons.id, personId!), eq(persons.id, spouseId!)));
  const person = found.find((p) => p.id === personId);
  if (!person || !found.some((p) => p.id === spouseId))
    return fail(ctx.request, 404, 'Không tìm thấy người được chọn.');
  // Quy ước như CSV: A = chồng, B = vợ
  const [a, b] = person.gender === 'female' ? [spouseId!, personId!] : [personId!, spouseId!];
  const [dup] = await ctx.db
    .select({ id: marriages.id })
    .from(marriages)
    .where(
      or(
        and(eq(marriages.personAId, a), eq(marriages.personBId, b)),
        and(eq(marriages.personAId, b), eq(marriages.personBId, a)),
      ),
    );
  if (dup) return fail(ctx.request, 409, 'Hai người này đã được ghi là vợ chồng.');
  const id = crypto.randomUUID();
  await ctx.db.insert(marriages).values({ id, personAId: a, personBId: b, marriageOrder: order });
  await ctx.audit({
    entity: 'marriage',
    entityId: id,
    action: 'create',
    diff: { personAId: a, personBId: b, marriageOrder: order },
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, `/quan-tri/thanh-vien/${personId}?tb=da-luu`);
};

const removeMarriage: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const marriageId = idField(form, 'id');
  const back = idField(form, 'person_id');
  const [row] = marriageId
    ? await ctx.db.select().from(marriages).where(eq(marriages.id, marriageId))
    : [];
  if (!row) return fail(ctx.request, 404, 'Không tìm thấy quan hệ vợ/chồng.');
  await ctx.db.delete(marriages).where(eq(marriages.id, row.id));
  await ctx.audit({ entity: 'marriage', entityId: row.id, action: 'delete', diff: row });
  await ctx.refreshPublicCache();
  return done(
    ctx.request,
    back ? `/quan-tri/thanh-vien/${back}?tb=da-xoa` : '/quan-tri/thanh-vien?tb=da-xoa',
  );
};

export const personHandlers = {
  'thanh-vien/luu': save,
  'thanh-vien/xoa': remove,
  'thanh-vien/tim': search,
  'hon-nhan/them': addMarriage,
  'hon-nhan/xoa': removeMarriage,
} as const;
