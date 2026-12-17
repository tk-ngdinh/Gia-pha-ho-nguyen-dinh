// Trang "Sửa cây" (góp ý mục 11): cây phả đồ y như /pha-do (cùng TreeCanvas, bố cục thẻ, ô tìm
// nhanh, phóng to/thu nhỏ) ở chế độ quản trị — bấm một người (kể cả dâu/rể) mở khung sửa cạnh cây
// (máy tính) hoặc toàn màn hình (điện thoại). Lưu xong vẽ lại cây ngay, giữ chỗ đang xem; thêm người
// mới thì zoom tới người đó và viền nổi bật.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import SearchBox from '~/components/tree/SearchBox';
import TreeCanvas, { type CanvasCommand } from '~/components/tree/TreeCanvas';
import {
  buildFamilyIndex,
  buildSearchIndex,
  buildViewTree,
  type TreeData,
} from '~/lib/family-tree';
import { layoutTree } from '~/lib/tree-layout';

import PersonEditor, { type EditorMode } from './PersonEditor';

const NO_OVERRIDES: ReadonlyMap<string, boolean> = new Map();
const ID = /^[0-9a-f-]{36}$/i;

export default function TreeEditor({ json }: { json: string }) {
  const headingId = useId();
  const [data, setData] = useState<TreeData>(() => JSON.parse(json) as TreeData);
  const index = useMemo(() => buildFamilyIndex(data), [data]);
  const entries = useMemo(() => buildSearchIndex(index), [index]);
  const layout = useMemo(
    () =>
      layoutTree(buildViewTree(index, { rootId: null, depth: Infinity, overrides: NO_OVERRIDES })),
    [index],
  );

  // ?nguoi=<id>: mở sẵn khung sửa người đó (sau khi tải ảnh / lưu bằng form thường)
  const [initialId] = useState(() => {
    const id = new URLSearchParams(location.search).get('nguoi') ?? '';
    return ID.test(id) && index.byId.has(id) ? id : null;
  });
  const [mode, setMode] = useState<EditorMode | null>(
    initialId ? { kind: 'edit', id: initialId } : null,
  );
  // Mỗi lần mở khung mới (người khác / thêm mới) → dựng lại khung từ đầu
  const [modeKey, setModeKey] = useState(0);
  const [highlightId, setHighlightId] = useState<string | null>(initialId);
  const [command, setCommand] = useState<CanvasCommand>({
    kind: initialId ? 'focus' : 'fit',
    id: initialId,
    nonce: 0,
  });
  const [status, setStatus] = useState('');
  const openerRef = useRef<HTMLElement | null>(null);

  const open = useCallback((next: EditorMode) => {
    if (!openerRef.current && document.activeElement instanceof HTMLElement)
      openerRef.current = document.activeElement;
    setMode(next);
    setModeKey((k) => k + 1);
  }, []);

  const close = () => {
    setMode(null);
    const back = openerRef.current;
    openerRef.current = null;
    requestAnimationFrame(() => back?.isConnected && back.focus());
  };

  // Khung mở / đổi người: đưa con trỏ tới tiêu đề khung (trình đọc màn hình đọc "Sửa: …")
  useEffect(() => {
    if (mode) requestAnimationFrame(() => document.getElementById(headingId)?.focus());
  }, [modeKey, mode, headingId]);

  // URL giữ người đang sửa để tải lại trang vẫn mở đúng chỗ
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.delete('tb');
    if (mode?.kind === 'edit') url.searchParams.set('nguoi', mode.id);
    else url.searchParams.delete('nguoi');
    if (url.href !== location.href) history.replaceState(null, '', url);
  }, [mode]);

  /** Tải lại dữ liệu cây; `focusId` có thì zoom tới, không thì giữ nguyên chỗ đang xem */
  const refresh = useCallback(async (focusId?: string) => {
    const res = await fetch('/api/quan-tri/cay/du-lieu', {
      headers: { Accept: 'application/json' },
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { data?: TreeData } | null;
    if (!body?.data) {
      setStatus('Đã lưu, nhưng chưa vẽ lại được cây — tải lại trang để xem.');
      return;
    }
    setData(body.data);
    setCommand((c) => ({
      kind: focusId ? 'focus' : 'keep',
      id: focusId ?? null,
      nonce: c.nonce + 1,
    }));
    if (focusId) setHighlightId(focusId);
  }, []);

  const focusOn = (id: string) => {
    setHighlightId(id);
    setCommand((c) => ({ kind: 'focus', id, nonce: c.nonce + 1 }));
  };

  const selectedId = mode?.kind === 'edit' ? mode.id : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-primary text-lg"
          onClick={() => open({ kind: 'new', relation: 'child' })}
          aria-haspopup="dialog"
        >
          + Thêm thành viên
        </button>
        <a href="/api/quan-tri/xuat/thanh-vien.xlsx" className="btn-outline" download>
          Xuất Excel
        </a>
        <p className="text-wood">{data.persons.length} người. Bấm vào một người trên cây để sửa.</p>
      </div>
      <p role="status" className={status ? 'adm-msg adm-msg-ok' : 'sr-only'}>
        {status}
      </p>

      <div
        className={
          mode ? 'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(24rem,30rem)]' : ''
        }
      >
        <div className="flex min-w-0 flex-col gap-3">
          <div className="max-w-[35rem]">
            <SearchBox
              entries={entries}
              onPick={(id) => {
                focusOn(id);
                open({ kind: 'edit', id });
              }}
            />
          </div>
          <TreeCanvas
            layout={layout}
            command={command}
            selectedId={selectedId}
            highlightId={highlightId}
            onSelect={(id) => {
              setStatus('');
              open({ kind: 'edit', id });
            }}
          />
        </div>

        {mode && (
          <section
            role="dialog"
            aria-labelledby={headingId}
            data-testid="khung-sua-cay"
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !(e.target as HTMLElement).closest('dialog')) close();
            }}
            className="fixed inset-0 z-50 overflow-y-auto bg-paper p-4 lg:static lg:z-auto lg:max-h-[calc(70dvh+4rem)] lg:border lg:border-t-4 lg:border-gold/55 lg:border-t-son lg:bg-card"
          >
            <PersonEditor
              key={modeKey}
              mode={mode}
              index={index}
              headingId={headingId}
              onSaved={(id, created, name) => {
                setStatus(created ? `Đã thêm ${name}.` : `Đã lưu ${name}.`);
                void refresh(created ? id : undefined);
              }}
              onDeleted={(_id, name) => {
                setStatus(`Đã xoá ${name}.`);
                setMode(null);
                setHighlightId(null);
                void refresh();
              }}
              onTreeChanged={() => void refresh()}
              onSwitch={open}
              onClose={close}
            />
          </section>
        )}
      </div>
    </div>
  );
}
