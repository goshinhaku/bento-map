# 交接文档 · Bento Map（半价便当 · 面向在日留学生的折扣食品地图）

> **用途**：换电脑继续开发时的**唯一入手文档**。读完这一份就能跑起来、找到所有配置、知道数据怎么加。
> **更新日期**：交接时点（当前版本 v1.0）
> **项目性质**：演示项目（Demo / MVP）——数据**手工维护**，不依赖任何店铺数据 API，不需要 API Key，不需要后端和数据库也能完整运行。

---

## 0. 一分钟看懂现状

| 问题 | 答案 |
|---|---|
| 现在能跑吗 | 能。纯静态网页，双击或起个静态服务器即可 |
| 需要安装什么 | 只需要 Python 3 或 Node 18+（用来起静态服务器），**没有 npm 依赖、没有构建步骤** |
| 需要 API Key 吗 | **不需要**。地图是自绘的 OpenStreetMap 瓦片，免 Key |
| 需要数据库吗 | **不需要**。演示数据在 `js/data.js` 里；`sql/` 里的脚本是给"以后接后端"准备的，演示阶段可以不执行 |
| 数据从哪来 | 手工维护在 `js/data.js`（当前 10 家店 / 14 条折扣，冈山站前一带） |
| 已完成 | 首页地图+列表、折扣筛选、商品详情、上报、纠错、站内通知、三语切换、实时推送模拟、断线轮询兜底 |
| 没做 | 真实后端、账号体系、Web Push、图片上传服务、审核后台（详见第 10 节） |

---

## 1. 在另一台电脑上跑起来（3 分钟）

### 1.1 拷贝方式

整个项目就是一个文件夹，**没有 `node_modules`、没有构建产物**，直接拷走即可：

```text
整包拷贝 → 目标电脑任意目录（例如 D:\bento-map）
```

也可以先在本机初始化 git 再推送（强烈建议，方便后续 diff）：

```bash
git init
git add .
git commit -m "chore: 交接初始版本"
```

> ⚠️ 注意：`test/*.mjs`、`js/*.js`、`sql/*.sql`、`*.md` **都是 UTF-8 编码**。
> 用 Windows PowerShell 的 `Get-Content/Set-Content` 直接改中文文件会写成 GBK 导致乱码（本项目踩过一次），
> 请用 VS Code / Node 脚本 / 编辑器修改。

### 1.2 启动

```bash
# 方式 A（推荐）：本地静态服务器
python -m http.server 5173
# 浏览器打开 http://127.0.0.1:5173/

# 方式 B：Node
npx serve .            # 或 npm run dev（等价于 python -m http.server 5173）

# 方式 C：直接双击 index.html（能看界面，但浏览器会禁用地理定位）
```

手机预览：同一 Wi-Fi 下访问 `http://<电脑内网IP>:5173/`。

### 1.3 打开后应该看到

- 顶部定位胶囊「岡山駅前」、搜索框、半径 500m/1km/3km/5km
- 地图：真实街道底图（OSM 瓦片）+ 红色水滴标记（50% 以上折扣）、橙色（其他折扣）、灰色（暂无折扣）
- 列表：唐扬鸡块便当 ¥249 / 原价 ¥498 / 50% OFF / 2 分钟前更新
- 约 4 秒后底部弹出「附近有新的折扣信息」，通知页红点 +1
- 底部四个标签：地图 / 折扣 / 通知 / 我的

**如果底图是浅色网格、标记正常显示** → 说明瓦片服务器连不上（网络受限），功能和数据不受影响，详见第 9 节第 1 条。

---

## 2. 目录地图

