// Dữ liệu HƯ CẤU sinh tự động.
import { describe, expect, it } from 'vitest';

import { buildFamilyIndex, buildViewTree, type TreeData, type TreePerson } from './family-tree';
import { CARD_H, CARD_W, layoutTree, SPOUSE_LINK_Y } from './tree-layout';

const person = (id: string, extra: Partial<TreePerson> = {}): TreePerson => ({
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
  ...extra,
});

/** Cây hư cấu ~500 người: mỗi người có 3 con, một số có 2 vợ. */
function syntheticData(target = 500): TreeData {
  const persons: TreePerson[] = [person('p0')];
  const marriages: TreeData['marriages'] = [];
  let queue = ['p0'];
  let n = 1;
  while (n < target) {
    const next: string[] = [];
    for (const parentId of queue) {
      const parent = persons.find((p) => p.id === parentId)!;
      const wives = n % 4 === 0 ? 2 : 1;
      const wifeIds: string[] = [];
      for (let w = 0; w < wives && n < target; w++) {
        const id = `w${n++}`;
        persons.push(
          person(id, { gender: 'female', inLine: false, generation: parent.generation }),
        );
        marriages.push({ a: parentId, b: id, order: w + 1 });
        wifeIds.push(id);
      }
      for (let c = 0; c < 3 && n < target; c++) {
        const id = `p${n++}`;
        const motherId = c === 2 ? null : (wifeIds[c % wifeIds.length] ?? null);
        persons.push(
          person(id, {
            generation: parent.generation + 1,
            fatherId: parentId,
            motherId,
            order: c + 1,
          }),
        );
        next.push(id);
      }
    }
    queue = next;
  }
  return { persons, marriages };
}

const overlaps = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) < CARD_W && Math.abs(a.y - b.y) < CARD_H;

describe('bố cục phả đồ', () => {
  const data = syntheticData();
  const index = buildFamilyIndex(data);
  const view = buildViewTree(index, {
    rootId: null,
    depth: Infinity,
    overrides: new Map(),
  });

  it('500 người, không thẻ nào chồng lên nhau', () => {
    const layout = layoutTree(view);
    expect(layout.cards).toHaveLength(500);
    const sorted = [...layout.cards].sort((a, b) => a.y - b.y || a.x - b.x);
    let collisions = 0;
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length && sorted[j]!.y - sorted[i]!.y < CARD_H; j++) {
        if (overlaps(sorted[i]!, sorted[j]!)) collisions++;
      }
    }
    expect(collisions).toBe(0);
    for (const c of layout.cards) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.x + CARD_W).toBeLessThanOrEqual(layout.width);
      expect(c.y + CARD_H).toBeLessThanOrEqual(layout.height);
    }
  });

  it('vợ nằm ngay cạnh chồng; mọi con có đường nối', () => {
    const layout = layoutTree(view);
    const byId = new Map(layout.cards.map((c) => [c.person.id, c]));
    for (const m of data.marriages) {
      const a = byId.get(m.a)!;
      const b = byId.get(m.b)!;
      expect(b.y).toBe(a.y);
      expect(b.x).toBeGreaterThan(a.x);
    }
    const childLinks = layout.links.filter((l) => l.kind === 'child');
    expect(childLinks).toHaveLength(data.persons.filter((p) => p.fatherId).length);
    // Thẻ dọc (góp ý mục 7): vạch vợ/chồng nằm ngang giữa chiều cao thẻ, trong khe giữa hai thẻ
    const spouseLinks = layout.links.filter((l) => l.kind === 'spouse');
    expect(spouseLinks.length).toBeGreaterThan(0);
    expect(SPOUSE_LINK_Y).toBe(CARD_H / 2);
    const cardYs = new Set(layout.cards.map((c) => c.y + SPOUSE_LINK_Y));
    for (const l of spouseLinks) {
      const m = /^M([\d.]+),([\d.]+)H([\d.]+)$/.exec(l.d)!;
      expect(cardYs.has(Number(m[2]))).toBe(true);
      expect(Number(m[3]) - Number(m[1])).toBeGreaterThan(0);
    }
  });

  it('bố cục 500 người đủ nhanh', () => {
    const start = performance.now();
    for (let i = 0; i < 10; i++) layoutTree(view);
    expect((performance.now() - start) / 10).toBeLessThan(50);
  });
});
