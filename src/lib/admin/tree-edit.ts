// Trang "Sửa cây" (góp ý mục 11): đề xuất giá trị khi thêm thành viên theo quan hệ, và kiểm tra
// khi thêm CHA/MẸ cho một người có sẵn. Module thuần (không D1), dùng ở trình duyệt, server và test.
import type { FamilyIndex, TreePerson } from '~/lib/family-tree';

import { isAncestorOrSelf, type ParentInfo } from './person-form';

/** Kiểu quan hệ chọn khi thêm người mới */
export type NewRelation = 'none' | 'child' | 'spouse' | 'parent';

export const NEW_RELATION_LABELS: Record<NewRelation, string> = {
  child: 'Con của …',
  spouse: 'Vợ / chồng của …',
  parent: 'Cha / mẹ của …',
  none: 'Chưa nối với ai',
};

export interface Suggestion {
  generation: number | null;
  birthOrder: number | null;
  branch: string | null;
  inLine: boolean;
  gender: TreePerson['gender'] | null;
  /** Thứ tự vợ/chồng đề xuất (chỉ khi thêm vợ/chồng) */
  spouseOrder: number | null;
}

const EMPTY: Suggestion = {
  generation: null,
  birthOrder: null,
  branch: null,
  inLine: true,
  gender: null,
  spouseOrder: null,
};

/** Mọi con (ruột/nuôi/riêng) có cha hoặc mẹ là `parentId` — không chỉ con hiển thị dưới người đó */
export function childrenOf(index: FamilyIndex, parentId: string): TreePerson[] {
  return [...index.byId.values()].filter((p) => p.fatherId === parentId || p.motherId === parentId);
}

/**
 * Thêm CON: đời = đời cha (không có cha thì mẹ) + 1; thứ tự con = lớn nhất trong các con của cặp
 * cha/mẹ đã chọn + 1 (số tiếp theo); chi/phái theo cha (hoặc mẹ). Người mới là người trong họ nếu
 * cha hoặc mẹ là người trong họ.
 */
export function suggestChild(
  index: FamilyIndex,
  fatherId: string | null,
  motherId: string | null,
): Suggestion {
  const father = fatherId ? index.byId.get(fatherId) : undefined;
  const mother = motherId ? index.byId.get(motherId) : undefined;
  const ref = father ?? mother;
  if (!ref) return EMPTY;
  const siblings = [...index.byId.values()].filter(
    (p) => (father && p.fatherId === father.id) || (!father && mother && p.motherId === mother.id),
  );
  const maxOrder = siblings.reduce((m, p) => Math.max(m, p.order ?? 0), 0);
  return {
    ...EMPTY,
    generation: ref.generation + 1,
    birthOrder: Math.max(maxOrder, siblings.length) + 1,
    branch: father?.branch ?? mother?.branch ?? null,
    inLine: Boolean(father?.inLine || mother?.inLine),
  };
}

/**
 * Thêm VỢ/CHỒNG: cùng đời người kia, mặc định là dâu/rể (ngoài dòng họ), giới tính ngược lại,
 * thứ tự vợ/chồng = số vợ/chồng hiện có + 1.
 */
export function suggestSpouse(index: FamilyIndex, personId: string | null): Suggestion {
  const p = personId ? index.byId.get(personId) : undefined;
  if (!p) return { ...EMPTY, inLine: false };
  const gender = p.gender === 'male' ? 'female' : p.gender === 'female' ? 'male' : null;
  return {
    ...EMPTY,
    generation: p.generation,
    inLine: false,
    gender,
    spouseOrder: (index.spouses.get(p.id)?.length ?? 0) + 1,
  };
}

/**
 * Thêm CHA/MẸ cho một người: đời = đời người con − 1 (không dưới 1). Cha của người trong họ là
 * người trong họ, cùng chi; mẹ mặc định là dâu (ngoài dòng họ). `role` theo giới tính đã chọn.
 */
export function suggestParent(
  index: FamilyIndex,
  childId: string | null,
  role: 'father' | 'mother' | null,
): Suggestion {
  const c = childId ? index.byId.get(childId) : undefined;
  if (!c) return EMPTY;
  const fatherSide = role !== 'mother';
  return {
    ...EMPTY,
    generation: Math.max(1, c.generation - 1),
    inLine: fatherSide && c.inLine,
    branch: fatherSide ? c.branch : null,
    gender: role === 'mother' ? 'female' : role === 'father' ? 'male' : null,
  };
}

/** Giới tính → vai cha/mẹ của người mới khi thêm "Cha / mẹ của …" */
export function parentRoleOf(gender: string): 'father' | 'mother' | null {
  return gender === 'male' ? 'father' : gender === 'female' ? 'mother' : null;
}

/**
 * Kiểm tra gán người MỚI (chưa có id, cha/mẹ riêng là `newFatherId`/`newMotherId`) làm cha hoặc mẹ
 * của `childId`: lỗi nếu người con không tồn tại, đã có cha/mẹ ở vai đó, hoặc người con lại là tổ
 * tiên của người mới (sẽ tạo vòng lặp tổ tiên).
 */
export function checkNewParentOf(
  childId: string,
  role: 'father' | 'mother' | null,
  newParents: { fatherId: string | null; motherId: string | null },
  byId: Map<string, ParentInfo>,
): string[] {
  const child = byId.get(childId);
  if (!child) return ['Không tìm thấy người con được chọn.'];
  if (!role) return ['Chọn giới tính Nam hoặc Nữ để biết người mới là cha hay mẹ.'];
  const errors: string[] = [];
  const current = role === 'father' ? child.fatherId : child.motherId;
  if (current) {
    const name = byId.get(current)?.fullName ?? 'một người khác';
    errors.push(
      `${child.fullName} đã có ${role === 'father' ? 'cha' : 'mẹ'} (${name}). Bỏ ${role === 'father' ? 'cha' : 'mẹ'} cũ trong khung sửa của ${child.fullName} trước.`,
    );
  }
  const NEW = '__nguoi-moi__';
  const parentsOf = (id: string) => {
    if (id === NEW) return [newParents.fatherId, newParents.motherId];
    const p = byId.get(id);
    return p ? [p.fatherId, p.motherId] : undefined;
  };
  if (isAncestorOrSelf(childId, NEW, parentsOf)) {
    errors.push(
      `Không thể thêm làm ${role === 'father' ? 'cha' : 'mẹ'} của ${child.fullName}: cha/mẹ đã chọn cho người mới lại là ${child.fullName} hoặc con cháu của ${child.fullName} — sẽ tạo vòng lặp tổ tiên.`,
    );
  }
  return errors;
}