```text
web/
├── index.html              单页外壳：顶部栏 / 4 个视图 / 底部导航 / 弹层
├── manifest.webmanifest    PWA 元信息（可"添加到主屏幕"）
├── package.json            只有脚本，无依赖（dev / test）
├── css/styles.css          全部样式（设计令牌 + 组件），地图样式在 "Map" 段
├── js/
│   ├── i18n.js             中/日/英 三语字典 + data-i18n 应用（所有界面文字都在这）
│   ├── data.js             ★演示数据：分类 / 地区 / 店铺 / 折扣 / 实时推送模板
│   ├── config.js           ★运行配置：瓦片地址、署名、缩放上限
│   ├── store.js            状态、距离计算、localStorage、格式化、实时引擎（模拟 WS）
│   ├── map.js              ★唯一地图引擎：自绘 OSM 瓦片（投影/拖动/缩放/标记/半径圈）
│   ├── ui.js               状态 → DOM：卡片、筛选、通知、各类弹层
│   └── app.js              启动、事件绑定、定位、视图切换
├── sql/
│   ├── 001_schema.sql      建表 + 约束 + 索引 + PostGIS + 触发器 + 查询函数 + 角色
│   ├── 002_seed.sql        与 data.js 同源的演示数据（接后端时才用）
│   └── 003_queries.sql     常用查询 / 通知匹配 / 维护任务 / 数据巡检
├── docs/
│   ├── HANDOFF.md          ← 本文件
│   ├── API.md              前后端接口规范（REST + SSE 事件格式 + 错误结构）
│   └── DATABASE.md         ER 图、字段字典、约束说明、备份与迁移
├── test/
│   ├── smoke.mjs           逻辑 + 地图数学 + i18n 键覆盖（65 项断言）
│   ├── dom-contract.mjs    DOM id / CSS 类 / 脚本顺序 / 可访问性（21 项）
│   └── html-check.mjs      HTML 标签配对、id 重复、外部依赖
└── README.md               项目说明（功能对照白皮书）
```

**★ 标记的三个文件是接手后最常改的**：数据改 `data.js`，配置改 `config.js`，地图逻辑改 `map.js`。

脚本加载顺序（不要打乱，后面的依赖前面的）：

```
i18n.js → data.js → config.js → store.js → map.js → ui.js → app.js
```

---

## 3. 网站配置一览（所有可调项在哪）

### 3.1 地图配置 —— `js/config.js`

```js
window.BENTO_CONFIG = {
  osm: {
    tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',   // 瓦片地址
    attribution: '&copy; <a ...>OpenStreetMap</a> contributors',  // 署名（必须保留）
    maxZoom: 19                                                  // ⚠️ 见第 9 节第 2 条
  }
};
```

**换日本国土地理院瓦片**（推荐在日本境内使用，同样免费免 Key）：

```js
tileUrl: 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',
attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>',
maxZoom: 18
```

> 换瓦片只需要改这三行，不用动任何逻辑代码。前提：瓦片必须是 **WGS84 + 标准 XYZ**（见第 9 节第 3 条）。

### 3.2 其它默认值 —— 都在 `js/store.js` 的 `state` 里

| 配置 | 位置 | 当前值 |
|---|---|---|
| 默认搜索半径 | `store.js` → `state.radius` | `3000`（3km） |
| 半径可选档位 | `ui.js` → `RADII` | `[500, 1000, 3000, 5000]` |
| 默认地区 | `data.js` → `AREAS[0]` | 岡山駅前 `34.666, 133.9186` |
| 默认语言 | `store.js` → `state.lang` | `zh` |
| 默认排序 | `store.js` → `state.sort` | `distance` |
| 通知默认条件 | `store.js` → `state.settings` | 1km / 50% / 全天（0–23 时） |
| 实时推送节奏 | `store.js` → `startRealtime()` | 每 12–21 秒一条；启动 4 秒后推第一条 |
| 模拟断线 | 同上 | 26–46 秒后进入「重连中」，5 秒轮询兜底，9 秒后恢复 |
| 过期扫描 | `app.js` → `setInterval` | 每 30 秒 |
| 本地存储键 | `store.js` → `STORAGE_KEY` | `bentomap.state.v1` |
| 页面深链 | `app.js` | `#home` / `#deals` / `#alerts` / `#me` |

### 3.3 localStorage 里存了什么

键：`bentomap.state.v1`，内容：

| 字段 | 说明 |
|---|---|
| `lang` | 界面语言 |
| `area_id` | 上次选择的地区 |
| `radius` | 搜索半径 |
| `settings` | 通知条件 |
| `notifications` | 站内通知（最多 40 条） |
| `reports` | 我提交的上报记录（最多 40 条） |
| `user_items` / `user_stores` | 用户上报产生的折扣与店铺 |

