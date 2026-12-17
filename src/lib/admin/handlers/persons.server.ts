// Thành viên + hôn nhân, cho trang "Sửa cây" (góp ý mục 11) và "Sửa nhanh".
// Lưu / xoá / thêm-bớt vợ chồng: khôi phục từ trang Thành viên cũ (đã bỏ ở 801c18a) — cùng kiểm tra
// (parsePersonForm, checkParents chặn vòng lặp tổ tiên, cảnh báo đời), cùng audit_log.
// Thêm: tạo người mới kèm quan hệ (vợ/chồng của…, cha/mẹ của…) trong MỘT batch D1.
import type { BatchItem } from 'drizzle-orm/batch';
import { and, eq, or } from 'drizzle-orm';

import { marriages, type ParentRelation, persons } from '~/db/schema';
import { auditInsert, changedFields } from '~/lib/audit.server';
import { queryTreeData } from '~/lib/family-tree-query';
import { mediaUrl } from '~/lib/media';
import { foldVietnamese } from '~/lib/vn-text';

import type { AdminCtx, AdminHandler } from '../context.server';
import { FieldErrors, id as idField, int, isUuid } from '../form-utils';
import {
  checkParents,
  lunarInputValue,
  messagesByField,
  type ParentInfo,
  parsePersonForm,
  personToForm,
  QUICK_EDIT_FIELDS,
  solarInputValue,
} from '../person-form';
import { done, fail, json } from '../respond';
import { checkNewParentOf, parentRoleOf } from '../tree-edit';

const EDIT_PAGE = '/quan-tri/sua-cay';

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

/** Lỗi kiểm tra form: 400 kèm lỗi theo từng ô */
const invalid = (ctx: AdminCtx, errors: string[]) =>
  fail(ctx.request, 400, errors.join(' '), { errors, fieldErrors: messagesByField(errors) });

/** GET ?id=…: MỌI thông tin của một người (kể cả nội bộ) để điền khung sửa + "Sửa nhanh". */
const detail: AdminHandler = async (ctx) => {
  const personId = ctx.url.searchParams.get('id') ?? '';
  const [p] = isUuid(personId)
    ? await ctx.db.select().from(persons).where(eq(persons.id, personId))
    : [];
  if (!p) return json({ ok: false, message: 'Không tìm thấy thành viên.' }, 404);
  const rows = await ctx.db
    .select()
    .from(marriages)
    .where(or(eq(marriages.personAId, p.id), eq(marriages.personBId, p.id)));
  const spouseIds = rows.map((m) => (m.personAId === p.id ? m.personBId : m.personAId));
  const related = await parentIndex(ctx);
  const label = (id: string | null) => {
    const r = id ? related.get(id) : undefined;
    return r ? `${r.fullName} (đời ${r.generation})` : null;
  };
  return json({
    ok: true,
    person: {
      id: p.id,
      fullName: p.fullName,
      generation: p.generation,
      photoUrl: p.photoKey ? mediaUrl(p.photoKey) : null,
      conSong: p.isLiving === true ? 'con-song' : p.isLiving === false ? 'da-mat' : 'chua-ro',
      ngayMat: solarInputValue(p.deathDateSolar),
      ngayMatAm: lunarInputValue(p.deathDateLunar, p.deathLunarLeap),
      gioThang: p.memorialLunarMonth,
      gioNgay: p.memorialLunarDay,
      /** Đủ các ô của form đầy đủ (tên ô → giá trị chữ) */
      form: Object.fromEntries(personToForm(p) as unknown as Iterable<[string, string]>),
      // Ngày sinh/mất: luôn trả cả hai bên để khung sửa hiện đủ
      ngaySinh: solarInputValue(p.birthDateSolar),
      ngaySinhAm: lunarInputValue(p.birthDateLunar, p.birthLunarLeap),
      fatherLabel: label(p.fatherId),
      motherLabel: label(p.motherId),
      childrenCount: [...related.values()].filter((r) => r.fatherId === p.id || r.motherId === p.id)
        .length,
      marriages: rows
        .map((m, i) => ({
          id: m.id,
          spouseId: spouseIds[i]!,
          spouseLabel: label(spouseIds[i]!) ?? '(không rõ)',
          order: m.marriageOrder,
        }))
        .sort((a, b) => a.order - b.order),
    },
  });
};

/**
 * Thêm / sửa một người, mọi trường. Người MỚI có thể kèm quan hệ (`quan_he`):
 *  - `vo-chong` + `lien_quan_id` (+ `thu_tu_vo_chong`): ghi luôn hôn nhân;
 *  - `cha-me` + `lien_quan_id`: người mới thành cha (nam) / mẹ (nữ) của người đó — chặn nếu người
 *    đó đã có cha/mẹ ở vai này hoặc sẽ tạo vòng lặp tổ tiên;
 *  - `con`: cha/mẹ đã nằm trong `cha_id` / `me_id` như form thường.
 * Có cảnh báo (đời lệch…) mà chưa `xac_nhan=1` → 409 kèm danh sách để người dùng xác nhận.
 */
