-- Milestone 6: đăng nhập chuyển sang Cloudflare Access (mã PIN qua email).
-- Bỏ bảng của Better Auth (phiên, mật khẩu, xác minh) và bảng đếm đăng nhập sai; thay `user`
-- bằng `users` (email, vai trò, khoá). Người dùng cũ (nếu có) được chép sang, không chép mật khẩu.
-- Viết tay (drizzle-kit sinh câu INSERT sai cho cột mới `actor_email`); snapshot là trạng thái cuối.
PRAGMA defer_foreign_keys = ON;--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text,
	`role` text DEFAULT 'editor' NOT NULL,
	`banned` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
INSERT INTO `users`("id", "email", "name", "role", "banned", "created_at", "updated_at") SELECT "id", lower("email"), "name", "role", "banned", "created_at", "updated_at" FROM `user`;--> statement-breakpoint
CREATE TABLE `__new_audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`actor_email` text,
	`entity` text NOT NULL,
	`entity_id` text,
	`action` text NOT NULL,
	`diff` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_audit_log`("id", "user_id", "actor_email", "entity", "entity_id", "action", "diff", "created_at", "updated_at") SELECT a."id", a."user_id", lower(u."email"), a."entity", a."entity_id", a."action", a."diff", a."created_at", a."updated_at" FROM `audit_log` a LEFT JOIN `user` u ON u."id" = a."user_id";--> statement-breakpoint
DROP TABLE `audit_log`;--> statement-breakpoint
ALTER TABLE `__new_audit_log` RENAME TO `audit_log`;--> statement-breakpoint
CREATE INDEX `audit_log_entity_idx` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE INDEX `audit_log_created_idx` ON `audit_log` (`created_at`);--> statement-breakpoint
CREATE TABLE `__new_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`excerpt` text,
	`body` text DEFAULT '' NOT NULL,
	`cover_key` text,
	`is_featured` integer DEFAULT false NOT NULL,
	`published_at` integer,
	`status` text DEFAULT 'draft' NOT NULL,
	`author_user_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_posts`("id", "slug", "title", "category", "excerpt", "body", "cover_key", "is_featured", "published_at", "status", "author_user_id", "created_at", "updated_at") SELECT "id", "slug", "title", "category", "excerpt", "body", "cover_key", "is_featured", "published_at", "status", "author_user_id", "created_at", "updated_at" FROM `posts`;--> statement-breakpoint
DROP TABLE `posts`;--> statement-breakpoint
ALTER TABLE `__new_posts` RENAME TO `posts`;--> statement-breakpoint
CREATE UNIQUE INDEX `posts_slug_unique` ON `posts` (`slug`);--> statement-breakpoint
CREATE INDEX `posts_category_published_idx` ON `posts` (`category`,`status`,`published_at`);--> statement-breakpoint
DROP TABLE IF EXISTS `session`;--> statement-breakpoint
DROP TABLE IF EXISTS `account`;--> statement-breakpoint
DROP TABLE IF EXISTS `verification`;--> statement-breakpoint
DROP TABLE IF EXISTS `login_failures`;--> statement-breakpoint
DROP TABLE IF EXISTS `user`;
