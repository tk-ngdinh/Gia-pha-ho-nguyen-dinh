// Vẽ phả đồ: SVG cho đường nối + nút HTML cho thẻ (bấm được bằng bàn phím).
// Pan/zoom bằng d3-zoom, gán transform thẳng vào DOM (không qua state React) để mượt;
// `will-change` chỉ bật trong lúc kéo để chữ được vẽ lại sắc nét khi dừng.
import 'd3-transition';

import { select } from 'd3-selection';
import { zoom, type ZoomBehavior, zoomIdentity, type ZoomTransform } from 'd3-zoom';
import { memo, useLayoutEffect, useMemo, useRef } from 'react';

import { formatLifeYears } from '~/lib/family-tree';
import { generationHan } from '~/lib/han-decor';
import {
  AVATAR_SIZE,
  CARD_H,
  CARD_PAD_TOP,
  CARD_W,
  type CardBox,
  type TreeLayout,
} from '~/lib/tree-layout';

import { Avatar } from './PersonCard';

export interface CanvasCommand {
  /** fit: đưa gốc về đầu khung; focus: zoom tới người; keep: vẽ lại, giữ nguyên chỗ đang xem */
  kind: 'fit' | 'focus' | 'keep';
  id: string | null;
  nonce: number;
}

interface Props {
  layout: TreeLayout;
  command: CanvasCommand;
  selectedId: string | null;
  highlightId: string | null;
  onSelect: (id: string) => void;
}

const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Thẻ kiểu "phả cách" (theme Figma): dải màu 4px trên đầu — đỏ son = thủy tổ (gốc cây đang xem)
// hoặc đang chọn, vàng thếp = người trong họ, ngọc bích nhạt = dâu/rể (nền thẻ ngả màu lụa).
// Kích thước, đệm, vị trí ảnh giữ nguyên như góp ý mục 7 (tree-layout.ts).
const Card = memo(function Card({
  card,
  isRoot,
  selected,
  highlighted,
  onSelect,
}: {
  card: CardBox;
  isRoot: boolean;
  selected: boolean;
  highlighted: boolean;
  onSelect: (id: string) => void;
}) {
  const p = card.person;
  const years = formatLifeYears(p);
  const accent = isRoot || selected;
  const strip = accent ? 'bg-son' : card.isSpouse ? 'bg-jade-soft' : 'bg-gold';
  const tone = card.isSpouse ? 'bg-[#f3ede0]' : 'bg-card';
  const edge = accent
    ? 'border-son shadow-[inset_0_0_0_1px_var(--color-son),0_2px_6px_rgb(31_25_21/0.1)]'
    : 'border-gold/60 shadow-[0_2px_6px_rgb(31_25_21/0.1)]';
  return (
    <button
      type="button"
      data-person={p.id}
      data-highlighted={highlighted || undefined}
      onClick={() => onSelect(p.id)}
      // Tên đọc bằng trình đọc màn hình = đúng chữ hiển thị (WCAG 2.5.3), thêm dấu phẩy ẩn để ngắt
      // Thẻ dọc: ảnh ở trên, tên ở giữa (tối đa 2 dòng, ngắt giữa các từ, dài quá thì "…" — chữ
      // đầy đủ vẫn nằm trong DOM cho trình đọc màn hình, rê chuột thấy qua `title`).
      className={`absolute flex flex-col items-center overflow-hidden rounded-[2px] border px-1.5 text-center transition-shadow hover:shadow-md focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-son ${tone} ${edge} ${highlighted ? 'ring-4 ring-gold' : ''}`}
      style={{
        left: card.x,
        top: card.y,
        width: CARD_W,
        height: CARD_H,
        // viền 1px nằm trong thẻ → trừ ra để ảnh cách mép trên đúng CARD_PAD_TOP
        paddingTop: CARD_PAD_TOP - 1,
      }}
    >
      <span className={`absolute inset-x-0 top-0 h-1 ${strip}`} aria-hidden="true" />
      <Avatar person={p} style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }} />
      <span className="mt-1 flex w-full min-w-0 flex-col leading-tight">
        <span
          title={p.name}
          className="line-clamp-2 font-serif text-[0.9rem] font-semibold [overflow-wrap:normal] text-ink"
        >
          {p.name}
          {card.isSpouse && <span className="sr-only"> (vợ/chồng)</span>}
        </span>
        {years && (
          <span className="mt-0.5 block text-[0.78rem] whitespace-nowrap text-wood">
            <span className="sr-only">, </span>
            {years}
          </span>
        )}
        <span className="block text-[0.75rem] text-son">
          <span className="sr-only">, </span>
          <span className="han" lang="zh-Hant" aria-hidden="true">
            {generationHan(p.generation)}
          </span>
          <span aria-hidden="true"> · </span>
          Đời {p.generation}
        </span>
      </span>
    </button>
  );
});

