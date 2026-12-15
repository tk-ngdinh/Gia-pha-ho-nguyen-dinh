// Đọc hồ sơ một thành viên cho trang công khai. Mọi dữ liệu người đều đi qua
// toPublicPerson / toTreePerson trước khi trả về (không lộ internal_note, liên lạc ẩn).
import { and, asc, eq, inArray, or } from 'drizzle-orm';

import { getDb } from '~/db/client';
import { marriages, persons, poems } from '~/db/schema';

import {
  TREE_PERSON_COLUMNS,
  type TreePerson,
  type TreePersonSource,
  toTreePerson,
} from './family-tree';
import { type PublicPerson, toPublicPerson } from './person-display';

const treeColumns = Object.fromEntries(TREE_PERSON_COLUMNS.map((c) => [c, persons[c]])) as {
  [K in (typeof TREE_PERSON_COLUMNS)[number]]: (typeof persons)[K];
};

export interface PersonProfile {
  person: PublicPerson;
  father: TreePerson | null;
  mother: TreePerson | null;
  spouses: TreePerson[];
  /** Con theo nhóm người cha/mẹ còn lại (null = chưa rõ) */
  childGroups: { otherParent: TreePerson | null; children: TreePerson[] }[];
  poems: { slug: string; title: string; genre: string }[];
}

const UUID = /^[0-9a-f-]{36}$/i;

export async function loadPersonProfile(
  id: string,
  { viewerLoggedIn = false } = {},
): Promise<PersonProfile | null> {
  if (!UUID.test(id)) return null;
  const db = getDb();
  const [row] = await db.select().from(persons).where(eq(persons.id, id)).limit(1);
  if (!row) return null;

  const [marriageRows, childRows, poemRows] = await Promise.all([
    db
      .select({ a: marriages.personAId, b: marriages.personBId, order: marriages.marriageOrder })
      .from(marriages)
      .where(or(eq(marriages.personAId, id), eq(marriages.personBId, id))),
    db
      .select(treeColumns)
      .from(persons)
      .where(or(eq(persons.fatherId, id), eq(persons.motherId, id))),
    db
      .select({ slug: poems.slug, title: poems.title, genre: poems.genre })
      .from(poems)
      .where(and(eq(poems.authorPersonId, id), eq(poems.status, 'published')))
      .orderBy(asc(poems.sortOrder)),
  ]);

  const spouseOrder = new Map(marriageRows.map((m) => [m.a === id ? m.b : m.a, m.order]));
  const relatedIds = [
    ...new Set([row.fatherId, row.motherId, ...spouseOrder.keys()].filter((x): x is string => !!x)),
  ];
  const related = relatedIds.length
    ? (
        (await db
          .select(treeColumns)
          .from(persons)
          .where(inArray(persons.id, relatedIds))) as TreePersonSource[]
      ).map(toTreePerson)
    : [];
  const byId = new Map(related.map((p) => [p.id, p]));

  const spouses = [...spouseOrder.entries()]
    .sort((x, y) => x[1] - y[1])
    .map(([sid]) => byId.get(sid))
    .filter((p): p is TreePerson => !!p);

  const children = (childRows as TreePersonSource[])
    .map(toTreePerson)
    .sort(
      (a, b) =>
        (a.order ?? 999) - (b.order ?? 999) ||
        (a.birthYear ?? '9999').localeCompare(b.birthYear ?? '9999'),
    );
  const groups = new Map<string | null, TreePerson[]>();
  for (const c of children) {
    const other = c.fatherId === id ? c.motherId : c.fatherId;
    const key = other && spouseOrder.has(other) ? other : null;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(c);
  }
  const childGroups = [
    ...spouses
      .filter((s) => groups.has(s.id))
      .map((s) => ({ otherParent: s, children: groups.get(s.id)! })),
    ...(groups.has(null) ? [{ otherParent: null, children: groups.get(null)! }] : []),
  ];

  return {
    person: toPublicPerson(row, { viewerLoggedIn }),
    father: row.fatherId ? (byId.get(row.fatherId) ?? null) : null,
    mother: row.motherId ? (byId.get(row.motherId) ?? null) : null,
    spouses,
    childGroups,
    poems: poemRows,
  };
}
