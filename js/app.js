/* =============================================================
   app.js — 启动、事件绑定与全局调度
   ============================================================= */
(function (global) {
  'use strict';

  var store = global.AppStore;
  var UI = global.UI;
  var I18N = global.I18N;

  var els = {};
  var rafPending = false;

  function t(key, vars) { return I18N.t(key, vars); }

  /* ---------------------------------------------------------
     渲染调度（合并同一帧内的多次更新）
     --------------------------------------------------------- */
  function scheduleRender(fn) {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(function () {
      rafPending = false;
      (fn || UI.renderAll)();
    });
  }

  /* ---------------------------------------------------------
     定位
     --------------------------------------------------------- */
  function useGeolocation() {
    if (!navigator.geolocation) {
      UI.toast(t('area.geoFail'), 'warn');
      return;
    }
    UI.toast(t('area.locating')); // 中性提示：正在定位
    navigator.geolocation.getCurrentPosition(function (pos) {
      store.setLocation(pos.coords.latitude, pos.coords.longitude, 'geo');
      /* 用户实际位置可能不在预设地区，构造一个「当前位置」区域标签 */
      store.state.area = {
        id: 'geo',
        label: '現在地',
        zh: '当前位置',
        en: 'My location',
        lat: pos.coords.latitude,
        lng: pos.coords.longitude
      };
      UI.renderArea();
      if (global.BentoMap.isMounted()) {
        global.BentoMap.recenter(true);
        global.BentoMap.render();
      }
      UI.renderHome();
      UI.toast(t('area.geoOk'), 'ok');
    }, function () {
      UI.toast(t('area.geoFail'), 'warn');
      UI.openAreaSheet(useGeolocation);
    }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  }

  /* ---------------------------------------------------------
     视图切换
     --------------------------------------------------------- */
  function switchView(view) {
    store.setView(view);
    document.querySelectorAll('.view').forEach(function (el) {
      el.classList.toggle('is-active', el.id === 'view-' + view);
    });
    document.querySelectorAll('.tab').forEach(function (el) {
      el.classList.toggle('is-active', el.getAttribute('data-tab') === view);
    });
    els.views.scrollTop = 0;
    els.fab.classList.toggle('is-hidden', view === 'alerts' || view === 'me');

    /* 深链：地址栏同步 #home / #deals / #alerts / #me */
    try { history.replaceState(null, '', '#' + view); } catch (e) { /* noop */ }

    if (view === 'home' && global.BentoMap.isMounted()) {
      global.BentoMap.render();
    }
  }

  /* ---------------------------------------------------------
     事件绑定
     --------------------------------------------------------- */
  function bindTabs() {
    document.getElementById('tabbar').addEventListener('click', function (e) {
      var tab = e.target.closest('.tab');
      if (!tab) return;
      switchView(tab.getAttribute('data-tab'));
    });
  }

  function bindHome() {
    document.getElementById('radius-chips').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-radius]');
      if (!btn) return;
      store.setRadius(Number(btn.getAttribute('data-radius')));
      UI.renderRadiusChips();
      var statRadius = document.getElementById('stat-radius');
      if (statRadius) statRadius.textContent = store.fmtRadius(store.state.radius);
    });

    document.getElementById('home-segment').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-mode]');
      if (!btn) return;
      store.state.homeMode = btn.getAttribute('data-mode');
      UI.renderSegment();
      UI.renderHome();
    });

    var input = document.getElementById('input-search');
    var clear = document.getElementById('btn-clear-search');
    input.addEventListener('input', function () {
      clear.hidden = !input.value;
      store.setFilter({ query: input.value });
      UI.renderHome();
    });
    clear.addEventListener('click', function () {
      input.value = '';
      clear.hidden = true;
      store.setFilter({ query: '' });
      UI.renderHome();
    });

    document.getElementById('home-cards').addEventListener('click', function (e) {
      var card = e.target.closest('[data-item-id]');
      if (card) UI.openItemSheet(card.getAttribute('data-item-id'));
    });
  }

  function bindDeals() {
    document.getElementById('category-chips').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-category]');
      if (!btn) return;
      store.setFilter({ category: btn.getAttribute('data-category') });
      UI.renderCategoryChips();
      UI.renderHome();
      UI.renderDeals();
    });

    var sort = document.getElementById('sort-select');
    sort.addEventListener('change', function () {
      store.setFilter({ sort: sort.value });
      UI.renderDeals();
    });

    var toggle = document.getElementById('toggle-fifty');
    toggle.addEventListener('click', function () {
      var next = toggle.getAttribute('aria-pressed') !== 'true';
      toggle.setAttribute('aria-pressed', String(next));
      store.setFilter({ onlyHalf: next });
      UI.renderDeals();
      UI.renderHome();
    });

    document.getElementById('deals-cards').addEventListener('click', function (e) {
      var card = e.target.closest('[data-item-id]');
      if (card) UI.openItemSheet(card.getAttribute('data-item-id'));
    });
  }

  function bindAlerts() {
    var enabled = document.getElementById('notify-enabled');
    enabled.addEventListener('change', function () {
      store.updateSettings({ enabled: enabled.checked });
      UI.toast(t('toast.saved'));
    });

    var radius = document.getElementById('notify-radius');
    radius.addEventListener('input', function () {
      UI.renderNotifySettings();
      store.updateSettings({ radius: Number(radius.value) });
    });

    var disc = document.getElementById('notify-discount');
    disc.addEventListener('input', function () {
      UI.renderNotifySettings();
      store.updateSettings({ min_discount: Number(disc.value) });
    });

    document.getElementById('notify-categories').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-notify-category]');
      if (!btn) return;
      store.updateSettings({ category: btn.getAttribute('data-notify-category') });
      UI.renderNotifySettings();
    });

    document.getElementById('notify-stores').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-notify-store]');
      if (!btn) return;
      store.updateSettings({ store_id: btn.getAttribute('data-notify-store') });
      UI.renderNotifySettings();
    });

    ['notify-hour-from', 'notify-hour-to'].forEach(function (id) {
      document.getElementById(id).addEventListener('change', function () {
        var from = Math.max(0, Math.min(23, Number(document.getElementById('notify-hour-from').value) || 0));
        var to = Math.max(0, Math.min(23, Number(document.getElementById('notify-hour-to').value) || 0));
        store.updateSettings({ hour_from: from, hour_to: to });
        UI.renderNotifySettings();
      });
    });

    document.getElementById('btn-mark-read').addEventListener('click', function () {
      store.markAllRead();
      UI.renderNotices();
      UI.toast(t('toast.markedRead'), 'ok');
    });

    document.getElementById('notice-list').addEventListener('click', function (e) {
      var li = e.target.closest('[data-notice-id]');
      if (!li) return;
      store.markNoticeRead(li.getAttribute('data-notice-id'));
      UI.renderNotices();
      var itemId = li.getAttribute('data-item-id');
      if (itemId && store.itemById(itemId)) UI.openItemSheet(itemId);
    });
  }

  function bindMe() {
    document.getElementById('lang-list').addEventListener('click', function (e) {
      var row = e.target.closest('[data-lang]');
      if (!row) return;
      changeLang(row.getAttribute('data-lang'));
    });

    document.getElementById('btn-signin').addEventListener('click', function () {
      UI.toast(t('me.signinToast'));
    });

    document.getElementById('btn-reset').addEventListener('click', function () {
      if (!window.confirm(t('me.resetConfirm'))) return;
      store.resetLocal();
      UI.toast(t('me.resetDone'), 'ok');
      setTimeout(function () { window.location.reload(); }, 700);
    });
  }

  function changeLang(code) {
    store.setLang(code);
    I18N.apply(document);
    UI.renderAll();
    var meta = I18N.langs.filter(function (l) { return l.code === code; })[0];
    UI.toast(t('lang.switched', { lang: meta ? meta.label : code }), 'ok');
  }

  function bindGlobal() {
    document.getElementById('fab-report').addEventListener('click', function () {
      UI.openReportSheet();
    });
    document.getElementById('btn-lang').addEventListener('click', function () {
      UI.openLangSheet();
    });
    document.getElementById('btn-area').addEventListener('click', function () {
      UI.openAreaSheet(useGeolocation);
    });
    document.getElementById('btn-location').addEventListener('click', useGeolocation);

    /* 地图标记 → 店铺详情 */
    if (global.BentoMap && global.BentoMap.setTapHandler) {
      global.BentoMap.setTapHandler(function (storeId) {
        UI.openStoreSheet(storeId);
      });
    }

    /* 详情页里的“纠错”按钮 */
    document.addEventListener('click', function (e) {
      var issueBtn = e.target.closest('[data-issue]');
      if (issueBtn) UI.openIssueSheet(issueBtn.getAttribute('data-issue'));
    });

    /* 键盘：1-4 切换标签（桌面调试用） */
    document.addEventListener('keydown', function (e) {
      if (e.target.matches('input, select, textarea')) return;
      var map = { '1': 'home', '2': 'deals', '3': 'alerts', '4': 'me' };
      if (map[e.key]) switchView(map[e.key]);
    });
  }

  /* ---------------------------------------------------------
     订阅状态变化
     --------------------------------------------------------- */
  function subscribe() {
    store.on('data', function () {
      scheduleRender(function () {
        UI.renderHome();
        UI.renderDeals();
        if (global.BentoMap.isMounted()) global.BentoMap.render();
      });
    });

    store.on('notify', function (notice) {
      UI.renderNotices();
      UI.toast(t('toast.newDeal') + ' · ' + notice.product_name, 'ok', 3200);
      if (navigator.vibrate) { try { navigator.vibrate(60); } catch (e) { /* noop */ } }
    });

    store.on('live', function (state) {
      UI.renderLive();
      if (state === 'retry') UI.toast(t('toast.offline'), 'warn');
      if (state === 'online' && store.state.notifications.length >= 0) {
        /* 首次启动时不提示 */
        if (document.body.getAttribute('data-live-once') === '1') UI.toast(t('toast.online'), 'ok');
        document.body.setAttribute('data-live-once', '1');
      }
    });

    store.on('settings', function () { UI.renderNotices(); });
    store.on('lang', function () { scheduleRender(); });
    store.on('location', function () { scheduleRender(); });
  }

  /* ---------------------------------------------------------
     启动
     --------------------------------------------------------- */
  function boot() {
    els.views = document.getElementById('views');
    els.fab = document.getElementById('fab-report');

    store.hydrate();
    I18N.setLang(store.state.lang);
    I18N.apply(document);

    UI.initSheet();
    UI.renderAll();

    /* 支持 #deals / #alerts / #me 深链，便于分享与调试 */
    var hashView = (location.hash || '').replace('#', '');
    switchView(['home', 'deals', 'alerts', 'me'].indexOf(hashView) >= 0 ? hashView : 'home');
    window.addEventListener('hashchange', function () {
      var v = (location.hash || '').replace('#', '');
      if (['home', 'deals', 'alerts', 'me'].indexOf(v) >= 0) switchView(v);
    });

    if (global.BentoMap) global.BentoMap.mount();

    bindTabs();
    bindHome();
    bindDeals();
    bindAlerts();
    bindMe();
    bindGlobal();
    subscribe();

    /* 演示用实时推送：首次进入 4 秒后先来一条，之后随机 12–21 秒 */
    setTimeout(function () {
      store.startRealtime();
      if (!store.state.notifications.length) {
        /* 第一条演示推送落在最近的店铺，保证能命中默认通知条件（1km / 50%） */
        var nearest = store.state.stores.slice().sort(function (a, b) {
          return store.distanceMeters(store.state.location.lat, store.state.location.lng, a.latitude, a.longitude) -
                 store.distanceMeters(store.state.location.lat, store.state.location.lng, b.latitude, b.longitude);
        })[0];
        var first = store.injectNewItem({
          store_id: nearest ? nearest.store_id : undefined,
          category: 'bento',
          product_name: '半額弁当（当日限り）',
          name_i18n: { zh: '半价便当（当日限定）', en: 'Half-price bento (today only)' },
          original_price: 498,
          discount_price: 249,
          discount_rate: 50,
          source: 'community',
          validFor: 70
        });
        if (first) UI.renderHome();
      }
    }, 4000);

    /* 相对时间 / 过期状态：每 30 秒刷新一次 */
    setInterval(function () {
      var before = store.state.items.filter(function (i) { return store.liveStatus(i) === 'expired'; }).length;
      store.sweepExpired();
      var after = store.state.items.filter(function (i) { return store.liveStatus(i) === 'expired'; }).length;
      UI.renderHome();
      UI.renderDeals();
      if (after !== before) UI.renderNotices();
    }, 30000);

    /* 页面重新可见时同步一次 */
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        store.sweepExpired();
        UI.renderHome();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  global.BentoApp = { switchView: switchView, changeLang: changeLang, useGeolocation: useGeolocation };
})(window);