export default function TreeCanvas({ layout, command, selectedId, highlightId, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
  const transformRef = useRef<ZoomTransform>(zoomIdentity);
  const rasterScaleRef = useRef(1);

  // useLayoutEffect (không phải useEffect) để zoom có sẵn trước khi căn khung lần đầu bên dưới
  useLayoutEffect(() => {
    const container = containerRef.current!;
    const stage = stageRef.current!;
    const z = zoom<HTMLDivElement, unknown>()
      .scaleExtent([0.08, 2.5])
      .clickDistance(8)
      .tapDistance(12)
      .on('start', () => {
        stage.style.willChange = 'transform';
      })
      .on('zoom', (event: { transform: ZoomTransform }) => {
        const t = event.transform;
        transformRef.current = t;
        stage.style.transform = `translate(${t.x}px,${t.y}px) scale(${t.k})`;
      })
      .on('end', (event: { transform: ZoomTransform }) => {
        // Giữ lớp GPU giữa các lần kéo (bỏ lớp = vẽ lại cả cây, ~60ms với 420 thẻ khi CPU chậm 4x).
        // Chỉ khi tỉ lệ đổi mới bỏ lớp một khung hình để trình duyệt vẽ lại chữ sắc nét.
        if (Math.abs(event.transform.k - rasterScaleRef.current) > 0.001) {
          rasterScaleRef.current = event.transform.k;
          stage.style.willChange = 'auto';
          requestAnimationFrame(() =>
            requestAnimationFrame(() => (stage.style.willChange = 'transform')),
          );
        }
      });
    const sel = select(container);
    sel.call(z).on('dblclick.zoom', null);
    zoomRef.current = z;
    return () => {
      sel.on('.zoom', null);
    };
  }, []);

  // Thực hiện lệnh điều khiển khung nhìn sau khi bố cục mới đã vào DOM
  useLayoutEffect(() => {
    const container = containerRef.current!;
    const z = zoomRef.current;
    if (!z || command.kind === 'keep') return;
    const sel = select(container);
    const w = container.clientWidth;
    const h = container.clientHeight;
    const find = (id: string | null) =>
      id
        ? (layout.cards.find((c) => c.person.id === id && !c.isSpouse) ??
          layout.cards.find((c) => c.person.id === id))
        : undefined;
    if (command.kind === 'focus') {
      const target = find(command.id);
      if (target) {
        const rect = container.getBoundingClientRect();
        if (rect.top < 0 || rect.bottom > innerHeight) {
          container.scrollIntoView({
            block: 'center',
            behavior: reducedMotion() ? 'auto' : 'smooth',
          });
        }
        const k = Math.max(transformRef.current.k, w < 640 ? 0.85 : 1);
        const t = zoomIdentity
          .translate(w / 2 - (target.x + CARD_W / 2) * k, h / 2 - (target.y + CARD_H / 2) * k)
          .scale(k);
        if (reducedMotion()) sel.call(z.transform, t);
        else sel.transition().duration(450).call(z.transform, t);
        return;
      }
    }
    // fit: vừa bề ngang (không nhỏ hơn 0.55 để còn đọc được), gốc ở đầu khung
    const first = layout.cards[0];
    if (!first) return;
    const k = Math.min(1, Math.max(0.55, w / layout.width));
    const x =
      layout.width * k <= w ? (w - layout.width * k) / 2 : w / 2 - (first.x + CARD_W / 2) * k;
    sel.call(z.transform, zoomIdentity.translate(x, 8).scale(k));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, command.nonce]);

  // Nhãn đời chữ Hán (世一, 世二…) ở lề trái mỗi hàng, nằm trong khoảng đệm 48px của bố cục
  // Thủy tổ = người trong họ ở hàng trên cùng của cây đang xem
  const topY = layout.cards.reduce((m, c) => Math.min(m, c.y), Infinity);
  const rows = useMemo(() => {
    const byY = new Map<number, number>();
    for (const c of layout.cards)
      if (!c.isSpouse && !byY.has(c.y)) byY.set(c.y, c.person.generation);
    return [...byY].map(([y, generation]) => ({ y, generation }));
  }, [layout]);

  const zoomBy = (factor: number) => {
    const z = zoomRef.current;
    if (!z) return;
    const sel = select(containerRef.current!);
    if (reducedMotion()) sel.call(z.scaleBy, factor);
    else sel.transition().duration(200).call(z.scaleBy, factor);
  };

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className="tree-canvas relative h-[70dvh] min-h-[420px] touch-none overflow-hidden rounded-[2px] border border-gold/55 tree-bg select-none"
        aria-label="Cây phả đồ. Kéo để di chuyển, cuộn hoặc chụm hai ngón tay để phóng to."
        role="group"
      >
        <div
          ref={stageRef}
          className="absolute top-0 left-0 origin-top-left"
          style={{ width: layout.width, height: layout.height }}
        >
          <svg
            width={layout.width}
            height={layout.height}
            className="absolute inset-0 overflow-visible"
            aria-hidden="true"
          >
            {layout.links.map((l) => (
              <path
                key={l.key}
                d={l.d}
                fill="none"
                // Cha–con: nâu gỗ (tương phản ~7:1 với nền khung cây), 2px; vợ–chồng: vàng thếp, 3.5px
                stroke={l.kind === 'spouse' ? '#b5893e' : '#6b4f3a'}
                strokeWidth={l.kind === 'spouse' ? 3.5 : 2}
                strokeLinejoin="round"
              />
            ))}
          </svg>
          {rows.map((r) => (
            <span
              key={r.y}
              className="absolute left-1.5 han text-[13px] tracking-[0.1em] whitespace-nowrap text-gold-text"
              style={{ top: r.y + CARD_H / 2 - 10 }}
              lang="zh-Hant"
              aria-hidden="true"
            >
              {generationHan(r.generation)}
            </span>
          ))}
          {layout.cards.map((c) => (
            <Card
              key={`${c.ownerId}:${c.person.id}`}
              card={c}
              isRoot={!c.isSpouse && c.y === topY}
              selected={selectedId === c.person.id}
              highlighted={highlightId === c.person.id}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
      <div
        className="pointer-events-none absolute bottom-3 left-3 hidden flex-wrap items-center gap-x-4 gap-y-1 border border-gold/45 bg-card/95 px-3 py-2 text-sm text-wood sm:flex"
        aria-hidden="true"
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3.5 bg-son" />
          Thủy tổ / đang chọn
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3.5 bg-gold" />
          Người trong họ
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3.5 bg-jade-soft" />
          Dâu / rể
        </span>
      </div>
      <div className="absolute top-3 right-3 flex flex-col gap-1.5">
        <button
          type="button"
          className="tree-ctl"
          onClick={() => zoomBy(1.4)}
          aria-label="Phóng to"
        >
          +
        </button>
        <button
          type="button"
          className="tree-ctl"
          onClick={() => zoomBy(1 / 1.4)}
          aria-label="Thu nhỏ"
        >
          −
        </button>
      </div>
    </div>
  );
}
