// Drizzle schema cho D1 (SQLite). Bảng/cột snake_case, thuộc tính TS camelCase.
// Mọi bảng có created_at / updated_at (Unix ms). Khóa chính là UUID dạng chuỗi.
import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

// ---------- Giá trị liệt kê ----------
export const GENDERS = ['male', 'female', 'unknown'] as const;
export const PARENT_RELATIONS = ['biological', 'adopted', 'step'] as const;
export const ALBUM_OCCASIONS = ['gio-to', 'thanh-minh', 'hop-ho', 'khuyen-hoc', 'khac'] as const;
/** Thứ tự = thứ tự tab ở /tin-tuc. `van-tho` thêm sau M7 (góp ý mục 4): văn thơ là bài viết thường. */
export const POST_CATEGORIES = ['tin-tuc', 'pha-ky', 'van-tho', 'cong-duc'] as const;
export const PUBLISH_STATUSES = ['draft', 'published'] as const;
export const CALENDARS = ['lunar', 'solar'] as const;
export const USER_ROLES = ['admin', 'editor'] as const;

export type Gender = (typeof GENDERS)[number];
export type ParentRelation = (typeof PARENT_RELATIONS)[number];
export type AlbumOccasion = (typeof ALBUM_OCCASIONS)[number];
export type PostCategory = (typeof POST_CATEGORIES)[number];
export type PublishStatus = (typeof PUBLISH_STATUSES)[number];
export type UserRole = (typeof USER_ROLES)[number];

// ---------- Cột dùng chung ----------
const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`);

const updatedAt = () =>
  integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`)
    .$onUpdateFn(() => new Date());

const timestamps = () => ({ createdAt: createdAt(), updatedAt: updatedAt() });

// =====================================================================
// Người quản trị. Đăng nhập do Cloudflare Access lo (mã PIN qua email); bảng này chỉ quyết định
// email nào được vào và với vai trò gì. Không lưu mật khẩu, không có phiên.
// =====================================================================
export const users = sqliteTable('users', {
  id: id(),
  /** Email (chữ thường) đúng như Cloudflare Access xác nhận */
  email: text('email').notNull().unique(),
  name: text('name'),
  role: text('role', { enum: USER_ROLES }).notNull().default('editor'),
  banned: integer('banned', { mode: 'boolean' }).notNull().default(false),
  ...timestamps(),
});

// =====================================================================
// Gia phả
// =====================================================================
export const persons = sqliteTable(
  'persons',
  {
    id: id(),
    fullName: text('full_name').notNull(),
    tabooName: text('taboo_name'),
    courtesyName: text('courtesy_name'),
    gender: text('gender', { enum: GENDERS }).notNull().default('unknown'),
    /** Đời thứ mấy, cụ thủy tổ = 1 */
    generation: integer('generation').notNull(),
    branch: text('branch'),
    fatherId: text('father_id').references((): AnySQLiteColumn => persons.id, {
      onDelete: 'set null',
    }),
    motherId: text('mother_id').references((): AnySQLiteColumn => persons.id, {
      onDelete: 'set null',
    }),
    fatherRelation: text('father_relation', { enum: PARENT_RELATIONS })
      .notNull()
      .default('biological'),
    motherRelation: text('mother_relation', { enum: PARENT_RELATIONS })
      .notNull()
      .default('biological'),
    /** `YYYY`, `YYYY-MM` hoặc `YYYY-MM-DD` */
    birthDateSolar: text('birth_date_solar'),
    deathDateSolar: text('death_date_solar'),
    /** Âm lịch `YYYY-MM-DD` */
    birthDateLunar: text('birth_date_lunar'),
    birthLunarLeap: integer('birth_lunar_leap', { mode: 'boolean' }).notNull().default(false),
    deathDateLunar: text('death_date_lunar'),
    deathLunarLeap: integer('death_lunar_leap', { mode: 'boolean' }).notNull().default(false),
    memorialLunarMonth: integer('memorial_lunar_month'),
    memorialLunarDay: integer('memorial_lunar_day'),
    /** true = còn sống, false = đã mất, null = chưa rõ */
    isLiving: integer('is_living', { mode: 'boolean' }),
    burialPlace: text('burial_place'),
    biography: text('biography'),
    photoKey: text('photo_key'),
    birthOrder: integer('birth_order'),
    isInFamilyLine: integer('is_in_family_line', { mode: 'boolean' }).notNull().default(true),
    showContact: integer('show_contact', { mode: 'boolean' }).notNull().default(false),
    phone: text('phone'),
    address: text('address'),
    /** Ghi chú nội bộ — CHỈ hiện trong trang quản trị */
    internalNote: text('internal_note'),
    ...timestamps(),
  },
  (t) => [
    index('persons_father_id_idx').on(t.fatherId),
    index('persons_mother_id_idx').on(t.motherId),
    index('persons_generation_idx').on(t.generation),
  ],
);

export const marriages = sqliteTable(
  'marriages',
  {
    id: id(),
    personAId: text('person_a_id')
      .notNull()
      .references(() => persons.id, { onDelete: 'cascade' }),
    personBId: text('person_b_id')
      .notNull()
      .references(() => persons.id, { onDelete: 'cascade' }),
    /** Vợ cả = 1, vợ thứ = 2… */
    marriageOrder: integer('marriage_order').notNull().default(1),
    note: text('note'),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('marriages_pair_uq').on(t.personAId, t.personBId),
    index('marriages_person_b_idx').on(t.personBId),
  ],
);

