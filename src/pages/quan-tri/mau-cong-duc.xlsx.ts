// File Excel mẫu nhập công đức (cần đăng nhập: nằm dưới /quan-tri). Chỉ có dòng tiêu đề cột —
// không có dòng ví dụ để không ai lỡ nhập dữ liệu mẫu lên trang công khai.
import type { APIRoute } from 'astro';

import { DONATION_COLUMNS } from '~/lib/donations';
import { writeXlsx } from '~/lib/xlsx';

export const GET: APIRoute = () =>
  new Response(
    writeXlsx(
      'Công đức',
      [DONATION_COLUMNS.map((c) => c.header)],
      DONATION_COLUMNS.map((c) => c.width),
    ) as BodyInit,
    {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="mau-cong-duc.xlsx"',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
