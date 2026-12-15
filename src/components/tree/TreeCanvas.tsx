// Vẽ phả đồ: SVG cho đường nối + nút HTML cho thẻ (bấm được bằng bàn phím).
// Pan/zoom bằng d3-zoom, gán transform thẳng vào DOM (không qua state React) để mượt;
// `will-change` chỉ bật trong lúc kéo để chữ được vẽ lại sắc nét khi dừng.
import 'd3-transition';

import { select } from 'd3-selection';
import { zoom, type ZoomBehavior, zoomIdentity, type ZoomTransform } from 'd3-zoom';
import { memo, useLayoutEffect, useRef } from 'react';

import { formatLifeYears } from '~/lib/family-tree';
import { CARD_H, CARD_W, type CardBox, type TreeLayout } from '~/lib/tree-layout';

import { Avatar } from './PersonCard';

export interface CanvasCommand {
  /** fit: đưa gốc về đầu khung; focus: zoom tới người; keep: giữ vị trí người `id` sau khi bố cục đổi */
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
  onToggle: (id: string) => void;
}

const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const Card = memo(function Card({
  card,
  selected,
  highlighted,
  onSelect,
}: {
  card: CardBox;
  selected: boolean;
  highlighted: boolean;
  onSelect: (id: string) => void;
}) {
  const p = card.person;
  const years = formatLifeYears(p);
  const extra =
    !card.isSpouse && card.node.hiddenDaughters > 0
      ? ` · và ${card.node.hiddenDaughters} con gái`
      : '';
  const tone = card.isSpouse
    ? 'border-wood/40 bg-paper-dark'
    : p.gender === 'female'
      ? 'border-wood/60 bg-white'
      : 'border-son/60 bg-white';
  return (
    <button
      type="button"
      data-person={p.id}
      onClick={() => onSelect(p.id)}
      // Tên đọc bằng trình đọc màn hình = đúng chữ hiển thị (WCAG 2.5.3), thêm dấu phẩy ẩn để ngắt
      className={`absolute flex items-center gap-2 rounded-xl border-2 px-2 text-left shadow-sm transition-shadow hover:shadow-md focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-son ${tone} ${selected ? 'ring-4 ring-gold' : ''} ${highlighted ? 'ring-4 ring-son' : ''}`}
      style={{ left: card.x, top: card.y, width: CARD_W, height: CARD_H }}
    >
      <Avatar person={p} className="size-11" />
      <span className="min-w-0 leading-tight">
        <span className="line-clamp-2 font-serif text-[0.92rem] font-semibold text-ink">
          {p.name}
          {card.isSpouse && <span className="sr-only"> (vợ/chồng)</span>}
        </span>
        {years && (
          <span className="block text-[0.8rem] text-wood">
            <span className="sr-only">, </span>
            {years}
          </span>
        )}
        <span className="block text-[0.75rem] text-wood">
          <span className="sr-only">, </span>
          Đời {p.generation}
          {extra}
        </span>
      </span>
    </button>
  );
});

export default function TreeCanvas({
  layout,
  command,
  selectedId,
  highlightId,
  onSelect,
  onToggle,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
  const transformRef = useRef<ZoomTransform>(zoomIdentity);
  const prevLayoutRef = useRef<TreeLayout | null>(null);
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
    if (!z) return;
    const sel = select(container);
    const w = container.clientWidth;
    const h = container.clientHeight;
    const find = (l: TreeLayout | null, id: string | null) =>
      id
        ? (l?.cards.find((c) => c.person.id === id && !c.isSpouse) ??
          l?.cards.find((c) => c.person.id === id))
        : undefined;
    const prev = prevLayoutRef.current;
    prevLayoutRef.current = layout;

    if (command.kind === 'keep' && prev) {
      const before = find(prev, command.id);
      const after = find(layout, command.id);
      if (before && after) {
        sel.call(z.translateBy, before.x - after.x, before.y - after.y);
        return;
      }
    }
    if (command.kind === 'focus') {
      const target = find(layout, command.id);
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
        className="tree-canvas relative h-[70dvh] min-h-[420px] touch-none overflow-hidden rounded-xl border border-gold/40 bg-paper select-none"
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
                stroke={l.kind === 'spouse' ? '#b8860b' : '#8c6d5a'}
                strokeWidth={l.kind === 'spouse' ? 3 : 1.6}
              />
            ))}
          </svg>
          {layout.cards.map((c) => (
            <Card
              key={`${c.ownerId}:${c.person.id}`}
              card={c}
              selected={selectedId === c.person.id}
              highlighted={highlightId === c.person.id}
              onSelect={onSelect}
            />
          ))}
          {layout.toggles.map((t) => {
            const name =
              layout.cards.find((c) => c.person.id === t.id && !c.isSpouse)?.person.name ?? '';
            return (
              <button
                key={`t-${t.id}`}
                type="button"
                onClick={() => onToggle(t.id)}
                aria-expanded={t.expanded}
                // Nhãn bắt đầu bằng đúng chữ hiển thị (+N) để người dùng giọng nói gọi được (WCAG 2.5.3)
                aria-label={
                  t.expanded
                    ? `Thu gọn nhánh con của ${name}`
                    : `+${t.hidden}: mở nhánh con của ${name} (${t.hidden} người)`
                }
                className="absolute flex h-8 min-w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-son bg-white px-1.5 text-sm font-bold text-son shadow hover:bg-son hover:text-white focus-visible:outline-3 focus-visible:outline-son"
                style={{ left: t.x, top: t.y }}
              >
                {t.expanded ? '−' : `+${t.hidden}`}
              </button>
            );
          })}
        </div>
      </div>
      <div className="absolute right-3 bottom-3 flex flex-col gap-2">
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
