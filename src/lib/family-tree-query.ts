// Truy vấn dữ liệu phả đồ CÔNG KHAI (chỉ cột TREE_PERSON_COLUMNS) từ một kết nối D1 truyền vào —
// không import `cloudflare:workers`, nên handler quản trị + unit test dùng được.
import type { Db } from '~/db/client';
import { marriages, persons } from '~/db/schema';

import {
  TREE_PERSON_COLUMNS,
  type TreeData,
  type TreePersonSource,
  toTreePerson,
} from './family-tree';

const personColumns = Object.fromEntries(TREE_PERSON_COLUMNS.map((c) => [c, persons[c]])) as {
  [K in (typeof TREE_PERSON_COLUMNS)[number]]: (typeof persons)[K];
};

export async function queryTreeData(db: Db): Promise<TreeData> {
  const [personRows, marriageRows] = await Promise.all([
    db.select(personColumns).from(persons),
    db
      .select({ a: marriages.personAId, b: marriages.personBId, order: marriages.marriageOrder })
      .from(marriages),
  ]);
  return {
    persons: (personRows as TreePersonSource[]).map(toTreePerson),
    marriages: marriageRows,
  };
}
