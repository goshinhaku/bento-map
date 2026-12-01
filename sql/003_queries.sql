-- =============================================================
--  Bento Map · 常用查询与维护脚本
--  用途：后端接口实现参考 / 运维任务（可配合 pg_cron）
-- =============================================================

-- ------------------------------------------------------------
-- 1. 附近折扣（首页 & 地图标记）：半径 1km，只看 50% 以上
--    返回 distance_m 供前端显示“距您 350m”
-- ------------------------------------------------------------
SELECT * FROM nearby_discount_items(
  34.666000,   -- 用户纬度
  133.918600,  -- 用户经度
  1000,        -- 半径（米）
  NULL,        -- 类别过滤，NULL = 全部
  50,          -- 最低折扣率
  NULL         -- 关键字（商品名 / 店名 / 连锁名）
);

-- ------------------------------------------------------------
-- 2. 地图标记聚合：每个店铺取“最优折扣”，决定标记颜色
--    红 >= 50%%，橙 1-49%%，灰 无有效折扣
-- ------------------------------------------------------------
WITH nearby AS (
  SELECT s.store_id, s.store_name, s.latitude, s.longitude,
         max(i.discount_rate) AS best_rate,
         count(i.item_id)     AS item_count,
         ST_Distance(s.location,
           ST_SetSRID(ST_MakePoint(133.918600, 34.666000), 4326)::geography) AS distance_m
    FROM stores s
    LEFT JOIN discount_items i
           ON i.store_id = s.store_id
          AND i.status = 'active'
          AND i.expires_at > now()
   WHERE ST_DWithin(s.location,
           ST_SetSRID(ST_MakePoint(133.918600, 34.666000), 4326)::geography, 3000)
   GROUP BY s.store_id, s.store_name, s.latitude, s.longitude, s.location
)
SELECT store_id, store_name, latitude, longitude, item_count, distance_m,
       coalesce(best_rate, 0) AS best_rate,
       CASE
         WHEN best_rate >= 50 THEN 'red'
         WHEN best_rate >= 1  THEN 'orange'
         ELSE 'gray'
       END AS marker_level
  FROM nearby
 ORDER BY distance_m;

-- ------------------------------------------------------------
-- 3. 折扣排行榜（折扣页“折扣最高”排序）
-- ------------------------------------------------------------
SELECT i.item_id, i.product_name, i.discount_rate, i.discount_price,
       s.store_name,
       round(ST_Distance(s.location,
             ST_SetSRID(ST_MakePoint(133.918600, 34.666000), 4326)::geography)) AS distance_m,
       i.expires_at
  FROM discount_items i
  JOIN stores s ON s.store_id = i.store_id
 WHERE i.status = 'active'
   AND i.expires_at > now()
   AND ST_DWithin(s.location,
         ST_SetSRID(ST_MakePoint(133.918600, 34.666000), 4326)::geography, 5000)
 ORDER BY i.discount_rate DESC, distance_m ASC
 LIMIT 50;

-- ------------------------------------------------------------
-- 4. 一个店铺的实时折扣（点击地图标记后的弹层数据）
-- ------------------------------------------------------------
SELECT i.item_id, i.product_name, i.category, i.original_price, i.discount_price,
       i.discount_rate, i.source, i.status, i.reported_at, i.expires_at, i.note
  FROM discount_items i
 WHERE i.store_id = (SELECT store_id FROM stores WHERE external_id = 'seed_str_001')
   AND i.expires_at > now()
 ORDER BY i.discount_rate DESC;

-- ------------------------------------------------------------
-- 5. 通知匹配：为某个用户找出“符合条件且尚未提醒过”的折扣
--    （后端推送任务每分钟执行一次）
-- ------------------------------------------------------------
WITH me AS (
  SELECT u.user_id,
         s.radius_m, s.min_discount, s.category, s.store_id AS only_store,
         s.hour_from, s.hour_to
    FROM users u
    JOIN notification_settings s USING (user_id)
   WHERE u.email = 'demo@example.com'
     AND s.enabled
)
SELECT n.user_id, i.item_id, i.product_name, i.discount_rate, i.discount_price,
       st.store_name,
       round(ST_Distance(st.location,
             ST_SetSRID(ST_MakePoint(133.918600, 34.666000), 4326)::geography)) AS distance_m
  FROM discount_items i
  JOIN stores st ON st.store_id = i.store_id
  CROSS JOIN me n
 WHERE i.status = 'active'
   AND i.expires_at > now()
   AND i.discount_rate >= n.min_discount
   AND (n.category IS NULL OR i.category = n.category)
   AND (n.only_store IS NULL OR i.store_id = n.only_store)
   -- 时间段判断，支持跨夜（hour_from > hour_to）
   AND CASE WHEN n.hour_from <= n.hour_to
            THEN extract(hour FROM now() AT TIME ZONE 'Asia/Tokyo') BETWEEN n.hour_from AND n.hour_to - 1
            ELSE extract(hour FROM now() AT TIME ZONE 'Asia/Tokyo') >= n.hour_from
              OR extract(hour FROM now() AT TIME ZONE 'Asia/Tokyo') < n.hour_to
       END
   AND ST_DWithin(st.location,
         ST_SetSRID(ST_MakePoint(133.918600, 34.666000), 4326)::geography, n.radius_m)
   AND NOT EXISTS (
         SELECT 1 FROM notifications nt
          WHERE nt.user_id = n.user_id AND nt.item_id = i.item_id
       )
 ORDER BY i.discount_rate DESC, distance_m ASC;

