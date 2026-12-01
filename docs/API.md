# 前后端接口规范 V1.0

> 白皮书第七章要求「前端与数据库结构应提前确认，并形成统一接口文档」——本文即该文档。
> 前端 `js/data.js` 中的模拟数据**严格按本文的字段与格式构造**，因此后端按此实现即可直接替换。

---

## 一、通用约定

| 项目 | 约定 |
| --- | --- |
| Base URL | `https://api.bentomap.example/api/v1`（开发期同源 `/api/v1`） |
| 传输 | JSON over HTTPS，`Content-Type: application/json; charset=utf-8` |
| 字段命名 | **snake_case**（与数据库列名一致，不做驼峰转换） |
| 时间 | **ISO 8601 带时区偏移，统一 UTC**，例：`2025-11-28T09:31:00Z`；前端负责本地化显示 |
| 坐标 | 十进制度 `latitude` / `longitude`（WGS84，EPSG:4326），最多 6 位小数 |
| 价格 | 日元整数，单位「円」，不带货币符号；`discount_rate` 为 0–100 整数 |
| 距离 | 由服务端计算，字段 `distance_m`，单位米（浮点，前端展示时取整） |
| 认证 | `Authorization: Bearer <access_token>`（JWT，访问令牌 1 小时，刷新令牌 30 天） |
| 语言 | `Accept-Language: zh-CN | ja | en`，服务端回填 `name_i18n` 时按此选择 |
| 分页 | `limit`（默认 20，最大 100）+ `cursor`（游标；未提供时返回首页） |
| 幂等 | 写接口支持 `Idempotency-Key` 请求头（UUID），重复提交返回同一结果 |
| 限流 | 每个 IP / 令牌 60 次/分钟；上报接口 10 次/小时 |

### 响应信封

```json
{
  "data": {},
  "meta": { "request_id": "req_01HX...", "server_time": "2025-11-28T09:31:00Z" }
}
```

列表类：

```json
{
  "data": [ ... ],
  "meta": { "count": 14, "next_cursor": "eyJvZmZzZXQiOjIwfQ==", "server_time": "..." }
}
```

### 错误格式（前端已按此解析）

```json
{
  "error": {
    "code": "INVALID_PARAMETER",
    "message": "radius 必须在 100 到 20000 米之间",
    "field": "radius"
  },
  "meta": { "request_id": "req_01HX..." }
}
```

| code | HTTP | 说明 |
| --- | --- | --- |
| `INVALID_PARAMETER` | 400 | 参数缺失或越界 |
| `UNAUTHORIZED` | 401 | 令牌缺失 / 过期 |
| `FORBIDDEN` | 403 | 无权限（如修改他人上报） |
| `NOT_FOUND` | 404 | 资源不存在或已过期隐藏 |
| `CONFLICT` | 409 | 重复上报（同店同商品在售） |
| `RATE_LIMITED` | 429 | 触发限流，响应头带 `Retry-After` |
| `INTERNAL` | 500 | 未预期错误，禁止回传堆栈与 SQL |

---

## 二、REST 接口

### 2.1 附近折扣列表（首页 / 折扣页 / 地图）

```
GET /api/v1/discount-items
```

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `lat` | number | ✅ | 用户纬度 |
| `lng` | number | ✅ | 用户经度 |
| `radius` | int | | 半径（米），默认 3000，范围 100–20000；对应前端 500 / 1000 / 3000 / 5000 |
| `category` | enum | | `bento` `sushi` `onigiri` `bread` `deli` `other`，缺省为全部 |
| `min_discount` | int | | 最低折扣率，0–100 |
| `q` | string | | 关键字：商品名 / 店名 / 连锁名（服务端 ILIKE） |
| `sort` | enum | | `distance`（默认）`discount` `recent` `price` |
| `include_expired` | bool | | 默认 `false`；店铺详情页可传 `true` 显示历史 |

**响应**

