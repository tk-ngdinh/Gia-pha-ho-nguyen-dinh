# Góp ý của chủ dự án sau M7 (cần sửa)

Ghi theo thứ tự chủ dự án nêu. Làm lần lượt, mỗi mục xong thì đánh dấu [x].

## 1. Header (src/components/layout/Header.astro)

- [x] Bỏ logo tròn "DH" (ClanSeal ở đầu header). Nếu ClanSeal không còn chỗ dùng nào khác thì xoá component và import thừa.
- [x] Đổi chữ tiêu đề "Gia phả dòng họ" thành **DÒNG HỌ NGUYỄN ĐÌNH** (viết hoa như vậy). Dòng phụ "Nhân sinh do tổ – Uống nước nhớ nguồn" giữ nguyên.
- [x] Bỏ nút cỡ chữ A− / A+ (hiện chỉ hiện từ màn hình `sm` trở lên; không giữ lại ở mobile). Lý do: máy tính đã có Ctrl + cuộn chuột để phóng to/thu nhỏ; điện thoại dùng cỡ chữ mặc định (>= 17px theo SPEC mục 9).
  - Gỡ luôn phần script/CSS/localStorage lưu 4 mức cỡ chữ và các test (unit, e2e, axe) liên quan; cập nhật README, docs/DECISIONS.md (mục M7 "Cỡ chữ" đã bị thay thế).
  - Kiểm tra lại: header gọn trên mobile (menu không vỡ), Lighthouse Accessibility vẫn >= 90, `pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e && pnpm build` đều xanh.
- Ghi chú kỹ thuật: tiêu đề hiện lấy từ `settings.clanName` (site_settings), không cứng trong Header. Tên dòng họ lấy từ site_settings (`clanName`) nếu đã có thì dùng giá trị đó; nếu chưa khớp thì đặt giá trị mặc định/seed là "Nguyễn Đình" và hiển thị chữ hoa bằng CSS hoặc `toUpperCase` có dấu tiếng Việt đúng. Cũng kiểm tra `<title>`, thẻ Open Graph và footer có còn ghi "Gia phả dòng họ" hay không, thống nhất lại nếu cần (hỏi chủ dự án nếu phân vân).

## 2. Phả đồ — bỏ khung "Tuỳ chọn hiển thị" (src/components/tree/FamilyTreeApp.tsx)

Chủ dự án đã chốt: bỏ toàn bộ khung "Tuỳ chọn hiển thị", luôn hiện đầy đủ.

- [x] Xoá khung gồm: "Số đời mở sẵn", "Hiện con gái", "Hiện vợ/chồng", "Hướng cây".
- [x] Mặc định cố định: luôn hiện con gái và vợ/chồng; cây **dọc**; **mở sẵn 3 đời**, người xem bấm nút tròn +/− dưới thẻ để mở/đóng từng nhánh như hiện nay (không mở hết ~418 người ngay từ đầu để giữ cây dễ đọc và mượt trên điện thoại).
- [x] URL: bỏ đọc/ghi các tham số `depth`, `daughters`, `spouses`, `dir`. Link cũ có các tham số này vẫn mở bình thường (bỏ qua tham số). Giữ `view`, `focus`, `root`.
- [x] Xoá code chỉ phục vụ các tuỳ chọn đã bỏ (ví dụ logic ẩn con gái và dòng "và N con gái", chế độ cây ngang) nếu không còn chỗ dùng; sửa/xoá test liên quan (`src/lib/family-tree.test.ts`, `src/lib/tree-layout.test.ts`, `e2e/pha-do.spec.ts`) và `scripts/perf-tree.ts`.
- [x] Cập nhật docs/DECISIONS.md (mục M4 "Vẽ cây": ghi là đã bỏ các tuỳ chọn theo góp ý chủ dự án).
- Kiểm tra: phả đồ dữ liệu mẫu và dữ liệu thật vẫn vẽ đúng, chân trang không nhảy (CLS 0), Lighthouse phả đồ Performance và Accessibility >= 90, e2e + axe xanh.

## 3. Phả đồ — mở toàn bộ cây ngay khi vào trang

Chủ dự án chốt: không mở sẵn 3 đời nữa, vào trang là thấy **toàn bộ** các đời (thay cho quy ước "mở sẵn 3 đời" ở mục 2).

- [x] Luôn hiện toàn bộ cây, mọi nhánh đều mở.
- [x] Bỏ hẳn nút tròn +/− (mở/đóng nhánh, số "+N" người đang ẩn) dưới thẻ ở chế độ Cây. Chế độ Thư mục và Danh sách giữ nguyên (Thư mục là phương án dễ tiếp cận theo SPEC mục 9). Xoá state/logic thu gọn nhánh và test liên quan; link có `focus`/`root` vẫn hoạt động.
- [x] Khi mở trang, cây vừa khung (fit) hoặc zoom vào phần gốc cho dễ định hướng; người xem kéo/zoom để xem tiếp. Link có `focus` vẫn zoom tới người đó.
- [x] Đo lại hiệu năng với dữ liệu thật (418 người) bằng `pnpm perf:tree` và Lighthouse mobile trang /pha-do: Performance và Accessibility >= 90, CLS 0, kéo/zoom vẫn mượt. Nếu không đạt thì báo số liệu và đề xuất cách xử lý, chưa tự đổi mặc định.
- [x] Cập nhật test e2e, docs/DECISIONS.md.
