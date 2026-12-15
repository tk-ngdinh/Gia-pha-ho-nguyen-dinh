// Trạng thái phả đồ lưu trên URL để gửi link cho nhau (SPEC 5.2).
// ?view=tree|dir|list &focus=<id> &root=<id> &depth=2..7|all &daughters=0 &spouses=0 &dir=h
import type { Direction } from '~/lib/tree-layout';

export type TreeView = 'tree' | 'dir' | 'list';

export interface TreeUrlState {
  view: TreeView;
  focus: string | null;
  root: string | null;
  /** Số đời mở sẵn; Infinity = tất cả */
  depth: number;
  showDaughters: boolean;
  showSpouses: boolean;
  direction: Direction;
}

export const DEFAULT_DEPTH = 3;
export const DEPTH_OPTIONS = [2, 3, 4, 5, 6, 7, Infinity] as const;

export const DEFAULT_TREE_STATE: TreeUrlState = {
  view: 'tree',
  focus: null,
  root: null,
  depth: DEFAULT_DEPTH,
  showDaughters: true,
  showSpouses: true,
  direction: 'vertical',
};

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const idParam = (v: string | null) => (v && ID_PATTERN.test(v) ? v : null);

export function parseTreeUrl(search: string): TreeUrlState {
  const q = new URLSearchParams(search);
  const view = q.get('view');
  const depthRaw = q.get('depth');
  const depthNum = Number(depthRaw);
  return {
    view: view === 'dir' || view === 'list' ? view : 'tree',
    focus: idParam(q.get('focus')),
    root: idParam(q.get('root')),
    depth:
      depthRaw === 'all'
        ? Infinity
        : Number.isInteger(depthNum) && depthNum >= 1 && depthNum <= 30
          ? depthNum
          : DEFAULT_DEPTH,
    showDaughters: q.get('daughters') !== '0',
    showSpouses: q.get('spouses') !== '0',
    direction: q.get('dir') === 'h' ? 'horizontal' : 'vertical',
  };
}

/** Chỉ ghi các giá trị khác mặc định, để link ngắn gọn. */
export function serializeTreeUrl(s: TreeUrlState): string {
  const q = new URLSearchParams();
  if (s.view !== 'tree') q.set('view', s.view);
  if (s.focus) q.set('focus', s.focus);
  if (s.root) q.set('root', s.root);
  if (s.depth !== DEFAULT_DEPTH) q.set('depth', s.depth === Infinity ? 'all' : String(s.depth));
  if (!s.showDaughters) q.set('daughters', '0');
  if (!s.showSpouses) q.set('spouses', '0');
  if (s.direction === 'horizontal') q.set('dir', 'h');
  const str = q.toString();
  return str ? `?${str}` : '';
}
