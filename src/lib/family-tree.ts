// Dữ liệu phả đồ: dạng gọn gửi xuống trình duyệt + dựng cây hiển thị (thuần, dùng được ở
// server, trình duyệt và test). Không chứa ghi chú nội bộ, liên lạc hay ngày sinh đầy đủ.
import type { persons } from '~/db/schema';

import { mediaUrl } from './media';
import { shouldUseDefaultAvatar } from './person-display';
import { foldVietnamese } from './vn-text';

type PersonRow = typeof persons.$inferSelect;

/** Các cột được phép đọc cho phả đồ công khai (không có internal_note, phone, address…). */
export const TREE_PERSON_COLUMNS = [
  'id',
  'fullName',
  'gender',
  'generation',
  'branch',
  'fatherId',
  'motherId',
  'fatherRelation',
  'motherRelation',
  'birthDateSolar',
  'deathDateSolar',
  'isLiving',
  'photoKey',
  'birthOrder',
  'isInFamilyLine',
] as const satisfies readonly (keyof PersonRow)[];

export type TreePersonSource = Pick<PersonRow, (typeof TREE_PERSON_COLUMNS)[number]>;

export interface TreePerson {
  id: string;
  name: string;
  gender: 'male' | 'female' | 'unknown';
  generation: number;
  branch: string | null;
  fatherId: string | null;
  motherId: string | null;
  /** 'adopted' | 'step' khi không phải con ruột */
  fatherRelation?: 'adopted' | 'step';
  motherRelation?: 'adopted' | 'step';
  birthYear: string | null;
  deathYear: string | null;
  /** true / false / null = chưa rõ */
  living: boolean | null;
  photo: string | null;
  order: number | null;
  inLine: boolean;
}

export interface TreeMarriage {
  a: string;
  b: string;
  order: number | null;
}

export interface TreeData {
  persons: TreePerson[];
  marriages: TreeMarriage[];
}

const yearOf = (iso: string | null) => (iso && /^\d{4}/.test(iso) ? iso.slice(0, 4) : null);

/** Chuyển một dòng DB sang dạng công khai cho phả đồ (chỉ năm sinh/mất). */
export function toTreePerson(p: TreePersonSource): TreePerson {
  const t: TreePerson = {
    id: p.id,
    name: p.fullName,
    gender: p.gender,
    generation: p.generation,
    branch: p.branch,
    fatherId: p.fatherId,
    motherId: p.motherId,
    birthYear: yearOf(p.birthDateSolar),
    deathYear: p.isLiving === true ? null : yearOf(p.deathDateSolar),
    living: p.isLiving,
    photo: shouldUseDefaultAvatar(p) || !p.photoKey ? null : mediaUrl(p.photoKey),
    order: p.birthOrder,
    inLine: p.isInFamilyLine,
  };
  if (p.fatherRelation !== 'biological') t.fatherRelation = p.fatherRelation;
  if (p.motherRelation !== 'biological') t.motherRelation = p.motherRelation;
  return t;
}

/** "1920 – 1985", "Sinh 1950", "Mất 1985"; chuỗi rỗng khi không có năm (không hiện "?–?"). */
export function formatLifeYears(p: Pick<TreePerson, 'birthYear' | 'deathYear'>): string {
  if (p.birthYear && p.deathYear) return `${p.birthYear} – ${p.deathYear}`;
  if (p.birthYear) return `Sinh ${p.birthYear}`;
  if (p.deathYear) return `Mất ${p.deathYear}`;
  return '';
}

// ---------- Chỉ mục quan hệ ----------

export interface FamilyIndex {
  byId: Map<string, TreePerson>;
  /** Vợ/chồng của một người, theo marriage_order */
  spouses: Map<string, TreePerson[]>;
  /** Con trực tiếp hiển thị dưới người này (đã sắp xếp) */
  children: Map<string, TreePerson[]>;
  roots: TreePerson[];
}

const byOrder = (a: TreePerson, b: TreePerson) =>
  (a.order ?? 999) - (b.order ?? 999) ||
  (a.birthYear ?? '9999').localeCompare(b.birthYear ?? '9999') ||
  a.name.localeCompare(b.name, 'vi');

