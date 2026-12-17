import { describe, expect, it } from 'vitest';

import { buildFamilyIndex, type TreePerson } from '~/lib/family-tree';

import type { ParentInfo } from './person-form';
import {
  checkNewParentOf,
  parentRoleOf,
  suggestChild,
  suggestParent,
  suggestSpouse,
} from './tree-edit';

const person = (id: string, over: Partial<TreePerson> = {}): TreePerson => ({
  id,
  name: `Người ${id}`,
  gender: 'male',
  generation: 1,
  branch: null,
  fatherId: null,
  motherId: null,
  birthYear: null,
  deathYear: null,
  living: null,
  photo: null,
  order: null,
  inLine: true,
  ...over,
});

// A (đời 1) — vợ B (dâu); con C (thứ 2), D (thứ 1); C có vợ E
const index = buildFamilyIndex({
  persons: [
    person('A', { branch: 'Chi Cả' }),
    person('B', { gender: 'female', inLine: false }),
    person('C', { generation: 2, fatherId: 'A', motherId: 'B', order: 2, branch: 'Chi Cả' }),
    person('D', { generation: 2, fatherId: 'A', motherId: 'B', order: 1, gender: 'female' }),
    person('E', { generation: 2, gender: 'female', inLine: false }),
  ],
  marriages: [
    { a: 'A', b: 'B', order: 1 },
    { a: 'C', b: 'E', order: 1 },
  ],
});

describe('đề xuất khi thêm thành viên', () => {
  it('con: đời cha + 1, thứ tự con tiếp theo, cùng chi, trong họ', () => {
    expect(suggestChild(index, 'A', 'B')).toMatchObject({
      generation: 2,
      birthOrder: 3,
      branch: 'Chi Cả',
      inLine: true,
    });
    // Chưa có con nào → thứ tự 1
    expect(suggestChild(index, 'C', 'E')).toMatchObject({ generation: 3, birthOrder: 1 });
    // Chỉ chọn mẹ (dâu): đời mẹ + 1, theo con của mẹ
    expect(suggestChild(index, null, 'B')).toMatchObject({ generation: 2, birthOrder: 3 });
    // Không chọn ai → không đề xuất
    expect(suggestChild(index, null, null).generation).toBeNull();
  });

  it('thứ tự con không nhỏ hơn số con hiện có khi các con chưa ghi thứ tự', () => {
    const idx = buildFamilyIndex({
      persons: [
        person('P'),
        person('K1', { generation: 2, fatherId: 'P' }),
        person('K2', { generation: 2, fatherId: 'P' }),
      ],
      marriages: [],
    });
    expect(suggestChild(idx, 'P', null).birthOrder).toBe(3);
  });

  it('vợ/chồng: cùng đời, ngoài dòng họ, giới tính ngược lại, thứ tự tiếp theo', () => {
    expect(suggestSpouse(index, 'A')).toMatchObject({
      generation: 1,
      inLine: false,
      gender: 'female',
      spouseOrder: 2,
    });
    expect(suggestSpouse(index, 'D')).toMatchObject({ gender: 'male', spouseOrder: 1 });
  });

  it('cha/mẹ: đời con − 1; cha trong họ cùng chi, mẹ là dâu', () => {
    expect(suggestParent(index, 'A', 'father')).toMatchObject({
      generation: 1,
      inLine: true,
      branch: 'Chi Cả',
      gender: 'male',
    });
    expect(suggestParent(index, 'C', 'mother')).toMatchObject({
      generation: 1,
      inLine: false,
      branch: null,
      gender: 'female',
    });
    expect(parentRoleOf('male')).toBe('father');
    expect(parentRoleOf('unknown')).toBeNull();
  });
});

describe('thêm cha/mẹ cho người có sẵn: chặn vòng lặp tổ tiên', () => {
  const info = (id: string, fatherId: string | null = null, motherId: string | null = null) => ({
    id,
    fatherId,
    motherId,
    generation: 1,
    fullName: `Người ${id}`,
  });
  const byId = new Map<string, ParentInfo>(
    [info('A'), info('C', 'A'), info('G', 'C'), info('X')].map((p) => [p.id, p]),
  );

  it('hợp lệ: A chưa có cha, người mới không có cha/mẹ', () => {
    expect(checkNewParentOf('A', 'father', { fatherId: null, motherId: null }, byId)).toEqual([]);
  });

  it('người con đã có cha → lỗi, nêu tên cha cũ', () => {
    const errs = checkNewParentOf('C', 'father', { fatherId: null, motherId: null }, byId);
    expect(errs.join(' ')).toContain('đã có cha (Người A)');
  });

  it('cha của người mới là con cháu của người con → vòng lặp', () => {
    // Thêm cha cho A, nhưng cha của người mới lại là G (cháu của A)
    const errs = checkNewParentOf('A', 'father', { fatherId: 'G', motherId: null }, byId);
    expect(errs.join(' ')).toContain('vòng lặp');
    // Chính A
    expect(
      checkNewParentOf('A', 'father', { fatherId: 'A', motherId: null }, byId).join(' '),
    ).toContain('vòng lặp');
    // Người không liên quan thì được
    expect(checkNewParentOf('A', 'father', { fatherId: 'X', motherId: null }, byId)).toEqual([]);
  });

  it('chưa chọn giới tính / người con không tồn tại → lỗi', () => {
    expect(checkNewParentOf('A', null, { fatherId: null, motherId: null }, byId)).toHaveLength(1);
    expect(checkNewParentOf('Z', 'father', { fatherId: null, motherId: null }, byId)).toEqual([
      'Không tìm thấy người con được chọn.',
    ]);
  });
});
