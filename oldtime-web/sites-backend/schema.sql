-- 旧时光 · Qoder Sites 托管数据库 schema
-- 与本地 SQLite（server/db/migrations.js v4）保持同一套表与字段语义。
-- 命名空间固定为 app；访问模型为 function_backend（只有 Edge Function 能读写，浏览器没有直连权限）。
-- 受限 DDL：不使用 CHECK / IF NOT EXISTS / ON DELETE / 索引排序，级联删除由 Edge Function 负责。

CREATE TABLE app.books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL,
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  theme text NOT NULL DEFAULT 'years_gold',
  cover_image_url text NOT NULL DEFAULT '',
  archive_no text NOT NULL UNIQUE,
  owner_name text NOT NULL,
  certificate_text text NOT NULL DEFAULT '',
  share_slug text NOT NULL,
  share_token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE app.pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES app.books (id),
  page_index integer NOT NULL,
  image_url text NOT NULL,
  media_type text NOT NULL DEFAULT 'image',
  thumbnail_url text NOT NULL DEFAULT '',
  audio_url text NOT NULL DEFAULT '',
  raw_story text NOT NULL DEFAULT '',
  chapter_title text NOT NULL DEFAULT '',
  polished_story text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (book_id, page_index)
);

CREATE TABLE app.drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL,
  owner_name text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  book_id uuid REFERENCES app.books (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE app.draft_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES app.drafts (id),
  photo_index integer NOT NULL,
  image_url text NOT NULL,
  story text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (draft_id, photo_index)
);

CREATE TABLE app.assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL,
  kind text NOT NULL,
  url text NOT NULL UNIQUE,
  thumbnail_url text,
  object_path text NOT NULL,
  thumbnail_path text,
  mime_type text,
  size bigint,
  original_name text,
  book_id uuid REFERENCES app.books (id),
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 账号体系（批 4.24）。已建好的库用 migrations/0001_accounts.sql 补这两张表。
CREATE TABLE app.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account text NOT NULL UNIQUE,
  display_name text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  recovery_hash text NOT NULL DEFAULT '',
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app.accounts (id),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX books_owner_created_idx ON app.books (owner_id, created_at);
CREATE INDEX books_share_slug_idx ON app.books (share_slug);
CREATE INDEX pages_book_idx ON app.pages (book_id, page_index);
CREATE INDEX assets_owner_idx ON app.assets (owner_id);
CREATE INDEX assets_book_idx ON app.assets (book_id);
CREATE INDEX sessions_user_idx ON app.sessions (user_id);