-- 生成通知文案（示例：距您 350m 的超市出现 50% 折扣便当，现价 249 日元）
INSERT INTO notifications (user_id, item_id, store_id, channel, message)
SELECT n.user_id, i.item_id, i.store_id, 'inapp',
       format('%s（距您 %sm）出现 %s%% 折扣的%s，现价 %s 日元。',
              st.store_name,
              round(ST_Distance(st.location,
                    ST_SetSRID(ST_MakePoint(133.918600, 34.666000), 4326)::geography)),
              i.discount_rate, i.product_name, i.discount_price)
  FROM discount_items i
  JOIN stores st ON st.store_id = i.store_id
  JOIN notification_settings n ON n.enabled
  JOIN users u ON u.user_id = n.user_id AND u.email = 'demo@example.com'
 WHERE i.status = 'active'
   AND i.discount_rate >= n.min_discount
   AND NOT EXISTS (
         SELECT 1 FROM notifications nt
          WHERE nt.user_id = n.user_id AND nt.item_id = i.item_id)
 LIMIT 5
ON CONFLICT (user_id, item_id) DO NOTHING;

-- ------------------------------------------------------------
-- 6. 用户上报 → 审核 → 转正（后台流程）
-- ------------------------------------------------------------
-- 6.1 用户提交新折扣：先入 reports 队列（前端只显示“待审核”）
INSERT INTO reports (user_id, store_id, report_type, payload, image_url, status)
VALUES (
  (SELECT user_id FROM users WHERE email = 'demo@example.com'),
  (SELECT store_id FROM stores WHERE external_id = 'seed_str_001'),
  'new_deal',
  '{"product_name":"唐揚げ弁当","original_price":498,"discount_price":249,"category":"bento","note":"残り3個"}'::jsonb,
  'https://example.com/reports/proof.jpg',
  'pending'
);

-- 6.2 审核通过：写入正式折扣信息，并把 report 置为 approved
--     注意：source 固定为 community，前端据此标注“用户上报”
INSERT INTO discount_items
  (store_id, product_name, category, original_price, discount_price, discount_rate,
   image_url, source, status, note, reported_by, reported_at, expires_at)
SELECT r.store_id,
       r.payload->>'product_name',
       (r.payload->>'category')::item_category,
       (r.payload->>'original_price')::int,
       (r.payload->>'discount_price')::int,
       0,                              -- 由触发器按价格重算
       r.image_url,
       'community',
       'active',
       r.payload->>'note',
       r.user_id,
       r.created_at,
       r.created_at + interval '2 hours'  -- 具体有效期由审核者设定
  FROM reports r
 WHERE r.report_id = '<report-id>';

UPDATE reports SET status = 'approved', reviewed_at = now()
 WHERE report_id = '<report-id>';

-- 6.3 批量纠错：把用户反馈“已卖完”的折扣置为 sold_out
UPDATE discount_items
   SET status = 'sold_out'
 WHERE item_id IN (
   SELECT item_id FROM reports
    WHERE report_type = 'expired'
      AND status = 'approved'
 );

-- ------------------------------------------------------------
-- 7. 维护任务
-- ------------------------------------------------------------
-- 7.1 过期下线（建议 pg_cron 每分钟）
SELECT expire_outdated_items();

-- 7.2 清理 30 天前的过期信息与已读通知
DELETE FROM discount_items
 WHERE status = 'expired'
   AND expires_at < now() - interval '30 days';

DELETE FROM notifications
 WHERE is_read
   AND created_at < now() - interval '30 days';

-- 7.3 统计：各连锁本周的折扣条数（运营视角）
SELECT s.chain_name,
       count(*)                                   AS items,
       round(avg(i.discount_rate))                AS avg_rate,
       count(*) FILTER (WHERE i.discount_rate >= 50) AS half_price_items
  FROM discount_items i
  JOIN stores s USING (store_id)
 WHERE i.reported_at > now() - interval '7 days'
 GROUP BY s.chain_name
 ORDER BY items DESC;

-- ------------------------------------------------------------
-- 8. 巡检：数据质量
-- ------------------------------------------------------------
-- 8.1 有折扣但缺坐标（不该发生，latitude/longitude 为 NOT NULL）
SELECT count(*) FROM stores WHERE latitude IS NULL OR longitude IS NULL;

-- 8.2 折扣率与价格不一致的历史数据
SELECT item_id, original_price, discount_price, discount_rate
  FROM discount_items
 WHERE original_price IS NOT NULL
   AND abs(discount_rate - round((1 - discount_price::numeric / original_price) * 100)) > 1;

-- 8.3 同一店铺同名商品重复在售（唯一索引应已阻止）
SELECT store_id, lower(product_name) AS product, count(*)
  FROM discount_items
 WHERE status = 'active'
 GROUP BY 1, 2 HAVING count(*) > 1;
