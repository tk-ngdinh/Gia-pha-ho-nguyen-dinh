// Bố cục phả đồ bằng d3-hierarchy (Reingold–Tilford) với khối "gia đình" rộng hẹp khác nhau:
// mỗi khối = người trong họ + các vợ/chồng xếp cạnh nhau. Thuần, không đụng DOM.
import { hierarchy, tree } from 'd3-hierarchy';

import type { TreePerson, ViewNode, ViewTree } from './family-tree';

export const CARD_W = 184;
export const CARD_H = 96;
export const SPOUSE_GAP = 14;
const SIBLING_GAP = 24;
const COUSIN_GAP = 40;
const LEVEL_GAP_V = 72;
const LEVEL_GAP_H = 96;

export type Direction = 'vertical' | 'horizontal';

export interface CardBox {
  person: TreePerson;
  /** id người trong họ của khối (bằng person.id nếu không phải vợ/chồng) */
  ownerId: string;
  isSpouse: boolean;
  x: number;
  y: number;
  node: ViewNode;
}

export interface ToggleBox {
  id: string;
  x: number;
  y: number;
  expanded: boolean;
  hidden: number;
}

export interface TreeLayout {
  cards: CardBox[];
  links: { key: string; d: string; kind: 'child' | 'spouse' }[];
  toggles: ToggleBox[];
  width: number;
  height: number;
}

interface Datum {
  node: ViewNode | null;
  children: Datum[];
}

const PADDING = 48;

export function layoutTree(view: ViewTree, direction: Direction = 'vertical'): TreeLayout {
  const vertical = direction === 'vertical';
  const toDatum = (n: ViewNode): Datum => ({ node: n, children: n.children.map(toDatum) });
  const rootDatum: Datum =
    view.roots.length === 1
      ? toDatum(view.roots[0]!)
      : { node: null, children: view.roots.map(toDatum) };

  const spouseCount = (d: Datum) => d.node?.spouses.length ?? 0;
  /** Bề rộng khối theo chiều xếp anh em (ngang khi cây dọc, dọc khi cây ngang) */
  const breadth = (d: Datum) => {
    const n = spouseCount(d);
    return vertical ? CARD_W * (1 + n) + SPOUSE_GAP * n : CARD_H * (1 + n) + SPOUSE_GAP * n;
  };

  const root = hierarchy(rootDatum);
  const levelSize = vertical ? CARD_H + LEVEL_GAP_V : CARD_W + LEVEL_GAP_H;
  tree<Datum>()
    .nodeSize([1, levelSize])
    .separation(
      (a, b) =>
        (breadth(a.data) + breadth(b.data)) / 2 +
        (a.parent === b.parent ? SIBLING_GAP : COUSIN_GAP),
    )(root);

  const virtualRoot = rootDatum.node === null;
  const depthOffset = virtualRoot ? 1 : 0;
  const nodes = root.descendants().filter((d) => d.data.node !== null);

  let minB = Infinity;
  let maxB = -Infinity;
  let maxDepth = 0;
  for (const d of nodes) {
    const half = breadth(d.data) / 2;
    minB = Math.min(minB, d.x! - half);
    maxB = Math.max(maxB, d.x! + half);
    maxDepth = Math.max(maxDepth, d.depth - depthOffset);
  }
  if (nodes.length === 0) return { cards: [], links: [], toggles: [], width: 0, height: 0 };

  /** Toạ độ góc trên-trái của khối */
  const unitOrigin = (d: (typeof nodes)[number]) => {
    const b = d.x! - breadth(d.data) / 2 - minB + PADDING;
    const l = (d.depth - depthOffset) * levelSize + PADDING;
    return vertical ? { x: b, y: l } : { x: l, y: b };
  };
  /** Vị trí thẻ thứ i trong khối (0 = người trong họ) */
  const slot = (o: { x: number; y: number }, i: number) =>
    vertical
      ? { x: o.x + i * (CARD_W + SPOUSE_GAP), y: o.y }
      : { x: o.x, y: o.y + i * (CARD_H + SPOUSE_GAP) };

  const cards: CardBox[] = [];
  const links: TreeLayout['links'] = [];
  const toggles: ToggleBox[] = [];
  const origins = new Map<string, { x: number; y: number }>();

  for (const d of nodes) {
    const node = d.data.node!;
    const o = unitOrigin(d);
    origins.set(node.person.id, o);
    cards.push({
      person: node.person,
      ownerId: node.person.id,
      isSpouse: false,
      ...slot(o, 0),
      node,
    });
    node.spouses.forEach((s, i) => {
      const pos = slot(o, i + 1);
      cards.push({ person: s, ownerId: node.person.id, isSpouse: true, ...pos, node });
      // Nối vợ/chồng: đoạn ngắn qua khe giữa hai thẻ liền kề
      const prev = slot(o, i);
      const key = `s-${node.person.id}-${s.id}`;
      links.push(
        vertical
          ? { key, kind: 'spouse', d: `M${prev.x + CARD_W},${o.y + CARD_H / 2}H${pos.x}` }
          : { key, kind: 'spouse', d: `M${o.x + CARD_W / 2},${prev.y + CARD_H}V${pos.y}` },
      );
    });

    if (node.hasChildren) {
      // Nút nằm hẳn ngoài thẻ (tâm cách mép 18px) để không che chữ
      const t = vertical
        ? { x: o.x + CARD_W / 2, y: o.y + CARD_H + 18 }
        : { x: o.x + CARD_W + 18, y: o.y + CARD_H / 2 };
      toggles.push({
        id: node.person.id,
        ...t,
        expanded: node.expanded,
        hidden: node.hiddenDescendants,
      });
    }
  }

  // Đường nối cha/mẹ → con: con của vợ/chồng thứ k xuất phát từ khe trước thẻ người đó;
  // con chưa rõ mẹ/cha xuất phát ngay dưới thẻ người trong họ.
  for (const d of nodes) {
    if (!d.parent || d.parent.data.node === null) continue;
    const parent = d.parent.data.node!;
    const po = origins.get(parent.person.id)!;
    const co = origins.get(d.data.node!.person.id)!;
    const k = d.data.node!.parentSpouseIndex;
    const key = `c-${parent.person.id}-${d.data.node!.person.id}`;
    if (vertical) {
      const sx = k >= 0 ? slot(po, k + 1).x - SPOUSE_GAP / 2 : po.x + CARD_W / 2;
      const sy = k >= 0 ? po.y + CARD_H / 2 : po.y + CARD_H;
      const cx = co.x + CARD_W / 2;
      const midY = co.y - LEVEL_GAP_V / 2 + 6;
      links.push({ key, kind: 'child', d: `M${sx},${sy}V${midY}H${cx}V${co.y}` });
    } else {
      const sy = k >= 0 ? slot(po, k + 1).y - SPOUSE_GAP / 2 : po.y + CARD_H / 2;
      const sx = k >= 0 ? po.x + CARD_W / 2 : po.x + CARD_W;
      const cy = co.y + CARD_H / 2;
      const midX = co.x - LEVEL_GAP_H / 2 + 6;
      links.push({ key, kind: 'child', d: `M${sx},${sy}H${midX}V${cy}H${co.x}` });
    }
  }

  const span = maxB - minB + PADDING * 2;
  const depthSpan = maxDepth * levelSize + (vertical ? CARD_H : CARD_W) + PADDING * 2 + 24;
  return {
    cards,
    links,
    toggles,
    width: vertical ? span : depthSpan,
    height: vertical ? depthSpan : span,
  };
}
