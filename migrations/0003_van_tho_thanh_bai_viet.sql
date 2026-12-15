-- Góp ý chủ dự án mục 4: văn thơ thành bài viết thường (posts.category = 'van-tho').
-- Chuyển mọi dòng của bảng poems sang posts TRƯỚC khi xoá bảng (DB thật chưa có bài văn thơ nào;
-- dữ liệu mẫu/local thì giữ được). Bài văn thơ hiển thị với xuống dòng giữ nguyên (markdown
-- `breaks`), nên nguyên tác/phiên âm/dịch nghĩa chép nguyên văn vào các mục "##".
-- Trùng slug với bài viết có sẵn → thêm hậu tố "-van-tho" (/van-tho/<slug> cũ vẫn chuyển hướng đúng).
INSERT INTO `posts` (`id`, `slug`, `title`, `category`, `excerpt`, `body`, `is_featured`, `published_at`, `status`, `created_at`, `updated_at`)
SELECT
	p.`id`,
	CASE WHEN EXISTS (SELECT 1 FROM `posts` x WHERE x.`slug` = p.`slug`) THEN p.`slug` || '-van-tho' ELSE p.`slug` END,
	p.`title`,
	'van-tho',
	trim(
		upper(substr(p.`genre`, 1, 1)) || substr(p.`genre`, 2)
		|| coalesce(' · ' || p.`composed_year`, '')
		|| coalesce(' · ' || coalesce((SELECT pe.`full_name` FROM `persons` pe WHERE pe.`id` = p.`author_person_id`), p.`author_name_text`), '')
	),
	trim(
		coalesce('## Nguyên tác' || char(10) || char(10) || nullif(trim(p.`original_text`), '') || char(10) || char(10), '')
		|| coalesce('## Phiên âm' || char(10) || char(10) || nullif(trim(p.`transliteration`), '') || char(10) || char(10), '')
		|| coalesce('## Dịch nghĩa' || char(10) || char(10) || nullif(trim(p.`translation`), '') || char(10) || char(10), '')
		|| coalesce('## Hoàn cảnh sáng tác' || char(10) || char(10) || nullif(trim(p.`context`), '') || char(10), '')
	),
	p.`is_featured`,
	CASE WHEN p.`status` = 'published' THEN p.`created_at` ELSE NULL END,
	p.`status`,
	p.`created_at`,
	p.`updated_at`
FROM `poems` p;
--> statement-breakpoint
DROP TABLE `poems`;
