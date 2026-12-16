// Phục vụ ảnh/video/file từ R2 với cache dài hạn (key không đổi nội dung → immutable).
// Mọi phản hồi (200/206/304/404/416) đều có nosniff + CSP chặt (SPEC mục 6).
// Hỗ trợ Range (206): Safari/iPhone chỉ phát <video> khi máy chủ trả từng đoạn; tua video cũng cần.
// File Word/Excel/PDF tải về kèm tên gốc (Content-Disposition lưu trong R2 lúc tải lên).
import { env } from 'cloudflare:workers';

import type { APIRoute } from 'astro';

import { IMMUTABLE_CACHE_CONTROL, isValidMediaKey, MEDIA_SECURITY_HEADERS } from '~/lib/media';

const notFound = () =>
  new Response('Không tìm thấy ảnh', {
    status: 404,
    headers: {
      ...MEDIA_SECURITY_HEADERS,
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });

const handle = async (key: string, request: Request, withBody: boolean) => {
  if (!isValidMediaKey(key)) return notFound();

  const wantsRange = request.headers.has('Range');
  let object: R2Object | R2ObjectBody | null;
  try {
    object = await env.MEDIA.get(key, {
      onlyIf: request.headers,
      ...(wantsRange ? { range: request.headers } : {}),
    });
  } catch {
    // Range sai cú pháp / ngoài kích thước
    const head = await env.MEDIA.head(key);
    if (!head) return notFound();
    return new Response(null, {
      status: 416,
      headers: { ...MEDIA_SECURITY_HEADERS, 'Content-Range': `bytes */${head.size}` },
    });
  }
  if (object === null) return notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Cache-Control', IMMUTABLE_CACHE_CONTROL);
  headers.set('Accept-Ranges', 'bytes');
  for (const [name, value] of Object.entries(MEDIA_SECURITY_HEADERS)) headers.set(name, value);

  if (!('body' in object) || !object.body) {
    return new Response(null, { status: 304, headers });
  }
  const range = object.range as { offset?: number; length?: number; suffix?: number } | undefined;
  if (wantsRange && range) {
    const size = object.size;
    const offset =
      range.suffix !== undefined ? Math.max(0, size - range.suffix) : (range.offset ?? 0);
    const length = range.suffix !== undefined ? size - offset : (range.length ?? size - offset);
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${size}`);
    headers.set('Content-Length', String(length));
    return new Response(withBody ? object.body : null, { status: 206, headers });
  }
  headers.set('Content-Length', String(object.size));
  return new Response(withBody ? object.body : null, { headers });
};

export const GET: APIRoute = ({ params, request }) => handle(params.key ?? '', request, true);
export const HEAD: APIRoute = ({ params, request }) => handle(params.key ?? '', request, false);
