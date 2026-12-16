-- Trang quản trị gọn lại (sau M7): bài viết soạn bằng trình soạn thảo kiểu Word, lưu HTML đã lọc
-- an toàn ở server. Bài cũ giữ nguyên markdown (`body_format` mặc định 'markdown').
ALTER TABLE `posts` ADD `body_format` text DEFAULT 'markdown' NOT NULL;
--> statement-breakpoint
-- Bỏ mục Công đức riêng: mỗi đợt công đức đã nhập từ Excel thành MỘT bài chuyên mục Công đức,
-- nội dung là khung bảng (cùng kiểu khung file Excel của trình soạn thảo mới), có dòng tổng cộng.
-- Chữ người nhập được thoát HTML (&, <, >, "). Số tiền viết kiểu Việt Nam (1.234.567).
-- Slug "cong-duc-<8 ký tự đầu của id>"; trùng slug có sẵn thì thêm id đầy đủ.
INSERT INTO `posts` (`id`, `slug`, `title`, `category`, `body`, `body_format`, `is_featured`, `published_at`, `status`, `author_user_id`, `created_at`, `updated_at`)
SELECT
	b.`id`,
	CASE WHEN EXISTS (SELECT 1 FROM `posts` x WHERE x.`slug` = 'cong-duc-' || substr(b.`id`, 1, 8))
		THEN 'cong-duc-' || b.`id` ELSE 'cong-duc-' || substr(b.`id`, 1, 8) END,
	b.`title`,
	'cong-duc',
	'<figure class="tep" data-tep="xlsx" data-ten="'
		|| replace(replace(replace(replace(coalesce(b.`source_file`, b.`title`), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
		|| '"><figcaption class="tep-dau"><span class="tep-loai">Excel</span><span class="tep-ten">'
		|| replace(replace(replace(coalesce(b.`source_file`, b.`title`), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
		|| '</span></figcaption><div class="tep-xem"><div class="tep-bang" role="region" aria-label="Bảng công đức" tabindex="0"><table><thead><tr><th>STT</th><th>Họ và tên</th><th>Chi/Địa chỉ</th><th>Số tiền (đồng)</th><th>Hiện vật</th><th>Ghi chú</th></tr></thead><tbody>'
		|| coalesce((
			SELECT group_concat(
				'<tr><td>' || replace(replace(replace(coalesce(d.`stt`, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
				|| '</td><td>' || replace(replace(replace(d.`full_name`, '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
				|| '</td><td>' || replace(replace(replace(coalesce(d.`branch`, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
				|| '</td><td style="text-align: right">' || coalesce(replace(printf('%,d', d.`amount`), ',', '.'), '')
				|| '</td><td>' || replace(replace(replace(coalesce(d.`in_kind`, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
				|| '</td><td>' || replace(replace(replace(coalesce(d.`note`, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
				|| '</td></tr>',
				'' ORDER BY d.`position`)
			FROM `donations` d WHERE d.`batch_id` = b.`id`
		), '')
		|| '</tbody><tfoot><tr><th colspan="3" scope="row">Tổng cộng</th><td style="text-align: right">'
		|| replace(printf('%,d', b.`total_amount`), ',', '.')
		|| '</td><td></td><td></td></tr></tfoot></table></div></div></figure>',
	'html',
	0,
	b.`created_at`,
	'published',
	b.`created_by_user_id`,
	b.`created_at`,
	b.`updated_at`
FROM `donation_batches` b
WHERE NOT EXISTS (SELECT 1 FROM `posts` p WHERE p.`id` = b.`id`);
--> statement-breakpoint
DROP TABLE `donations`;
--> statement-breakpoint
DROP TABLE `donation_batches`;
