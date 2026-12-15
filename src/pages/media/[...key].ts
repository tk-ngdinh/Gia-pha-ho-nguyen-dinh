// Phục vụ ảnh từ R2 với cache dài hạn (key không đổi nội dung → immutable).
import { env } from 'cloudflare:workers';

import type { APIRoute } from 'astro';

import { IMMUTABLE_CACHE_CONTROL, isValidMediaKey } from '~/lib/media';

const notFound = () =>
  new Response('Không tìm thấy ảnh', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export const GET: APIRoute = async ({ params, request }) => {
  const key = params.key ?? '';
  if (!isValidMediaKey(key)) return notFound();

  const object = await env.MEDIA.get(key, { onlyIf: request.headers });
  if (object === null) return notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Cache-Control', IMMUTABLE_CACHE_CONTROL);
  headers.set('X-Content-Type-Options', 'nosniff');
  // Ảnh SVG (placeholder) không được chạy script khi mở trực tiếp
  headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");

  if (!('body' in object) || !object.body) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(object.body, { headers });
};
