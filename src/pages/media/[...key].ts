// Phục vụ ảnh từ R2 với cache dài hạn (key không đổi nội dung → immutable).
// Mọi phản hồi (200/304/404) đều có nosniff + CSP chặt (SPEC mục 6).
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

export const GET: APIRoute = async ({ params, request }) => {
  const key = params.key ?? '';
  if (!isValidMediaKey(key)) return notFound();

  const object = await env.MEDIA.get(key, { onlyIf: request.headers });
  if (object === null) return notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Cache-Control', IMMUTABLE_CACHE_CONTROL);
  for (const [name, value] of Object.entries(MEDIA_SECURITY_HEADERS)) headers.set(name, value);

  if (!('body' in object) || !object.body) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(object.body, { headers });
};
