// Mục "Bài viết" cũ đã gộp vào "Tin tức" (sau M7): giữ link/bookmark cũ.
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ params, redirect }) => {
  const rest = params.rest ?? '';
  return redirect(
    /^(moi|[0-9a-f-]{36})$/i.test(rest) ? `/quan-tri/tin-tuc/${rest}` : '/quan-tri/tin-tuc',
    301,
  );
};