> **清空办法**：我的 → 最下方「清除本机数据」；或浏览器控制台 `localStorage.removeItem('bentomap.state.v1')` 后刷新。
> 换电脑后这些数据**不会**跟着走（本来就没上云）。

---

## 4. 数据库结构

> 演示阶段**不需要执行**这些 SQL。它们是"接后端那一天"的现成结构，字段名与前端、API 文档三者严格 1:1。

### 4.1 表关系

```text
users ──1───N── reports（提交）
  │              │
  │              ├──N── stores（被上报的店）
  │              └──N── discount_items（被纠错的折扣）
  ├──1───1── notification_settings（每人一套条件）
  └──1───N── notifications（站内通知流水）

stores ──1───N── discount_items（一家店多条折扣）
   │                    │
   └──N── reports       └──N── notifications
```

坐标**只存在于 `stores`**；`discount_items` 没有坐标列，距离永远由店铺算——这是"按经纬度锚定"的结构保证。

### 4.2 六张表

#### `users` 用户

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `user_id` | uuid | PK, `gen_random_uuid()` | 用户编号 |
| `username` | varchar(40) | NOT NULL UNIQUE | 用户名 |
| `email` | varchar(120) | NOT NULL UNIQUE + 格式 CHECK | 邮箱 |
| `password_hash` | text | 可空 | **仅服务端使用，任何接口不得返回** |
| `language` | `app_language` | NOT NULL 默认 'zh' | `zh`/`ja`/`en` |
| `default_lat` / `default_lng` | numeric(9,6) | 范围 CHECK，可空 | 粗略默认位置（可选保存） |
| `default_radius_m` | integer | 100–20000，默认 1000 | 默认搜索半径 |
| `is_active` | boolean | 默认 true | 封禁标记 |
| `created_at` / `updated_at` | timestamptz | 触发器维护 | — |

#### `stores` 店铺（**第一层：坐标真源**）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `store_id` | uuid | PK | 店铺编号 |
| `external_id` | varchar(120) | UNIQUE，可空 | 外部数据源 ID（本演示留空） |
| `store_name` | varchar(120) | NOT NULL | 店名（日文原文） |
| `name_i18n` | jsonb | 默认 `{}` | 多语言店名 `{"zh":"…","en":"…"}` |
| `chain_name` | varchar(80) | 可空 | 连锁品牌（同一连锁请统一写法） |
| `address` | varchar(240) | NOT NULL | 地址 |
| `latitude` / `longitude` | numeric(9,6) | NOT NULL + 范围 CHECK | 坐标（**6 位小数，WGS84**） |
| `location` | geography(Point,4326) | **生成列**（由经纬度自动算） | 距离查询用 |
| `opening_hours` | varchar(60) | 可空 | `09:00-22:00` / `24時間` |
| `discount_hint` | varchar(200) | 可空 | 固定打折时段提示，如「20 时后半额」 |
| `origin` | varchar(16) | 默认 'manual' | `manual`/`partner`/`community` |
| `is_verified` | boolean | 默认 false | 是否已现场核实 |
| `created_at` / `updated_at` | timestamptz | 触发器维护 | — |

唯一约束：`external_id`、`(chain_name, address)`。

#### `discount_items` 折扣食品（**第二层：便当信息**）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `item_id` | uuid | PK | 折扣编号 |
| `store_id` | uuid | **FK → stores，NOT NULL，ON DELETE CASCADE** | 所属店铺（锚定靠它） |
| `product_name` | varchar(120) | NOT NULL | 商品名（日文原文） |
| `name_i18n` | jsonb | 默认 `{}` | 商品名译文 |
| `category` | `item_category` | NOT NULL 默认 'other' | 见 4.3 |
| `original_price` | integer | `>0`，可空 | 原价（未知可为 NULL） |
| `discount_price` | integer | `>0` | 折后价（日元整数） |
| `discount_rate` | smallint | 0–100，**触发器按价格重算** | 折扣比例 |
| `image_url` | text | 可空 | 图片地址（演示用 base64 或外链） |
| `source` | `item_source` | NOT NULL 默认 'community' | 信息来源 |
| `status` | `item_status` | NOT NULL 默认 'active' | 见 4.3 |
| `note` | varchar(200) | 可空 | 备注，如「只剩 6 个」 |
| `reported_by` | uuid | FK → users，可空 | 用户上报时记录上报人 |
| `reported_at` | timestamptz | NOT NULL 默认 now() | 发现时间 |
| `expires_at` | timestamptz | NOT NULL，`> reported_at` | 失效时间 |
| `created_at` / `updated_at` | timestamptz | 触发器维护 | — |

