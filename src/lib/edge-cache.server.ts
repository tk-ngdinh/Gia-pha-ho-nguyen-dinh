// Cache ngắn cho dữ liệu đọc nhiều (số liệu trang chủ…), tránh truy vấn D1 mỗi lượt xem.
// Hai lớp: bộ nhớ của isolate (nhanh nhất, mất khi isolate dừng) → Cache API của Cloudflare
// (dùng chung trong một trung tâm dữ liệu) → hàm tải thật. Dữ liệu phải tuần tự hoá được JSON.
// Không dùng cho dữ liệu riêng tư theo người dùng.

const CACHE_ORIGIN = 'https://cache.gia-pha.internal/';

const memory = new Map<string, { expires: number; value: unknown }>();

function edgeCache(): Cache | null {
  try {
    return (globalThis.caches as unknown as { default?: Cache } | undefined)?.default ?? null;
  } catch {
    return null;
  }
}

export async function cached<T>(
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
  options: { enabled?: boolean } = {},
): Promise<T> {
  // `astro dev`: không cache (Cache API local lưu xuống đĩa, giữ qua lần khởi động lại → sau
  // `pnpm db:seed` trang chủ vẫn hiện số cũ tới 5 phút, rất dễ nhầm).
  if (!(options.enabled ?? !import.meta.env.DEV)) return load();
  const now = Date.now();
  const hit = memory.get(key);
  if (hit && hit.expires > now) return hit.value as T;

  const cache = edgeCache();
  const request = new Request(CACHE_ORIGIN + encodeURIComponent(key));
  if (cache) {
    try {
      const res = await cache.match(request);
      if (res) {
        const value = (await res.json()) as T;
        const age = Number(res.headers.get('x-cached-at') ?? now);
        memory.set(key, { expires: age + ttlSeconds * 1000, value });
        return value;
      }
    } catch {
      // Cache API lỗi (môi trường không hỗ trợ): bỏ qua, tải thẳng
    }
  }

  const value = await load();
  memory.set(key, { expires: now + ttlSeconds * 1000, value });
  if (cache) {
    try {
      await cache.put(
        request,
        new Response(JSON.stringify(value), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': `max-age=${ttlSeconds}`,
            'x-cached-at': String(now),
          },
        }),
      );
    } catch {
      // không cache được thì thôi
    }
  }
  return value;
}

/** Xoá một khoá (trang quản trị gọi sau khi sửa dữ liệu — M6). */
export async function invalidate(key: string): Promise<void> {
  memory.delete(key);
  try {
    await edgeCache()?.delete(new Request(CACHE_ORIGIN + encodeURIComponent(key)));
  } catch {
    // bỏ qua
  }
}
