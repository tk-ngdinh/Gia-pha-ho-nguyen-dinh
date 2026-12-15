// Dữ liệu HƯ CẤU — không dùng dữ liệu thật trong test/fixture.
import { describe, expect, it } from 'vitest';

import type { persons } from '~/db/schema';

import {
  ancestorsOf,
  anchorOf,
  buildFamilyIndex,
  buildSearchIndex,
  buildViewTree,
  formatLifeYears,
  searchPersons,
  TREE_PERSON_COLUMNS,
  type TreeData,
  type TreePerson,
  toTreePerson,
  type ViewNode,
} from './family-tree';

type PersonRow = typeof persons.$inferSelect;

const p = (id: string, name: string, extra: Partial<TreePerson> = {}): TreePerson => ({
  id,
  name,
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
  ...extra,
});

// Cụ Tổ (đời 1) — 3 vợ: Bà Cả, Bà Hai, Bà Ba
//   con bà Cả: Trưởng (1), Gái Cả (2, nữ)
//   con bà Hai: Thứ (1)
//   con chưa rõ mẹ: Út (order 1 — vẫn xếp sau cùng), Gái Út (nữ)
//   Trưởng — vợ: Dâu; con: Cháu Minh (đời 3) → Chắt Minh (đời 4)
//   Thứ — con: Cháu Minh (trùng tên, đời 3)
const DATA: TreeData = {
  persons: [
    p('to', 'Nguyễn Mẫu Tổ', { deathYear: '1900', living: false }),
    p('ba-ca', 'Trần Thị Cả', { gender: 'female', inLine: false }),
    p('ba-hai', 'Lê Thị Hai', { gender: 'female', inLine: false }),
    p('ba-ba', 'Phạm Thị Ba', { gender: 'female', inLine: false }),
    p('truong', 'Nguyễn Mẫu Trưởng', {
      generation: 2,
      fatherId: 'to',
      motherId: 'ba-ca',
      order: 1,
    }),
    p('gai-ca', 'Nguyễn Thị Gái Cả', {
      gender: 'female',
      generation: 2,
      fatherId: 'to',
      motherId: 'ba-ca',
      order: 2,
    }),
    p('thu', 'Nguyễn Mẫu Thứ', { generation: 2, fatherId: 'to', motherId: 'ba-hai', order: 1 }),
    p('ut', 'Nguyễn Mẫu Út', { generation: 2, fatherId: 'to', order: 1 }),
    p('gai-ut', 'Nguyễn Thị Gái Út', { gender: 'female', generation: 2, fatherId: 'to', order: 2 }),
    p('dau', 'Đỗ Thị Dâu', { gender: 'female', inLine: false }),
    p('minh-1', 'Nguyễn Mẫu Minh', { generation: 3, fatherId: 'truong', motherId: 'dau' }),
    p('minh-2', 'Nguyễn Mẫu Minh', { generation: 3, fatherId: 'thu' }),
    p('chat', 'Nguyễn Mẫu … Chắt', { generation: 4, fatherId: 'minh-1' }),
  ],
  marriages: [
    { a: 'to', b: 'ba-hai', order: 2 },
    { a: 'to', b: 'ba-ca', order: 1 },
    { a: 'to', b: 'ba-ba', order: 3 },
    { a: 'truong', b: 'dau', order: 1 },
  ],
};

const index = buildFamilyIndex(DATA);
const view = (overrides: Partial<Parameters<typeof buildViewTree>[1]> = {}) =>
  buildViewTree(index, {
    rootId: null,
    depth: Infinity,
    showDaughters: true,
    showSpouses: true,
    overrides: new Map(),
    ...overrides,
  });
const ids = (nodes: ViewNode[]) => nodes.map((n) => n.person.id);

describe('dữ liệu công khai', () => {
  const row: PersonRow = {
    id: 'x',
    fullName: 'Nguyễn Mẫu …',
    tabooName: 'Húy',
    courtesyName: null,
    gender: 'male',
    generation: 3,
    branch: 'Chi Cả',
    fatherId: null,
    motherId: null,
    fatherRelation: 'adopted',
    motherRelation: 'biological',
    birthDateSolar: '1950-03-04',
    deathDateSolar: null,
    birthDateLunar: '1950-01-16',
    birthLunarLeap: false,
    deathDateLunar: null,
    deathLunarLeap: false,
    memorialLunarMonth: null,
    memorialLunarDay: null,
    isLiving: true,
    burialPlace: null,
    biography: null,
    photoKey: null,
    birthOrder: 1,
    isInFamilyLine: true,
    showContact: false,
    phone: '0900111222',
    address: 'Địa chỉ BÍ MẬT',
    internalNote: 'GHI-CHU-NOI-BO',
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };

  it('không bao giờ chứa ghi chú nội bộ, liên lạc, ngày sinh đầy đủ', () => {
    const json = JSON.stringify(toTreePerson(row));
    for (const secret of [
      'GHI-CHU-NOI-BO',
      '0900111222',
      'BÍ MẬT',
      '1950-03-04',
      '1950-01-16',
      'Húy',
    ]) {
      expect(json).not.toContain(secret);
    }
    expect(toTreePerson(row).birthYear).toBe('1950');
  });

  it('loader chỉ đọc cột công khai', () => {
    for (const col of [
      'internalNote',
      'phone',
      'address',
      'birthDateLunar',
      'biography',
    ] as const) {
      expect(TREE_PERSON_COLUMNS as readonly string[]).not.toContain(col);
    }
  });

  it('tên có "…" giữ nguyên văn; quan hệ con nuôi được giữ', () => {
    expect(toTreePerson(row).name).toBe('Nguyễn Mẫu …');
    expect(toTreePerson(row).fatherRelation).toBe('adopted');
    expect(toTreePerson(row).motherRelation).toBeUndefined();
  });

  it('năm sinh–mất: không có năm thì chuỗi rỗng', () => {
    expect(formatLifeYears({ birthYear: null, deathYear: null })).toBe('');
    expect(formatLifeYears({ birthYear: '1920', deathYear: '1985' })).toBe('1920 – 1985');
    expect(formatLifeYears({ birthYear: null, deathYear: '1985' })).toBe('Mất 1985');
    expect(formatLifeYears({ birthYear: '1950', deathYear: null })).toBe('Sinh 1950');
  });
});

