-- =============================================================
--  Bento Map · 开发/演示用种子数据
--  执行： psql -d bentomap -f sql/002_seed.sql
--  说明：
--   * 数据与前端 js/data.js 中的模拟数据一一对应（冈山站前示范区）
--   * 价格为示意值，店铺坐标取冈山站周边大致位置，非商用
--   * 可重复执行：使用 ON CONFLICT 保证幂等
-- =============================================================

BEGIN;

-- ------------------------------------------------------------
-- 店铺（10 家，覆盖 500m / 1km / 3km / 5km 各档）
-- ------------------------------------------------------------
INSERT INTO stores (external_id, store_name, name_i18n, chain_name, address,
                    latitude, longitude, opening_hours, discount_hint, origin, is_verified)
VALUES
  ('seed_str_001', 'マックスバリュ 岡山駅前店',
   '{"zh":"MaxValu 冈山站前店","en":"MaxValu Okayama Ekimae"}',
   'マックスバリュ', '岡山県岡山市北区駅前町1-8-18',
   34.664750, 133.919800, '08:00-24:00', '閉店1時間前から半額惣菜', 'manual', true),

  ('seed_str_002', 'フレスタ 岡山駅前店',
   '{"zh":"Fresta 冈山站前店","en":"Fresta Okayama Ekimae"}',
   'フレスタ', '岡山県岡山市北区本町6-30',
   34.666150, 133.914200, '09:00-22:00', '19:00以降 弁当20%OFF', 'manual', true),

  ('seed_str_003', 'ローソン 岡山駅前店',
   '{"zh":"LAWSON 冈山站前店","en":"LAWSON Okayama Ekimae"}',
   'ローソン', '岡山県岡山市北区駅前町1-1-1',
   34.665300, 133.917500, '24時間', '賞味期限2時間前に値引き', 'manual', false),

  ('seed_str_004', 'セブン-イレブン 岡山駅西口店',
   '{"zh":"7-ELEVEn 冈山站西口店","en":"7-Eleven Okayama West"}',
   'セブン-イレブン', '岡山県岡山市北区奉還町1-7-1',
   34.666350, 133.912550, '24時間', NULL, 'manual', false),

  ('seed_str_005', 'イオンスタイル 岡山',
   '{"zh":"AEON Style 冈山","en":"AEON Style Okayama"}',
   'イオン', '岡山県岡山市北区下石井2-1-1',
   34.662250, 133.928700, '09:00-22:00', '21時以降 寿司・弁当半額', 'manual', true),

  ('seed_str_006', 'ハローズ 岡山今店',
   '{"zh":"Harrods 冈山今店","en":"Harrods Okayama Ima"}',
   'ハローズ', '岡山県岡山市北区今6-22-10',
   34.670700, 133.905250, '09:00-24:00', '20時以降 弁当半額', 'manual', true),

  ('seed_str_007', 'ラ・ムー 岡山大安寺店',
   '{"zh":"La Muu 冈山大安寺店","en":"La Muu Okayama Daianji"}',
   'ラ・ムー', '岡山県岡山市北区大安寺南町1-2-5',
   34.655350, 133.913100, '08:00-24:00', '88円惣菜フェア随時', 'manual', true),

  ('seed_str_008', 'ファミリーマート 岡山本町店',
   '{"zh":"FamilyMart 冈山本町店","en":"FamilyMart Okayama Honmachi"}',
   'ファミリーマート', '岡山県岡山市北区本町9-5',
   34.659600, 133.921700, '24時間', NULL, 'manual', false),

  ('seed_str_009', '天満屋ハピーズ 岡山平井店',
   '{"zh":"Tenmaya Happy''s 冈山平井店","en":"Tenmaya Happy''s Okayama Hirai"}',
   '天満屋ハピーズ', '岡山県岡山市北区平井635-1',
   34.647100, 133.925200, '09:00-21:00', '19:30以降 寿司30%OFF', 'manual', true),

  ('seed_str_010', '業務スーパー 岡山北長瀬店',
   '{"zh":"业务超市 冈山北长濑店","en":"Gyomu Super Okayama Kitanagase"}',
   '業務スーパー', '岡山県岡山市北区北長瀬表町2-1-1',
   34.648900, 133.893300, '09:00-21:00', NULL, 'manual', false)
ON CONFLICT (external_id) DO NOTHING;

-- ------------------------------------------------------------
-- 演示用户
-- ------------------------------------------------------------
INSERT INTO users (username, email, language, default_lat, default_lng, default_radius_m)
VALUES
  ('demo_student', 'demo@example.com', 'zh', 34.666000, 133.918600, 1000)
ON CONFLICT (email) DO NOTHING;

-- ------------------------------------------------------------
-- 折扣信息（对应前端 14 条种子数据）
--   * reported_at / expires_at 用相对 now() 表达，保证演示时永远“新鲜”
--   * discount_rate 由触发器按价格自动计算
-- ------------------------------------------------------------
INSERT INTO discount_items
  (store_id, product_name, name_i18n, category, original_price, discount_price,
   discount_rate, source, status, note, reported_at, expires_at)
