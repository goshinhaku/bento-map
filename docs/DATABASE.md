# 数据库设计文档 V1.0

> 对应文件：`sql/001_schema.sql`（结构）、`sql/002_seed.sql`（演示数据）、`sql/003_queries.sql`（查询与维护）
> 环境：PostgreSQL 14+ / PostGIS 3.x（Supabase、Neon、自建均可）

---

## 一、ER 图

```mermaid
erDiagram
    users ||--o{ reports : "提交"
    users ||--|| notification_settings : "拥有"
    users ||--o{ notifications : "接收"
    stores ||--o{ discount_items : "售卖"
    stores ||--o{ reports : "被上报"
    discount_items ||--o{ reports : "被纠错"
    discount_items ||--o{ notifications : "触发"

    users {
        uuid user_id PK
        varchar username UK
        varchar email UK
        app_language language
        numeric default_lat
        numeric default_lng
        int default_radius_m
        timestamptz created_at
        timestamptz updated_at
    }

    stores {
        uuid store_id PK
        varchar external_id UK
        varchar store_name
        jsonb name_i18n
        varchar chain_name
        varchar address
        numeric latitude
        numeric longitude
        geography location "生成列"
        varchar opening_hours
        varchar discount_hint
        varchar origin
        bool is_verified
    }

    discount_items {
        uuid item_id PK
        uuid store_id FK
        varchar product_name
        jsonb name_i18n
        item_category category
        int original_price
        int discount_price
        smallint discount_rate
        text image_url
        item_source source
        item_status status
        varchar note
        uuid reported_by FK
        timestamptz reported_at
        timestamptz expires_at
    }

    reports {
        uuid report_id PK
        uuid user_id FK
        uuid store_id FK
        uuid item_id FK
        report_type report_type
        jsonb payload
        text image_url
        report_status status
        timestamptz created_at
    }

    notification_settings {
        uuid setting_id PK
        uuid user_id FK
        int radius_m
        smallint min_discount
        item_category category
        uuid store_id FK
        smallint hour_from
        smallint hour_to
        bool enabled
    }

    notifications {
        uuid notification_id PK
        uuid user_id FK
        uuid item_id FK
        uuid store_id FK
        varchar channel
        text message
        bool is_read
        timestamptz created_at
    }
```

---

## 二、表字典

### 2.1 `users` 用户

| 列 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| `user_id` | uuid | PK, `gen_random_uuid()` | 用户唯一编号 |
| `username` | varchar(40) | NOT NULL, UNIQUE | 用户名 |
| `email` | varchar(120) | NOT NULL, UNIQUE, 格式校验 | 邮箱 |
| `password_hash` | text | 可空 | **仅服务端使用**，任何接口不得返回 |
| `language` | app_language | NOT NULL, 默认 `zh` | 首选语言 `zh`/`ja`/`en` |
| `default_lat` / `default_lng` | numeric(9,6) | 范围校验，可空 | 仅在用户同意时保存的粗略默认位置 |
| `default_radius_m` | int | 100–20000，默认 1000 | 默认搜索半径 |
| `is_active` | bool | 默认 true | 封禁标记 |
| `created_at` / `updated_at` | timestamptz | 触发器维护 | 注册 / 更新时间 |

### 2.2 `stores` 店铺

| 列 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| `store_id` | uuid | PK | 店铺唯一编号 |
| `external_id` | varchar(120) | UNIQUE | 外部数据源 ID（Google Place ID 等），用于增量同步与去重 |
| `store_name` | varchar(120) | NOT NULL | 店铺名称（日文原文） |
| `name_i18n` | jsonb | 默认 `{}` | 多语言店名，例 `{"zh":"…","en":"…"}` |
| `chain_name` | varchar(80) | — | 连锁品牌名称 |
| `address` | varchar(240) | NOT NULL | 店铺地址 |
| `latitude` / `longitude` | numeric(9,6) | NOT NULL + 范围校验 | 纬度 / 经度 |
| `location` | geography(Point,4326) | **生成列** | 由经纬度自动计算的坐标，用于距离查询 |
| `opening_hours` | varchar(60) | — | 营业时间，如 `09:00-22:00` |
| `discount_hint` | varchar(200) | — | 该店固定打折时段提示，如「19:00 后贴半价标签」 |
| `origin` | varchar(16) | 默认 `manual` | `manual` / `partner` / `community` |
| `is_verified` | bool | 默认 false | 是否已现场核实 |
| `created_at` / `updated_at` | timestamptz | 触发器维护 | — |

