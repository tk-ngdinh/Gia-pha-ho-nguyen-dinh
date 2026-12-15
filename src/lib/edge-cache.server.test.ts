import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cached, invalidate } from './edge-cache.server';

/** Cache API giả lập (Map theo URL), đủ cho match/put/delete. */
function fakeCache() {
  const store = new Map<string, Response>();
  return {
    store,
    match: vi.fn(async (req: Request) => store.get(req.url)?.clone()),
    put: vi.fn(async (req: Request, res: Response) => void store.set(req.url, res)),
    delete: vi.fn(async (req: Request) => store.delete(req.url)),
  };
}

describe('cached', () => {
  let cache: ReturnType<typeof fakeCache>;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T00:00:00Z'));
    cache = fakeCache();
    vi.stubGlobal('caches', { default: cache });
  });
  afterEach(async () => {
    await invalidate('k');
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('trong thời hạn chỉ gọi hàm tải (truy vấn D1) một lần', async () => {
    const load = vi.fn(async () => ({ members: 42 }));
    for (let i = 0; i < 5; i++) {
      expect(await cached('k', 300, load, { enabled: true })).toEqual({ members: 42 });
    }
    expect(load).toHaveBeenCalledTimes(1);
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it('hết 5 phút thì tải lại', async () => {
    const load = vi.fn(async () => 1);
    await cached('k', 300, load, { enabled: true });
    vi.advanceTimersByTime(299_000);
    await cached('k', 300, load, { enabled: true });
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2_000);
    cache.store.clear(); // Cache API thật cũng hết hạn theo max-age
    await cached('k', 300, load, { enabled: true });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('isolate mới (bộ nhớ trống) đọc lại từ Cache API, không truy vấn D1', async () => {
    const load = vi.fn(async () => ({ n: 7 }));
    await cached('k', 300, load, { enabled: true });
    await invalidate('k'); // xoá cả hai lớp…
    await cached('k', 300, load, { enabled: true }); // …nên tải lại
    expect(load).toHaveBeenCalledTimes(2);
    // Mô phỏng isolate khác: xoá bộ nhớ bằng invalidate rồi ghi lại Cache API
    const fresh = vi.fn(async () => ({ n: 8 }));
    const stored = cache.store.get('https://cache.gia-pha.internal/k')!.clone();
    await invalidate('k');
    cache.store.set('https://cache.gia-pha.internal/k', stored);
    expect(await cached('k', 300, fresh, { enabled: true })).toEqual({ n: 7 });
    expect(fresh).not.toHaveBeenCalled();
  });

  it('không có Cache API vẫn chạy (chỉ cache trong bộ nhớ)', async () => {
    vi.stubGlobal('caches', undefined);
    const load = vi.fn(async () => 'x');
    await cached('k', 300, load, { enabled: true });
    await cached('k', 300, load, { enabled: true });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tắt cache (astro dev) thì luôn tải mới', async () => {
    const load = vi.fn(async () => 'x');
    await cached('k', 300, load, { enabled: false });
    await cached('k', 300, load, { enabled: false });
    expect(load).toHaveBeenCalledTimes(2);
  });
});
