// Đọc dữ liệu phả đồ từ D1 — CHỈ chọn các cột công khai (TREE_PERSON_COLUMNS),
// nên ghi chú nội bộ, điện thoại, địa chỉ không bao giờ ra khỏi DB ở trang này.
import { getDb } from '~/db/client';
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

export async function loadTreeData(): Promise<TreeData> {
  const db = getDb();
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