```json
{
  "data": [
    {
      "item_id": "9d1f7c2e-6b1a-4f88-9a2c-3f5d1e7a8b01",
      "store_id": "1a2b3c4d-0001-4a5b-8c9d-0e1f2a3b4c5d",
      "store_name": "マックスバリュ 岡山駅前店",
      "chain_name": "マックスバリュ",
      "store_name_i18n": { "zh": "MaxValu 冈山站前店", "en": "MaxValu Okayama Ekimae" },
      "latitude": 34.664750,
      "longitude": 133.919800,
      "address": "岡山県岡山市北区駅前町1-8-18",
      "product_name": "唐揚げ弁当",
      "name_i18n": { "zh": "唐扬鸡块便当", "en": "Karaage chicken bento" },
      "category": "bento",
      "original_price": 498,
      "discount_price": 249,
      "discount_rate": 50,
      "image_url": "https://cdn.example.com/items/9d1f7c2e.jpg",
      "source": "community",
      "status": "active",
      "note": "残り6個 / 18:00過ぎに半額シール",
      "distance_m": 176.4,
      "reported_at": "2025-11-28T09:29:00Z",
      "expires_at": "2025-11-28T10:27:00Z",
      "updated_at": "2025-11-28T09:29:00Z"
    }
  ],
  "meta": { "count": 1, "next_cursor": null, "server_time": "2025-11-28T09:31:00Z" }
}
```

> **前端字段映射**：`ui.js` 直接使用上述字段名；`store.js` 的 `decorate()` 只额外补三个本地字段（`_store` / `_distance` / `_status`），接后端后可保留（`distance_m` 优先）。

### 2.2 单条折扣详情

```
GET /api/v1/discount-items/{item_id}
```

响应同 2.1 的单个对象；`404 NOT_FOUND` 表示已过期下线或从未存在。

### 2.3 地图标记聚合（按店铺）

```
GET /api/v1/stores/nearby?lat=34.666&lng=133.9186&radius=3000
```

```json
{
  "data": [
    {
      "store_id": "1a2b3c4d-0001-4a5b-8c9d-0e1f2a3b4c5d",
      "store_name": "マックスバリュ 岡山駅前店",
      "latitude": 34.664750,
      "longitude": 133.919800,
      "distance_m": 176.4,
      "item_count": 2,
      "best_rate": 50,
      "marker_level": "red"
    },
    {
      "store_id": "…",
      "store_name": "セブン-イレブン 岡山駅西口店",
      "distance_m": 640.2,
      "item_count": 0,
      "best_rate": 0,
      "marker_level": "gray"
    }
  ]
}
```

`marker_level` 是服务端统一判定的颜色档位，**前端不再自己算**：
`red`（存在 ≥50% 折扣）、`orange`（存在 1–49% 折扣）、`gray`（暂无有效折扣）。

### 2.4 店铺详情

```
GET /api/v1/stores/{store_id}
```

返回店铺字段 + `items` 数组（同 2.1 元素），供点击地图标记后的弹层使用。

### 2.5 用户上报（新增折扣 / 纠错 / 举报）

```
POST /api/v1/reports
Authorization: Bearer <token>
```

```json
{
  "report_type": "new_deal",
  "store_id": "1a2b3c4d-0001-4a5b-8c9d-0e1f2a3b4c5d",
  "item_id": null,
  "payload": {
    "product_name": "唐揚げ弁当",
    "category": "bento",
    "original_price": 498,
    "discount_price": 249,
    "found_at": "2025-11-28T09:20:00Z",
    "note": "残り3個"
  },
  "image_url": "https://cdn.example.com/reports/abc.jpg"
}
```

`report_type` 取值：`new_deal`（新折扣）`wrong_price`（价格有误）`expired`（已售罄/失效）`wrong_info`（信息错误）`abuse`（不当内容）。

**响应 201**

```json
{
  "data": {
    "report_id": "…",
    "status": "pending",
    "created_at": "2025-11-28T09:31:00Z"
  }
}
```

规则（前端界面已按此提示）：
- 审核通过前，用户上报的条目**不得**出现在公共列表；
- 即使通过，`source` 固定为 `community`，前端显示「用户上报」标签；
- 同店同商品已有在售记录时返回 `409 CONFLICT`，前端应提示「该信息已有人上报」。

### 2.6 我的上报记录

```
GET /api/v1/reports/me?status=pending&limit=20
```

```json
{
  "data": [
    {
      "report_id": "…",
      "report_type": "new_deal",
      "product_name": "唐揚げ弁当",
      "price": 249,
      "status": "pending",
      "reviewer_note": null,
      "created_at": "2025-11-28T09:31:00Z"
    }
  ]
}
```

