// Trang "Thành viên" đã bỏ (sau M7): sửa từng người trên trang Sửa cây (góp ý mục 11).
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ redirect }) => redirect('/quan-tri/sua-cay', 301);