**去重约束**：`UNIQUE (chain_name, address)` + `UNIQUE (external_id)`，避免同一家超市被重复建店。

### 2.3 `discount_items` 折扣食品（核心表）

| 列 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| `item_id` | uuid | PK | 折扣信息唯一编号 |
| `store_id` | uuid | FK → stores, ON DELETE CASCADE | 所属店铺 |
| `product_name` | varchar(120) | NOT NULL | 商品名称（日文原文） |
| `name_i18n` | jsonb | 默认 `{}` | 商品名译文 |
| `category` | item_category | NOT NULL，默认 `other` | `bento`/`sushi`/`onigiri`/`bread`/`deli`/`other` |
| `original_price` | int | `> 0`，可空 | 原价（未知时为 NULL） |
| `discount_price` | int | `> 0` | 折后价 |
| `discount_rate` | smallint | `0–100`，**触发器按价格重算** | 折扣比例 |
| `image_url` | text | 可空 | 商品图片地址（CDN） |
| `source` | item_source | NOT NULL，默认 `community` | 信息来源，前端据此打标签 |
| `status` | item_status | NOT NULL，默认 `active` | `active` / `sold_out` / `expired` |
| `note` | varchar(200) | 可空 | 备注，如「只剩 6 个」 |
| `reported_by` | uuid | FK → users，可空 | 用户上报时记录上报人 |
| `reported_at` | timestamptz | NOT NULL，默认 now() | 信息发现时间 |
| `expires_at` | timestamptz | NOT NULL，`> reported_at` | 信息失效时间 |
| `created_at` / `updated_at` | timestamptz | 触发器维护 | — |

**约束与索引**

| 名称 | 类型 | 作用 |
| --- | --- | --- |
| `items_price_below` | CHECK | 折后价必须低于原价（防呆） |
| `items_rate_range` | CHECK | 折扣率 0–100 |
| `items_expires_after` | CHECK | 失效时间晚于发现时间 |
| `uq_items_store_product_active` | UNIQUE (partial) | 同店同商品**在售**只保留一条，避免重复上报堆叠 |
| `idx_items_store_status_expires` | btree | 店铺弹层 / 状态扫描 |
| `idx_items_category_rate` | btree | 折扣页按类别 + 折扣排序 |
| `idx_items_active_recent` | btree (partial) | 首页「最新更新」 |
| `trg_items_rate` | 触发器 | 写入/改价时自动重算 `discount_rate`，前端无法伪造折扣率 |

### 2.4 `reports` 上报 / 纠错 / 举报

| 列 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| `report_id` | uuid | PK | 上报编号 |
| `user_id` | uuid | FK → users，可空 | 上报用户 |
| `store_id` | uuid | FK → stores，可空 | 关联店铺 |
| `item_id` | uuid | FK → discount_items，可空 | 关联折扣信息 |
| `report_type` | report_type | NOT NULL | `new_deal`/`wrong_price`/`expired`/`wrong_info`/`abuse` |
| `payload` | jsonb | 默认 `{}` | 用户填写的原始内容快照（审核时对比） |
| `image_url` | text | 可空 | 证明图片 |
| `status` | report_status | NOT NULL，默认 `pending` | `pending`/`approved`/`rejected`/`merged` |
| `reviewer_note` | varchar(200) | 可空 | 审核意见 |
| `reviewed_at` | timestamptz | 可空 | 审核时间 |
| `created_at` | timestamptz | NOT NULL | 上报时间 |

额外约束：`CHECK (store_id IS NOT NULL OR item_id IS NOT NULL)`（必须指向某店铺或某条目）；
`UNIQUE (user_id, item_id, report_type) WHERE status='pending'`（同一用户对同一条目同一类型的待审纠错只留一条，防刷）。

### 2.5 `notification_settings` 通知条件

