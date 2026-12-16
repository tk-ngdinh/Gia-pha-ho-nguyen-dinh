// File Excel mẫu nhập công đức (cần đăng nhập: nằm dưới /quan-tri). Chỉ có dòng tiêu đề cột —
// không có dòng ví dụ để không ai lỡ nhập dữ liệu mẫu lên trang công khai.
import type { APIRoute } from 'astro';

import { writeXlsx } from '~/lib/xlsx';

/** Cột mẫu (chủ dự án chốt đủ 6 cột) — kéo file đã điền vào bài Công đức để hiện khung bảng. */
const DONATION_COLUMNS = [
  { header: 'STT', width: 6 },
  { header: 'Họ và tên', width: 30 },
  { header: 'Chi/Địa chỉ', width: 26 },
  { header: 'Số tiền (đồng)', width: 18 },
  { header: 'Hiện vật', width: 26 },
  { header: 'Ghi chú', width: 30 },
] as const;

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