const save: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const existingId = idField(form, 'id');
  const parsed = parsePersonForm(form);
  if (!parsed.values) return invalid(ctx, parsed.errors);
  const values = parsed.values;

  let before: typeof persons.$inferSelect | undefined;
  if (existingId) {
    [before] = await ctx.db.select().from(persons).where(eq(persons.id, existingId));
    if (!before) return fail(ctx.request, 404, 'Không tìm thấy thành viên (có thể đã bị xoá).');
  }
  const byId = await parentIndex(ctx);
  const rel = checkParents(existingId, values, byId);
  const errors = [...rel.errors];

  // Quan hệ kèm theo khi thêm mới
  const relation = before ? '' : String(form.get('quan_he') ?? '');
  const relatedId = idField(form, 'lien_quan_id');
  const fe = new FieldErrors();
  const spouseOrder =
    int(form, 'thu_tu_vo_chong', fe, { label: 'Thứ tự vợ/chồng', min: 1, max: 20 }) ?? 1;
  errors.push(...fe.list);
  const related = relatedId ? byId.get(relatedId) : undefined;
  if ((relation === 'vo-chong' || relation === 'cha-me') && !related)
    errors.push('Cần chọn người có quan hệ với người mới.');
  const role = parentRoleOf(values.gender ?? 'unknown');
  if (relation === 'cha-me' && related) {
    errors.push(
      ...checkNewParentOf(
        related.id,
        role,
        { fatherId: values.fatherId ?? null, motherId: values.motherId ?? null },
        byId,
      ),
    );
  }
  if (errors.length) return invalid(ctx, errors);

  const warnings = [...parsed.warnings, ...rel.warnings];
  if (relation === 'cha-me' && related && values.generation !== related.generation - 1) {
    warnings.push(
      `Đời ${values.generation} khác đời người con − 1 (${related.fullName} thuộc đời ${related.generation}).`,
    );
  }
  if (warnings.length && form.get('xac_nhan') !== '1') {
    return fail(ctx.request, 409, 'Xin kiểm tra lại trước khi lưu:', {
      needConfirm: true,
      warnings,
      fieldWarnings: messagesByField(warnings),
    });
  }

  const actor = { userId: ctx.user.id, actorEmail: ctx.user.email };
  if (before) {
    await ctx.db.batch([
      ctx.db.update(persons).set(values).where(eq(persons.id, before.id)),
      auditInsert(ctx.db, {
        ...actor,
        entity: 'person',
        entityId: before.id,
        action: 'update',
        diff: changedFields(before, values),
      }),
    ]);
    await ctx.refreshPublicCache();
    return done(ctx.request, `${EDIT_PAGE}?nguoi=${before.id}&tb=da-luu`, {
      id: before.id,
      warnings,
    });
  }

  const id = crypto.randomUUID();
  const statements: BatchItem<'sqlite'>[] = [
    ctx.db.insert(persons).values({ ...values, id }),
    auditInsert(ctx.db, {
      ...actor,
      entity: 'person',
      entityId: id,
      action: 'create',
      diff: values,
    }),
  ];
  if (relation === 'vo-chong' && related) {
    // Quy ước như CSV: A = chồng, B = vợ
    const [a, b] = values.gender === 'female' ? [related.id, id] : [id, related.id];
    const marriageId = crypto.randomUUID();
    const m = { personAId: a, personBId: b, marriageOrder: spouseOrder };
    statements.push(
      ctx.db.insert(marriages).values({ id: marriageId, ...m }),
      auditInsert(ctx.db, {
        ...actor,
        entity: 'marriage',
        entityId: marriageId,
        action: 'create',
        diff: m,
      }),
    );
  }
  if (relation === 'cha-me' && related && role) {
    const set =
      role === 'father'
        ? { fatherId: id, fatherRelation: relationOf(form) }
        : { motherId: id, motherRelation: relationOf(form) };
    statements.push(
      ctx.db.update(persons).set(set).where(eq(persons.id, related.id)),
      auditInsert(ctx.db, {
        ...actor,
        entity: 'person',
        entityId: related.id,
        action: 'update',
        diff: { [role === 'father' ? 'fatherId' : 'motherId']: [null, id] },
      }),
    );
  }
  await ctx.db.batch(statements as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
  await ctx.refreshPublicCache();
  return done(ctx.request, `${EDIT_PAGE}?nguoi=${id}&tb=da-tao`, { id, warnings });
};