| 列 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| `setting_id` | uuid | PK | 设置编号 |
| `user_id` | uuid | FK，UNIQUE | 第一阶段每用户一套 |
| `radius_m` | int | 100–20000，默认 1000 | 搜索距离 |
| `min_discount` | smallint | 0–100，默认 50 | 最低折扣比例 |
| `category` | item_category | 可空 | NULL = 全部类别 |
| `store_id` | uuid | FK，可空 | NULL = 全部店铺 |
| `hour_from` / `hour_to` | smallint | 0–23 | 通知时间段；`from > to` 表示跨夜 |
| `enabled` | bool | 默认 true | 是否开启通知 |

### 2.6 `notifications` 通知记录

| 列 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| `notification_id` | uuid | PK | 通知编号 |
| `user_id` | uuid | FK | 接收用户 |
| `item_id` | uuid | FK | 关联折扣 |
| `store_id` | uuid | FK | 冗余店铺，便于聚合与清理 |
| `channel` | varchar(16) | `inapp`/`webpush` | 第一阶段只有站内 |
| `message` | text | NOT NULL | **后端按用户语言渲染后存储** |
| `is_read` | bool | 默认 false | 是否已读 |
| `pushed_at` | timestamptz | 可空 | Web Push 实际送达时间 |
| `created_at` | timestamptz | NOT NULL | 创建时间 |

`UNIQUE (user_id, item_id)`：同一用户对同一条折扣只提醒一次。

---

## 三、地理空间方案

**为什么用 `geography` 而不是 `geometry`？**

| | geography(Point,4326) | geometry(Point,4326) |
| --- | --- | --- |
| 单位 | 米（真实地表距离） | 度（需自行投影换算） |
| 半径查询 | `ST_DWithin(location, pt, 1000)` 直接写米 | 需 `ST_DWithin(..., 1000/111320)` 且误差随纬度变化 |
| 适用 | ✅ 本项目 | 大范围地图瓦片渲染 |

`location` 是**生成列**，由 `latitude` / `longitude` 自动推导，业务代码只需写经纬度：

```sql
location geography(Point,4326) GENERATED ALWAYS AS
  (ST_SetSRID(ST_MakePoint(longitude::float8, latitude::float8), 4326)::geography) STORED
```

索引：PostGIS 的 `geography` 半径查询依赖 **GiST 索引**。本项目店铺量级小（一座城市 < 2000 家），
`stores` 表在查询时按 `ST_DWithin` 过滤后行数很少；数据量上去后补建：

```sql
CREATE INDEX idx_stores_location ON stores USING GIST (location);
```

**前后端距离一致性**：前端 `store.distanceMeters()` 用 Haversine，后端用 `ST_Distance(geography)`，
两者在 5km 内差异 < 0.5%，可用于互相校验。接口返回的 `distance_m` 一律以后端为准。

---

## 四、前端字段 ↔ 数据库字段映射

前端 `js/data.js` 与接口响应**直接复用数据库列名**，因此映射是 1:1 的：

| 前端 / API 字段 | 数据库列 | 备注 |
| --- | --- | --- |
| `item_id` | `discount_items.item_id` | uuid 字符串 |
| `store_id` | `discount_items.store_id` | — |
| `store_name` / `store_name_i18n` | `stores.store_name` / `stores.name_i18n` | 接口把店铺字段摊平到条目上，省一次请求 |
| `latitude` / `longitude` / `address` | `stores.*` | 同上 |
| `product_name` / `name_i18n` | `discount_items.*` | — |
| `category` | `discount_items.category` | 枚举同名 |
| `original_price` / `discount_price` / `discount_rate` | `discount_items.*` | 折扣率由触发器保证一致 |
| `source` / `status` / `note` | `discount_items.*` | 枚举同名 |
| `reported_at` / `expires_at` / `updated_at` | `discount_items.*` | ISO 8601 UTC |
| `distance_m` | 计算值 | `ST_Distance()` 结果 |
| 前端内部字段 `_store` / `_distance` / `_status` | — | 只在前端本地派生，不落库、不进接口 |

前端 `status` 的展示值比数据库多一个 `expiring`（15 分钟内失效），那是**纯展示态**，由
`expires_at` 与当前时间比较得出，不需要数据库字段。

---

## 五、迁移与运维

### 5.1 迁移规范

- 文件命名：`sql/00X_描述.sql`，按序号执行，禁止修改已合并的历史文件；
- 每个迁移文件用 `BEGIN; … COMMIT;` 包裹，DDL 必须可重复执行（`IF NOT EXISTS` / `DO $$` 捕获重复对象）；
- 生产库变更流程：本地验证 → 影子库回放 → 备份 → 执行 → 校验 → 记录到本文档；
- 破坏性变更（删列/改类型）必须先发兼容版本后端，再下线旧列。

