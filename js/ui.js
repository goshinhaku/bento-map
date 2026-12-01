/* =============================================================
   ui.js — 视图渲染与弹层（卡片、筛选、通知、详情、上报表单）
   只做「状态 → DOM」的映射，不直接修改业务状态（改状态走 AppStore 动作）。
   ============================================================= */
(function (global) {
  'use strict';

  var store = global.AppStore;
  var I18N = global.I18N;

  var RADII = [500, 1000, 3000, 5000];

  function t(key, vars) { return I18N.t(key, vars); }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------------------------------------------------
     通用片段
     --------------------------------------------------------- */

  function thumbHtml(item, size) {
    var emoji = store.CATEGORY_EMOJI[item.category] || '🛒';
    var cls = 'thumb thumb--' + item.category + (size === 'sm' ? ' thumb--sm' : '');
    if (item.image_url) {
      return '<div class="' + cls + '"><img src="' + esc(item.image_url) + '" alt="" loading="lazy" /></div>';
    }
    return '<div class="' + cls + '"><span aria-hidden="true">' + emoji + '</span></div>';
  }

  function sourceTag(source) {
    var cls = source === 'community' ? 'tag--community'
      : source === 'manual' ? 'tag--manual'
        : source === 'partner' ? 'tag--manual' : '';
    return '<span class="tag ' + cls + '">' + esc(t('source.' + (source || 'community'))) + '</span>';
  }

  function statusTag(item) {
    var s = item._status || item.status;
    if (s === 'expired') return '<span class="tag tag--expired">' + esc(t('status.expired')) + '</span>';
    if (s === 'sold_out') return '<span class="tag tag--expired">' + esc(t('status.sold_out')) + '</span>';
    if (s === 'expiring') return '<span class="tag tag--lowstock">' + esc(t('status.expiring')) + '</span>';
    return '';
  }

  /** 折扣卡片 */
  function cardHtml(item) {
    var s = item._status;
    var expired = s === 'expired' || s === 'sold_out';
    /* 只有最近 60 秒内推送进来的条目才打 NEW 标并做入场动画 */
    var isNew = !expired && (Date.now() - new Date(item.reported_at).getTime()) < 60000;
    var rate = item.discount_rate;
    var priceNow = item.discount_price === 0 ? t('status.sold_out') : store.fmtPrice(item.discount_price);
    var hasWas = item.original_price > item.discount_price;

    return '' +
      '<button class="card' + (expired ? ' is-expired' : '') + (isNew ? ' is-new' : '') + '" ' +
        'type="button" data-item-id="' + esc(item.item_id) + '">' +
        thumbHtml(item) +
        '<div class="card__body">' +
          '<div class="card__title">' + esc(store.productName(item)) + '</div>' +
          '<div class="card__meta">' +
            '<span class="card__store">' + esc(store.storeName(item._store)) + '</span>' +
            '<span class="sep">·</span>' +
            '<span>' + esc(store.fmtDistance(item._distance)) + '</span>' +
          '</div>' +
          '<div class="card__foot">' +
            '<span class="card__time">' + esc(t('card.updated', { t: store.fmtRelative(item.updated_at) })) + '</span>' +
            sourceTag(item.source) +
            statusTag(item) +
          '</div>' +
        '</div>' +
        '<div class="card__price">' +
          '<div class="price-now">' + esc(priceNow) + '</div>' +
          (hasWas ? '<div class="price-was">' + esc(store.fmtPrice(item.original_price)) + '</div>' : '') +
          (rate > 0
            ? '<span class="off-badge' + (rate < 50 ? ' off-badge--soft' : '') + '">' + rate + '% OFF</span>'
            : '') +
        '</div>' +
      '</button>';
  }

  function renderCards(containerId, items, emptyId) {
    var box = document.getElementById(containerId);
    if (!box) return;
    box.innerHTML = items.map(cardHtml).join('');
    var empty = emptyId ? document.getElementById(emptyId) : null;
    if (empty) empty.hidden = items.length > 0;
  }

  /* ---------------------------------------------------------
     首页 / 折扣页
     --------------------------------------------------------- */

  function renderHome() {
    var items = store.visibleItems({ radius: store.state.radius });
    renderCards('home-cards', items.slice(0, 24), 'home-empty');

    var count = document.getElementById('home-count');
    if (count) count.textContent = items.length;

    var updated = document.getElementById('home-updated');
    if (updated) {
      updated.textContent = store.state.last_update_at
        ? t('home.updated', { t: store.fmtRelative(new Date(store.state.last_update_at).toISOString()) })
        : t('home.updatedIdle');
    }

    /* 地图跟随筛选刷新 */
    if (global.BentoMap.isMounted()) global.BentoMap.render();

    /* 地图/列表切换 */
    var mapwrap = document.getElementById('mapwrap');
    if (mapwrap) mapwrap.hidden = store.state.homeMode !== 'map';
  }

  function renderDeals() {
    var items = store.visibleItems({ includeExpired: false });
    renderCards('deals-cards', items, 'deals-empty');
    var count = document.getElementById('deals-count');
    if (count) count.textContent = items.length;
  }

  function renderRadiusChips() {
    var box = document.getElementById('radius-chips');
    if (!box) return;
    box.innerHTML = RADII.map(function (m) {
      return '<button class="chip' + (store.state.radius === m ? ' is-active' : '') +
        '" type="button" data-radius="' + m + '">' + esc(store.fmtRadius(m)) + '</button>';
    }).join('');
  }

  function renderCategoryChips() {
    var box = document.getElementById('category-chips');
    if (!box) return;
    var current = store.state.category;
    var all = [{ id: 'all', emoji: '✨' }].concat(store.CATEGORIES);
    box.innerHTML = all.map(function (c) {
      var label = c.id === 'all' ? t('category.all') : t('category.' + c.id);
      return '<button class="chip' + (current === c.id ? ' is-active' : '') +
        '" type="button" data-category="' + c.id + '">' + c.emoji + ' ' + esc(label) + '</button>';
    }).join('');
  }

  function renderSegment() {
    $$('#home-segment .segmented__btn').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-mode') === store.state.homeMode);
    });
  }

  /* ---------------------------------------------------------
     通知
     --------------------------------------------------------- */

  function renderNotifySettings() {
    var s = store.state.settings;

    var enabled = document.getElementById('notify-enabled');
    if (enabled) enabled.checked = !!s.enabled;

    var radius = document.getElementById('notify-radius');
    if (radius) { radius.value = s.radius; paintRange(radius); }
    var outRadius = document.getElementById('out-radius');
    if (outRadius) outRadius.textContent = store.fmtRadius(Number(s.radius));

    var disc = document.getElementById('notify-discount');
    if (disc) { disc.value = s.min_discount; paintRange(disc); }
    var outDisc = document.getElementById('out-discount');
    if (outDisc) outDisc.textContent = s.min_discount + '%';

    var from = document.getElementById('notify-hour-from');
    var to = document.getElementById('notify-hour-to');
    if (from) from.value = s.hour_from;
    if (to) to.value = s.hour_to;
    var outHours = document.getElementById('out-hours');
    if (outHours) {
      var pad = function (n) { return String(n).padStart(2, '0'); };
      outHours.textContent = pad(s.hour_from) + ':00 - ' + pad(s.hour_to) + ':00';
    }

    var catBox = document.getElementById('notify-categories');
    if (catBox) {
      var catAll = [{ id: 'all', emoji: '✨' }].concat(store.CATEGORIES);
      catBox.innerHTML = catAll.map(function (c) {
        return '<button class="chip' + (s.category === c.id ? ' is-active' : '') + '" type="button" data-notify-category="' + c.id + '">' +
          esc(c.id === 'all' ? t('category.all') : t('category.' + c.id)) + '</button>';
      }).join('');
    }

    var storeBox = document.getElementById('notify-stores');
    if (storeBox) {
      var options = [{ store_id: 'all', label: t('alerts.anyStore') }].concat(
        store.state.stores.slice(0, 8).map(function (st) {
          return { store_id: st.store_id, label: store.storeName(st) };
        })
      );
      storeBox.innerHTML = options.map(function (o) {
        return '<button class="chip' + (s.store_id === o.store_id ? ' is-active' : '') + '" type="button" data-notify-store="' +
          esc(o.store_id) + '">' + esc(o.label) + '</button>';
      }).join('');
    }
  }

  function paintRange(input) {
    var min = Number(input.min || 0);
    var max = Number(input.max || 100);
    var val = Number(input.value);
    var pct = max === min ? 0 : ((val - min) / (max - min)) * 100;
    input.style.setProperty('--p', pct + '%');
  }

  function renderNotices() {
    var list = document.getElementById('notice-list');
    if (!list) return;
    var items = store.state.notifications;
    list.innerHTML = items.map(function (n) {
      var item = store.itemById(n.item_id);
      var cat = item ? item.category : 'other';
      var emoji = store.CATEGORY_EMOJI[cat] || '🍱';
      return '' +
        '<li class="notice' + (n.is_read ? ' is-read' : '') + '" data-notice-id="' + esc(n.notification_id) + '" data-item-id="' + esc(n.item_id) + '">' +
          '<span class="notice__icon" aria-hidden="true">' + emoji + '</span>' +
          '<div>' +
            '<div class="notice__title">' + esc(n.product_name || '') + ' · ' + (n.discount_rate || 0) + '% OFF</div>' +
            '<div class="notice__body">' + esc(n.message || '') + '</div>' +
            '<div class="notice__time">' + esc(store.fmtRelative(n.created_at)) + '</div>' +
          '</div>' +
        '</li>';
    }).join('');
    var empty = document.getElementById('alerts-empty');
    if (empty) empty.hidden = items.length > 0;

    var badge = document.getElementById('tab-alert-badge');
    if (badge) {
      var unread = store.unreadCount();
      badge.hidden = unread === 0;
      badge.textContent = unread > 9 ? '9+' : unread;
    }
  }

  /* ---------------------------------------------------------
     我的
     --------------------------------------------------------- */

  function renderMe() {
    var name = document.getElementById('me-name');
    if (name) name.textContent = t('me.name');

    var langList = document.getElementById('lang-list');
    if (langList) {
      langList.innerHTML = I18N.langs.map(function (l) {
        var active = store.state.lang === l.code;
        return '<button class="lang-row' + (active ? ' is-active' : '') + '" type="button" data-lang="' + l.code + '">' +
          '<span>' + esc(l.label) + '</span><span class="check">' + (active ? '✓' : '') + '</span></button>';
      }).join('');
    }

    var reports = document.getElementById('my-reports');
    if (reports) {
      if (!store.state.reports.length) {
        reports.innerHTML = '<li class="fineprint" data-i18n="me.reportsEmpty">' + esc(t('me.reportsEmpty')) + '</li>';
      } else {
        reports.innerHTML = store.state.reports.slice(0, 8).map(function (r) {
          var item = r.item_id ? store.itemById(r.item_id) : null;
          var title = item ? store.productName(item) : (r.product_name || r.report_type);
          var sub = item ? store.fmtPrice(item.discount_price) : '';
          return '<li class="mini-item"><span>' + esc(title) +
            (sub ? '<small>' + esc(sub) + '</small>' : '') +
            '</span><span class="tag">' + esc(t('me.reportPending')) + '</span></li>';
        }).join('');
      }
    }

    var statStores = document.getElementById('stat-stores');
    if (statStores) statStores.textContent = store.state.stores.length;
    var statItems = document.getElementById('stat-items');
    if (statItems) {
      statItems.textContent = store.state.items.filter(function (i) {
        return store.liveStatus(i) !== 'expired';
      }).length;
    }
    var statRadius = document.getElementById('stat-radius');
    if (statRadius) statRadius.textContent = store.fmtRadius(store.state.radius);
  }

  /* ---------------------------------------------------------
     顶部状态
     --------------------------------------------------------- */

  function renderLive() {
    var dot = document.getElementById('live-dot');
    if (!dot) return;
    var s = store.state.live;
    dot.setAttribute('data-state', s === 'online' ? 'online' : s === 'retry' ? 'retry' : 'offline');
    var labelKey = s === 'online' ? 'home.liveOnline' : s === 'retry' ? 'home.liveRetry' : 'home.liveOff';
    var span = dot.querySelector('span');
    if (span) span.textContent = t(labelKey);
  }

  function renderArea() {
    var label = document.getElementById('area-label');
    if (!label) return;
    var area = store.state.area;
    var name = area.label;
    if (store.state.lang === 'zh' && area.zh) name = area.zh;
    else if (store.state.lang === 'en' && area.en) name = area.en;
    label.textContent = name;
  }

  function renderLangButton() {
    var el = document.getElementById('btn-lang-label');
    if (!el) return;
    var meta = I18N.langs.filter(function (l) { return l.code === store.state.lang; })[0];
    el.textContent = meta ? meta.short : '中';
  }

  /* ---------------------------------------------------------
     弹层（sheet）
     --------------------------------------------------------- */

  var sheet = { el: null, body: null, title: null };

  function initSheet() {
    sheet.el = document.getElementById('sheet');
    sheet.body = document.getElementById('sheet-body');
    sheet.title = document.getElementById('sheet-title');
    if (!sheet.el) return;
    sheet.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-sheet-close]')) closeSheet();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !sheet.el.hidden) closeSheet();
    });
  }

  function openSheet(titleKey, bodyHtml) {
    if (!sheet.el) initSheet();
    sheet.title.textContent = typeof titleKey === 'string' ? t(titleKey) : titleKey;
    sheet.body.innerHTML = bodyHtml;
    sheet.body.scrollTop = 0;
    sheet.el.hidden = false;
  }

  function closeSheet() {
    if (sheet.el) sheet.el.hidden = true;
  }

  function navUrl(item) {
    var s = item._store;
    if (!s) return '#';
    return 'https://www.google.com/maps/dir/?api=1&destination=' +
      s.latitude + ',' + s.longitude +
      '&travelmode=walking&dir_action=navigate';
  }

  /** 商品详情 */
  function openItemSheet(itemId) {
    var raw = store.itemById(itemId);
    if (!raw) return;
    var item = store.decorate(raw);
    var s = item._store;

    var body = '' +
      '<div class="detail">' +
        '<div class="detail__hero">' +
          thumbHtml(item) +
          '<div>' +
            '<h3>' + esc(store.productName(item)) + '</h3>' +
            '<p>' + esc(store.storeName(s)) + ' · ' + esc(store.fmtDistance(item._distance)) + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="detail__price">' +
          '<span class="big">' + esc(store.fmtPrice(item.discount_price)) + '</span>' +
          (item.original_price > item.discount_price
            ? '<span class="was">' + esc(store.fmtPrice(item.original_price)) + '</span>' : '') +
          (item.discount_rate > 0
            ? '<span class="off-badge' + (item.discount_rate < 50 ? ' off-badge--soft' : '') + '">' +
              item.discount_rate + '% OFF</span>' : '') +
        '</div>' +
        '<dl class="kv">' +
          kvRow(t('detail.category'), t('category.' + item.category)) +
          kvRow(t('detail.source'), t('source.' + (item.source || 'community'))) +
          kvRow(t('detail.status'), t('status.' + item._status)) +
          kvRow(t('detail.reportedAt'), store.fmtClock(item.reported_at) + ' · ' + store.fmtRelative(item.reported_at)) +
          kvRow(t('detail.expiresAt'), store.fmtClock(item.expires_at)) +
          (s ? kvRow(t('detail.hours'), s.opening_hours || '—') : '') +
          (s ? kvRow(t('detail.address'), s.address || '—') : '') +
        '</dl>' +
        (item.note ? '<p class="fineprint">' + esc(item.note) + '</p>' : '') +
        '<div class="sheet__actions">' +
          '<a class="btn btn--primary" href="' + esc(navUrl(item)) + '" target="_blank" rel="noopener noreferrer">' +
            esc(t('detail.navigate')) + '</a>' +
          '<button class="btn btn--ghost" type="button" data-issue="' + esc(item.item_id) + '">' +
            esc(t('detail.report')) + '</button>' +
        '</div>' +
        (item.source === 'community'
          ? '<p class="fineprint">' + esc(t('form.disclaimer')) + '</p>' : '') +
      '</div>';

    openSheet('detail.title', body);
  }

  function kvRow(label, value) {
    return '<div class="kv__row"><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
  }

  /** 店铺详情（点地图标记） */
  function openStoreSheet(storeId) {
    var s = store.storeById(storeId);
    if (!s) return;
    var items = store.visibleItems({ radius: 999999 }).filter(function (i) { return i.store_id === storeId; });
    var dist = store.distanceMeters(store.state.location.lat, store.state.location.lng, s.latitude, s.longitude);

    var body = '<div class="detail">' +
      '<div class="detail__hero">' +
        '<div class="thumb thumb--other"><span aria-hidden="true">🏪</span></div>' +
        '<div><h3>' + esc(store.storeName(s)) + '</h3>' +
        '<p>' + esc(store.fmtDistance(dist)) + ' · ' + esc(s.opening_hours || '—') + '</p></div>' +
      '</div>' +
      '<dl class="kv">' + kvRow(t('detail.address'), s.address || '—') + '</dl>' +
      '<div class="list-head" style="padding:6px 0 2px"><h2>' + esc(t('home.nearbyTitle')) +
        '</h2><span class="counter">' + items.length + '</span></div>' +
      '<div class="cards" style="padding:0">' + (items.length ? items.map(cardHtml).join('') : '<p class="fineprint">—</p>') + '</div>' +
      '<div class="sheet__actions">' +
        '<a class="btn btn--primary" href="' + esc(navUrl({ _store: s })) + '" target="_blank" rel="noopener noreferrer">' +
          esc(t('detail.navigate')) + '</a>' +
      '</div>' +
      '</div>';
    openSheet(store.storeName(s), body);
  }

  /** 纠错 / 举报 */
  function openIssueSheet(itemId) {
    var types = ['typePrice', 'typeExpired', 'typeInfo', 'typeAbuse'];
    var target = store.itemById(itemId);
    var body = '<div class="detail">' +
      '<p class="fineprint">' + esc(target ? store.productName(target) : itemId) + '</p>' +
      '<div class="chip-select" id="issue-types">' +
        types.map(function (ty, i) {
          return '<button class="chip' + (i === 0 ? ' is-active' : '') + '" type="button" data-issue-type="' + ty + '">' +
            esc(t('report.' + ty)) + '</button>';
        }).join('') +
      '</div>' +
      '<button class="btn btn--primary btn--block" type="button" id="issue-submit">' + esc(t('report.submit')) + '</button>' +
      '</div>';
    openSheet('report.title', body);

    var selected = types[0];
    var box = document.getElementById('issue-types');
    box.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-issue-type]');
      if (!btn) return;
      selected = btn.getAttribute('data-issue-type');
      $$('.chip', box).forEach(function (c) { c.classList.toggle('is-active', c === btn); });
    });
    document.getElementById('issue-submit').addEventListener('click', function () {
      store.submitIssue(itemId, selected);
      closeSheet();
      toast(t('report.done'), 'ok');
    });
  }

  /** 上报表单 */
  function openReportSheet() {
    var stores = store.state.stores.slice(0, 10);
    var cats = store.CATEGORIES;

    var body = '<form class="form" id="report-form" novalidate>' +
      '<div class="form__row"><label for="rp-store">' + esc(t('form.store')) + '</label>' +
        '<select id="rp-store">' +
          '<option value="">— ' + esc(t('form.store')) + ' —</option>' +
          stores.map(function (s) {
            return '<option value="' + esc(s.store_id) + '">' + esc(store.storeName(s)) + '</option>';
          }).join('') +
          '<option value="__new__">' + esc(t('form.storeOther')) + '</option>' +
        '</select></div>' +
      '<div class="form__row" id="rp-store-new-row" hidden><label for="rp-store-new">' + esc(t('form.newStorePlaceholder')) + '</label>' +
        '<input id="rp-store-new" type="text" placeholder="' + esc(t('form.storePlaceholder')) + '" /></div>' +
      '<div class="form__row"><label for="rp-product">' + esc(t('form.product')) + '</label>' +
        '<input id="rp-product" type="text" placeholder="' + esc(t('form.productPlaceholder')) + '" /></div>' +
      '<div class="form__row"><label for="rp-category">' + esc(t('form.category')) + '</label>' +
        '<select id="rp-category">' +
          cats.map(function (c) {
            return '<option value="' + c.id + '">' + c.emoji + ' ' + esc(t('category.' + c.id)) + '</option>';
          }).join('') +
        '</select></div>' +
      '<div class="form__grid2">' +
        '<div class="form__row"><label for="rp-original">' + esc(t('form.originalPrice')) + '</label>' +
          '<input id="rp-original" type="number" min="1" step="1" inputmode="numeric" placeholder="498" /></div>' +
        '<div class="form__row"><label for="rp-price">' + esc(t('form.price')) + '</label>' +
          '<input id="rp-price" type="number" min="1" step="1" inputmode="numeric" placeholder="249" /></div>' +
      '</div>' +
      '<div class="form__row"><label for="rp-hours">' + esc(t('form.hours')) + '</label>' +
        '<input id="rp-hours" type="time" value="18:00" /></div>' +
      '<div class="form__row"><label>' + esc(t('form.photo')) + '</label>' +
        '<label class="upload" for="rp-photo">' +
          '<input id="rp-photo" type="file" accept="image/*" />' +
          '<span id="rp-photo-name">📷 ' + esc(t('form.photoPick')) + '</span>' +
        '</label></div>' +
      '<div class="form__row"><label for="rp-note">' + esc(t('form.note')) + '</label>' +
        '<input id="rp-note" type="text" placeholder="' + esc(t('form.notePlaceholder')) + '" /></div>' +
      '<p class="form__note">' + esc(t('form.disclaimer')) + '</p>' +
      '<div class="sheet__actions">' +
        '<button class="btn btn--ghost" type="button" data-sheet-close>' + esc(t('form.cancel')) + '</button>' +
        '<button class="btn btn--primary" type="submit">' + esc(t('form.submit')) + '</button>' +
      '</div>' +
      '</form>';

    openSheet('form.title', body);

    var photoInput = document.getElementById('rp-photo');
    photoInput.addEventListener('change', function () {
      var f = photoInput.files && photoInput.files[0];
      var label = document.getElementById('rp-photo-name');
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        label.innerHTML = '<img class="upload__preview" src="' + reader.result + '" alt="" /> ' + esc(f.name);
      };
      reader.readAsDataURL(f);
    });

    /* 选择「其他店铺」时显示手动输入框 */
    var storeSelect = document.getElementById('rp-store');
    storeSelect.addEventListener('change', function () {
      document.getElementById('rp-store-new-row').hidden = storeSelect.value !== '__new__';
    });

    document.getElementById('report-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var storeId = storeSelect.value;
      var product = document.getElementById('rp-product').value.trim();
      var original = Number(document.getElementById('rp-original').value || 0);
      var price = Number(document.getElementById('rp-price').value || 0);
      var newStoreName = document.getElementById('rp-store-new').value.trim();

      if (storeId === '__new__') storeId = '';
      if (!storeId && !newStoreName) { toast(t('form.needStore')); return; }
      if (!product) { toast(t('form.needStore')); return; }
      if (!(price > 0) || (original > 0 && price >= original)) { toast(t('form.needPrice')); return; }

      var photo = document.getElementById('rp-photo-name').querySelector('img');
      store.submitReport({
        store_id: storeId || null,
        new_store_name: storeId ? '' : newStoreName,
        address: store.state.area.label,
        product_name: product,
        category: document.getElementById('rp-category').value,
        original_price: original || price,
        discount_price: price,
        image_url: photo ? photo.src : null,
        note: document.getElementById('rp-note').value.trim()
      });
      closeSheet();
      toast(t('form.success'), 'ok');
    });
  }

  /** 地区选择 */
  function openAreaSheet(onGeo) {
    var body = '<div class="detail">' +
      '<button class="btn btn--primary btn--block" type="button" id="area-geo">📍 ' + esc(t('area.useGeo')) + '</button>' +
      '<p class="form__note">' + esc(t('area.hint')) + '</p>' +
      '<div class="panel__title" style="margin-top:6px">' + esc(t('area.preset')) + '</div>' +
      '<div class="chip-select" id="area-list">' +
        store.AREAS.map(function (a) {
          var label = store.state.lang === 'zh' && a.zh ? a.zh : (store.state.lang === 'en' && a.en ? a.en : a.label);
          return '<button class="chip' + (store.state.area.id === a.id ? ' is-active' : '') +
            '" type="button" data-area="' + a.id + '">' + esc(label) + '</button>';
        }).join('') +
      '</div>' +
      '</div>';
    openSheet('area.title', body);

    document.getElementById('area-geo').addEventListener('click', function () {
      closeSheet();
      if (onGeo) onGeo();
    });
    document.getElementById('area-list').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-area]');
      if (!btn) return;
      var area = store.AREAS.filter(function (a) { return a.id === btn.getAttribute('data-area'); })[0];
      if (area) {
        store.setArea(area);
        closeSheet();
        toast(t('area.geoOk'), 'ok');
      }
    });
  }

  /** 语言选择 */
  function openLangSheet() {
    var body = '<div class="detail"><div class="lang-list">' +
      I18N.langs.map(function (l) {
        return '<button class="lang-row' + (store.state.lang === l.code ? ' is-active' : '') +
          '" type="button" data-pick-lang="' + l.code + '"><span>' + esc(l.label) +
          '</span><span class="check">' + (store.state.lang === l.code ? '✓' : '') + '</span></button>';
      }).join('') + '</div></div>';
    openSheet('me.langTitle', body);
    sheet.body.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pick-lang]');
      if (!btn) return;
      var code = btn.getAttribute('data-pick-lang');
      store.setLang(code);
      closeSheet();
      var meta = I18N.langs.filter(function (l) { return l.code === code; })[0];
      toast(t('lang.switched', { lang: meta ? meta.label : code }), 'ok');
    }, { once: true });
  }

  /* ---------------------------------------------------------
     全局刷新 / 轻提示
     --------------------------------------------------------- */

  function renderAll() {
    renderRadiusChips();
    renderCategoryChips();
    renderSegment();
    renderHome();
    renderDeals();
    renderNotifySettings();
    renderNotices();
    renderMe();
    renderLive();
    renderArea();
    renderLangButton();
  }

  var toastHost = null;
  function toast(message, kind, ms) {
    if (!toastHost) toastHost = document.getElementById('toast-host');
    if (!toastHost) return;
    var el = document.createElement('div');
    el.className = 'toast' + (kind === 'ok' ? ' toast--ok' : kind === 'warn' ? ' toast--warn' : '');
    el.textContent = message;
    toastHost.appendChild(el);
    setTimeout(function () {
      el.classList.add('is-out');
      setTimeout(function () { el.remove(); }, 260);
    }, ms || 2400);
  }

  global.UI = {
    RADII: RADII,
    renderAll: renderAll,
    renderHome: renderHome,
    renderDeals: renderDeals,
    renderCards: renderCards,
    renderRadiusChips: renderRadiusChips,
    renderCategoryChips: renderCategoryChips,
    renderSegment: renderSegment,
    renderNotices: renderNotices,
    renderNotifySettings: renderNotifySettings,
    renderMe: renderMe,
    renderLive: renderLive,
    renderArea: renderArea,
    renderLangButton: renderLangButton,
    cardHtml: cardHtml,
    initSheet: initSheet,
    openSheet: openSheet,
    closeSheet: closeSheet,
    openItemSheet: openItemSheet,
    openStoreSheet: openStoreSheet,
    openIssueSheet: openIssueSheet,
    openReportSheet: openReportSheet,
    openAreaSheet: openAreaSheet,
    openLangSheet: openLangSheet,
    toast: toast,
    esc: esc
  };
})(window);
