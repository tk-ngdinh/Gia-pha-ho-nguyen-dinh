// Phả đồ (SPEC 5.2): ba chế độ Cây · Thư mục · Danh sách, tìm nhanh dùng chung,
// trạng thái lưu trên URL. Dữ liệu nhận từ server đã lọc công khai (TreeData).
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  ancestorsOf,
  anchorOf,
  branchesOf,
  buildFamilyIndex,
  buildSearchIndex,
  buildViewTree,
  describeRelation,
  formatLifeYears,
  DIRECTORY_OPEN_DEPTH,
  type TreeData,
  type TreePerson,
  type ViewNode,
} from '~/lib/family-tree';
import { LIVING_STATUS_LABELS, livingStatus } from '~/lib/person-display';
import { layoutTree } from '~/lib/tree-layout';

import DirectoryView from './DirectoryView';
import ListView from './ListView';
import { Avatar } from './PersonCard';
import SearchBox from './SearchBox';
import TreeCanvas, { type CanvasCommand } from './TreeCanvas';
import { parseTreeUrl, serializeTreeUrl, type TreeUrlState, type TreeView } from './url-state';

const TABS: { id: TreeView; label: string }[] = [
  { id: 'tree', label: 'Cây' },
  { id: 'dir', label: 'Thư mục' },
  { id: 'list', label: 'Danh sách' },
];

