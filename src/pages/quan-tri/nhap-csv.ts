// "Nhập / xuất" đã đổi thành "Sửa cây" (góp ý mục 11): link cũ chuyển hẳn sang trang mới.
// Nhập CSV / sao lưu nằm trong khung "Nhập / sao lưu nâng cao" ở cuối trang đó.
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ redirect }) => redirect('/quan-tri/sua-cay', 301);