const relationOf = (form: FormData): ParentRelation => {
  const v = String(form.get('quan_he_voi_con') ?? '');
  return v === 'adopted' || v === 'step' ? v : 'biological';
};

/** Xoá một người: con cái mất liên kết cha/mẹ (ON DELETE SET NULL), hôn nhân xoá theo (CASCADE). */
const remove: AdminHandler = async (ctx) => {
  const personId = idField(await ctx.form(), 'id');
  const [row] = personId ? await ctx.db.select().from(persons).where(eq(persons.id, personId)) : [];
  if (!row) return fail(ctx.request, 404, 'Không tìm thấy thành viên.');
  await ctx.db.batch([
    ctx.db.delete(persons).where(eq(persons.id, row.id)),
    auditInsert(ctx.db, {
      userId: ctx.user.id,
      actorEmail: ctx.user.email,
      entity: 'person',
      entityId: row.id,
      action: 'delete',
      diff: row,
    }),
  ]);
  if (row.photoKey) await ctx.media.delete(row.photoKey).catch(() => undefined);
  await ctx.refreshPublicCache();
  return done(ctx.request, `${EDIT_PAGE}?tb=da-xoa`, { id: row.id });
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
  return done(ctx.request, `${EDIT_PAGE}?nguoi=${personId}&tb=da-luu`, { id });
};

/** Đổi thứ tự vợ/chồng (vợ cả = 1…) */
const marriageOrder: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const errors = new FieldErrors();
  const marriageId = idField(form, 'id');
  const order = int(form, 'thu_tu', errors, {
    label: 'Thứ tự vợ/chồng',
    min: 1,
    max: 20,
    required: true,
  });
  if (!errors.ok || order === null) return fail(ctx.request, 400, errors.message);
  const [row] = marriageId
    ? await ctx.db.select().from(marriages).where(eq(marriages.id, marriageId))
    : [];
  if (!row) return fail(ctx.request, 404, 'Không tìm thấy quan hệ vợ/chồng.');
  await ctx.db.update(marriages).set({ marriageOrder: order }).where(eq(marriages.id, row.id));
  await ctx.audit({
    entity: 'marriage',
    entityId: row.id,
    action: 'update',
    diff: { marriageOrder: [row.marriageOrder, order] },
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, `${EDIT_PAGE}?tb=da-luu`, { id: row.id });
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
    back ? `${EDIT_PAGE}?nguoi=${back}&tb=da-xoa` : `${EDIT_PAGE}?tb=da-xoa`,
  );
};

/**
 * "Sửa nhanh một người": chỉ đổi tình trạng còn sống / đã mất, ngày mất (dương hoặc âm, tự quy
 * đổi) và ngày giỗ. Kiểm tra bằng đúng parsePersonForm của form đầy đủ.
 */
const quickEdit: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const personId = idField(form, 'id');
  const [before] = personId
    ? await ctx.db.select().from(persons).where(eq(persons.id, personId))
    : [];
  if (!before) return fail(ctx.request, 404, 'Không tìm thấy thành viên (có thể đã bị xoá).');
  const merged = personToForm(before);
  for (const k of QUICK_EDIT_FIELDS) merged.set(k, String(form.get(k) ?? ''));
  const parsed = parsePersonForm(merged);
  if (!parsed.values)
    return fail(ctx.request, 400, parsed.errors.join(' '), { errors: parsed.errors });
  const v = parsed.values;
  const values = {
    isLiving: v.isLiving,
    deathDateSolar: v.deathDateSolar,
    deathDateLunar: v.deathDateLunar,
    deathLunarLeap: v.deathLunarLeap,
    memorialLunarMonth: v.memorialLunarMonth,
    memorialLunarDay: v.memorialLunarDay,
  };
  await ctx.db.update(persons).set(values).where(eq(persons.id, before.id));
  await ctx.audit({
    entity: 'person',
    entityId: before.id,
    action: 'update',
    diff: changedFields(before, values),
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, `${EDIT_PAGE}?nguoi=${before.id}&tb=da-luu`, {
    warnings: parsed.warnings,
  });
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

/** GET: dữ liệu cây (cùng dạng /pha-do) để vẽ lại sau khi lưu, không tải lại trang. */
const treeData: AdminHandler = async (ctx) => json({ ok: true, data: await queryTreeData(ctx.db) });

export const personHandlers = {
  'thanh-vien/chi-tiet': detail,
  'thanh-vien/luu': save,
  'thanh-vien/xoa': remove,
  'thanh-vien/sua-nhanh': quickEdit,
  'thanh-vien/tim': search,
  'hon-nhan/them': addMarriage,
  'hon-nhan/thu-tu': marriageOrder,
  'hon-nhan/xoa': removeMarriage,
  'cay/du-lieu': treeData,
} as const;