索引：部分唯一索引 `(store_id, lower(product_name)) WHERE status='active'`（防重复上报）、`(store_id, status, expires_at DESC)`、`(category, discount_rate DESC)`、`(reported_at DESC) WHERE status='active'`。

#### `reports` 上报 / 纠错 / 举报

| 字段 | 类型 | 说明 |
|---|---|---|
| `report_id` | uuid PK | 上报编号 |
| `user_id` | uuid FK 可空 | 上报人 |
| `store_id` / `item_id` | uuid FK 可空 | 至少填一个（CHECK 保证） |
| `report_type` | `report_type` | `new_deal`/`wrong_price`/`expired`/`wrong_info`/`abuse` |
| `payload` | jsonb | 用户填写的**原始快照**（商品名/价格/备注等） |
| `image_url` | text | 证明图片 |
| `status` | `report_status` | `pending`/`approved`/`rejected`/`merged` |
| `reviewer_note` / `reviewed_at` | varchar / timestamptz | 审核意见与时间 |
| `created_at` | timestamptz | 上报时间 |

> 未审核的上报**不得**出现在 `discount_items` 里；审核通过后写入并标 `source='community'`。

#### `notification_settings` 通知条件

| 字段 | 类型 | 说明 |
|---|---|---|
| `setting_id` | uuid PK | — |
| `user_id` | uuid FK，**UNIQUE** | 第一阶段每人一套 |
| `radius_m` | integer | 100–20000，默认 1000 |
| `min_discount` | smallint | 0–100，默认 50 |
| `category` | `item_category` | NULL = 全部类别 |
| `store_id` | uuid FK | NULL = 全部店铺 |
| `hour_from` / `hour_to` | smallint | 0–23；`from > to` 表示跨夜 |
| `enabled` | boolean | 默认 true |

#### `notifications` 通知记录

| 字段 | 类型 | 说明 |
|---|---|---|
| `notification_id` | uuid PK | — |
| `user_id` / `item_id` / `store_id` | uuid FK | 接收人 / 关联折扣 / 冗余店铺 |
| `channel` | varchar(16) | `inapp`（第一阶段只有站内）/ `webpush` |
| `message` | text | **后端按用户语言渲染后存储** |
| `is_read` | boolean | 默认 false |
| `pushed_at` | timestamptz | Web Push 送达时间（可空） |
| `created_at` | timestamptz | — |

唯一约束 `(user_id, item_id)`：同一条折扣只提醒一次。

### 4.3 枚举取值（改枚举要同时改 4 处，见第 11 节）

| 枚举 | 取值 | 前端显示用的 i18n key |
|---|---|---|
| `item_category` | `bento` `sushi` `onigiri` `bread` `deli` `other` | `category.bento` … |
| `item_source` | `community` `manual` `partner` `predict` | `source.community` … |
| `item_status` | `active` `sold_out` `expired` | `status.active` … |
| `report_type` | `new_deal` `wrong_price` `expired` `wrong_info` `abuse` | `report.typePrice` … |
| `report_status` | `pending` `approved` `rejected` `merged` | — |
| `app_language` | `zh` `ja` `en` | `lang.zh` … |

> 前端另有展示态 `expiring`（15 分钟内失效），是**算出来的**，不是数据库字段。

### 4.4 触发器与函数

| 对象 | 作用 |
|---|---|
| `set_updated_at()` | 4 张表的 `updated_at` 自动维护 |
| `normalize_discount_rate()` | 写入/改价时按 `original_price` 与 `discount_price` 重算 `discount_rate`（0–100） |
| `expire_outdated_items()` | 把 `expires_at <= now()` 的 active 记录批量置为 expired（建议 pg_cron 每分钟） |
| `nearby_discount_items(lat, lng, radius_m, category, min_discount, q)` | 半径内有效折扣，返回 `distance_m`，按距离升序，LIMIT 200 |

### 4.5 账号权限

