-- 旧时光 · 账号体系（批 4.24）
-- 只新增两张表，不动已有数据。命名空间与访问模型和 schema.sql 一致（app / function_backend）。
-- 受限 DDL：不使用 CHECK / IF NOT EXISTS / ON DELETE / 索引排序，级联删除由 Edge Function 负责。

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

CREATE INDEX sessions_user_idx ON app.sessions (user_id);
