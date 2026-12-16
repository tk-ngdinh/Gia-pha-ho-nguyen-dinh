// Thành viên: tìm, xem nhanh, sửa nhanh (trang Thành viên riêng đã bỏ — sửa hàng loạt bằng CSV).
import { eq } from 'drizzle-orm';

import { persons } from '~/db/schema';
import { changedFields } from '~/lib/audit.server';
import { mediaUrl } from '~/lib/media';
import { foldVietnamese } from '~/lib/vn-text';

import type { AdminHandler } from '../context.server';
import { id as idField, isUuid } from '../form-utils';
import {
  lunarInputValue,
  parsePersonForm,
  personToForm,
  QUICK_EDIT_FIELDS,
  solarInputValue,
} from '../person-form';
import { done, fail, json } from '../respond';

/** GET ?id=…: thông tin để điền form "Sửa nhanh" (trang Nhập / xuất). */
const detail: AdminHandler = async (ctx) => {
  const personId = ctx.url.searchParams.get('id') ?? '';
  const [p] = isUuid(personId)
    ? await ctx.db.select().from(persons).where(eq(persons.id, personId))
    : [];
  if (!p) return json({ ok: false, message: 'Không tìm thấy thành viên.' }, 404);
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
    },
  });
};

/**
 * "Sửa nhanh một người" (thay trang Thành viên đã bỏ): chỉ đổi tình trạng còn sống / đã mất,
 * ngày mất (dương hoặc âm, tự quy đổi) và ngày giỗ. Kiểm tra bằng đúng parsePersonForm của form
 * đầy đủ cũ: ghép bản ghi hiện có + các ô vừa sửa rồi chỉ ghi các cột thuộc nhóm này.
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
  return done(ctx.request, `/quan-tri/nhap-csv?tb=da-luu#sua-nhanh`, {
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

export const personHandlers = {
  'thanh-vien/chi-tiet': detail,
  'thanh-vien/sua-nhanh': quickEdit,
  'thanh-vien/tim': search,
} as const;