- 迁移账号（建表用）：拥有 DDL
- 应用角色 `bentomap_app`：只有 `SELECT/INSERT/UPDATE`，无 DDL
- **前端永远不持数据库凭据**，只调后端 REST（见 `docs/API.md`）

### 4.6 如果哪天要接后端：落地步骤

```bash
# 1) 建库（PostgreSQL 14+ / PostGIS 3.x；Supabase、Neon 都自带 PostGIS）
createdb bentomap

# 2) 按顺序执行
psql -d bentomap -f sql/001_schema.sql
psql -d bentomap -f sql/002_seed.sql      # 会打印"1km 内 50% 以上折扣共 N 条"自检

# 3) 验证
psql -d bentomap -c "SELECT * FROM nearby_discount_items(34.666, 133.9186, 1000, NULL, 50, NULL);"
```

已知待补（不影响演示）：`stores.location` 缺 GiST 空间索引、`(chain_name,address)` 唯一约束对 `chain_name IS NULL` 失效、缺 `city_code` 城市维度。详见 `docs/DATABASE.md`。

---

## 5. 数据名（命名约定 + 三段对照）

### 5.1 命名规则（改字段前必读）

| 规则 | 例子 |
|---|---|
| 一律 `snake_case`，表名单数 | `discount_items` 是"一张表存多条"，但表名用 `discount_items`（保持现状）、`stores`、`users` |
| 主键 `<实体>_id`（uuid） | `store_id`、`item_id`、`notification_id` |
| 时间字段以 `_at` 结尾（timestamptz，UTC） | `reported_at`、`expires_at`、`created_at` |
| 金额字段是无单位整数（日元） | `original_price: 498` |
| 距离/半径带单位后缀 `_m`（米） | `distance_m`、`radius_m`、`default_radius_m` |
| URL 字段以 `_url` 结尾 | `image_url` |
| 多语言内容放 `name_i18n`（jsonb） | `{"zh":"唐扬鸡块便当","en":"Karaage chicken bento"}` |
| 折扣比例是无单位整数 0–100 | `discount_rate: 50` |

### 5.2 三段字段对照（DB ↔ API ↔ 前端）

前端对象属性名 = API 字段名 = 数据库列名，**不转驼峰**。所以接后端时只换数据来源，UI 一行不用改。

| 数据库列 | API 字段 | 前端属性 | 说明 |
|---|---|---|---|
| `stores.store_id` | `store_id` | `store.store_id` | — |
| `stores.store_name` | `store_name` | `store.store_name` | 日文原文 |
| `stores.name_i18n` | `store_name_i18n` | `store.name_i18n` | 接口里摊平为 `store_name_i18n` |
| `stores.latitude` / `longitude` | 同名 | 同名 | **锚定唯一依据** |
| `stores.address` / `opening_hours` | 同名 | 同名 | — |
| `discount_items.item_id` | `item_id` | `item.item_id` | — |
| `discount_items.store_id` | `store_id` | `item.store_id` | — |
| `discount_items.product_name` / `name_i18n` | 同名 | 同名 | — |
| `discount_items.category` | `category` | 同名 | 枚举字符串 |
| `discount_items.original_price` / `discount_price` / `discount_rate` | 同名 | 同名 | 整数 |
| `discount_items.source` / `status` / `note` | 同名 | 同名 | 枚举 / 文本 |
| `discount_items.reported_at` / `expires_at` / `updated_at` | 同名 | 同名 | ISO 8601 UTC |
| （SQL 计算） | `distance_m` | `item._distance` | 米；后端算或前端算 |
| （前端派生） | — | `item._store` `item._status` | **只在内存里**，不落库、不进接口 |

> 前端这三个下划线字段（`_store` / `_distance` / `_status`）由 `store.js` 的 `decorate()` 生成，是渲染用的派生值，不要写进数据库或接口。

### 5.3 格式约定（前后端联调红线）

| 项目 | 约定 |
|---|---|
| 坐标 | 十进制度，**WGS84 / EPSG:4326**，6 位小数 |
| 时间 | ISO 8601 带时区，**统一 UTC**（`2025-11-28T09:31:00Z`），前端负责本地化显示 |
| 价格 | 日元整数，不带符号、不带小数 |
| 折扣率 | 0–100 整数（不是 0–1 小数） |
| 距离 | 米（浮点），前端展示时取整 |
| 语言码 | `zh` / `ja` / `en` |

