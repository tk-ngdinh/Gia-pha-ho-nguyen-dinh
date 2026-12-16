// Trang "Thành viên" đã bỏ (sau M7): sửa nhanh một người ở trang Nhập / xuất, sửa hàng loạt bằng CSV.
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ redirect }) => redirect('/quan-tri/nhap-csv#sua-nhanh', 301);
