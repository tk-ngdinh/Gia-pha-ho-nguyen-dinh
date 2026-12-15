import { describe, expect, it } from 'vitest';

import {
  checkParents,
  isAncestorOrSelf,
  lunarInputValue,
  type ParentInfo,
  parsePersonForm,
  solarInputValue,
} from './person-form';

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ ho_ten: 'Nguyễn Đình Mẫu', doi: '3', ...fields }))
    f.set(k, v);
  return f;
};

describe('parsePersonForm', () => {
  it('thiếu họ tên / đời → lỗi', () => {
    const r = parsePersonForm(form({ ho_ten: ' ', doi: '' }));
    expect(r.values).toBeNull();
    expect(r.errors).toEqual(expect.arrayContaining(['Cần nhập họ tên.', 'Cần nhập đời thứ mấy.']));
  });
  it('nhập dương → tự quy ra âm (Tết Bính Ngọ 17/02/2026 = 1/1/2026 âm)', () => {
    const r = parsePersonForm(form({ ngay_sinh: '17/02/2026' }));
    expect(r.values).toMatchObject({
      birthDateSolar: '2026-02-17',
      birthDateLunar: '2026-01-01',
      birthLunarLeap: false,
    });
  });
  it('nhập âm → tự quy ra dương; ngày giỗ lấy theo ngày mất âm', () => {
    const r = parsePersonForm(form({ ngay_mat_am: '1/1/2027' }));
    expect(r.values).toMatchObject({
      deathDateSolar: '2027-02-06',
      deathDateLunar: '2027-01-01',
      memorialLunarMonth: 1,
      memorialLunarDay: 1,
      isLiving: false,
    });
  });
  it('dương và âm không khớp → cảnh báo (không chặn)', () => {
    const r = parsePersonForm(form({ ngay_mat: '01/03/2027', ngay_mat_am: '1/1/2027' }));
    expect(r.values).not.toBeNull();
    expect(r.warnings.join(' ')).toContain('không khớp');
  });
  it('ngày âm không tồn tại / thiếu năm → lỗi', () => {
    expect(parsePersonForm(form({ ngay_mat_am: '30/13/2026' })).errors.length).toBeGreaterThan(0);
    expect(parsePersonForm(form({ ngay_mat_am: '12/7' })).errors.join(' ')).toContain('cả năm');
  });
  it('"còn sống" mà có ngày mất → lỗi; chưa rõ + có ngày giỗ → đã mất', () => {
    expect(parsePersonForm(form({ con_song: 'con-song', ngay_mat: '2020' })).values).toBeNull();
    expect(parsePersonForm(form({ gio_thang: '3', gio_ngay: '10' })).values?.isLiving).toBe(false);
  });
  it('ngày giỗ thiếu một nửa → lỗi', () => {
    expect(parsePersonForm(form({ gio_thang: '3' })).values).toBeNull();
  });
  it('id cha/mẹ không đúng dạng bị bỏ', () => {
    expect(parsePersonForm(form({ cha_id: "x' OR 1=1" })).values?.fatherId).toBeNull();
  });
  it('điền lại ô từ giá trị đã lưu', () => {
    expect(lunarInputValue('1945-07-12', true)).toBe('12/7n/1945');
    expect(solarInputValue('1945-07-02')).toBe('02/07/1945');
    expect(solarInputValue('1945')).toBe('1945');
  });
});

describe('chặn vòng lặp tổ tiên', () => {
  // A → B → C (A là cụ, C là chắt)
  const people: ParentInfo[] = [
    { id: 'aaaaaaaa-1', fatherId: null, motherId: null, generation: 1, fullName: 'A' },
    { id: 'bbbbbbbb-2', fatherId: 'aaaaaaaa-1', motherId: null, generation: 2, fullName: 'B' },
    { id: 'cccccccc-3', fatherId: 'bbbbbbbb-2', motherId: null, generation: 3, fullName: 'C' },
  ];
  const byId = new Map(people.map((p) => [p.id, p]));
  const parentsOf = (id: string) => {
    const p = byId.get(id);
    return p ? [p.fatherId, p.motherId] : undefined;
  };
  it('isAncestorOrSelf', () => {
    expect(isAncestorOrSelf('aaaaaaaa-1', 'cccccccc-3', parentsOf)).toBe(true);
    expect(isAncestorOrSelf('cccccccc-3', 'aaaaaaaa-1', parentsOf)).toBe(false);
    expect(isAncestorOrSelf('bbbbbbbb-2', 'bbbbbbbb-2', parentsOf)).toBe(true);
  });
  it('gán chắt làm cha của cụ → lỗi', () => {
    const r = checkParents(
      'aaaaaaaa-1',
      { fatherId: 'cccccccc-3', motherId: null, generation: 1 },
      byId,
    );
    expect(r.errors.join(' ')).toContain('vòng lặp');
  });
  it('chính mình làm cha → lỗi', () => {
    expect(
      checkParents('bbbbbbbb-2', { fatherId: 'bbbbbbbb-2', motherId: null, generation: 2 }, byId)
        .errors,
    ).toHaveLength(1);
  });
  it('đời con ≠ đời cha + 1 → cảnh báo; đúng thì không', () => {
    expect(
      checkParents(null, { fatherId: 'cccccccc-3', motherId: null, generation: 6 }, byId).warnings,
    ).toHaveLength(1);
    expect(
      checkParents(null, { fatherId: 'cccccccc-3', motherId: null, generation: 4 }, byId),
    ).toEqual({ errors: [], warnings: [] });
  });
  it('cha không tồn tại → lỗi', () => {
    expect(
      checkParents(null, { fatherId: 'dddddddd-9', motherId: null, generation: 4 }, byId).errors,
    ).toHaveLength(1);
  });
});