---

## 6. 数据在哪、怎么手工加（演示阶段最常做的事）

### 6.1 数据文件：`js/data.js`

四个部分：

| 变量 | 说明 |
|---|---|
| `CATEGORIES` | 6 个类别（id + emoji） |
| `AREAS` | 地区预设（岡山駅前 / 岡山大学周辺 / 岡山駅西口 / 倉敷駅前 / 姫路駅前） |
| `STORES` | **店铺**：`store_id` `store_name` `name_i18n` `chain_name` `address` `latitude` `longitude` `opening_hours` |
| `ITEMS` | **折扣**：`item_id` `store_id` `category` `product_name` `name_i18n` `original_price` `discount_price` `discount_rate` `source` `status` `minutesAgo` `validFor` `note` |
| `LIVE_TEMPLATES` | 实时推送模拟用的模板（随机套在随机店铺上） |

`ITEMS` 里用的是 **相对时间**：`minutesAgo`（多少分钟前发现）+ `validFor`（还有多少分钟失效），
加载时 `build()` 会换算成 `reported_at` / `expires_at`。**这样演示数据永远是"新鲜的"**，不会一觉醒来全过期。

### 6.2 加一家店（三步）

1. 打开 `js/data.js`，在 `STORES` 里追加一条（`store_id` 用 `str_011` 这类不重复编号）；
2. 在 `ITEMS` 里给它加 1–N 条折扣（`item_id` 用 `itm_015`…，`store_id` 填上面那个）；
3. 刷新页面 → 把地图放大到 z17–18，**看针尖是否正好落在店铺门口/建筑上**。

### 6.3 手工维护 5 条规则

| 规则 | 说明 |
|---|---|
| `store_id` / `item_id` 唯一且不复用 | 删店后编号不要回收 |
| 坐标写 **6 位小数** | `34.664750, 133.919800`；只写 4 位会偏几十米 |
| `chain_name` 写法统一 | 同一连锁固定一种（`イオン` 就一直用 `イオン`） |
| 同一店不要重复建 | 同 `chain_name + address` 只应有一条 |
| `validFor` 一定给正数 | 负数会让条目一上来就是「已失效」 |

### 6.4 坐标必须来自 WGS84 来源（**最容易踩的坑**）

| 来源 | 能否直接用 | 说明 |
|---|---|---|
| Google 地图（日本） | ✅ | 就是 WGS84 |
| 地理院地図（国土地理院） | ✅ 最推荐 | 官方、日本全境、免 Key |
| OpenStreetMap | ✅ | WGS84 |
| iPhone/Android 现场 GPS | ✅ | 建议取 3 次取中间值 |
| **高德 / 百度 / 腾讯地图** | ❌ **不行** | 它们是 GCJ-02 / BD-09，套到 OSM 瓦片上会整体偏 **100–700 米** |

**30 秒自检**：如果新加的几家店**都朝同一个方向偏** 300–600 米，就是拿了国内坐标系——不是代码问题。

### 6.5 和 `sql/002_seed.sql` 的关系

演示阶段**只维护 `js/data.js` 一处**，避免两份数据打架。
等哪天接后端，再把同一批数据同步进 `002_seed.sql`（字段一一对应，转成 `INSERT` 即可）。

---

## 7. 代码接口速查（改代码前先看这里）

### 7.1 全局对象

| 全局 | 来自 | 用途 |
|---|---|---|
| `window.I18N` | `i18n.js` | `t(key, vars)` 取文案、`setLang`、`apply(document)` |
| `window.SeedData` | `data.js` | `STORES` / `ITEMS` / `AREAS` / `build()` 换算时间 |
| `window.AppStore` | `store.js` | 全部业务状态与动作（单例） |
| `window.BentoMap` | `map.js` | 地图引擎（`mount/render/recenter/focusStore/zoomBy/setTapHandler`） |
| `window.UI` | `ui.js` | 渲染与弹层（`renderAll/openItemSheet/openReportSheet/toast` …） |
| `window.BentoApp` | `app.js` | `switchView` / `changeLang` / `useGeolocation`（调试用） |

### 7.2 关键函数

