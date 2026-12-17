// /pha-do.json — đúng dữ liệu công khai mà /pha-do nhúng vào trang (loadTreeData: chỉ các cột
// TREE_PERSON_COLUMNS, năm sinh/mất). Ô "Tra cứu phả đồ" ở trang chủ chỉ gọi khi người dùng
// bắt đầu chạm/gõ vào ô (góp ý mục 10), nên không lộ thêm gì so với trang /pha-do.
import type { APIRoute } from 'astro';

import { loadTreeData } from '~/lib/family-tree.server';

export const GET: APIRoute = async () => {
  try {
    const data = await loadTreeData();
    return new Response(JSON.stringify(data), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        // Ngắn: sửa phả hệ xong vài phút là gợi ý ở trang chủ cập nhật
        'Cache-Control': 'public, max-age=120',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
      },
    });
  } catch (error) {
    console.error('[pha-do.json]', error);
    return new Response(JSON.stringify({ ok: false }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': '60' },
    });
  }
};
