// Trạng thái phả đồ lưu trên URL để gửi link cho nhau (SPEC 5.2).
// ?view=tree|dir|list &focus=<id> &root=<id>
// Các tham số cũ depth / daughters / spouses / dir (tuỳ chọn hiển thị đã bỏ theo góp ý chủ dự án)
// bị bỏ qua: link cũ vẫn mở, và bị viết lại gọn ở lần cập nhật URL đầu tiên.

export type TreeView = 'tree' | 'dir' | 'list';

export interface TreeUrlState {
  view: TreeView;
  focus: string | null;
  root: string | null;
}

export const DEFAULT_TREE_STATE: TreeUrlState = {
  view: 'tree',
  focus: null,
  root: null,
};

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const idParam = (v: string | null) => (v && ID_PATTERN.test(v) ? v : null);

export function parseTreeUrl(search: string): TreeUrlState {
  const q = new URLSearchParams(search);
  const view = q.get('view');
  return {
    view: view === 'dir' || view === 'list' ? view : 'tree',
    focus: idParam(q.get('focus')),
    root: idParam(q.get('root')),
  };
}

/** Chỉ ghi các giá trị khác mặc định, để link ngắn gọn. */
export function serializeTreeUrl(s: TreeUrlState): string {
  const q = new URLSearchParams();
  if (s.view !== 'tree') q.set('view', s.view);
  if (s.focus) q.set('focus', s.focus);
  if (s.root) q.set('root', s.root);
  const str = q.toString();
  return str ? `?${str}` : '';
}
