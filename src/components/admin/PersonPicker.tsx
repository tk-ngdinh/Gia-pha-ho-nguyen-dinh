// Ô chọn người trong phả hệ (combobox ARIA): gõ tên (không cần dấu) → danh sách kèm đời và
// tên cha để phân biệt người trùng tên → chọn → id đi vào input ẩn `name`.
import { useEffect, useId, useRef, useState } from 'react';

interface Item {
  id: string;
  fullName: string;
  generation: number;
  gender: string;
  fatherName: string | null;
  birthYear: string | null;
}

interface Props {
  name: string;
  label: string;
  initialId?: string | null;
  initialLabel?: string | null;
  hint?: string;
  /** Id không được chọn (chính người đang sửa) */
  excludeId?: string;
  /** Báo ra ngoài khi chọn / bỏ chọn */
  onSelect?: (id: string | null) => void;
}

const describe = (i: Item) =>
  [
    `đời ${i.generation}`,
    i.birthYear && `sinh ${i.birthYear}`,
    i.fatherName && `con ông ${i.fatherName}`,
  ]
    .filter(Boolean)
    .join(', ');

export default function PersonPicker({
  name,
  label,
  initialId,
  initialLabel,
  hint,
  excludeId,
  onSelect,
}: Props) {
  const uid = useId();
  const [selectedId, setSelectedId] = useState(initialId ?? '');
  const [selectedLabel, setSelectedLabel] = useState(initialLabel ?? '');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const q = query.trim();
    if (q.length < 1) return;
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/quan-tri/thanh-vien/tim?q=${encodeURIComponent(q)}`, {
          headers: { Accept: 'application/json' },
        });
        const body = (await res.json()) as { items?: Item[] };
        const list = (body.items ?? []).filter((i) => i.id !== excludeId);
        setItems(list);
        setActive(list.length ? 0 : -1);
        setOpen(true);
        setStatus(list.length ? `${list.length} kết quả` : 'Không tìm thấy ai');
      } catch {
        setStatus('Không tải được danh sách');
      }
    }, 200);
  }, [query, excludeId]);

  const choose = (i: Item) => {
    setSelectedId(i.id);
    setSelectedLabel(`${i.fullName} (${describe(i)})`);
    setQuery('');
    setOpen(false);
    setItems([]);
    onSelect?.(i.id);
  };

  const listId = `${uid}-list`;
  return (
    <div className="adm-label">
      <span id={`${uid}-label`}>{label}</span>
      <input type="hidden" name={name} value={selectedId} />
      {selectedId ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border-2 border-wood/30 bg-paper-dark/50 px-3 py-2 font-normal">
          <span className="flex-1">{selectedLabel || 'Đã chọn'}</span>
          <button
            type="button"
            className="btn-small"
            onClick={() => {
              setSelectedId('');
              setSelectedLabel('');
              onSelect?.(null);
              setTimeout(() => inputRef.current?.focus(), 0);
            }}
          >
            Bỏ chọn
          </button>
        </div>
      ) : (
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-labelledby={`${uid}-label`}
            aria-activedescendant={open && active >= 0 ? `${uid}-opt-${active}` : undefined}
            className="adm-input"
            placeholder="Gõ tên để tìm (không cần dấu)…"
            value={query}
            autoComplete="off"
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value.trim()) {
                setItems([]);
                setOpen(false);
              }
            }}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setOpen(true);
                setActive((a) => Math.min(items.length - 1, a + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === 'Enter' && open && items[active]) {
                e.preventDefault();
                choose(items[active]);
              } else if (e.key === 'Escape') {
                setOpen(false);
              }
            }}
          />
          {open && items.length > 0 && (
            <ul
              id={listId}
              role="listbox"
              className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border-2 border-wood/40 bg-card font-normal shadow-lg"
            >
              {items.map((i, idx) => (
                <li
                  key={i.id}
                  id={`${uid}-opt-${idx}`}
                  role="option"
                  aria-selected={idx === active}
                  className={`min-h-12 cursor-pointer px-3 py-2 ${idx === active ? 'bg-paper-dark' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(i);
                  }}
                >
                  <span className="font-semibold">{i.fullName}</span>
                  <span className="block text-sm text-wood">{describe(i)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="sr-only" role="status" aria-live="polite">
            {status}
          </p>
        </div>
      )}
      {hint && <span className="adm-hint">{hint}</span>}
    </div>
  );
}
