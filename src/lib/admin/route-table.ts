// MỌI API quản trị (/api/quan-tri/<khoá>) khai báo ở đây: phương thức + vai trò tối thiểu.
// Bộ điều phối (src/pages/api/quan-tri/[...path].ts) kiểm tra lại vai trò trước khi gọi handler,
// và test (unit + Playwright) duyệt bảng này để chắc mọi route ghi đều trả 401/403 đúng.
// Module thuần (không import Worker) để Playwright import được.

export type AdminRouteRole = 'editor' | 'admin';

export interface AdminRouteSpec {
  method: 'GET' | 'POST';
  role: AdminRouteRole;
  /** Mô tả ngắn (hiện trong báo cáo test) */
  label: string;
}

export const ADMIN_ROUTES = {
  // Thành viên & hôn nhân
  'thanh-vien/luu': { method: 'POST', role: 'editor', label: 'Thêm/sửa thành viên' },
  'thanh-vien/xoa': { method: 'POST', role: 'editor', label: 'Xoá thành viên' },
  'thanh-vien/anh': { method: 'POST', role: 'editor', label: 'Tải ảnh chân dung' },
  'thanh-vien/xoa-anh': { method: 'POST', role: 'editor', label: 'Xoá ảnh chân dung' },
  'thanh-vien/tim': { method: 'GET', role: 'editor', label: 'Tìm thành viên (combobox)' },
  'hon-nhan/them': { method: 'POST', role: 'editor', label: 'Thêm vợ/chồng' },
  'hon-nhan/xoa': { method: 'POST', role: 'editor', label: 'Bỏ quan hệ vợ/chồng' },
  // Nhập / xuất
  'nhap-csv/xem-truoc': { method: 'POST', role: 'editor', label: 'Xem trước CSV' },
  'nhap-csv/ghi': { method: 'POST', role: 'editor', label: 'Ghi CSV vào phả hệ' },
  'xuat/thanh-vien.csv': { method: 'GET', role: 'editor', label: 'Xuất CSV thành viên' },
  'xuat/sao-luu.json': { method: 'GET', role: 'editor', label: 'Xuất sao lưu JSON' },
  'sao-luu/tai': { method: 'GET', role: 'editor', label: 'Tải bản sao lưu đã lưu' },
  // Nội dung
  'bai-viet/luu': { method: 'POST', role: 'editor', label: 'Lưu bài viết' },
  'bai-viet/xoa': { method: 'POST', role: 'editor', label: 'Xoá bài viết' },
  'bai-viet/anh': { method: 'POST', role: 'editor', label: 'Chèn ảnh vào bài viết' },
  'cong-duc/luu': { method: 'POST', role: 'editor', label: 'Nhập đợt công đức (Excel)' },
  'cong-duc/xoa': { method: 'POST', role: 'editor', label: 'Xoá đợt công đức' },
  'su-kien/luu': { method: 'POST', role: 'editor', label: 'Lưu sự kiện' },
  'su-kien/xoa': { method: 'POST', role: 'editor', label: 'Xoá sự kiện' },
  'xem-truoc-markdown': { method: 'POST', role: 'editor', label: 'Xem trước markdown' },
  // Album & ảnh
  'album/luu': { method: 'POST', role: 'editor', label: 'Lưu album' },
  'album/xoa': { method: 'POST', role: 'editor', label: 'Xoá album' },
  'album/anh-bia': { method: 'POST', role: 'editor', label: 'Chọn ảnh bìa' },
  'anh/tai-len': { method: 'POST', role: 'editor', label: 'Tải ảnh vào album' },
  'anh/sua': { method: 'POST', role: 'editor', label: 'Sửa chú thích ảnh' },
  'anh/xoa': { method: 'POST', role: 'editor', label: 'Xoá ảnh' },
  'anh/sap-xep': { method: 'POST', role: 'editor', label: 'Sắp xếp ảnh' },
  // Tin nhắn, cài đặt
  'lien-he/da-doc': { method: 'POST', role: 'editor', label: 'Đánh dấu tin nhắn' },
  'lien-he/xoa': { method: 'POST', role: 'editor', label: 'Xoá tin nhắn' },
  'cai-dat/luu': { method: 'POST', role: 'editor', label: 'Lưu cài đặt' },
  'cai-dat/banner': { method: 'POST', role: 'editor', label: 'Tải ảnh banner' },
  'cai-dat/anh-chia-se': { method: 'POST', role: 'editor', label: 'Tạo lại ảnh chia sẻ' },
  // Tài khoản — CHỈ admin
  'tai-khoan/tao': { method: 'POST', role: 'admin', label: 'Tạo tài khoản' },
  'tai-khoan/khoa': { method: 'POST', role: 'admin', label: 'Khoá tài khoản' },
  'tai-khoan/mo-khoa': { method: 'POST', role: 'admin', label: 'Mở khoá tài khoản' },
  'tai-khoan/doi-vai-tro': { method: 'POST', role: 'admin', label: 'Đổi vai trò' },
  'tai-khoan/xoa': { method: 'POST', role: 'admin', label: 'Xoá tài khoản đã khoá' },
} as const satisfies Record<string, AdminRouteSpec>;

export type AdminRouteKey = keyof typeof ADMIN_ROUTES;

export const isAdminRouteKey = (key: string): key is AdminRouteKey =>
  Object.prototype.hasOwnProperty.call(ADMIN_ROUTES, key);
