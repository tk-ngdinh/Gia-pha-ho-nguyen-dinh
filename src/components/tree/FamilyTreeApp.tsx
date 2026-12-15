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
  isHideableDaughter,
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
import {
  DEPTH_OPTIONS,
  parseTreeUrl,
  serializeTreeUrl,
  type TreeUrlState,
  type TreeView,
} from './url-state';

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

  const view = useMemo(
    () =>
      buildViewTree(index, {
        rootId: state.root,
        depth: state.depth,
        showDaughters: state.showDaughters,
        showSpouses: state.showSpouses,
        overrides,
      }),
    [index, state.root, state.depth, state.showDaughters, state.showSpouses, overrides],
  );
  const layout = useMemo(
    () => (state.view === 'tree' ? layoutTree(view, state.direction) : null),
    [view, state.view, state.direction],
  );

  const update = (patch: Partial<TreeUrlState>, cmd: CanvasCommand['kind'] = 'fit') => {
    setState((s) => ({ ...s, ...patch }));
    issue(cmd, cmd === 'keep' ? (state.root ?? index.roots[0]?.id ?? null) : null);
  };

  const toggle = useCallback(
    (id: string) => {
      setOverrides((prev) => {
        const next = new Map(prev);
        const node = findNode(view.roots, id);
        next.set(id, !(node?.expanded ?? false));
        return next;
      });
      issue('keep', id);
    },
    [view],
  );

  const focusPerson = useCallback(
    (id: string) => {
      const anchor = anchorOf(index, id);
      const ancestors = ancestorsOf(index, anchor);
      const person = index.byId.get(id)!;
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
        showDaughters:
          s.showDaughters || isHideableDaughter(index, person) ? true : s.showDaughters,
        showSpouses: s.showSpouses || !person.inLine,
      }));
      setSelectedId(null);
      issue('focus', id);
    },
    [index],
  );

  const selected = selectedId ? index.byId.get(selectedId) : undefined;
  const rootPerson = state.root ? index.byId.get(state.root) : undefined;
  const isHiddenDaughter = useCallback(
    (id: string) => isHideableDaughter(index, index.byId.get(id)!),
    [index],
  );

  // Panel khi bấm vào một người: ngăn kéo dưới đáy (mobile), hộp nổi góc phải khung cây (desktop)
  const panel = (selected: TreePerson) => (
    <div
      role="dialog"
      aria-label={`Thông tin ${selected.name}`}
      className="fixed inset-x-0 bottom-0 z-40 rounded-t-2xl border-t-4 border-son bg-paper p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:top-3 sm:right-3 sm:bottom-auto sm:w-96 sm:rounded-2xl sm:border-4"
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
          className="flex size-11 items-center justify-center rounded-full text-2xl text-wood hover:bg-paper-dark"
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

  const checkbox = 'size-5 accent-son';
  return (
    <div className="flex flex-col gap-4">
      <SearchBox entries={entries} onPick={focusPerson} initialQuery={initialQuery} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Chế độ xem"
          className="inline-flex rounded-xl border-2 border-son p-1"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={state.view === t.id}
              onClick={() => update({ view: t.id })}
              className={`min-h-11 rounded-lg px-4 font-semibold ${state.view === t.id ? 'bg-son text-paper' : 'text-son'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <details className="group w-full rounded-xl border border-gold/40 bg-white/70 px-4 py-2 sm:w-auto">
          <summary className="min-h-10 cursor-pointer py-2 font-semibold text-wood">
            Tuỳ chọn hiển thị
          </summary>
          <div className="flex flex-col gap-3 pb-2">
            <label className="flex items-center gap-2">
              Số đời mở sẵn
              <select
                className="h-11 rounded-lg border-2 border-wood/40 bg-white px-2"
                value={state.depth === Infinity ? 'all' : String(state.depth)}
                onChange={(e) => {
                  setOverrides(new Map());
                  update({ depth: e.target.value === 'all' ? Infinity : Number(e.target.value) });
                }}
              >
                {DEPTH_OPTIONS.map((d) => (
                  <option key={d} value={d === Infinity ? 'all' : d}>
                    {d === Infinity ? 'Tất cả' : `${d} đời`}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className={checkbox}
                checked={state.showDaughters}
                onChange={(e) => update({ showDaughters: e.target.checked }, 'keep')}
              />
              Hiện con gái
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className={checkbox}
                checked={state.showSpouses}
                onChange={(e) => update({ showSpouses: e.target.checked }, 'keep')}
              />
              Hiện vợ/chồng
            </label>
            {state.view === 'tree' && (
              <fieldset className="flex items-center gap-3">
                <legend className="sr-only">Hướng cây</legend>
                <span aria-hidden="true">Hướng cây</span>
                {(['vertical', 'horizontal'] as const).map((d) => (
                  <label key={d} className="flex min-h-11 items-center gap-1">
                    <input
                      type="radio"
                      name="tree-direction"
                      className={checkbox}
                      checked={state.direction === d}
                      onChange={() => update({ direction: d })}
                    />
                    {d === 'vertical' ? 'Dọc' : 'Ngang'}
                  </label>
                ))}
              </fieldset>
            )}
          </div>
        </details>
      </div>

      {rootPerson && (
        <p className="flex flex-wrap items-center gap-3 rounded-xl bg-gold-light/40 px-4 py-2">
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

      <p className="sr-only" aria-live="polite">
        Đang hiện {view.visibleCount} người.
      </p>

      {state.view === 'tree' && layout && (
        <div className="relative">
          <TreeCanvas
            layout={layout}
            command={command}
            selectedId={selectedId}
            highlightId={state.focus}
            onSelect={setSelectedId}
            onToggle={toggle}
          />
          {selected && panel(selected)}
        </div>
      )}
      {state.view === 'dir' && (
        <DirectoryView view={view} highlightId={state.focus} onToggle={toggle} />
      )}
      {state.view === 'list' && (
        <ListView
          entries={entries}
          branches={branches}
          showDaughters={state.showDaughters}
          isHiddenDaughter={isHiddenDaughter}
        />
      )}
    </div>
  );
}

function findNode(nodes: ViewNode[], id: string): ViewNode | undefined {
  const stack = [...nodes];
  while (stack.length) {
    const n = stack.pop()!;
    if (n.person.id === id) return n;
    stack.push(...n.children);
  }
  return undefined;
}