SELECT s.store_id, v.product_name, v.name_i18n, v.category::item_category,
       v.original_price, v.discount_price, v.discount_rate, v.source::item_source,
       v.status::item_status, v.note,
       now() - (v.minutes_ago || ' minutes')::interval,
       now() + (v.valid_for || ' minutes')::interval
  FROM (VALUES
    ('seed_str_001', '唐揚げ弁当',        '{"zh":"唐扬鸡块便当","en":"Karaage chicken bento"}'::jsonb,
     'bento',    498, 249, 50, 'community', 'active', '残り6個 / 18:00過ぎに半額シール', 2,  58),
    ('seed_str_005', 'にぎり寿司詰め合わせ', '{"zh":"综合寿司便当","en":"Assorted nigiri sushi pack"}'::jsonb,
     'sushi',    798, 399, 50, 'manual',    'active', '閉店1時間前から',                  5,  75),
    ('seed_str_003', 'ツナマヨおにぎり',   '{"zh":"金枪鱼蛋黄酱饭团","en":"Tuna mayo onigiri"}'::jsonb,
     'onigiri',  168, 118, 30, 'community', 'active', '賞味期限間近',                     11, 130),
    ('seed_str_002', '鶏のから揚げ（パック）', '{"zh":"炸鸡块（盒装）","en":"Fried chicken pack"}'::jsonb,
     'deli',     398, 199, 50, 'community', 'active', '数量限定・早い者勝ち',              14, 46),
    ('seed_str_004', 'メロンパン',        '{"zh":"蜜瓜包","en":"Melon bread"}'::jsonb,
     'bread',    140,  98, 30, 'community', 'active', '',                                26, 220),
    ('seed_str_006', 'のり弁当',          '{"zh":"海苔便当","en":"Nori bento"}'::jsonb,
     'bento',    298, 149, 50, 'community', 'active', '20時以降',                         33, 88),
    ('seed_str_007', '88円惣菜フェア（コロッケ）', '{"zh":"88日元熟食特卖（可乐饼）","en":"¥88 deli fair (croquette)"}'::jsonb,
     'other',    158,  88, 44, 'manual',    'active', '店頭POPより',                      41, 160),
    ('seed_str_008', 'のり弁当（大）',     '{"zh":"海苔便当（大）","en":"Nori bento (large)"}'::jsonb,
     'bento',    430, 215, 50, 'community', 'active', '',                                48, 12),
    ('seed_str_009', '助六寿司',          '{"zh":"助六寿司","en":"Sukeroku sushi"}'::jsonb,
     'sushi',    498, 348, 30, 'manual',    'active', '19:30以降',                        62, 210),
    ('seed_str_001', 'カット野菜サラダ',   '{"zh":"切好蔬菜沙拉","en":"Cut vegetable salad"}'::jsonb,
     'other',    198, 138, 30, 'community', 'active', '',                                71, 300),
    ('seed_str_010', 'チャーハン弁当',     '{"zh":"炒饭便当","en":"Fried rice bento"}'::jsonb,
     'bento',    328, 164, 50, 'community', 'active', '',                                84, 95),
    ('seed_str_002', '食パン（6枚切）',    '{"zh":"吐司面包（6片）","en":"Sliced white bread (6pcs)"}'::jsonb,
     'bread',    178, 125, 30, 'community', 'active', '',                                96, 420),
    ('seed_str_003', 'からあげクン（レギュラー）', '{"zh":"炸鸡君（原味）","en":"Karaage-kun (regular)"}'::jsonb,
     'deli',     240, 240, 0, 'community', 'expired', '時間切れ',                       140, -30),
    ('seed_str_006', 'ヨーグルト（4個パック）', '{"zh":"酸奶（4个装）","en":"Yogurt (4-pack)"}'::jsonb,
     'other',    168, 118, 30, 'manual',    'active', '',                               120, 500)
  ) AS v(external_store_id, product_name, name_i18n, category, original_price,
         discount_price, discount_rate, source, status, note, minutes_ago, valid_for)
  JOIN stores s ON s.external_id = v.external_store_id
ON CONFLICT (store_id, lower(product_name)) WHERE status = 'active' DO NOTHING;

-- ------------------------------------------------------------
-- 通知条件示例
-- ------------------------------------------------------------
INSERT INTO notification_settings (user_id, radius_m, min_discount, category, hour_from, hour_to, enabled)
SELECT user_id, 1000, 50, NULL, 17, 22, true
  FROM users WHERE email = 'demo@example.com'
ON CONFLICT (user_id) DO NOTHING;

-- ------------------------------------------------------------
-- 自检：周围 1km 内有多少条有效半价信息
-- ------------------------------------------------------------
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n
    FROM nearby_discount_items(34.666000, 133.918600, 1000, NULL, 50, NULL);
  RAISE NOTICE '种子数据自检：1km 内 50%% 以上折扣共 % 条', n;
  IF n = 0 THEN
    RAISE WARNING '种子数据可能未正确写入，请检查 stores.external_id 与 discount_items 的关联';
  END IF;
END $$;

COMMIT;
