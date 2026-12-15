// Chế độ "Danh sách": lưới thẻ, lọc theo đời, chi/phái, tên (bỏ dấu).
import { useMemo, useState } from 'react';

import { formatLifeYears, type SearchEntry } from '~/lib/family-tree';
import { foldVietnamese } from '~/lib/vn-text';

import { Avatar } from './PersonCard';

interface Props {
  entries: SearchEntry[];
  branches: string[];
  showDaughters: boolean;
  isHiddenDaughter: (id: string) => boolean;
}

const PAGE = 60;

export default function ListView({ entries, branches, showDaughters, isHiddenDaughter }: Props) {
  const [gen, setGen] = useState('');
  const [branch, setBranch] = useState('');
  const [text, setText] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const generations = useMemo(
    () => [...new Set(entries.map((e) => e.person.generation))].sort((a, b) => a - b),
    [entries],
  );
  const filtered = useMemo(() => {
    const tokens = foldVietnamese(text).split(' ').filter(Boolean);
    return entries
      .filter(
        (e) =>
          (!gen || e.person.generation === Number(gen)) &&
          (!branch || e.person.branch === branch) &&
          (showDaughters || !isHiddenDaughter(e.person.id)) &&
          tokens.every((t) => e.folded.includes(t)),
      )
      .sort(
        (a, b) =>
          a.person.generation - b.person.generation ||
          Number(b.person.inLine) - Number(a.person.inLine) ||
          a.person.name.localeCompare(b.person.name, 'vi'),
      );
  }, [entries, gen, branch, text, showDaughters, isHiddenDaughter]);

  const select = 'h-12 rounded-lg border-2 border-wood/40 bg-white px-3 text-base';
  return (
    <section aria-label="Danh sách thành viên">
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm font-semibold text-wood">
          Đời
          <select
            className={select}
            value={gen}
            onChange={(e) => {
              setGen(e.target.value);
              setLimit(PAGE);
            }}
          >
            <option value="">Tất cả các đời</option>
            {generations.map((g) => (
              <option key={g} value={g}>
                Đời {g}
              </option>
            ))}
          </select>
        </label>
        {branches.length > 0 && (
          <label className="flex flex-col gap-1 text-sm font-semibold text-wood">
            Chi/phái
            <select
              className={select}
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                setLimit(PAGE);
              }}
            >
              <option value="">Tất cả chi/phái</option>
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm font-semibold text-wood">
          Lọc theo tên
          <input
            type="search"
            className={select}
            value={text}
            placeholder="vd. nguyen van an"
            onChange={(e) => {
              setText(e.target.value);
              setLimit(PAGE);
            }}
          />
        </label>
      </div>
      <p className="mb-3 text-wood" aria-live="polite">
        {filtered.length} người
      </p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.slice(0, limit).map((e) => {
          const years = formatLifeYears(e.person);
          return (
            <li key={e.person.id}>
              <a
                href={`/thanh-vien/${e.person.id}`}
                className="flex min-h-20 items-center gap-3 rounded-xl border border-gold/40 bg-white p-3 hover:border-son"
              >
                <Avatar person={e.person} className="size-12" />
                <span className="leading-tight">
                  <span className="block font-serif text-lg font-semibold text-ink">
                    {e.person.name}
                  </span>
                  {years && <span className="block text-sm text-wood">{years}</span>}
                  <span className="block text-sm text-wood">{e.context}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      {filtered.length > limit && (
        <div className="mt-4 text-center">
          <button type="button" className="btn-outline" onClick={() => setLimit((l) => l + PAGE)}>
            Xem thêm ({filtered.length - limit} người)
          </button>
        </div>
      )}
    </section>
  );
}