| 函数 | 位置 | 作用 |
|---|---|---|
| `decorate(item)` | `store.js:196` | 给条目补 `_store` / `_distance` / `_status` |
| `storeGroups()` | `store.js:262` | 按店铺聚合，算 `best_rate` / 标记颜色档位 `level` |
| `visibleItems(opt)` | `store.js:221` | 半径 + 关键字 + 类别 + 只看半价 + 排序 |
| `matchesSettings(item)` | `store.js` | 通知条件匹配（距离/折扣/类别/店铺/时段） |
| `startRealtime()` | `store.js` | 模拟 WS：每 12–21 秒推事件、模拟断线与轮询兜底 |
| `Geo.screenOf(lat,lng,center,z,size)` | `map.js:71` | **经纬度 → 屏幕 px（锚定的核心）** |
| `Geo.zoomedCenter(...)` | `map.js:90` | 以焦点为锚算新中心（缩放不偏移） |
| `Geo.pannedCenter(...)` | `map.js:105` | 拖动后的新中心 |
| `Geo.tilesFor(...)` | `map.js:112` | 当前视口需要哪些瓦片 |
| `renderMarkers()` | `map.js:283` | 用 `screenOf` 的结果摆标记（针尖=坐标） |
| `renderAll()` | `ui.js` | 全量重绘（改语言、改设置后调用） |

### 7.3 事件总线（`AppStore.on(evt, fn)`）

`data`（数据变化）、`notify`（新通知）、`live`（在线/重连中）、`settings`、`lang`、`location`、`radius`、`filter`、`view`、`reports`、`notification`、`notifications`。

### 7.4 接真实后端时只需动两处

```js
// store.js — 数据来源：本地种子 → fetch
const res = await fetch('/api/v1/discount-items?lat=..&lng=..&radius=3000');
state.items = await res.json();          // 字段与现在完全一致

// store.js — 实时层：模拟推送 → SSE
const es = new EventSource('/api/v1/stream?token=...');
es.addEventListener('item.created', (e) => applyEvent('item.created', JSON.parse(e.data)));
es.onerror = () => startPolling();       // 断线轮询兜底已实现
```

事件格式见 `docs/API.md` 第三节；接口全清单见 `docs/API.md` 第二节。

---

## 8. 测试（每次改完跑一遍）

```bash
node test/smoke.mjs         # 逻辑 + 地图数学 + i18n 键覆盖（无需浏览器，65 项）
node test/dom-contract.mjs  # DOM id / CSS 类 / 脚本顺序 / 可访问性（21 项）
node test/html-check.mjs    # HTML 标签配对、id 重复、外部依赖
npm test                    # 三个一起跑
```

> 💡 如果 `npm` 在这台 Windows 上报「无法加载文件 npm.ps1，因为在此系统上禁止运行脚本」
> （PowerShell 执行策略限制，本项目踩过），有三种绕过方式：
> `npm.cmd test`、在 CMD 里跑、或干脆只跑上面三条 `node ...` 命令（效果完全一样，`npm test` 内部就是这三条）。
> 起服务同理：`python -m http.server 5173` 最省事。

| 套件 | 覆盖什么 |
|---|---|
| `smoke.mjs` | 三语键齐备 · 距离计算 · 筛选/排序 · 通知匹配 · 实时事件 · 上报 · 持久化 · 格式化 · 卡片渲染与 XSS 转义 · **地图投影/缩放锚定/标记锚定不变量** |
| `dom-contract.mjs` | JS 引用的每个 id 是否存在、CSS 类是否都有定义、脚本加载顺序、只有一个地图引擎、锚定用的 `translate(-50%,-100%)` 仍在 |
| `html-check.mjs` | 标签配对、id 无重复、无外部 script 依赖 |

**必须手动验证的 5 项**（脚本测不了）：

1. 打开首页 → 底图是真实街道（不是浅色网格）；
2. 放大 3 级再缩小 3 级 → 地图中心不漂；
3. 双指/滚轮缩放 → 手指/鼠标下的点不跑；
4. 点标记 → 弹出该店铺的折扣列表；
5. 点「＋」上报 → 新条目出现在列表并标「用户上报」。

---

## 9. 已知坑（接手必读）

