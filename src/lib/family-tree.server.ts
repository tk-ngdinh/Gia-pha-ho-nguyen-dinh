// Đọc dữ liệu phả đồ từ D1 — CHỈ chọn các cột công khai (TREE_PERSON_COLUMNS),
// nên ghi chú nội bộ, điện thoại, địa chỉ không bao giờ ra khỏi DB ở trang này.
import { getDb } from '~/db/client';
import type { TreeData } from './family-tree';
import { queryTreeData } from './family-tree-query';

export function loadTreeData(): Promise<TreeData> {
  return queryTreeData(getDb());
}
