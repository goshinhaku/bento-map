/* =============================================================
   store.js — 应用状态、地理计算、本地存储、格式化、实时数据引擎
   * 状态对象字段与接口字段保持一致（snake_case）
   * 实时层：优先 WebSocket/SSE，本演示用模拟推送 + 断线定时轮询兜底
   ============================================================= */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'bentomap.state.v1';
  var EARTH_R = 6371000;

  /* ---------------------------------------------------------
     1. 工具：距离 / 时间 / 价格 格式化
     --------------------------------------------------------- */

  function toRad(d) { return (d * Math.PI) / 180; }

  /** Haversine 距离（米）——与 PostGIS ST_Distance(geography) 结果一致 */
  function distanceMeters(lat1, lng1, lat2, lng2) {
    var dLat = toRad(lat2 - lat1);
    var dLng = toRad(lng2 - lng1);
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * EARTH_R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function minutesBetween(fromIso, toMs) {
    return Math.abs((toMs || Date.now()) - new Date(fromIso).getTime()) / 60000;
  }

  /** 相对时间文案：刚刚 / 2 分钟前 / 3 小时前 */
  function fmtRelative(iso, opt) {
    var t = global.I18N.t;
    var diffMin = (Date.now() - new Date(iso).getTime()) / 60000;
    if (diffMin < 0) {
      var ahead = Math.round(-diffMin);
      return ahead <= 1 ? t('time.now') : t('time.inMinutes', { n: ahead });
    }
    if (diffMin < 1) return t('time.now');
    if (diffMin < 60) return t('time.minutes', { n: Math.round(diffMin) });
    if (diffMin < 1440) return t('time.hours', { n: Math.round(diffMin / 60) });
    return t('time.days', { n: Math.round(diffMin / 1440) });
  }

  /** 时钟：18:05（本地时区） */
  function fmtClock(iso) {
    var d = new Date(iso);
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    return hh + ':' + mm;
  }

  function fmtDistance(m) {
    var t = global.I18N.t;
    if (m < 1000) {
      var n = Math.max(10, Math.round(m / 10) * 10);
      return t('unit.m', { n: n });
    }
    return t('unit.km', { n: (m / 1000).toFixed(1) });
  }

  function fmtPrice(n) {
    return '¥' + Number(n).toLocaleString('ja-JP');
  }

  function fmtRadius(m) {
    return m < 1000 ? m + ' m' : (m / 1000) + ' km';
  }

  /* ---------------------------------------------------------
     2. 状态
     --------------------------------------------------------- */

  var seed = global.SeedData.build();

  var state = {
    /* 用户与位置 */
    lang: 'zh',
    area: global.SeedData.AREAS[0],
    location: {
      lat: global.SeedData.AREAS[0].lat,
      lng: global.SeedData.AREAS[0].lng,
      source: 'preset' // preset | geo
    },

    /* 首页筛选 */
    radius: 3000,
    query: '',
    category: 'all',
    sort: 'distance',
    onlyHalf: false,
    homeMode: 'map',
    view: 'home',
    selectedItemId: null,

    /* 数据 */
    stores: seed.stores,
    items: seed.items,

    /* 通知 */
    settings: {
      enabled: true,
      radius: 1000,
      min_discount: 50,
      category: 'all',
      store_id: 'all',
      /* 默认全天可通知；改成 17-22 等时段后，只在该时段提醒 */
      hour_from: 0,
      hour_to: 23
    },
    notifications: [],

    /* 上报 */
    reports: [],

    /* 实时状态：offline | online | retry */
    live: 'offline',
    last_update_at: Date.now()
  };

  /* ---------------------------------------------------------
     3. 本地持久化（仅保存非敏感的用户偏好）
     --------------------------------------------------------- */

  function persist() {
    try {
      var payload = {
        lang: state.lang,
        area_id: state.area.id,
        radius: state.radius,
        settings: state.settings,
        notifications: state.notifications.slice(0, 40),
        reports: state.reports.slice(0, 40),
        user_items: state.items.filter(function (i) { return i.origin === 'user'; }),
        user_stores: state.stores.filter(function (s) { return s.origin === 'user'; })
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) { /* 隐私模式等场景静默失败 */ }
  }

  function hydrate() {
    var raw;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { return; }
    if (!raw) return;
    var saved;
    try { saved = JSON.parse(raw); } catch (e) { return; }

    if (saved.lang) state.lang = saved.lang;
    if (saved.radius) state.radius = saved.radius;
    if (saved.settings) state.settings = Object.assign(state.settings, saved.settings);
    if (Array.isArray(saved.notifications)) state.notifications = saved.notifications;
    if (Array.isArray(saved.reports)) state.reports = saved.reports;

    var area = global.SeedData.AREAS.filter(function (a) { return a.id === saved.area_id; })[0];
    if (area) {
      state.area = area;
      state.location.lat = area.lat;
      state.location.lng = area.lng;
    }
    if (Array.isArray(saved.user_items) && saved.user_items.length) {
      state.items = state.items.concat(saved.user_items);
    }
    if (Array.isArray(saved.user_stores) && saved.user_stores.length) {
      state.stores = state.stores.concat(saved.user_stores);
    }
  }

  function resetLocal() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* noop */ }
  }

  /* ---------------------------------------------------------
     4. 派生数据
     --------------------------------------------------------- */

  function storeById(id) {
    return state.stores.filter(function (s) { return s.store_id === id; })[0] || null;
  }

  function itemById(id) {
    return state.items.filter(function (i) { return i.item_id === id; })[0] || null;
  }

  /** 计算动态状态：过期 / 即将失效 / 售罄 */
  function liveStatus(item, now) {
    now = now || Date.now();
    if (item.status === 'sold_out') return 'sold_out';
    if (item.status === 'expired') return 'expired';
    var expires = new Date(item.expires_at).getTime();
    if (expires <= now) return 'expired';
    if (expires - now < 15 * 60000) return 'expiring';
    return 'active';
  }

  /** 给条目附加 store / distance / dynamic status 等展示字段 */
  function decorate(item) {
    var store = storeById(item.store_id);
    var dist = store
      ? distanceMeters(state.location.lat, state.location.lng, store.latitude, store.longitude)
      : Infinity;
    return Object.assign({}, item, {
      _store: store,
      _distance: dist,
      _status: liveStatus(item)
    });
  }

  function isExpired(item) {
    return liveStatus(item) === 'expired';
  }

  /** 地图标记颜色：红=半价及以上，橙=其他折扣，灰=无有效折扣 */
  function markerLevel(items) {
    var active = items.filter(function (i) { return i._status !== 'expired'; });
    if (!active.length) return 'gray';
    var best = Math.max.apply(null, active.map(function (i) { return i.discount_rate; }));
    return best >= 50 ? 'red' : 'orange';
  }

  /** 当前筛选条件下的条目（首页与折扣页共用） */
  function visibleItems(options) {
    var opt = options || {};
    var radius = opt.radius !== undefined ? opt.radius : state.radius;
    var q = (opt.query !== undefined ? opt.query : state.query).trim().toLowerCase();
    var cat = opt.category !== undefined ? opt.category : state.category;
    var onlyHalf = opt.onlyHalf !== undefined ? opt.onlyHalf : state.onlyHalf;
    var includeExpired = !!opt.includeExpired;

    var out = state.items.map(decorate).filter(function (item) {
      if (!item._store) return false;
      if (item._distance > radius) return false;
      if (!includeExpired && item._status === 'expired') return false;
      if (cat !== 'all' && item.category !== cat) return false;
      if (onlyHalf && item.discount_rate < 50) return false;
      if (q) {
        var hay = [
          item.product_name,
          (item.name_i18n && item.name_i18n.zh) || '',
          (item.name_i18n && item.name_i18n.en) || '',
          item._store.store_name,
          item._store.chain_name,
          item._store.address
        ].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var sort = opt.sort || state.sort;
    out.sort(function (a, b) {
      switch (sort) {
        case 'discount': return b.discount_rate - a.discount_rate || a._distance - b._distance;
        case 'recent': return new Date(b.reported_at) - new Date(a.reported_at);
        case 'price': return a.discount_price - b.discount_price || a._distance - b._distance;
        default: return a._distance - b._distance;
      }
    });
    return out;
  }

  /** 店铺聚合（地图标记用） */
  function storeGroups() {
    var byStore = {};
    state.items.forEach(function (raw) {
      var item = decorate(raw);
      if (item._status === 'expired') return;
      if (item._distance > state.radius * 2.2) return; // 视野外的不必渲染
      (byStore[item.store_id] = byStore[item.store_id] || []).push(item);
    });
    return state.stores.map(function (s) {
      var items = byStore[s.store_id] || [];
      var dist = distanceMeters(state.location.lat, state.location.lng, s.latitude, s.longitude);
      return {
        store: s,
        items: items,
        count: items.length,
        best_rate: items.length ? Math.max.apply(null, items.map(function (i) { return i.discount_rate; })) : 0,
        level: markerLevel(items),
        distance: dist,
        inRadius: dist <= state.radius
      };
    }).filter(function (g) {
      // 半径内，或半径外但仍在视口中（保证拖图时不闪烁）
      return g.inRadius && (g.count > 0 || g.distance <= state.radius);
    });
  }

  /* ---------------------------------------------------------
     5. 事件总线
     --------------------------------------------------------- */

  var listeners = {};

  function on(evt, fn) {
    (listeners[evt] = listeners[evt] || []).push(fn);
    return function () { off(evt, fn); };
  }

  function off(evt, fn) {
    listeners[evt] = (listeners[evt] || []).filter(function (f) { return f !== fn; });
  }

  function emit(evt, payload) {
    (listeners[evt] || []).forEach(function (fn) {
      try { fn(payload); } catch (e) { console.error('[store] listener error', e); }
    });
  }

  /* ---------------------------------------------------------
     6. 修改状态的动作
     --------------------------------------------------------- */

  function setLocation(lat, lng, source, areaObj) {
    state.location = { lat: lat, lng: lng, source: source || 'preset' };
    if (areaObj) state.area = areaObj;
    state.last_update_at = Date.now();
    persist();
    emit('location', state.location);
    emit('data', { reason: 'location' });
  }

  function setArea(area) {
    setLocation(area.lat, area.lng, 'preset', area);
  }

  function setRadius(m, fromNotify) {
    if (fromNotify) {
      state.settings.radius = m;
      persist();
      emit('settings', state.settings);
      return;
    }
    state.radius = m;
    persist();
    emit('radius', m);
    emit('data', { reason: 'radius' });
  }

  function setFilter(patch) {
    Object.assign(state, patch);
    emit('filter', patch);
    emit('data', { reason: 'filter' });
  }

  function setView(view) {
    state.view = view;
    emit('view', view);
  }

  function setLang(code) {
    state.lang = code;
    global.I18N.setLang(code);
    persist();
    emit('lang', code);
  }

  function updateSettings(patch) {
    Object.assign(state.settings, patch);
    persist();
    emit('settings', state.settings);
  }

  /** 用户上报：写入折扣信息 + 上报记录（第一阶段仅本地，标注来源） */
  function submitReport(payload) {
    var now = Date.now();
    var store = payload.store_id ? storeById(payload.store_id) : null;

    /* 若店铺不存在，则按用户输入新增一条店铺记录（标记来源 community） */
    if (!store && payload.new_store_name) {
      store = {
        store_id: 'str_u' + Math.random().toString(36).slice(2, 8),
        store_name: payload.new_store_name,
        name_i18n: {},
        chain_name: payload.new_store_name,
        address: payload.address || state.area.label,
        /* 用户手填的店铺没有真实坐标，先落在当前位置附近，等待人工核实修正 */
        latitude: state.location.lat + (Math.random() - 0.5) * 0.004,
        longitude: state.location.lng + (Math.random() - 0.5) * 0.004,
        opening_hours: '',
        origin: 'user'
      };
      state.stores = state.stores.concat(store);
    }

    var rate = payload.original_price > payload.discount_price
      ? Math.round((1 - payload.discount_price / payload.original_price) * 100)
      : (payload.discount_rate || 0);

    var item = {
      item_id: 'itm_u' + Math.random().toString(36).slice(2, 8),
      store_id: store ? store.store_id : null,
      product_name: payload.product_name,
      name_i18n: {},
      category: payload.category || 'other',
      original_price: payload.original_price,
      discount_price: payload.discount_price,
      discount_rate: rate,
      image_url: payload.image_url || null,
      source: 'community',
      status: 'active',
      reported_at: new Date(now).toISOString(),
      expires_at: new Date(now + (payload.valid_for_minutes || 120) * 60000).toISOString(),
      updated_at: new Date(now).toISOString(),
      note: payload.note || '',
      origin: 'user'
    };

    var report = {
      report_id: 'rpt_' + Math.random().toString(36).slice(2, 8),
      user_id: 'local-guest',
      store_id: item.store_id,
      item_id: item.item_id,
      report_type: 'new_deal',
      image_url: item.image_url,
      status: 'pending',
      created_at: new Date(now).toISOString(),
      product_name: item.product_name,
      price: item.discount_price
    };

    state.items = [item].concat(state.items);
    state.reports = [report].concat(state.reports);
    state.last_update_at = now;
    persist();
    emit('data', { reason: 'report' });
    return item;
  }

  /** 纠错 / 举报记录（第一阶段仅本地留痕） */
  function submitIssue(itemId, type) {
    var report = {
      report_id: 'rpt_' + Math.random().toString(36).slice(2, 8),
      user_id: 'local-guest',
      store_id: (itemById(itemId) || {}).store_id || null,
      item_id: itemId,
      report_type: type,
      image_url: null,
      status: 'pending',
      created_at: new Date().toISOString()
    };
    state.reports = [report].concat(state.reports);
    persist();
    emit('reports', state.reports);
    return report;
  }

  /* ---------------------------------------------------------
     7. 通知
     --------------------------------------------------------- */

  function inQuietWindow(now) {
    var h = new Date(now).getHours();
    var from = Number(state.settings.hour_from);
    var to = Number(state.settings.hour_to);
    if (from === to) return true;
    if (from < to) return h >= from && h < to;
    return h >= from || h < to; // 跨夜
  }

  function matchesSettings(item) {
    var s = state.settings;
    if (!s.enabled) return false;
    var d = decorate(item);
    if (d._status === 'expired') return false;
    if (d._distance > s.radius) return false;
    if (d.discount_rate < s.min_discount) return false;
    if (s.category !== 'all' && d.category !== s.category) return false;
    if (s.store_id !== 'all' && d.store_id !== s.store_id) return false;
    if (!inQuietWindow(Date.now())) return false;
    return true;
  }

  function buildNotice(item) {
    var d = decorate(item);
    var t = global.I18N.t;
    return {
      notification_id: 'ntf_' + Math.random().toString(36).slice(2, 8),
      user_id: 'local-guest',
      item_id: item.item_id,
      store_id: item.store_id,
      message: t('alerts.msg', {
        store: storeName(d._store),
        dist: fmtDistance(d._distance),
        discount: d.discount_rate + '%',
        product: productName(item),
        price: d.discount_price
      }),
      product_name: productName(item),
      discount_rate: d.discount_rate,
      price: d.discount_price,
      distance: d._distance,
      is_read: false,
      created_at: new Date().toISOString()
    };
  }

  function pushNotice(item) {
    var notice = buildNotice(item);
    state.notifications = [notice].concat(state.notifications).slice(0, 40);
    persist();
    emit('notification', notice);
    return notice;
  }

  function markAllRead() {
    state.notifications = state.notifications.map(function (n) {
      return Object.assign({}, n, { is_read: true });
    });
    persist();
    emit('notifications', state.notifications);
  }

  function markNoticeRead(notificationId) {
    state.notifications = state.notifications.map(function (n) {
      return n.notification_id === notificationId ? Object.assign({}, n, { is_read: true }) : n;
    });
    persist();
    emit('notifications', state.notifications);
  }

  function unreadCount() {
    return state.notifications.filter(function (n) { return !n.is_read; }).length;
  }

  /* ---------------------------------------------------------
     8. 多语言内容取值
     --------------------------------------------------------- */

  function storeName(store) {
    if (!store) return '';
    var l = state.lang;
    if (l !== 'ja' && store.name_i18n && store.name_i18n[l]) return store.name_i18n[l];
    return store.store_name;
  }

  function productName(item) {
    var l = state.lang;
    if (l !== 'ja' && item.name_i18n && item.name_i18n[l]) return item.name_i18n[l];
    return item.product_name;
  }

  /* ---------------------------------------------------------
     9. 实时数据引擎（模拟 WS/SSE + 轮询兜底）
     --------------------------------------------------------- */

  var liveTimer = null;
  var pollTimer = null;
  var stopFns = [];

  function setLive(next) {
    if (state.live === next) return;
    state.live = next;
    emit('live', next);
  }

  function randomStore() {
    var pool = state.stores.filter(function (s) { return s.origin !== 'user'; });
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /** 新增一条折扣（模拟 item.created 事件） */
  function injectNewItem(payload) {
    var tpl = payload || global.SeedData.LIVE_TEMPLATES[
      Math.floor(Math.random() * global.SeedData.LIVE_TEMPLATES.length)
    ];
    var store = (tpl.store_id && storeById(tpl.store_id)) || randomStore();
    var now = Date.now();
    var item = {
      item_id: 'itm_l' + Math.random().toString(36).slice(2, 7),
      store_id: store.store_id,
      product_name: tpl.product_name,
      name_i18n: Object.assign({}, tpl.name_i18n),
      category: tpl.category,
      original_price: tpl.original_price,
      discount_price: tpl.discount_price,
      discount_rate: tpl.discount_rate,
      image_url: null,
      source: tpl.source,
      status: 'active',
      reported_at: new Date(now).toISOString(),
      expires_at: new Date(now + tpl.validFor * 60000).toISOString(),
      updated_at: new Date(now).toISOString(),
      note: '',
      _isNew: true
    };
    state.items = [item].concat(state.items).slice(0, 120);
    state.last_update_at = now;
    emit('data', { reason: 'item.created', item: item });

    if (matchesSettings(item)) {
      var notice = pushNotice(item);
      emit('notify', notice);
    }
    return item;
  }

  /** 降价（模拟 item.updated 事件） */
  function injectPriceDrop() {
    var candidates = state.items.filter(function (i) {
      var s = liveStatus(i);
      return s === 'active' || s === 'expiring';
    });
    if (!candidates.length) return null;
    var item = candidates[Math.floor(Math.random() * candidates.length)];
    var nextRate = item.discount_rate >= 50
      ? Math.min(70, item.discount_rate + 10)
      : item.discount_rate + 10;
    if (nextRate === item.discount_rate) nextRate = item.discount_rate + 5;
    var newPrice = Math.max(50, Math.round(item.original_price * (1 - nextRate / 100) / 10) * 10);

    var updated = Object.assign({}, item, {
      discount_rate: nextRate,
      discount_price: newPrice,
      status: 'active',
      updated_at: new Date().toISOString()
    });
    var idx = state.items.indexOf(item);
    state.items[idx] = updated;
    state.last_update_at = Date.now();
    emit('data', { reason: 'item.updated', item: updated });

    if (matchesSettings(updated) && nextRate >= 50) {
      var notice = pushNotice(updated);
      emit('notify', notice);
    }
    return updated;
  }

  /** 过期（模拟 item.expired 事件） */
  function injectExpire() {
    var candidates = state.items.filter(function (i) { return liveStatus(i) !== 'expired'; });
    if (!candidates.length) return null;
    var item = candidates[Math.floor(Math.random() * candidates.length)];
    var updated = Object.assign({}, item, { status: 'expired', updated_at: new Date().toISOString() });
    var idx = state.items.indexOf(item);
    state.items[idx] = updated;
    state.last_update_at = Date.now();
    emit('data', { reason: 'item.expired', item: updated });
    return updated;
  }

  /** 周期性扫描：把到点失效的条目统一标记为 expired */
  function sweepExpired() {
    var changed = false;
    state.items = state.items.map(function (item) {
      if (item.status === 'active' && new Date(item.expires_at).getTime() <= Date.now()) {
        changed = true;
        return Object.assign({}, item, { status: 'expired' });
      }
      return item;
    });
    if (changed) {
      state.last_update_at = Date.now();
      emit('data', { reason: 'sweep' });
    }
  }

  function startRealtime(options) {
    var opt = options || {};
    stopRealtime();
    setLive('online');

    var cycle = function () {
      if (state.live !== 'online') return;
      sweepExpired();
      if (opt.silent) return;
      var dice = Math.random();
      if (dice < 0.62) injectNewItem();
      else if (dice < 0.88) injectPriceDrop();
      else injectExpire();
      emit('tick', state.last_update_at);
    };

    var scheduleNext = function () {
      liveTimer = setTimeout(function () {
        cycle();
        scheduleNext();
      }, 12000 + Math.random() * 9000);
    };

    scheduleNext();

    /* 演示“网络断开 → 轮询兜底 → 重连”的完整链路 */
    var dropOnce = function (delay) {
      liveTimer = setTimeout(function () {
        if (opt.noDrop) return;
        setLive('retry');
        emit('offline');
        clearTimeout(liveTimer);
        pollTimer = setInterval(function () { sweepExpired(); emit('poll'); }, 5000);
        liveTimer = setTimeout(function () {
          clearInterval(pollTimer);
          pollTimer = null;
          setLive('online');
          emit('online');
          scheduleNext();
        }, 9000);
      }, delay);
    };
    if (!opt.noDrop) dropOnce(26000 + Math.random() * 20000);

    stopFns.push(function () {
      clearTimeout(liveTimer);
      clearInterval(pollTimer);
    });
  }

  function stopRealtime() {
    stopFns.forEach(function (fn) { fn(); });
    stopFns = [];
    liveTimer = null;
    pollTimer = null;
    setLive('offline');
  }

  /* ---------------------------------------------------------
     10. 导出
     --------------------------------------------------------- */

  global.AppStore = {
    state: state,
    CATEGORIES: global.SeedData.CATEGORIES,
    CATEGORY_EMOJI: global.SeedData.CATEGORY_EMOJI,
    AREAS: global.SeedData.AREAS,

    /* 工具 */
    distanceMeters: distanceMeters,
    fmtRelative: fmtRelative,
    fmtClock: fmtClock,
    fmtDistance: fmtDistance,
    fmtPrice: fmtPrice,
    fmtRadius: fmtRadius,

    /* 查询 */
    storeById: storeById,
    itemById: itemById,
    decorate: decorate,
    liveStatus: liveStatus,
    isExpired: isExpired,
    markerLevel: markerLevel,
    visibleItems: visibleItems,
    storeGroups: storeGroups,
    storeName: storeName,
    productName: productName,

    /* 动作 */
    setLocation: setLocation,
    setArea: setArea,
    setRadius: setRadius,
    setFilter: setFilter,
    setView: setView,
    setLang: setLang,
    updateSettings: updateSettings,
    submitReport: submitReport,
    submitIssue: submitIssue,
    markAllRead: markAllRead,
    markNoticeRead: markNoticeRead,
    unreadCount: unreadCount,

    /* 实时 */
    startRealtime: startRealtime,
    stopRealtime: stopRealtime,
    injectNewItem: injectNewItem,
    injectPriceDrop: injectPriceDrop,
    injectExpire: injectExpire,
    sweepExpired: sweepExpired,
    matchesSettings: matchesSettings,

    /* 生命周期 */
    hydrate: hydrate,
    persist: persist,
    resetLocal: resetLocal,
    on: on,
    off: off,
    emit: emit
  };
})(window);
