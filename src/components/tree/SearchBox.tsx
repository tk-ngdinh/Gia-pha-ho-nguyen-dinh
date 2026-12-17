// Ô "Tìm nhanh" dạng combobox (WAI-ARIA 1.2): gõ không dấu, kết quả kèm đời + tên cha
// để phân biệt người trùng tên. Dùng ở /pha-do và ô "Tra cứu phả đồ" trang chủ (góp ý mục 10).
import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { searchPersons, type SearchEntry } from '~/lib/family-tree';

import { Avatar } from './PersonCard';

interface Props {
  entries: SearchEntry[];
  onPick: (id: string) => void;
  /** Từ khoá có sẵn (ô tìm ở trang chủ gửi sang qua `?q=`): mở sẵn danh sách kết quả */
  initialQuery?: string;
  /** 'loading': dữ liệu đang tải (báo "Đang tải…" thay vì "Không tìm thấy"); 'error': không hiện gợi ý */
  status?: 'ready' | 'loading' | 'error';
  /**
   * Ô nằm trong một <form> (trang chủ): chưa chọn gợi ý nào (↑/↓) thì Enter gửi form như thường;
   * mặc định (/pha-do) Enter chọn ngay kết quả đầu.
   */
  submitOnEnter?: boolean;
  /** Tuỳ biến cho ô ở trang chủ; bỏ trống thì như ở /pha-do */
  inputId?: string;
  name?: string;
  label?: string;
  placeholder?: string;
  maxLength?: number;
  className?: string;
  inputTestId?: string;
}

export default function SearchBox({
  entries,
  onPick,
  initialQuery = '',
  status = 'ready',
  submitOnEnter = false,
  inputId,
  name,
  label = 'Tìm nhanh theo họ tên',
  placeholder = 'Tìm nhanh theo tên (gõ không dấu cũng được)…',
  maxLength,
  className = 'relative w-full',
  inputTestId,
}: Props) {
  const firstActive = submitOnEnter ? -1 : 0;
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(initialQuery.trim().length > 0);
  const [active, setActive] = useState(firstActive);
  const listId = useId();
  const id = inputId ?? `${listId}-input`;
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchPersons(entries, query, 12), [entries, query]);
  const showList = open && query.trim().length > 0 && status !== 'error';

  // Island hydrate sau khi người dùng đã gõ (trang chủ): React không ghi đè chữ đã gõ trong ô,
  // ở đây đưa chữ đó vào state để gợi ý hiện ngay.
  useEffect(() => {
    const el = inputRef.current;
    if (el && el.value !== query) {
      setQuery(el.value);
      setOpen(document.activeElement === el);
    }
    // chỉ chạy lúc gắn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (e: SearchEntry | undefined) => {
    if (!e) return;
    onPick(e.person.id);
    setQuery(e.person.name);
    setOpen(false);
  };

  return (
    <div className={className}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && active >= 0 && results[active] ? `${listId}-${active}` : undefined
        }
        autoComplete="off"
        // Chỉ tự đặt con trỏ khi người dùng vừa gửi từ khoá từ trang chủ
        autoFocus={initialQuery.trim().length > 0}
        placeholder={placeholder}
        maxLength={maxLength}
        data-testid={inputTestId}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(firstActive);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, results.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, firstActive));
          } else if (e.key === 'Enter') {
            const chosen = showList && active >= 0 ? results[active] : undefined;
            // Trong form: chưa chọn gợi ý → để trình duyệt gửi form (sang /pha-do?q=…)
            if (submitOnEnter && !chosen) return;
            e.preventDefault();
            pick(submitOnEnter ? chosen : results[active]);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className="h-12 field w-full text-[1.0625rem]"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Kết quả tìm kiếm"
          className="absolute z-30 mt-1 max-h-80 w-full overflow-auto border border-gold/55 bg-card shadow-lg"
        >
          {status === 'loading' && results.length === 0 && (
            <li className="px-4 py-3 text-wood">Đang tải danh sách…</li>
          )}
          {status === 'ready' && results.length === 0 && (
            <li className="px-4 py-3 text-wood">Không tìm thấy ai tên như vậy.</li>
          )}
          {results.map((r, i) => (
            <li
              key={r.person.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(r)}
              className={`flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 ${i === active ? 'bg-gold-pale' : ''}`}
            >
              <Avatar person={r.person} className="size-9" />
              <span className="leading-tight">
                <span className="block font-semibold">{r.person.name}</span>
                <span className="block text-sm text-wood">{r.context}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
