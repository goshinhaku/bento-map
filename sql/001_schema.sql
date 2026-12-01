-- =============================================================
--  Bento Map · 数据库结构 V1.0
--  PostgreSQL 14+ / PostGIS 3.x
--  执行： psql -d bentomap -f sql/001_schema.sql
--
--  设计要点
--   1. 主键统一 uuid（默认 gen_random_uuid()），便于分布式写入与离线合并
--   2. 店铺坐标同时保存 latitude / longitude 与 geography 列（location），
--      距离查询使用 geography，避免平面投影误差
--   3. 折扣信息用 status + expires_at 双保险表达“有效/失效”
--   4. 用户上报一律标记 source = 'community'，并进入 reports 审核队列
--   5. 所有时间列统一 timestamptz，前端按本地时区渲染
-- =============================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS postgis;    -- geography(Point,4326) / ST_DWithin

-- ------------------------------------------------------------
-- 枚举类型
-- ------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE item_category AS ENUM ('bento', 'sushi', 'onigiri', 'bread', 'deli', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  -- 信息来源：用户上报 / 人工采集 / 商家提供 / 历史预测
  CREATE TYPE item_source AS ENUM ('community', 'manual', 'partner', 'predict');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE item_status AS ENUM ('active', 'sold_out', 'expired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_type AS ENUM ('new_deal', 'wrong_price', 'expired', 'wrong_info', 'abuse');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_status AS ENUM ('pending', 'approved', 'rejected', 'merged');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app_language AS ENUM ('zh', 'ja', 'en');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ------------------------------------------------------------
-- 通用触发器：自动维护 updated_at
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ------------------------------------------------------------
-- 1. users 用户
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  user_id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username      varchar(40)  NOT NULL UNIQUE,
  email         varchar(120) NOT NULL UNIQUE,
  -- 密码只在服务端使用，绝不能出现在任何前端响应中
  password_hash text,
  language      app_language NOT NULL DEFAULT 'zh',
  -- 只在用户明确同意且必要时保存粗略地区，用于“我的默认范围”
  default_lat       numeric(9,6),
  default_lng       numeric(9,6),
  default_radius_m  integer NOT NULL DEFAULT 1000,
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT users_email_format CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT users_radius_range CHECK (default_radius_m BETWEEN 100 AND 20000),
  CONSTRAINT users_lat_range    CHECK (default_lat IS NULL OR default_lat BETWEEN -90 AND 90),
  CONSTRAINT users_lng_range    CHECK (default_lng IS NULL OR default_lng BETWEEN -180 AND 180)
);

COMMENT ON TABLE users IS '用户表：只保存必要的账号信息与首选语言，原则上不保存精确位置';

-- ------------------------------------------------------------
-- 2. stores 店铺
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stores (
  store_id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- 外部数据源的稳定标识（如 Google Place ID），便于去重与增量同步
  external_id   varchar(120) UNIQUE,
  store_name    varchar(120) NOT NULL,
  -- 多语言店名，如 {"zh":"MaxValu 冈山站前店","en":"MaxValu Okayama Ekimae"}
  name_i18n     jsonb NOT NULL DEFAULT '{}'::jsonb,
  chain_name    varchar(80),
  address       varchar(240) NOT NULL,
  latitude      numeric(9,6) NOT NULL,
  longitude     numeric(9,6) NOT NULL,
  -- 地理空间坐标（GEOGRAPHY，单位为米，可直接计算真实距离）
  location      geography(Point,4326)
                GENERATED ALWAYS AS
                (ST_SetSRID(ST_MakePoint(longitude::float8, latitude::float8), 4326)::geography) STORED,
  opening_hours varchar(60),
  -- 备注：某些店铺的固定打折时段（如 19:00 后贴半价标签）
  discount_hint varchar(200),
  origin        varchar(16) NOT NULL DEFAULT 'manual',  -- manual | partner | community
  is_verified   boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT stores_lat_range CHECK (latitude BETWEEN -90 AND 90),
  CONSTRAINT stores_lng_range CHECK (longitude BETWEEN -180 AND 180),
  -- 防止重复店铺：同一连锁 + 同一地址唯一
  CONSTRAINT stores_chain_address_uniq UNIQUE (chain_name, address)
);

COMMENT ON TABLE stores IS '店铺表：坐标 + PostGIS geography 列，支持半径查询';
COMMENT ON COLUMN stores.location IS '由 latitude/longitude 自动生成的 POI 坐标，用于 ST_DWithin 距离过滤';

-- ------------------------------------------------------------
-- 3. discount_items 折扣食品
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS discount_items (
  item_id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id       uuid NOT NULL REFERENCES stores (store_id) ON DELETE CASCADE,
  product_name   varchar(120) NOT NULL,
  name_i18n      jsonb NOT NULL DEFAULT '{}'::jsonb,
  category       item_category NOT NULL DEFAULT 'other',
  original_price integer,                       -- 原价未知时允许为 NULL
  discount_price integer NOT NULL,
  discount_rate  smallint NOT NULL,             -- 0-100，冗余存储便于排序与筛选
  image_url      text,
  source         item_source NOT NULL DEFAULT 'community',
  status         item_status NOT NULL DEFAULT 'active',
  note           varchar(200),
  -- 上报者（用户上报时必填；内部采集为 NULL）
  reported_by    uuid REFERENCES users (user_id) ON DELETE SET NULL,
  reported_at    timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT items_price_positive   CHECK (discount_price > 0),
  CONSTRAINT items_original_valid   CHECK (original_price IS NULL OR original_price > 0),
  CONSTRAINT items_price_below      CHECK (original_price IS NULL OR discount_price < original_price),
  CONSTRAINT items_rate_range       CHECK (discount_rate BETWEEN 0 AND 100),
  CONSTRAINT items_expires_after    CHECK (expires_at > reported_at)
);

COMMENT ON TABLE discount_items IS '折扣食品信息：以 status + expires_at 共同表达有效性，过期数据由任务批量置为 expired';
COMMENT ON COLUMN discount_items.discount_rate IS '折扣比例（0-100），由 discount_price/original_price 计算，写入时由后端校验';

-- 同一店铺同一商品的“在售”信息只保留一条，避免重复上报堆叠
CREATE UNIQUE INDEX IF NOT EXISTS uq_items_store_product_active
  ON discount_items (store_id, lower(product_name))
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_items_store_status_expires
  ON discount_items (store_id, status, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_items_category_rate
  ON discount_items (category, discount_rate DESC);

CREATE INDEX IF NOT EXISTS idx_items_active_recent
  ON discount_items (reported_at DESC)
  WHERE status = 'active';

-- ------------------------------------------------------------
-- 4. reports 用户上报 / 纠错 / 举报
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
  report_id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid REFERENCES users (user_id) ON DELETE SET NULL,
  store_id     uuid REFERENCES stores (store_id) ON DELETE SET NULL,
  item_id      uuid REFERENCES discount_items (item_id) ON DELETE SET NULL,
  report_type  report_type NOT NULL,
  -- 上报内容快照（新信息上报时保存用户填写的原始值，便于审核比对）
  payload      jsonb NOT NULL DEFAULT '{}'::jsonb,
  image_url    text,
  status       report_status NOT NULL DEFAULT 'pending',
  reviewer_note varchar(200),
  reviewed_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT reports_target_required CHECK (store_id IS NOT NULL OR item_id IS NOT NULL)
);

COMMENT ON TABLE reports IS '上报/纠错队列：用户提交的信息未经审核不得直接作为商家官方信息展示';

CREATE INDEX IF NOT EXISTS idx_reports_status_created ON reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_item ON reports (item_id);
CREATE INDEX IF NOT EXISTS idx_reports_user ON reports (user_id, created_at DESC);
-- 同一用户对同一条目的重复纠错只保留一条待审记录
CREATE UNIQUE INDEX IF NOT EXISTS uq_reports_user_item_pending
  ON reports (user_id, item_id, report_type)
  WHERE status = 'pending' AND item_id IS NOT NULL;

-- ------------------------------------------------------------
-- 5. notification_settings 通知条件
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notification_settings (
  setting_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  radius_m     integer NOT NULL DEFAULT 1000,
  min_discount smallint NOT NULL DEFAULT 50,
  category     item_category,                       -- NULL = 全部类别
  store_id     uuid REFERENCES stores (store_id) ON DELETE SET NULL,  -- NULL = 全部店铺
  hour_from    smallint NOT NULL DEFAULT 17,
  hour_to      smallint NOT NULL DEFAULT 22,
  enabled      boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT settings_radius_range   CHECK (radius_m BETWEEN 100 AND 20000),
  CONSTRAINT settings_discount_range CHECK (min_discount BETWEEN 0 AND 100),
  CONSTRAINT settings_hours_range    CHECK (hour_from BETWEEN 0 AND 23 AND hour_to BETWEEN 0 AND 23),
  -- 每个用户第一阶段只保留一套通知条件
  CONSTRAINT settings_user_uniq UNIQUE (user_id)
);

COMMENT ON TABLE notification_settings IS '通知条件；hour_from > hour_to 表示跨夜时段（如 22:00-02:00）';

-- ------------------------------------------------------------
-- 6. notifications 通知记录（第一阶段：站内通知）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  notification_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  item_id         uuid REFERENCES discount_items (item_id) ON DELETE CASCADE,
  store_id        uuid REFERENCES stores (store_id) ON DELETE CASCADE,
  channel         varchar(16) NOT NULL DEFAULT 'inapp',   -- inapp | webpush
  message         text NOT NULL,
  is_read         boolean NOT NULL DEFAULT false,
  pushed_at       timestamptz,                            -- Web Push 实际送达时间
  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT notifications_channel_valid CHECK (channel IN ('inapp', 'webpush'))
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications (user_id, is_read, created_at DESC);

-- 同一用户对同一条折扣只提醒一次
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_user_item
  ON notifications (user_id, item_id);

-- ------------------------------------------------------------
-- updated_at 触发器
-- ------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_users_updated ON users;
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_stores_updated ON stores;
CREATE TRIGGER trg_stores_updated BEFORE UPDATE ON stores
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_items_updated ON discount_items;
CREATE TRIGGER trg_items_updated BEFORE UPDATE ON discount_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_settings_updated ON notification_settings;
CREATE TRIGGER trg_settings_updated BEFORE UPDATE ON notification_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------
-- 折扣比例一致性：写入时按价格重算，避免前端造假数据
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION normalize_discount_rate() RETURNS trigger AS $$
BEGIN
  IF NEW.original_price IS NOT NULL AND NEW.original_price > 0 THEN
    NEW.discount_rate := round((1 - NEW.discount_price::numeric / NEW.original_price) * 100);
    NEW.discount_rate := greatest(0, least(100, NEW.discount_rate));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_items_rate ON discount_items;
CREATE TRIGGER trg_items_rate BEFORE INSERT OR UPDATE OF original_price, discount_price
  ON discount_items FOR EACH ROW EXECUTE FUNCTION normalize_discount_rate();

-- ------------------------------------------------------------
-- 过期数据自动下线（可配合 pg_cron 每分钟执行）
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION expire_outdated_items() RETURNS integer AS $$
DECLARE affected integer;
BEGIN
  UPDATE discount_items
     SET status = 'expired'
   WHERE status = 'active'
     AND expires_at <= now();
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$ LANGUAGE plpgsql;

-- ------------------------------------------------------------
-- 附近折扣查询函数（前端地图/列表统一调用）
-- ------------------------------------------------------------
DROP FUNCTION IF EXISTS nearby_discount_items(double precision, double precision, integer, item_category, smallint, text);
CREATE OR REPLACE FUNCTION nearby_discount_items(
  p_lat        double precision,
  p_lng        double precision,
  p_radius_m   integer DEFAULT 3000,
  p_category   item_category DEFAULT NULL,
  p_min_discount smallint DEFAULT 0,
  p_query      text DEFAULT NULL
)
RETURNS TABLE (
  item_id        uuid,
  store_id       uuid,
  store_name     varchar(120),
  chain_name     varchar(80),
  address        varchar(240),
  latitude       numeric(9,6),
  longitude      numeric(9,6),
  product_name   varchar(120),
  category       item_category,
  original_price integer,
  discount_price integer,
  discount_rate  smallint,
  image_url      text,
  source         item_source,
  status         item_status,
  note           varchar(200),
  reported_at    timestamptz,
  expires_at     timestamptz,
  distance_m     double precision
)
LANGUAGE sql STABLE AS $$
  SELECT i.item_id, s.store_id, s.store_name, s.chain_name, s.address,
         s.latitude, s.longitude, i.product_name, i.category,
         i.original_price, i.discount_price, i.discount_rate, i.image_url,
         i.source, i.status, i.note, i.reported_at, i.expires_at,
         ST_Distance(s.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography) AS distance_m
    FROM discount_items i
    JOIN stores s ON s.store_id = i.store_id
   WHERE i.status = 'active'
     AND i.expires_at > now()
     AND i.discount_rate >= coalesce(p_min_discount, 0)
     AND (p_category IS NULL OR i.category = p_category)
     AND (p_query IS NULL OR p_query = ''
          OR i.product_name ILIKE '%' || p_query || '%'
          OR s.store_name  ILIKE '%' || p_query || '%'
          OR s.chain_name  ILIKE '%' || p_query || '%')
     AND ST_DWithin(
           s.location,
           ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
           p_radius_m
         )
   ORDER BY distance_m ASC, i.discount_rate DESC
   LIMIT 200;
$$;

COMMENT ON FUNCTION nearby_discount_items IS '半径内有效折扣，返回距离（米），按距离升序；前端首页/折扣页共用此结果';

-- ------------------------------------------------------------
-- 数据库账号与权限：前端绝不直连生产库
-- ------------------------------------------------------------
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bentomap_app') THEN
    CREATE ROLE bentomap_app LOGIN PASSWORD 'change-me-in-env';
  END IF;
END $$;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO bentomap_app', current_database());
END $$;
GRANT USAGE ON SCHEMA public TO bentomap_app;
GRANT SELECT, INSERT, UPDATE ON users, stores, discount_items, reports,
      notification_settings, notifications TO bentomap_app;
GRANT EXECUTE ON FUNCTION nearby_discount_items TO bentomap_app;
-- 注意：只读视图/函数供对外 API 使用，DDL 权限保留给迁移账号

COMMIT;
