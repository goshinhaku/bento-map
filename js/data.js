/* =============================================================
   data.js — 开发/演示用模拟数据（对应数据库 stores / discount_items）
   字段命名与 SQL 表结构保持一致，方便后续替换为真实 API 响应。
   * 时间字段均为 ISO 8601 字符串（UTC），前端按本地时区显示。
   * store_name / product_name 为主语言（日文）原文，name_i18n 为其他语言译文。
   ============================================================= */
(function (global) {
  'use strict';

  /* ------------------------- 分类 ------------------------- */
  var CATEGORIES = [
    { id: 'bento', emoji: '🍱' },
    { id: 'sushi', emoji: '🍣' },
    { id: 'onigiri', emoji: '🍙' },
    { id: 'bread', emoji: '🥐' },
    { id: 'deli', emoji: '🥗' },
    { id: 'other', emoji: '🛒' }
  ];
  var CATEGORY_EMOJI = CATEGORIES.reduce(function (acc, c) { acc[c.id] = c.emoji; return acc; }, {});

  /* ------------------------- 地区预设 ------------------------- */
  var AREAS = [
    { id: 'okayama-ekimae', label: '岡山駅前', zh: '冈山站前', en: 'Okayama Sta.', lat: 34.66600, lng: 133.91860 },
    { id: 'okadai', label: '岡山大学周辺', zh: '冈山大学周边', en: 'Okayama Univ.', lat: 34.68890, lng: 133.91930 },
    { id: 'okayama-nishi', label: '岡山駅西口', zh: '冈山站西口', en: 'Okayama West', lat: 34.66580, lng: 133.91250 },
    { id: 'kurashiki', label: '倉敷駅前', zh: '仓敷站前', en: 'Kurashiki Sta.', lat: 34.60140, lng: 133.76630 },
    { id: 'himeji', label: '姫路駅前', zh: '姬路站前', en: 'Himeji Sta.', lat: 34.82610, lng: 134.69040 }
  ];

  /* ------------------------- 店铺 ------------------------- */
  var STORES = [
    {
      store_id: 'str_001',
      store_name: 'マックスバリュ 岡山駅前店',
      name_i18n: { zh: 'MaxValu 冈山站前店', en: 'MaxValu Okayama Ekimae' },
      chain_name: 'マックスバリュ',
      address: '岡山県岡山市北区駅前町1-8-18',
      latitude: 34.66475,
      longitude: 133.91980,
      opening_hours: '08:00-24:00'
    },
    {
      store_id: 'str_002',
      store_name: 'フレスタ 岡山駅前店',
      name_i18n: { zh: 'Fresta 冈山站前店', en: 'Fresta Okayama Ekimae' },
      chain_name: 'フレスタ',
      address: '岡山県岡山市北区本町6-30',
      latitude: 34.66615,
      longitude: 133.91420,
      opening_hours: '09:00-22:00'
    },
    {
      store_id: 'str_003',
      store_name: 'ローソン 岡山駅前店',
      name_i18n: { zh: 'LAWSON 冈山站前店', en: 'LAWSON Okayama Ekimae' },
      chain_name: 'ローソン',
      address: '岡山県岡山市北区駅前町1-1-1',
      latitude: 34.66530,
      longitude: 133.91750,
      opening_hours: '24時間'
    },
    {
      store_id: 'str_004',
      store_name: 'セブン-イレブン 岡山駅西口店',
      name_i18n: { zh: '7-ELEVEn 冈山站西口店', en: '7-Eleven Okayama West' },
      chain_name: 'セブン-イレブン',
      address: '岡山県岡山市北区奉還町1-7-1',
      latitude: 34.66635,
      longitude: 133.91255,
      opening_hours: '24時間'
    },
    {
      store_id: 'str_005',
      store_name: 'イオンスタイル 岡山',
      name_i18n: { zh: 'AEON Style 冈山', en: 'AEON Style Okayama' },
      chain_name: 'イオン',
      address: '岡山県岡山市北区下石井2-1-1',
      latitude: 34.66225,
      longitude: 133.92870,
      opening_hours: '09:00-22:00'
    },
    {
      store_id: 'str_006',
      store_name: 'ハローズ 岡山今店',
      name_i18n: { zh: 'Harrods 冈山今店', en: 'Harrods Okayama Ima' },
      chain_name: 'ハローズ',
      address: '岡山県岡山市北区今6-22-10',
      latitude: 34.67070,
      longitude: 133.90525,
      opening_hours: '09:00-24:00'
    },
    {
      store_id: 'str_007',
      store_name: 'ラ・ムー 岡山大安寺店',
      name_i18n: { zh: 'La Muu 冈山大安寺店', en: 'La Muu Okayama Daianji' },
      chain_name: 'ラ・ムー',
      address: '岡山県岡山市北区大安寺南町1-2-5',
      latitude: 34.65535,
      longitude: 133.91310,
      opening_hours: '08:00-24:00'
    },
    {
      store_id: 'str_008',
      store_name: 'ファミリーマート 岡山本町店',
      name_i18n: { zh: 'FamilyMart 冈山本町店', en: 'FamilyMart Okayama Honmachi' },
      chain_name: 'ファミリーマート',
      address: '岡山県岡山市北区本町9-5',
      latitude: 34.65960,
      longitude: 133.92170,
      opening_hours: '24時間'
    },
    {
      store_id: 'str_009',
      store_name: '天満屋ハピーズ 岡山平井店',
      name_i18n: { zh: 'Tenmaya Happy’s 冈山平井店', en: 'Tenmaya Happy’s Okayama Hirai' },
      chain_name: '天満屋ハピーズ',
      address: '岡山県岡山市北区平井635-1',
      latitude: 34.64710,
      longitude: 133.92520,
      opening_hours: '09:00-21:00'
    },
    {
      store_id: 'str_010',
      store_name: '業務スーパー 岡山北長瀬店',
      name_i18n: { zh: '业务超市 冈山北长濑店', en: 'Gyomu Super Okayama Kitanagase' },
      chain_name: '業務スーパー',
      address: '岡山県岡山市北区北長瀬表町2-1-1',
      latitude: 34.64890,
      longitude: 133.89330,
      opening_hours: '09:00-21:00'
    }
  ];

  /* ------------------------- 折扣信息种子 -------------------------
     minutesAgo : 信息发现时间（多少分钟前）
     validFor   : 距离失效还有多少分钟
     * 价格单位：日元（整数）
     * discount_rate 由价格计算，此处给出用于演示（与 DB 约束 CHECK 一致）
     -------------------------------------------------------------- */
  var ITEMS = [
    {
      item_id: 'itm_001', store_id: 'str_001', category: 'bento',
      product_name: '唐揚げ弁当', name_i18n: { zh: '唐扬鸡块便当', en: 'Karaage chicken bento' },
      original_price: 498, discount_price: 249, discount_rate: 50,
      source: 'community', status: 'active', minutesAgo: 2, validFor: 58,
      note: '残り6個 / 18:00過ぎに半額シール'
    },
    {
      item_id: 'itm_002', store_id: 'str_005', category: 'sushi',
      product_name: 'にぎり寿司詰め合わせ', name_i18n: { zh: '综合寿司便当', en: 'Assorted nigiri sushi pack' },
      original_price: 798, discount_price: 399, discount_rate: 50,
      source: 'manual', status: 'active', minutesAgo: 5, validFor: 75,
      note: '閉店1時間前から'
    },
    {
      item_id: 'itm_003', store_id: 'str_003', category: 'onigiri',
      product_name: 'ツナマヨおにぎり', name_i18n: { zh: '金枪鱼蛋黄酱饭团', en: 'Tuna mayo onigiri' },
      original_price: 168, discount_price: 118, discount_rate: 30,
      source: 'community', status: 'active', minutesAgo: 11, validFor: 130,
      note: '賞味期限間近'
    },
    {
      item_id: 'itm_004', store_id: 'str_002', category: 'deli',
      product_name: '鶏のから揚げ（パック）', name_i18n: { zh: '炸鸡块（盒装）', en: 'Fried chicken pack' },
      original_price: 398, discount_price: 199, discount_rate: 50,
      source: 'community', status: 'active', minutesAgo: 14, validFor: 46,
      note: '数量限定・早い者勝ち'
    },
    {
      item_id: 'itm_005', store_id: 'str_004', category: 'bread',
      product_name: 'メロンパン', name_i18n: { zh: '蜜瓜包', en: 'Melon bread' },
      original_price: 140, discount_price: 98, discount_rate: 30,
      source: 'community', status: 'active', minutesAgo: 26, validFor: 220,
      note: ''
    },
    {
      item_id: 'itm_006', store_id: 'str_006', category: 'bento',
      product_name: 'のり弁当', name_i18n: { zh: '海苔便当', en: 'Nori bento' },
      original_price: 298, discount_price: 149, discount_rate: 50,
      source: 'community', status: 'active', minutesAgo: 33, validFor: 88,
      note: '20時以降'
    },
    {
      item_id: 'itm_007', store_id: 'str_007', category: 'other',
      product_name: '88円惣菜フェア（コロッケ）', name_i18n: { zh: '88日元熟食特卖（可乐饼）', en: '¥88 deli fair (croquette)' },
      original_price: 158, discount_price: 88, discount_rate: 44,
      source: 'manual', status: 'active', minutesAgo: 41, validFor: 160,
      note: '店頭POPより'
    },
    {
      item_id: 'itm_008', store_id: 'str_008', category: 'bento',
      product_name: 'のり弁当（大）', name_i18n: { zh: '海苔便当（大）', en: 'Nori bento (large)' },
      original_price: 430, discount_price: 215, discount_rate: 50,
      source: 'community', status: 'active', minutesAgo: 48, validFor: 12,
      note: ''
    },
    {
      item_id: 'itm_009', store_id: 'str_009', category: 'sushi',
      product_name: '助六寿司', name_i18n: { zh: '助六寿司', en: 'Sukeroku sushi' },
      original_price: 498, discount_price: 348, discount_rate: 30,
      source: 'manual', status: 'active', minutesAgo: 62, validFor: 210,
      note: '19:30以降'
    },
    {
      item_id: 'itm_010', store_id: 'str_001', category: 'other',
      product_name: 'カット野菜サラダ', name_i18n: { zh: '切好蔬菜沙拉', en: 'Cut vegetable salad' },
      original_price: 198, discount_price: 138, discount_rate: 30,
      source: 'community', status: 'active', minutesAgo: 71, validFor: 300,
      note: ''
    },
    {
      item_id: 'itm_011', store_id: 'str_010', category: 'bento',
      product_name: 'チャーハン弁当', name_i18n: { zh: '炒饭便当', en: 'Fried rice bento' },
      original_price: 328, discount_price: 164, discount_rate: 50,
      source: 'community', status: 'active', minutesAgo: 84, validFor: 95,
      note: ''
    },
    {
      item_id: 'itm_012', store_id: 'str_002', category: 'bread',
      product_name: '食パン（6枚切）', name_i18n: { zh: '吐司面包（6片）', en: 'Sliced white bread (6pcs)' },
      original_price: 178, discount_price: 125, discount_rate: 30,
      source: 'community', status: 'active', minutesAgo: 96, validFor: 420,
      note: ''
    },
    {
      item_id: 'itm_013', store_id: 'str_003', category: 'deli',
      product_name: 'からあげクン（レギュラー）', name_i18n: { zh: '炸鸡君（原味）', en: 'Karaage-kun (regular)' },
      original_price: 240, discount_price: 240, discount_rate: 0,
      source: 'community', status: 'expired', minutesAgo: 140, validFor: -30,
      note: '時間切れ'
    },
    {
      item_id: 'itm_014', store_id: 'str_006', category: 'other',
      product_name: 'ヨーグルト（4個パック）', name_i18n: { zh: '酸奶（4个装）', en: 'Yogurt (4-pack)' },
      original_price: 168, discount_price: 118, discount_rate: 30,
      source: 'manual', status: 'active', minutesAgo: 120, validFor: 500,
      note: ''
    }
  ];

  /* ------------------------- 实时事件模板（模拟 WebSocket 推送） -------------------------
     type: item.created | item.updated | item.expired
     -------------------------------------------------------------- */
  var LIVE_TEMPLATES = [
    { category: 'bento', product_name: '幕の内弁当', name_i18n: { zh: '幕之内便当', en: 'Maku-no-uchi bento' }, original_price: 598, discount_price: 299, discount_rate: 50, source: 'community', validFor: 60 },
    { category: 'sushi', product_name: '海鮮ちらし寿司', name_i18n: { zh: '海鲜散寿司', en: 'Seafood chirashi sushi' }, original_price: 698, discount_price: 419, discount_rate: 40, source: 'community', validFor: 70 },
    { category: 'onigiri', product_name: '鮭おにぎり', name_i18n: { zh: '鲑鱼饭团', en: 'Salmon onigiri' }, original_price: 158, discount_price: 79, discount_rate: 50, source: 'community', validFor: 120 },
    { category: 'deli', product_name: '唐揚げ詰め合わせ', name_i18n: { zh: '炸鸡拼盘', en: 'Fried chicken assortment' }, original_price: 498, discount_price: 249, discount_rate: 50, source: 'manual', validFor: 55 },
    { category: 'bread', product_name: 'あんぱん', name_i18n: { zh: '红豆面包', en: 'Anpan' }, original_price: 130, discount_price: 91, discount_rate: 30, source: 'community', validFor: 240 },
    { category: 'bento', product_name: 'とんかつ弁当', name_i18n: { zh: '炸猪排便当', en: 'Tonkatsu bento' }, original_price: 648, discount_price: 324, discount_rate: 50, source: 'community', validFor: 50 },
    { category: 'other', product_name: '半額麺類各種', name_i18n: { zh: '各类半价面食', en: 'Half-price noodles' }, original_price: 358, discount_price: 179, discount_rate: 50, source: 'community', validFor: 90 }
  ];

  global.SeedData = {
    CATEGORIES: CATEGORIES,
    CATEGORY_EMOJI: CATEGORY_EMOJI,
    AREAS: AREAS,
    STORES: STORES,
    ITEMS: ITEMS,
    LIVE_TEMPLATES: LIVE_TEMPLATES,

    /* 把 minutesAgo / validFor 换算成绝对时间 */
    build: function (nowMs) {
      var now = nowMs || Date.now();
      var stores = STORES.map(function (s) { return Object.assign({}, s); });
      var items = ITEMS.map(function (it) {
        var reported = new Date(now - it.minutesAgo * 60000).toISOString();
        var expires = new Date(now + it.validFor * 60000).toISOString();
        var copy = Object.assign({}, it);
        delete copy.minutesAgo;
        delete copy.validFor;
        copy.reported_at = reported;
        copy.expires_at = expires;
        copy.updated_at = reported;
        copy.image_url = it.image_url || null;
        return copy;
      });
      return { stores: stores, items: items };
    }
  };
})(window);
