// Chỉ thị island `client:interaction`: chỉ tải JS (React + component) khi người dùng chạm,
// bấm hoặc gõ vào vùng của island — trang vẫn nhẹ như HTML tĩnh cho tới lúc đó.
// Giá trị (tuỳ chọn) là một URL JSON: được tải song song với JS để gợi ý hiện nhanh hơn;
// component lấy lại đúng promise đó bằng `takePrefetched(url)`.
import type { ClientDirective } from 'astro';

const EVENTS = ['focusin', 'pointerdown', 'input', 'keydown'] as const;

type PrefetchStore = Record<string, Promise<unknown> | undefined>;

function store(): PrefetchStore {
  const w = window as unknown as { __giaPhaPrefetch?: PrefetchStore };
  return (w.__giaPhaPrefetch ??= {});
}

/** Lấy (một lần) dữ liệu đã tải trước theo URL, nếu có. */
export function takePrefetched<T>(url: string): Promise<T> | undefined {
  const s = store();
  const p = s[url] as Promise<T> | undefined;
  delete s[url];
  return p;
}

export function fetchJson<T>(url: string): Promise<T> {
  return fetch(url, { headers: { Accept: 'application/json' } }).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json() as Promise<T>;
  });
}

const interaction: ClientDirective = (load, opts, el) => {
  let started = false;
  const start = async () => {
    if (started) return;
    started = true;
    for (const e of EVENTS) el.removeEventListener(e, start);
    const url = typeof opts.value === 'string' && opts.value.startsWith('/') ? opts.value : null;
    if (url) {
      const p = fetchJson(url);
      p.catch(() => undefined); // lỗi do component tự xử lý khi lấy promise
      store()[url] = p;
    }
    const hydrate = await load();
    await hydrate();
  };
  for (const e of EVENTS) el.addEventListener(e, start, { passive: true });
};

export default interaction;
