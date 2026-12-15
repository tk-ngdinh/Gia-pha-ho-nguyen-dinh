// Chế độ "Thư mục": danh sách lồng nhau, thu gọn được, số đời trong vòng tròn.
// Cũng là phương án dễ tiếp cận thay cho cây (SPEC mục 9).
import { formatLifeYears, type ViewNode, type ViewTree } from '~/lib/family-tree';

interface Props {
  view: ViewTree;
  highlightId: string | null;
  onToggle: (id: string) => void;
}

function Row({
  node,
  highlightId,
  onToggle,
}: {
  node: ViewNode;
  highlightId: string | null;
  onToggle: (id: string) => void;
}) {
  const p = node.person;
  const years = formatLifeYears(p);
  return (
    <li>
      <div
        data-person={p.id}
        className={`flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2 py-1.5 ${highlightId === p.id ? 'bg-gold-light/60' : ''}`}
      >
        {node.hasChildren ? (
          <button
            type="button"
            onClick={() => onToggle(p.id)}
            aria-expanded={node.expanded}
            aria-label={
              node.expanded ? `Thu gọn con cháu của ${p.name}` : `Mở con cháu của ${p.name}`
            }
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-wood/40 text-lg text-son"
          >
            {node.expanded ? '▾' : '▸'}
          </button>
        ) : (
          <span className="size-9 shrink-0" aria-hidden="true" />
        )}
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-son text-sm font-bold text-paper"
          title={`Đời ${p.generation}`}
        >
          <span className="sr-only">Đời </span>
          {p.generation}
        </span>
        <a
          href={`/thanh-vien/${p.id}`}
          className="font-serif text-lg font-semibold text-ink underline-offset-4 hover:underline"
        >
          {p.name}
        </a>
        {years && <span className="text-sm text-wood">({years})</span>}
        {node.spouses.length > 0 && (
          <span className="text-sm text-wood">
            · {p.gender === 'female' ? 'chồng' : 'vợ'}:{' '}
            {node.spouses.map((s, i) => (
              <span key={s.id}>
                {i > 0 && ', '}
                <a href={`/thanh-vien/${s.id}`} className="underline-offset-4 hover:underline">
                  {s.name}
                </a>
              </span>
            ))}
          </span>
        )}
        {node.hiddenDaughters > 0 && (
          <span className="text-sm text-wood">· và {node.hiddenDaughters} con gái</span>
        )}
        {!node.expanded && node.hiddenDescendants > 0 && (
          <span className="text-sm text-wood">· {node.hiddenDescendants} con cháu</span>
        )}
      </div>
      {node.expanded && node.children.length > 0 && (
        <ul className="ml-4 border-l-2 border-gold/40 pl-2 sm:ml-6">
          {node.children.map((c) => (
            <Row key={c.person.id} node={c} highlightId={highlightId} onToggle={onToggle} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function DirectoryView({ view, highlightId, onToggle }: Props) {
  return (
    <ul
      className="rounded-xl border border-gold/40 bg-white/60 p-2 sm:p-4"
      aria-label="Phả đồ dạng thư mục"
    >
      {view.roots.map((r) => (
        <Row key={r.person.id} node={r} highlightId={highlightId} onToggle={onToggle} />
      ))}
    </ul>
  );
}
