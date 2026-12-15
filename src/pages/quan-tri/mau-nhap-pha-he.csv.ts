// File CSV mẫu để nhập phả hệ (cần đăng nhập: nằm dưới /quan-tri). Dữ liệu ví dụ HƯ CẤU.
import type { APIRoute } from 'astro';

import { stringifyCsv } from '~/lib/csv';
import { PERSON_CSV_COLUMNS, PERSON_CSV_OPTIONAL_COLUMNS } from '~/lib/person-csv';

const COLUMNS = [...PERSON_CSV_COLUMNS, ...PERSON_CSV_OPTIONAL_COLUMNS];
const EXAMPLE: Record<string, string>[] = [
  {
    ma: 'T1',
    ho_ten: 'Nguyễn Đình Ví Dụ',
    gioi_tinh: 'nam',
    doi: '1',
    ma_vo_chong: 'D1',
    nam_sinh: '1820',
    ngay_mat_am: '12/3/1890',
    con_song: 'không',
    tieu_su: 'Cụ tổ (ví dụ, hư cấu).',
  },
  { ma: 'D1', ho_ten: 'Trần Thị Mẫu', gioi_tinh: 'nữ', doi: '1', con_song: 'không' },
  {
    ma: 'T2',
    ho_ten: 'Nguyễn Đình Thử',
    gioi_tinh: 'nam',
    doi: '2',
    ma_cha: 'T1',
    ma_me: 'D1',
    thu_tu_con: '1',
    ngay_sinh: '05/06/1850',
    con_song: 'không',
    gio_am_thang: '8',
    gio_am_ngay: '15',
  },
  {
    ma: 'T3',
    ho_ten: 'Nguyễn Thị Nghiệm',
    gioi_tinh: 'nữ',
    doi: '2',
    ma_cha: 'T1',
    thu_tu_con: '2',
    quan_he_cha: 'nuôi',
    ghi_chu_noi_bo: 'Ghi chú chỉ người quản trị thấy',
  },
];

export const GET: APIRoute = () =>
  new Response(stringifyCsv([COLUMNS, ...EXAMPLE.map((r) => COLUMNS.map((c) => r[c] ?? ''))]), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="mau-nhap-pha-he.csv"',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