export function buildFamilyIndex(data: TreeData): FamilyIndex {
  const byId = new Map(data.persons.map((p) => [p.id, p]));

  const marriageList = new Map<string, { person: TreePerson; order: number }[]>();
  for (const m of data.marriages) {
    const a = byId.get(m.a);
    const b = byId.get(m.b);
    if (!a || !b) continue;
    const order = m.order ?? 99;
    if (!marriageList.has(a.id)) marriageList.set(a.id, []);
    if (!marriageList.has(b.id)) marriageList.set(b.id, []);
    marriageList.get(a.id)!.push({ person: b, order });
    marriageList.get(b.id)!.push({ person: a, order });
  }
  const spouses = new Map<string, TreePerson[]>();
  for (const [id, list] of marriageList) {
    spouses.set(
      id,
      list.sort((x, y) => x.order - y.order).map((x) => x.person),
    );
  }

  // Con hiển thị dưới cha nếu cha trong họ, không thì dưới mẹ.
  const rawChildren = new Map<string, TreePerson[]>();
  const roots: TreePerson[] = [];
  for (const p of data.persons) {
    const father = p.fatherId ? byId.get(p.fatherId) : undefined;
    const mother = p.motherId ? byId.get(p.motherId) : undefined;
    const parent = father?.inLine ? father : mother?.inLine ? mother : (father ?? mother);
    if (parent) {
      if (!rawChildren.has(parent.id)) rawChildren.set(parent.id, []);
      rawChildren.get(parent.id)!.push(p);
    } else if (p.inLine || !spouses.has(p.id)) {
      roots.push(p);
    }
  }

  // Sắp con: theo thứ tự vợ/chồng (vợ cả trước), trong mỗi nhóm theo thứ tự con;
  // con không rõ mẹ/cha xếp sau cùng (không gán cho vợ cả).
  const children = new Map<string, TreePerson[]>();
  for (const [parentId, kids] of rawChildren) {
    const partnerOrder = new Map((spouses.get(parentId) ?? []).map((s, i) => [s.id, i]));
    const groupOf = (c: TreePerson) => {
      const other = c.fatherId === parentId ? c.motherId : c.fatherId;
      return other !== null && partnerOrder.has(other) ? partnerOrder.get(other)! : 1000;
    };
    children.set(
      parentId,
      [...kids].sort((x, y) => groupOf(x) - groupOf(y) || byOrder(x, y)),
    );
  }

  roots.sort((a, b) => a.generation - b.generation || byOrder(a, b));
  return { byId, spouses, children, roots };
}

/** Người kia (cha hoặc mẹ) của `child` so với `parentId`. */
export function otherParentId(child: TreePerson, parentId: string): string | null {
  return child.fatherId === parentId ? child.motherId : child.fatherId;
}

/** Tổ tiên trực hệ theo đường hiển thị (từ cha mẹ lên gốc). */
export function ancestorsOf(index: FamilyIndex, id: string): string[] {
  const result: string[] = [];
  const seen = new Set<string>([id]);
  let current = index.byId.get(id);
  while (current) {
    const father = current.fatherId ? index.byId.get(current.fatherId) : undefined;
    const mother = current.motherId ? index.byId.get(current.motherId) : undefined;
    const parent = father?.inLine ? father : mother?.inLine ? mother : (father ?? mother);
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    result.push(parent.id);
    current = parent;
  }
  return result;
}

/** Dâu/rể: người ngoài họ, hiển thị cạnh vợ/chồng. Trả id người trong họ để định vị trên cây. */
export function anchorOf(index: FamilyIndex, id: string): string {
  const p = index.byId.get(id);
  if (!p || p.inLine || p.fatherId || p.motherId) return id;
  const partner = index.spouses.get(id)?.find((s) => s.inLine);
  return partner?.id ?? id;
}

// ---------- Cây hiển thị ----------

export interface ViewOptions {
  /** id gốc ("Xem đời sau"); null = toàn bộ */
  rootId: string | null;
  /** Số đời mở sẵn tính từ gốc đang xem (Infinity = mở hết) */
  depth: number;
  showDaughters: boolean;
  showSpouses: boolean;
  /** Ghi đè mở/đóng từng người: true = mở, false = đóng */
  overrides: ReadonlyMap<string, boolean>;
}

export interface ViewNode {
  person: TreePerson;
  spouses: TreePerson[];
  children: ViewNode[];
  /** Chỉ số vợ/chồng là cha/mẹ còn lại của node này so với node cha (-1 = không rõ) */
  parentSpouseIndex: number;
  /** Có con (đang ẩn hoặc hiện) */
  hasChildren: boolean;
  expanded: boolean;
  /** Số hậu duệ đang bị thu gọn (để hiện trên nút) */
  hiddenDescendants: number;
  /** Số con gái bị ẩn do tắt "Hiện con gái" */
  hiddenDaughters: number;
}

export interface ViewTree {
  /** Gốc ảo khi có nhiều gốc */
  roots: ViewNode[];
  visibleCount: number;
}

/** Con gái không có hậu duệ trên phả đồ thì được ẩn khi tắt "Hiện con gái". */
export function isHideableDaughter(index: FamilyIndex, p: TreePerson): boolean {
  return p.gender === 'female' && p.inLine && !(index.children.get(p.id)?.length ?? 0);
}

