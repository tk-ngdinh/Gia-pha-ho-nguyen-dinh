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
export const POST_CATEGORIES = ['pha-ky', 'tin-tuc', 'cong-duc'] as const;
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
// Better Auth (bảng lõi + cột của plugin admin: role, banned…)
// Tên thuộc tính phải khớp tên trường Better Auth mong đợi.
// =====================================================================
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  role: text('role', { enum: USER_ROLES }).notNull().default('editor'),
  banned: integer('banned', { mode: 'boolean' }).notNull().default(false),
  banReason: text('ban_reason'),
  banExpires: integer('ban_expires', { mode: 'timestamp_ms' }),
  /** Mật khẩu tạm do admin đặt → buộc đổi ở lần đăng nhập kế tiếp */
  mustChangePassword: integer('must_change_password', { mode: 'boolean' }).notNull().default(false),
  ...timestamps(),
});

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    impersonatedBy: text('impersonated_by'),
    ...timestamps(),
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
);

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
    scope: text('scope'),
    /** Chuỗi băm PBKDF2, xem src/lib/password.ts */
    password: text('password'),
    ...timestamps(),
  },
  (t) => [index('account_user_id_idx').on(t.userId)],
);

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    ...timestamps(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
);

/**
 * Lần đăng nhập sai, để khoá tạm theo tài khoản và theo IP (D1 dùng chung mọi isolate, bộ nhớ
 * Worker thì không). `key_hash` = HMAC của email hoặc IP (xem src/lib/ip-hash.ts).
 */
export const loginFailures = sqliteTable(
  'login_failures',
  {
    id: id(),
    kind: text('kind', { enum: ['email', 'ip'] }).notNull(),
    keyHash: text('key_hash').notNull(),
    ...timestamps(),
  },
  (t) => [index('login_failures_key_idx').on(t.keyHash, t.createdAt)],
);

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
export const poems = sqliteTable(
  'poems',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    /** thơ, câu đối, gia huấn, văn tế, ca dao… */
    genre: text('genre').notNull(),
    authorPersonId: text('author_person_id').references(() => persons.id, {
      onDelete: 'set null',
    }),
    authorNameText: text('author_name_text'),
    originalText: text('original_text'),
    transliteration: text('transliteration'),
    translation: text('translation'),
    context: text('context'),
    composedYear: integer('composed_year'),
    sortOrder: integer('sort_order').notNull().default(0),
    isFeatured: integer('is_featured', { mode: 'boolean' }).notNull().default(false),
    status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('draft'),
    ...timestamps(),
  },
  (t) => [index('poems_author_idx').on(t.authorPersonId)],
);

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
    authorUserId: text('author_user_id').references(() => user.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('posts_category_published_idx').on(t.category, t.status, t.publishedAt)],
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
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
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
export type Poem = typeof poems.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type Event = typeof events.$inferSelect;