`status`：`pending` `approved` `rejected` `merged`。

### 2.7 通知条件

```
GET  /api/v1/notification-settings
PUT  /api/v1/notification-settings
```

```json
{
  "radius": 1000,
  "min_discount": 50,
  "category": null,
  "store_id": null,
  "hour_from": 17,
  "hour_to": 22,
  "enabled": true
}
```

- `category` / `store_id` 为 `null` 表示不限；
- `hour_from > hour_to` 表示跨夜时段（如 22–2）；
- `radius` 取值与首页一致（500 / 1000 / 3000 / 5000），后端限制 100–20000。

### 2.8 通知记录

```
GET  /api/v1/notifications?unread_only=false&limit=20
POST /api/v1/notifications/read        // body: { "notification_ids": ["…"] } 或 { "all": true }
```

```json
{
  "data": [
    {
      "notification_id": "…",
      "item_id": "…",
      "store_id": "…",
      "channel": "inapp",
      "message": "マックスバリュ 岡山駅前店（距您 180m）出现 50% 折扣的唐揚げ弁当，现价 249 日元。",
      "is_read": false,
      "created_at": "2025-11-28T09:31:00Z"
    }
  ],
  "meta": { "unread_count": 3 }
}
```

> `message` 由**后端按用户语言渲染后存储**，保证推送出去的文字不会因客户端语言切换而错乱。

### 2.9 认证（第三阶段）

| 接口 | 说明 |
| --- | --- |
| `POST /api/v1/auth/register` | `{ username, email, password, language }` → 发送验证邮件 |
| `POST /api/v1/auth/login` | `{ email, password }` → `{ access_token, refresh_token, user }` |
| `POST /api/v1/auth/refresh` | `{ refresh_token }` → 新令牌对 |
| `GET /api/v1/auth/me` | 当前用户 + 语言 + 默认范围 |

第一阶段的“游客模式”前端已支持：无令牌时不调用上述接口，数据只存本机 `localStorage`。

---

## 三、实时事件（SSE，推荐）

```
GET /api/v1/stream?token=<短期流令牌>
Accept: text/event-stream
```

服务端每 20 秒发送一次心跳注释行 `: ping`。事件类型共三种，`data` 均为 JSON 字符串：

```
event: item.created
data: {"type":"item.created","item":{ ...同 2.1 单个对象... },"sent_at":"2025-11-28T09:31:00Z"}

event: item.updated
data: {"type":"item.updated","item":{ ...},"changed":["discount_rate","discount_price"],"sent_at":"..."}

event: item.expired
data: {"type":"item.expired","item_id":"…","store_id":"…","sent_at":"..."}

event: mark
data: {"type":"mark","stores":[{"store_id":"…","marker_level":"orange","best_rate":30,"item_count":1}]}
```

前端处理约定（`js/store.js` 已有对应分支）：
- `item.created` → 插入列表 + 刷新标记 + 命中通知条件时弹 toast；
- `item.updated` → 原地替换（按 `item_id`）；
- `item.expired` → 置灰/移出列表；
- 断线（`EventSource.onerror`）→ 立即切「重连中」状态，5 秒轮询 `GET /discount-items` 兜底，重连成功后恢复。

**WebSocket 备选**：消息体与上述 `data` 完全一致，只是外层用 `{ "event": "item.created", "data": {...} }` 包裹。

---

## 四、前后端联调清单

上线前双方逐条确认（白皮书第七章）：

- [x] 字段名与类型（本文第二节）
- [x] 经纬度格式（十进制度，WGS84）
- [x] 时间格式（ISO 8601 UTC）
- [x] 折扣状态语义（`active` / `sold_out` / `expired` + `expires_at`）
- [x] 错误响应结构（本文第一节）
- [x] 实时事件格式（本文第三节）
- [x] 距离由谁计算（服务端算 `distance_m`，前端只在无后端时本地算）
- [ ] 认证方式最终定稿（JWT 还是 Supabase Auth）
- [ ] CDN / 图片上传签名方式
- [ ] 各接口的限流阈值

**禁止事项**：前端不得持用数据库凭据、不得绕过 REST 直连生产库、不得把 `password_hash` 等字段返回给客户端。