| # | 坑 | 现象 | 处理 |
|---|---|---|---|
| 1 | 瓦片服务器连不上 | 底图变浅色网格，标记正常 | 开代理后刷新；或换地理院瓦片；功能不受影响 |
| 2 | `config.js` 的 `maxZoom` **未被引擎读取** | 引擎硬编码上限 19；换成地理院（最大 18）后放到 19 会 404 | 换 GSI 时同步把 `map.js` 的 `MAX_Z` 改成 18（3 行常量） |
| 3 | 坐标来自国内地图 | 所有新店朝同方向偏 100–700 米 | 只用 WGS84 来源（Google/地理院/OSM/GPS） |
| 4 | i18n 三语不齐 | `smoke.mjs` 报 missing keys，界面出现原始 key | 新增文案必须同时补 `zh`/`ja`/`en` |
| 5 | 浏览器缓存旧 JS | 改了代码但界面没变 | `Ctrl+Shift+R` 硬刷新 |
| 6 | 用 PowerShell 改含中文的文件 | 中文变乱码（本项目踩过） | 用 VS Code / Node 脚本改；确认文件是 UTF-8 |
| 7 | `expires_at` 写成绝对日期 | 一觉醒来数据全"已失效" | 用 `minutesAgo` + `validFor` 相对时间 |

---

## 10. 下一步待办

### 10.1 演示阶段还能做的小事（都不需要后端）

1. 列表卡片点击 → 地图定位到该店铺（`BentoMap.focusStore(store_id)` **已实现但没接线**）；
2. 地图标记选中态（点过的标记高亮，与列表联动）；
3. 一家店多折扣时，标记上显示条数角标；
4. 拖出搜索范围后给一句"当前视野内无折扣，点 ◎ 回到附近"提示。

### 10.2 接后端时要做的（按优先级）

1. `store.js` 两处替换（数据来源 + SSE）；
2. 按 `docs/API.md` 实现 8 个 REST 接口 + 1 个 SSE 流；
3. 账号体系（`/api/v1/auth/*`），替换「我的 → 登录」占位；
4. 上报图片走对象存储 + 后端签名上传（现在存 base64 在本机）；
5. Web Push（Service Worker + VAPID），通知目前只存浏览器本地；
6. 审核后台（`reports` 队列 → 通过后写 `discount_items`）。

### 10.3 数据库待补（接后端前建议先做）

1. `CREATE INDEX ... USING GIST (location)` on `stores`；
2. 店铺去重改成能拦住 `chain_name IS NULL` 的表达式唯一索引；
3. `stores.city_code`（城市维度，便于按城市试点/统计）。

---

## 11. 约定：不要做的事

- ❌ 不要提交任何 API Key（现在也没有）；如填了 Google Key，必须限制 referrer + 配额
- ❌ 不要把地图拆回多引擎（这是上一版"缩放偏移、标记漂移"的根因，已删）
- ❌ 不要用 CSS `scale()` 做标记定位（同上；标记必须每帧按经纬度算 px）
- ❌ 不要把未审核的 `reports` 直接写进 `discount_items`
- ❌ 不要只改数据库列名而不改 `docs/API.md` + `js/data.js` + `test/`（三处必须同步）

**改字段/枚举时的同步清单（4 处）**：

1. `sql/001_schema.sql`（列/枚举/约束）
2. `docs/API.md`（接口字段与示例）
3. `js/data.js` + `js/store.js`（前端属性）
4. `js/i18n.js` 三语文案 + `test/smoke.mjs`（若有新的动态 key）

---

## 12. 交接自检清单

在新电脑上勾完这 7 条，就算接手成功：

- [ ] `python -m http.server 5173` 能起服务，首页有地图和 10 家店
- [ ] 点开一个标记能看到店铺折扣，点「地图导航」能跳 Google Maps
- [ ] 手动加一家店（改 `js/data.js`）→ 刷新 → 针尖落在正确位置
- [ ] `npm test` 三套全绿
- [ ] 知道配置在 `js/config.js`、默认值在 `js/store.js` 的 `state`、数据在 `js/data.js`
- [ ] 知道 `sql/` 三个脚本演示阶段不用执行，接后端时按 4.6 节跑
- [ ] 已 `git init` + 首次提交，或确认整包已备份到目标电脑