// =====================================================================
// Nội dung
// =====================================================================
export const albums = sqliteTable(
  'albums',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    year: integer('year').notNull(),
    occasion: text('occasion', { enum: ALBUM_OCCASIONS }).notNull().default('khac'),
    dateSolar: text('date_solar'),
    dateLunar: text('date_lunar'),
    location: text('location'),
    description: text('description'),
    /** Không đặt FK để tránh phụ thuộc vòng albums ↔ photos */
    coverPhotoId: text('cover_photo_id'),
    ...timestamps(),
  },
  (t) => [index('albums_year_idx').on(t.year)],
);

export const photos = sqliteTable(
  'photos',
  {
    id: id(),
    albumId: text('album_id')
      .notNull()
      .references(() => albums.id, { onDelete: 'cascade' }),
    r2Key: text('r2_key').notNull(),
    thumbR2Key: text('thumb_r2_key'),
    width: integer('width'),
    height: integer('height'),
    caption: text('caption'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps(),
  },
  (t) => [index('photos_album_idx').on(t.albumId, t.sortOrder)],
);

export const events = sqliteTable('events', {
  id: id(),
  title: text('title').notNull(),
  description: text('description'),
  calendar: text('calendar', { enum: CALENDARS }).notNull().default('lunar'),
  month: integer('month').notNull(),
  day: integer('day').notNull(),
  /** null = lặp lại hằng năm */
  year: integer('year'),
  location: text('location'),
  status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('published'),
  ...timestamps(),
});

export const posts = sqliteTable(
  'posts',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    category: text('category', { enum: POST_CATEGORIES }).notNull(),
    excerpt: text('excerpt'),
    body: text('body').notNull().default(''),
    coverKey: text('cover_key'),
    isFeatured: integer('is_featured', { mode: 'boolean' }).notNull().default(false),
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
    status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('draft'),
    authorUserId: text('author_user_id').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('posts_category_published_idx').on(t.category, t.status, t.publishedAt)],
);

/**
 * Một đợt công đức = một lần nhập file Excel ở trang quản trị (góp ý mục 5). Sửa = nhập lại file
 * thay thế toàn bộ dòng của đợt; xoá đợt thì xoá luôn các dòng (CASCADE).
 */
export const donationBatches = sqliteTable(
  'donation_batches',
  {
    id: id(),
    title: text('title').notNull(),
    /** Tổng số tiền (đồng) và số dòng — tính lại mỗi lần nhập, để danh sách không phải cộng lại */
    totalAmount: integer('total_amount').notNull().default(0),
    rowCount: integer('row_count').notNull().default(0),
    /** Tên file Excel đã nhập (chỉ để ban quản trị đối chiếu) */
    sourceFile: text('source_file'),
    createdByUserId: text('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    ...timestamps(),
  },
  (t) => [index('donation_batches_created_idx').on(t.createdAt)],
);

export const donations = sqliteTable(
  'donations',
  {
    id: id(),
    batchId: text('batch_id')
      .notNull()
      .references(() => donationBatches.id, { onDelete: 'cascade' }),
    /** Thứ tự dòng trong file (bắt đầu từ 1) */
    position: integer('position').notNull(),
    /** Cột STT trong file, giữ nguyên chữ người nhập */
    stt: text('stt'),
    fullName: text('full_name').notNull(),
    /** Chi / địa chỉ */
    branch: text('branch'),
    /** Đồng; null = chỉ công đức hiện vật */
    amount: integer('amount'),
    inKind: text('in_kind'),
    note: text('note'),
    ...timestamps(),
  },
  (t) => [index('donations_batch_idx').on(t.batchId, t.position)],
);

export const contactMessages = sqliteTable(
  'contact_messages',
  {
    id: id(),
    name: text('name').notNull(),
    contact: text('contact'),
    message: text('message').notNull(),
    isRead: integer('is_read', { mode: 'boolean' }).notNull().default(false),
    /** Băm IP (không lưu IP thô) để giới hạn tần suất gửi */
    ipHash: text('ip_hash'),
    ...timestamps(),
  },
  (t) => [index('contact_messages_ip_idx').on(t.ipHash, t.createdAt)],
);

export const siteSettings = sqliteTable('site_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  ...timestamps(),
});

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: id(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** Email người thao tác (từ Cloudflare Access), giữ lại kể cả khi tài khoản bị xoá */
    actorEmail: text('actor_email'),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    /** create | update | delete | import… */
    action: text('action').notNull(),
    /** JSON */
    diff: text('diff'),
    ...timestamps(),
  },
  (t) => [
    index('audit_log_entity_idx').on(t.entity, t.entityId),
    index('audit_log_created_idx').on(t.createdAt),
  ],
);

export type Person = typeof persons.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type DonationBatch = typeof donationBatches.$inferSelect;
export type Donation = typeof donations.$inferSelect;
export type Event = typeof events.$inferSelect;
export type User = typeof users.$inferSelect;
