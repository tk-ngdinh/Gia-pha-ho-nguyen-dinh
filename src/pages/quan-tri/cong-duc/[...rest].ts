// Mục "Công đức" riêng đã bỏ (sau M7): công đức là bài chuyên mục Công đức, kéo file Excel vào bài.
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ redirect }) => redirect('/quan-tri/tin-tuc?muc=cong-duc', 301);