export default function FamilyTreeApp({ json }: { json: string }) {
  const data = useMemo(() => JSON.parse(json) as TreeData, [json]);
  const index = useMemo(() => buildFamilyIndex(data), [data]);
  const entries = useMemo(() => buildSearchIndex(index), [index]);
  const branches = useMemo(() => branchesOf(data), [data]);

  const [state, setState] = useState<TreeUrlState>(() => {
    const s = parseTreeUrl(typeof location === 'undefined' ? '' : location.search);
    return {
      ...s,
      focus: s.focus && index.byId.has(s.focus) ? s.focus : null,
      root: s.root && index.byId.has(s.root) ? s.root : null,
    };
  });
  const [overrides, setOverrides] = useState<Map<string, boolean>>(() => {
    // Mở sẵn đường tới người trong link chia sẻ
    const m = new Map<string, boolean>();
    if (state.focus)
      for (const a of ancestorsOf(index, anchorOf(index, state.focus))) m.set(a, true);
    return m;
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // ?q= từ ô tìm ở trang chủ: chỉ dùng lúc mở trang (URL được viết lại không còn q)
  const [initialQuery] = useState(() =>
    typeof location === 'undefined'
      ? ''
      : (new URLSearchParams(location.search).get('q') ?? '').slice(0, 100),
  );
  const [command, setCommand] = useState<CanvasCommand>(() => ({
    kind: state.focus ? 'focus' : 'fit',
    id: state.focus,
    nonce: 0,
  }));
  const issue = (kind: CanvasCommand['kind'], id: string | null = null) =>
    setCommand((c) => ({ kind, id, nonce: c.nonce + 1 }));

  // URL ← state
  useEffect(() => {
    const url = `${location.pathname}${serializeTreeUrl(state)}`;
    if (url !== `${location.pathname}${location.search}`) history.replaceState(null, '', url);
  }, [state]);

  // Cây: luôn mở toàn bộ các đời, không thu gọn (góp ý chủ dự án mục 3).
  // Thư mục: mở sẵn DIRECTORY_OPEN_DEPTH đời, mở/đóng từng nhánh bằng `overrides`.
  // Mỗi chế độ chỉ dựng phần mình cần; mở/đóng nhánh ở Thư mục không dựng lại bố cục cây.
  const treeView = useMemo(
    () =>
      state.view === 'tree'
        ? buildViewTree(index, { rootId: state.root, depth: Infinity, overrides: NO_OVERRIDES })
        : null,
    [index, state.view, state.root],
  );
  const dirView = useMemo(
    () =>
      state.view === 'dir'
        ? buildViewTree(index, { rootId: state.root, depth: DIRECTORY_OPEN_DEPTH, overrides })
        : null,
    [index, state.view, state.root, overrides],
  );
  const layout = useMemo(() => (treeView ? layoutTree(treeView) : null), [treeView]);
  const visibleCount = (treeView ?? dirView)?.visibleCount;

  const update = (patch: Partial<TreeUrlState>) => {
    setState((s) => ({ ...s, ...patch }));
    issue('fit');
  };

  const toggle = useCallback(
    (id: string) => {
      setOverrides((prev) => {
        const next = new Map(prev);
        const node = dirView ? findNode(dirView.roots, id) : undefined;
        next.set(id, !(node?.expanded ?? false));
        return next;
      });
    },
    [dirView],
  );

  const focusPerson = useCallback(
    (id: string) => {
      const anchor = anchorOf(index, id);
      const ancestors = ancestorsOf(index, anchor);
      setOverrides((prev) => {
        const next = new Map(prev);
        for (const a of ancestors) next.set(a, true);
        return next;
      });
      setState((s) => ({
        ...s,
        view: 'tree',
        focus: id,
        root: s.root && (s.root === anchor || ancestors.includes(s.root)) ? s.root : null,
      }));
      setSelectedId(null);
      issue('focus', id);
    },
    [index],
  );

  const selected = selectedId ? index.byId.get(selectedId) : undefined;
  const rootPerson = state.root ? index.byId.get(state.root) : undefined;

  // Panel khi bấm vào một người: ngăn kéo dưới đáy (mobile), hộp nổi góc phải khung cây (desktop)
  const panel = (selected: TreePerson) => (
    <div
      role="dialog"
      aria-label={`Thông tin ${selected.name}`}
      className="fixed inset-x-0 bottom-0 z-40 border-t-4 border-son bg-card p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:top-3 sm:right-16 sm:bottom-auto sm:w-96 sm:border sm:border-t-4 sm:border-x-gold/55 sm:border-b-gold/55"
    >
      <div className="mb-3 flex items-start gap-3">
        <Avatar person={selected} className="size-14" />
        <div className="min-w-0 flex-1">
          <p className="font-serif text-xl font-bold">{selected.name}</p>
          <p className="text-wood">{describeRelation(index, selected)}</p>
          <p className="text-wood">
            {formatLifeYears(selected) || 'Chưa có năm sinh/mất'} · Tình trạng:{' '}
            {LIVING_STATUS_LABELS[livingStatus(selected.living)].toLowerCase()}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSelectedId(null)}
          aria-label="Đóng"
          className="flex size-11 items-center justify-center rounded-[2px] text-2xl text-wood hover:bg-paper-dark"
        >
          ×
        </button>
      </div>
      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
        <a className="btn-primary min-h-11 px-2 text-center" href={`/thanh-vien/${selected.id}`}>
          Xem chi tiết
        </a>
        <button
          type="button"
          className="btn-outline min-h-11 px-2"
          onClick={() => {
            update({ root: anchorOf(index, selected.id) });
            setSelectedId(null);
          }}
        >
          Xem đời sau
        </button>
        <button
          type="button"
          className="btn-outline min-h-11 px-2"
          onClick={() => {
            update({ root: null });
            setSelectedId(null);
          }}
        >
          Về gốc
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-4">
        <div className="max-w-[35rem]">
          <SearchBox entries={entries} onPick={focusPerson} initialQuery={initialQuery} />
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Chế độ xem"
        className="inline-flex gap-0.5 self-start border border-gold/55 bg-card p-1"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={state.view === t.id}
            onClick={() => update({ view: t.id })}
            className={`min-h-11 px-[18px] font-semibold ${state.view === t.id ? 'bg-son text-card' : 'text-wood hover:text-son'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {rootPerson && (
        <p className="flex flex-wrap items-center gap-3 border border-gold/45 bg-gold-pale/60 px-4 py-2">
          Đang xem đời sau của <strong>{rootPerson.name}</strong>
          <button
            type="button"
            className="btn-outline min-h-10 py-1"
            onClick={() => update({ root: null })}
          >
            Về gốc
          </button>
        </p>
      )}

      {visibleCount !== undefined && (
        <p className="sr-only" aria-live="polite">
          Đang hiện {visibleCount} người.
        </p>
      )}

      {state.view === 'tree' && layout && (
        <div className="relative">
          <TreeCanvas
            layout={layout}
            command={command}
            selectedId={selectedId}
            highlightId={state.focus}
            onSelect={setSelectedId}
          />
          {selected && panel(selected)}
        </div>
      )}
      {dirView && <DirectoryView view={dirView} highlightId={state.focus} onToggle={toggle} />}
      {state.view === 'list' && <ListView entries={entries} branches={branches} />}
    </div>
  );
}

const NO_OVERRIDES: ReadonlyMap<string, boolean> = new Map();

function findNode(nodes: ViewNode[], id: string): ViewNode | undefined {
  const stack = [...nodes];
  while (stack.length) {
    const n = stack.pop()!;
    if (n.person.id === id) return n;
    stack.push(...n.children);
  }
  return undefined;
}