describe('cây phả đồ', () => {
  it('vợ hiện cạnh chồng theo thứ tự hôn nhân', () => {
    expect(index.spouses.get('to')!.map((s) => s.id)).toEqual(['ba-ca', 'ba-hai', 'ba-ba']);
  });

  it('con xếp theo mẹ; con chưa rõ mẹ nối vào cha, xếp sau cùng, không gán cho vợ cả', () => {
    const root = view().roots[0]!;
    expect(ids(root.children)).toEqual(['truong', 'gai-ca', 'thu', 'ut', 'gai-ut']);
    const byId = Object.fromEntries(root.children.map((c) => [c.person.id, c.parentSpouseIndex]));
    expect(byId).toEqual({ truong: 0, 'gai-ca': 0, thu: 1, ut: -1, 'gai-ut': -1 });
  });

  it('dâu/rể không thành gốc riêng', () => {
    expect(index.roots.map((r) => r.id)).toEqual(['to']);
  });

  it('tắt "Hiện con gái": ẩn con gái không có hậu duệ và đếm số đã ẩn', () => {
    const root = view({ showDaughters: false }).roots[0]!;
    expect(ids(root.children)).toEqual(['truong', 'thu', 'ut']);
    expect(root.hiddenDaughters).toBe(2);
  });

  it('mở mặc định 3 đời: đời thứ 3 thu gọn, đếm hậu duệ ẩn', () => {
    const tree = view({ depth: 3 });
    const truong = tree.roots[0]!.children[0]!;
    const minh = truong.children[0]!;
    expect(minh.expanded).toBe(false);
    expect(minh.children).toEqual([]);
    expect(minh.hiddenDescendants).toBe(1);
    expect(tree.visibleCount).toBe(8); // không tính vợ
  });

  it('mở/đóng từng nhánh ghi đè số đời', () => {
    const tree = view({
      depth: 3,
      overrides: new Map([
        ['minh-1', true],
        ['thu', false],
      ]),
    });
    const [truong, , thu] = tree.roots[0]!.children;
    expect(ids(truong!.children[0]!.children)).toEqual(['chat']);
    expect(thu!.expanded).toBe(false);
  });

  it('xem đời sau của một người', () => {
    const tree = view({ rootId: 'truong' });
    expect(ids(tree.roots)).toEqual(['truong']);
    expect(tree.visibleCount).toBe(3);
  });

  it('ẩn vợ chồng', () => {
    expect(view({ showSpouses: false }).roots[0]!.spouses).toEqual([]);
  });

  it('tổ tiên và điểm neo của dâu', () => {
    expect(ancestorsOf(index, 'chat')).toEqual(['minh-1', 'truong', 'to']);
    expect(anchorOf(index, 'dau')).toBe('truong');
    expect(anchorOf(index, 'chat')).toBe('chat');
  });
});

describe('tìm kiếm', () => {
  const entries = buildSearchIndex(index);

  it('bỏ dấu và phân biệt người trùng tên bằng đời + tên cha', () => {
    const results = searchPersons(entries, 'nguyen mau minh');
    expect(results.map((r) => r.context)).toEqual([
      'Đời 3 · con ông Nguyễn Mẫu Trưởng',
      'Đời 3 · con ông Nguyễn Mẫu Thứ',
    ]);
  });

  it('khớp từng từ, ưu tiên tên gọi', () => {
    expect(searchPersons(entries, 'minh')[0]!.person.name).toBe('Nguyễn Mẫu Minh');
    expect(searchPersons(entries, 'Đỗ thị')[0]!.context).toBe('Đời 1 · vợ ông Nguyễn Mẫu Trưởng');
    expect(searchPersons(entries, '   ')).toEqual([]);
    expect(searchPersons(entries, 'không có ai')).toEqual([]);
  });
});