export function buildViewTree(index: FamilyIndex, options: ViewOptions): ViewTree {
  const descendantCount = new Map<string, number>();
  const countDesc = (id: string): number => {
    const cached = descendantCount.get(id);
    if (cached !== undefined) return cached;
    descendantCount.set(id, 0); // chặn vòng lặp
    let n = 0;
    for (const c of index.children.get(id) ?? []) {
      if (!options.showDaughters && isHideableDaughter(index, c)) continue;
      n += 1 + countDesc(c.id);
    }
    descendantCount.set(id, n);
    return n;
  };

  let visibleCount = 0;
  const visiting = new Set<string>();
  const build = (person: TreePerson, level: number, parentId: string | null): ViewNode => {
    visiting.add(person.id);
    visibleCount++;
    const spouses = options.showSpouses
      ? (index.spouses.get(person.id) ?? []).filter((s) => !s.inLine)
      : [];
    const allKids = (index.children.get(person.id) ?? []).filter((c) => !visiting.has(c.id));
    const kids = options.showDaughters
      ? allKids
      : allKids.filter((c) => !isHideableDaughter(index, c));
    const hiddenDaughters = allKids.length - kids.length;
    const override = options.overrides.get(person.id);
    const expanded = kids.length > 0 && (override ?? level < options.depth - 1);

    let parentSpouseIndex = -1;
    if (parentId) {
      const other = otherParentId(person, parentId);
      const parentSpouses = options.showSpouses
        ? (index.spouses.get(parentId) ?? []).filter((s) => !s.inLine)
        : [];
      parentSpouseIndex = other ? parentSpouses.findIndex((s) => s.id === other) : -1;
    }

    const node: ViewNode = {
      person,
      spouses,
      children: expanded ? kids.map((k) => build(k, level + 1, person.id)) : [],
      parentSpouseIndex,
      hasChildren: kids.length > 0,
      expanded,
      hiddenDescendants: expanded ? 0 : countDesc(person.id),
      hiddenDaughters,
    };
    visiting.delete(person.id);
    return node;
  };

  const rootPerson = options.rootId ? index.byId.get(options.rootId) : undefined;
  const roots = rootPerson
    ? [build(rootPerson, 0, null)]
    : index.roots.map((r) => build(r, 0, null));
  return { roots, visibleCount };
}

// ---------- Tìm kiếm ----------

export interface SearchEntry {
  person: TreePerson;
  folded: string;
  /** "Đời 5 · con ông Nguyễn Đình A" / "Đời 5 · vợ ông Nguyễn Đình B" */
  context: string;
}

const parentTitle = (p: TreePerson) => (p.gender === 'female' ? 'bà' : 'ông');

export function describeRelation(index: FamilyIndex, p: TreePerson): string {
  const father = p.fatherId ? index.byId.get(p.fatherId) : undefined;
  const mother = p.motherId ? index.byId.get(p.motherId) : undefined;
  const parts = [`Đời ${p.generation}`];
  if (father) parts.push(`con ${parentTitle(father)} ${father.name}`);
  else if (mother) parts.push(`con ${parentTitle(mother)} ${mother.name}`);
  else {
    const partner = index.spouses.get(p.id)?.[0];
    if (partner)
      parts.push(
        `${p.gender === 'female' ? 'vợ' : 'chồng'} ${parentTitle(partner)} ${partner.name}`,
      );
  }
  return parts.join(' · ');
}

export function buildSearchIndex(index: FamilyIndex): SearchEntry[] {
  return [...index.byId.values()].map((person) => ({
    person,
    folded: foldVietnamese(person.name),
    context: describeRelation(index, person),
  }));
}

/** Tìm không dấu, mọi từ khoá đều phải có trong tên; khớp đầu tên/đúng tên xếp trước. */
export function searchPersons(entries: SearchEntry[], query: string, limit = 20): SearchEntry[] {
  const q = foldVietnamese(query);
  if (!q) return [];
  const tokens = q.split(' ');
  const matches = entries.filter((e) => tokens.every((t) => e.folded.includes(t)));
  const words = (s: string) => s.split(' ');
  const score = (e: SearchEntry) => {
    if (e.folded === q) return 0;
    const ws = words(e.folded);
    // Từ khoá cuối khớp với tên gọi (từ cuối) → ưu tiên
    if (ws[ws.length - 1] === tokens[tokens.length - 1]) return 1;
    if (tokens.every((t) => ws.includes(t))) return 2;
    return 3;
  };
  return matches
    .map((e) => ({ e, s: score(e) }))
    .sort(
      (a, b) =>
        a.s - b.s ||
        a.e.person.generation - b.e.person.generation ||
        a.e.person.name.localeCompare(b.e.person.name, 'vi'),
    )
    .slice(0, limit)
    .map((x) => x.e);
}

/** Danh sách chi/phái có trong dữ liệu. */
export function branchesOf(data: TreeData): string[] {
  return [...new Set(data.persons.map((p) => p.branch).filter((b): b is string => !!b))].sort(
    (a, b) => a.localeCompare(b, 'vi'),
  );
}
