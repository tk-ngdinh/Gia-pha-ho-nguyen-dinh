// Ô "Tìm nhanh" dạng combobox (WAI-ARIA 1.2): gõ không dấu, kết quả kèm đời + tên cha
// để phân biệt người trùng tên.
import { useId, useMemo, useState } from 'react';

import { searchPersons, type SearchEntry } from '~/lib/family-tree';

import { Avatar } from './PersonCard';

interface Props {
  entries: SearchEntry[];
  onPick: (id: string) => void;
  /** Từ khoá có sẵn (ô tìm ở trang chủ gửi sang qua `?q=`): mở sẵn danh sách kết quả */
  initialQuery?: string;
}

export default function SearchBox({ entries, onPick, initialQuery = '' }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(initialQuery.trim().length > 0);
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(() => searchPersons(entries, query, 12), [entries, query]);
  const showList = open && query.trim().length > 0;

  const pick = (e: SearchEntry | undefined) => {
    if (!e) return;
    onPick(e.person.id);
    setQuery(e.person.name);
    setOpen(false);
  };

  return (
    <div className="relative w-full">
      <label htmlFor={`${listId}-input`} className="sr-only">
        Tìm nhanh theo họ tên
      </label>
      <input
        id={`${listId}-input`}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        // Chỉ tự đặt con trỏ khi người dùng vừa gửi từ khoá từ trang chủ
        autoFocus={initialQuery.trim().length > 0}
        placeholder="Tìm nhanh theo tên (gõ không dấu cũng được)…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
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
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            pick(results[active]);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className="h-12 w-full rounded-lg border-2 border-wood/40 bg-white px-4 text-base focus:border-son focus:outline-none"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Kết quả tìm kiếm"
          className="absolute z-30 mt-1 max-h-80 w-full overflow-auto rounded-lg border border-wood/30 bg-white shadow-lg"
        >
          {results.length === 0 && (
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
              className={`flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 ${i === active ? 'bg-gold-light/50' : ''}`}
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