### 5.2 备份

| 项目 | 建议 |
| --- | --- |
| 全量备份 | `pg_dump -Fc bentomap > bentomap_$(date +%F).dump`，每日 03:00 |
| 保留 | 最近 7 天每日 + 最近 8 周每周 + 最近 12 月每月 |
| 异地 | 对象存储（S3 / R2），开启版本控制与生命周期 |
| 恢复演练 | 每月在影子库执行一次 `pg_restore` 并跑 `003_queries.sql` 的自检查询 |
| PITR | 托管库开启 WAL 归档（Supabase / Neon 默认支持） |

### 5.3 定时任务

| 频率 | 任务 | SQL |
| --- | --- | --- |
| 每分钟 | 过期下线 | `SELECT expire_outdated_items();` |
| 每分钟 | 匹配通知并写入 `notifications` | `003_queries.sql` 第 5 节 |
| 每日 | 清理 30 天前的过期条目与已读通知 | `003_queries.sql` 第 7.2 节 |
| 每日 | 数据质量巡检 | `003_queries.sql` 第 8 节 |

pg_cron 示例：

```sql
SELECT cron.schedule('expire-items', '* * * * *', $$SELECT expire_outdated_items()$$);
SELECT cron.schedule('notify-users', '* * * * *', $$SELECT fn_match_notifications()$$);
```

### 5.4 安全

- 前端**永不**持有数据库连接串；API 使用独立的 `bentomap_app` 角色（只有 DML 权限，无 DDL）；
- `password_hash` 使用 bcrypt / argon2，禁止明文；
- 不保存精确位置：`users` 只在用户明确勾选时保存粗略默认位置，地理位置查询以请求参数传入、**不落库**；
- 上报图片走对象存储 + 后端签名上传，禁止让浏览器直传数据库；
- 所有对外查询走 `nearby_discount_items()` 等白名单函数，避免动态拼接 SQL。

---

## 六、性能估算（单城市试点）

| 指标 | 估算 | 说明 |
| --- | --- | --- |
| 店铺数 | 200–2000 | 冈山市主要连锁门店 |
| 折扣信息 | 每日 200–2000 条 | 高峰 18:00–21:00 |
| 有效信息 | 同时 < 500 条 | 过期自动下线，表体量可控 |
| 半径查询 | < 10 ms | GiST 索引 + 结果集 < 200 行 |
| 单机承载 | 数千 DAU 无压力 | 瓶颈在图片 CDN 而非数据库 |

扩展顺序：先加 GiST 索引与只读副本 → 再考虑按城市分区（`PARTITION BY LIST (city_id)`）→ 最后才谈分库。

---

## 七、与白皮书第六章的对照

| 白皮书要求 | 落实位置 |
| --- | --- |
| 建立主键、外键及必要的索引 | 全部 6 表；索引见各表小节 |
| 使用 PostGIS 支持地理位置及距离查询 | `stores.location` 生成列 + `ST_DWithin` + `nearby_discount_items()` |
| 建立折扣状态及失效时间字段 | `status` + `expires_at` + `expire_outdated_items()` |
| 避免重复店铺和重复折扣信息 | `stores` 双唯一约束；`uq_items_store_product_active` 部分唯一索引；`reports` 待审去重索引 |
| 对价格、折扣比例等字段建立有效性约束 | `items_price_positive` / `items_price_below` / `items_rate_range` / `trg_items_rate` |
| 统一数据库字段命名规则 | 全库 snake_case，单数表名，枚举类型化 |
| 使用数据库迁移文件管理结构变更 | `sql/001_schema.sql` 起按序号增量，见 5.1 |
| 建立数据库备份机制 | 见 5.2 |
| 提供开发及测试用模拟数据 | `sql/002_seed.sql`（10 店 / 14 条，与前端同源） |
| 禁止在前端公开数据库管理员凭据 | `bentomap_app` 角色只有 DML 权限；前端仅调用 REST（见 `docs/API.md`） |
| 非必要情况下不永久保存用户精确位置 | `users` 仅可选保存粗略默认位置；查询坐标不落库 |
