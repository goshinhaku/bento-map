/* =============================================================
   map.js — 开源地图引擎（OpenStreetMap 瓦片，单一引擎，零依赖）
   -------------------------------------------------------------
   设计原则：**稳定优先**
     1. 唯一状态：中心经纬度 + 整数缩放级别（不保存累积像素偏移，杜绝缩放漂移）
     2. 所有屏幕坐标每次渲染现算：地图、标记、半径圈、比例尺共用同一套投影
     3. 缩放以「焦点」为锚（按钮＝视口中心，双指＝两指中点），焦点处的地理点不动
     4. 标记按「针尖」精确锚定在店铺坐标上（SVG 水滴，尖端 = 坐标点）
     5. 瓦片加载失败只降级显示（保留标记），不换引擎、不白屏
     6. 投影数学抽成纯函数（Geo），有单元测试覆盖缩放/拖动/锚定的不变量

   数据与版权：OSM 数据 ODbL，瓦片需保留署名（固定在右下角）。
   瓦片地址 / 署名 / 最大级别的配置见 js/config.js 的 osm 段。
   ============================================================= */
(function (global) {
  'use strict';

  var store = global.AppStore;

  var TILE = 256;
  var MIN_Z = 3;
  var MAX_Z = 19;
  var MAX_MERC_LAT = 85.0511;

  /* =========================================================
     一、纯数学：投影 / 视图变换（无 DOM，可单元测试）
     ========================================================= */
  var Geo = {
    TILE: TILE,
    MIN_Z: MIN_Z,
    MAX_Z: MAX_Z,

    worldSize: function (z) { return TILE * Math.pow(2, z); },

    clampLat: function (lat) {
      return Math.max(-MAX_MERC_LAT, Math.min(MAX_MERC_LAT, lat));
    },

    normalizeLng: function (lng) {
      var l = ((lng + 540) % 360) - 180;
      return l === -180 ? 180 : l;
    },

    lngToX: function (lng, z) { return ((lng + 180) / 360) * Geo.worldSize(z); },

    latToY: function (lat, z) {
      var rad = (Geo.clampLat(lat) * Math.PI) / 180;
      return ((1 - Math.log(Math.tan(Math.PI / 4 + rad / 2)) / Math.PI) / 2) * Geo.worldSize(z);
    },

    xToLng: function (x, z) { return (x / Geo.worldSize(z)) * 360 - 180; },

    yToLat: function (y, z) {
      var n = Math.PI - (2 * Math.PI * y) / Geo.worldSize(z);
      return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    },

    metersPerPixel: function (lat, z) {
      return (156543.03392 * Math.cos((Geo.clampLat(lat) * Math.PI) / 180)) / Math.pow(2, z);
    },

    /** 经度方向取最近的世界副本，避免跨 180° 时标记跳变 */
    wrapDx: function (dx, z) {
      var w = Geo.worldSize(z);
      if (dx > w / 2) dx -= w;
      else if (dx < -w / 2) dx += w;
      return dx;
    },

    /** 地理坐标 → 屏幕坐标（视口左上角为原点） */
    screenOf: function (lat, lng, center, z, size) {
      var dx = Geo.wrapDx(Geo.lngToX(lng, z) - Geo.lngToX(center.lng, z), z);
      return {
        x: size.w / 2 + dx,
        y: size.h / 2 + (Geo.latToY(lat, z) - Geo.latToY(center.lat, z))
      };
    },

    /** 屏幕坐标 → 地理坐标（点击/双指中点换算用） */
    geoOf: function (sx, sy, center, z, size) {
      var x = Geo.lngToX(center.lng, z) + (sx - size.w / 2);
      var y = Geo.latToY(center.lat, z) + (sy - size.h / 2);
      return { lat: Geo.clampLat(Geo.yToLat(y, z)), lng: Geo.normalizeLng(Geo.xToLng(x, z)) };
    },

    /**
     * 以屏幕点 (focalX, focalY) 为锚点缩放后的新中心。
     * 不变量：缩放前后，该屏幕点对应的地理坐标完全一致（这是“缩放不偏移”的保证）。
     */
    zoomedCenter: function (center, z, nextZ, focalX, focalY, size) {
      var cx = Geo.lngToX(center.lng, z);
      var cy = Geo.latToY(center.lat, z);
      var fx = cx + (focalX - size.w / 2);
      var fy = cy + (focalY - size.h / 2);
      var scale = Math.pow(2, nextZ - z);
      var ncx = fx * scale - (focalX - size.w / 2);
      var ncy = fy * scale - (focalY - size.h / 2);
      return {
        lat: Geo.clampLat(Geo.yToLat(ncy, nextZ)),
        lng: Geo.normalizeLng(Geo.xToLng(ncx, nextZ))
      };
    },

    /** 拖动 (dxPx, dyPx) 后的新中心（手指右移 → 地图右移 → 中心西移） */
    pannedCenter: function (center, z, dxPx, dyPx) {
      var cx = Geo.lngToX(center.lng, z) - dxPx;
      var cy = Geo.latToY(center.lat, z) - dyPx;
      return { lat: Geo.clampLat(Geo.yToLat(cy, z)), lng: Geo.normalizeLng(Geo.xToLng(cx, z)) };
    },

    /** 当前视口覆盖的瓦片（含环绕），返回归一化索引与屏幕左上角 */
    tilesFor: function (center, z, size) {
      var cx = Geo.lngToX(center.lng, z);
      var cy = Geo.latToY(center.lat, z);
      var n = Math.pow(2, z);
      var minX = Math.floor((cx - size.w / 2) / TILE);
      var maxX = Math.floor((cx + size.w / 2) / TILE);
      var minY = Math.floor((cy - size.h / 2) / TILE);
      var maxY = Math.floor((cy + size.h / 2) / TILE);
      var out = [];
      for (var ty = minY; ty <= maxY; ty++) {
        if (ty < 0 || ty >= n) continue;
        for (var tx = minX; tx <= maxX; tx++) {
          var nx = ((tx % n) + n) % n;
          out.push({
            key: z + '/' + nx + '/' + ty,
            x: nx,
            y: ty,
            z: z,
            left: size.w / 2 + (tx * TILE - cx),
            top: size.h / 2 + (ty * TILE - cy)
          });
        }
      }
      return out;
    }
  };

  /* =========================================================
     二、引擎状态
     ========================================================= */
  var cfg = {};
  var view = null;                 // { lat, lng, z } —— 唯一真源
  var els = {};
  var mounted = false;
  var tapHandler = null;
  var tileCache = new Map();       // key → <img>
  var tileStats = { ok: 0, err: 0 };
  var tilesFailed = false;
  var renderedZ = null;
  var rafId = null;
  var lastFit = { lat: null, lng: null, radius: null };

  var pointers = new Map();
  var drag = null;
  var pinch = null;

  function $(id) { return document.getElementById(id); }

  function size() {
    if (!els.map) return { w: 360, h: 300 };
    return { w: els.map.clientWidth || 360, h: els.map.clientHeight || 300 };
  }

  function center() { return { lat: view.lat, lng: view.lng }; }

  /* =========================================================
     三、渲染
     ========================================================= */
  function scheduleRender() {
    if (rafId) return;
    rafId = (global.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); })(function () {
      rafId = null;
      render();
    });
  }

  /* ---------- 瓦片 ---------- */
  function tileUrl(x, y, z) {
    var tpl = cfg.tileUrl || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    return tpl
      .replace('{z}', z)
      .replace('{x}', x)
      .replace('{y}', y)
      .replace('{s}', 'abc'[(x + y) % 3]);
  }

  function createTile(t) {
    var img = document.createElement('img');
    img.className = 'map-tile';
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.width = TILE;
    img.height = TILE;
    img.addEventListener('load', function () {
      img.classList.add('is-loaded');
      tileStats.ok += 1;
      if (tileStats.ok === 1 && els.map) els.map.classList.remove('map--no-tiles');
    });
    img.addEventListener('error', function () {
      img.classList.add('is-failed');
      tileStats.err += 1;
      /* 明显连不上瓦片：保留标记与半径圈，仅提示一次，不切换引擎 */
      if (!tilesFailed && tileStats.ok === 0 && tileStats.err >= 6) {
        tilesFailed = true;
        if (els.map) els.map.classList.add('map--no-tiles');
        if (global.UI && global.UI.toast) global.UI.toast(global.I18N.t('map.tilesFail'), 'warn');
      }
    });
    img.src = tileUrl(t.x, t.y, t.z);
    return img;
  }

  function renderTiles(s) {
    if (!els.tiles) return;

    /* 缩放级别一变，先清掉上一级别的瓦片：
       两套比例尺的瓦片同时存在会造成肉眼可见的“错位/残影”。 */
    if (renderedZ !== null && renderedZ !== view.z) {
      tileCache.forEach(function (img) {
        if (img.parentNode) img.parentNode.removeChild(img);
      });
      tileCache.clear();
    }
    renderedZ = view.z;

    var list = Geo.tilesFor(center(), view.z, s);
    var keep = new Set();

    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      keep.add(t.key);
      var img = tileCache.get(t.key);
      if (!img) {
        img = createTile(t);
        tileCache.set(t.key, img);
        els.tiles.appendChild(img);
      }
      img.style.transform = 'translate3d(' + t.left + 'px,' + t.top + 'px,0)';
    }

    /* 只保留当前视口附近的瓦片，长时间拖动也不会堆积内存 */
    if (tileCache.size > 320) {
      tileCache.forEach(function (img, key) {
        if (keep.has(key)) return;
        if (img.parentNode) img.parentNode.removeChild(img);
        tileCache.delete(key);
      });
    }
  }

  /* ---------- 半径圈 ---------- */
  function renderRings(s) {
    if (!els.rings) return;
    var user = { lat: store.state.location.lat, lng: store.state.location.lng };
    var p = Geo.screenOf(user.lat, user.lng, center(), view.z, s);
    var r = store.state.radius / Geo.metersPerPixel(user.lat, view.z);
    var cap = Math.max(s.w, s.h) * 2;
    if (r > cap) r = cap;

    els.rings.style.transform = 'translate3d(' + p.x + 'px,' + p.y + 'px,0)';
    els.rings.style.setProperty('--ring', r.toFixed(1) + 'px');
  }

  /* ---------- 我的位置 ---------- */
  function renderMe(s) {
    if (!els.me) return;
    var p = Geo.screenOf(store.state.location.lat, store.state.location.lng, center(), view.z, s);
    els.me.style.transform = 'translate3d(' + p.x + 'px,' + p.y + 'px,0)';
  }

  /* ---------- 店铺标记（针尖锚定在坐标上） ---------- */
  function pinSvg(level, text) {
    return '<svg class="pin pin--' + level + '" viewBox="0 0 34 46" width="26" height="35" aria-hidden="true">' +
      '<path d="M17 45.2S2.6 27.6 2.6 16.9A14.4 14.4 0 0 1 17 2.5a14.4 14.4 0 0 1 14.4 14.4C31.4 27.6 17 45.2 17 45.2Z" ' +
      'fill="currentColor" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<text x="17" y="20.5" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" ' +
      'font-family="system-ui,sans-serif">' + text + '</text>' +
      '</svg>';
  }

  function renderMarkers(s) {
    if (!els.markers) return;
    var c = center();
    var html = '';
    var groups = store.storeGroups();

    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      var p = Geo.screenOf(g.store.latitude, g.store.longitude, c, view.z, s);
      if (p.x < -40 || p.x > s.w + 40 || p.y < -60 || p.y > s.h + 60) continue;
      var text = g.level === 'gray' ? '–' : g.best_rate + '%';
      html += '<div class="marker marker--' + g.level + '" data-store-id="' + g.store.store_id + '"' +
        ' style="left:' + p.x.toFixed(1) + 'px;top:' + p.y.toFixed(1) + 'px">' +
        '<button class="marker__btn" type="button" aria-label="' +
        escapeAttr(store.storeName(g.store)) + ' ' + store.fmtDistance(g.distance) + '">' +
        pinSvg(g.level, text) +
        '<span class="marker__label">' + store.fmtDistance(g.distance) + '</span>' +
        '</button>' +
        '</div>';
    }
    els.markers.innerHTML = html;
  }

  function escapeAttr(text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 比例尺 ---------- */
  function updateScale(s) {
    if (!els.scale) return;
    var widthM = s.w * Geo.metersPerPixel(view.lat, view.z);
    var nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    var pick = nice[0];
    for (var i = 0; i < nice.length; i++) {
      if (nice[i] <= widthM) pick = nice[i];
    }
    els.scale.textContent = pick >= 1000 ? pick / 1000 + ' km' : pick + ' m';
  }

  /* =========================================================
     四、视图操作
     ========================================================= */
  function setView(lat, lng, z) {
    view.lat = Geo.clampLat(lat);
    view.lng = Geo.normalizeLng(lng);
    if (z !== undefined) view.z = Math.max(MIN_Z, Math.min(MAX_Z, Math.round(z)));
    render();
  }

  /** 让当前搜索半径占据约 42% 屏高 */
  function fitZoom(radiusM, lat) {
    var s = size();
    var targetPx = Math.max(90, s.h * 0.42);
    var useLat = (lat === undefined) ? (view ? view.lat : store.state.location.lat) : lat;
    var z = Math.log2((156543.03392 * Math.cos((useLat * Math.PI) / 180)) / Math.max(radiusM / targetPx, 0.01));
    return Math.max(MIN_Z, Math.min(MAX_Z, Math.round(z)));
  }

  /** 回到用户位置并适配搜索半径 */
  function recenter() {
    var loc = store.state.location;
    view.lat = Geo.clampLat(loc.lat);
    view.lng = Geo.normalizeLng(loc.lng);
    view.z = fitZoom(store.state.radius);
    lastFit = { lat: loc.lat, lng: loc.lng, radius: store.state.radius };
    render();
  }

  /** 以焦点为锚缩放：按钮用视口中心，双指用两指中点 */
  function zoomAt(delta, focalX, focalY) {
    var s = size();
    var nextZ = Math.max(MIN_Z, Math.min(MAX_Z, view.z + delta));
    if (nextZ === view.z) return false;
    var focal = (focalX === undefined)
      ? { x: s.w / 2, y: s.h / 2 }
      : { x: focalX, y: focalY };
    var next = Geo.zoomedCenter(center(), view.z, nextZ, focal.x, focal.y, s);
    view.z = nextZ;
    view.lat = next.lat;
    view.lng = next.lng;
    render();
    return true;
  }

  function zoomBy(factor) { return zoomAt(factor > 1 ? 1 : -1); }

  /** 定位到某店铺（点击标记后的备用能力） */
  function focusStore(storeId) {
    var s = store.storeById(storeId);
    if (!s) return;
    setView(s.latitude, s.longitude, Math.max(view.z, 16));
  }

  function setTapHandler(fn) { tapHandler = fn; }

  /* =========================================================
     五、手势
     ========================================================= */
  function pt(e) { return { x: e.clientX, y: e.clientY }; }

  function onPointerDown(e) {
    if (e.target.closest('.marker__btn')) return;   // 标记点击交给 click
    if (e.target.closest('.map__zoom')) return;
    pointers.set(e.pointerId, pt(e));
    if (pointers.size === 1) {
      drag = { x: e.clientX, y: e.clientY, lat: view.lat, lng: view.lng };
      els.map.classList.add('is-dragging');
    } else if (pointers.size === 2) {
      var arr = Array.from(pointers.values());
      pinch = {
        dist: Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y),
        cx: (arr[0].x + arr[1].x) / 2,
        cy: (arr[0].y + arr[1].y) / 2
      };
      drag = null;
    }
    try { els.map.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, pt(e));

    if (pointers.size === 2 && pinch) {
      var arr = Array.from(pointers.values());
      var dist = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      if (pinch.dist > 0) {
        var ratio = dist / pinch.dist;
        if (ratio > 1.6 || ratio < 0.62) {
          /* 以两指中点（换算到地图局部坐标）为焦点，缩放时手指下方的点不跑 */
          var rect = els.map.getBoundingClientRect();
          zoomAt(ratio > 1 ? 1 : -1, pinch.cx - rect.left, pinch.cy - rect.top);
          pinch.dist = dist;
        }
      }
      return;
    }

    if (drag) {
      var next = Geo.pannedCenter({ lat: drag.lat, lng: drag.lng }, view.z, e.clientX - drag.x, e.clientY - drag.y);
      view.lat = next.lat;
      view.lng = next.lng;
      scheduleRender();
    }
  }

  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      drag = null;
      if (els.map) els.map.classList.remove('is-dragging');
    }
  }

  function onWheel(e) {
    e.preventDefault();
    /* 鼠标位置作为焦点，滚轮缩放同样不偏移 */
    var rect = els.map.getBoundingClientRect();
    zoomAt(e.deltaY < 0 ? 1 : -1, e.clientX - rect.left, e.clientY - rect.top);
  }

  /* =========================================================
     六、挂载
     ========================================================= */
  function mount(options) {
    if (mounted) return;
    cfg = Object.assign({}, (global.BENTO_CONFIG && global.BENTO_CONFIG.osm) || {}, options || {});

    els.map = $('map');
    els.tiles = $('map-tiles');
    els.rings = $('map-rings');
    els.me = $('map-me');
    els.markers = $('map-markers');
    els.scale = $('map-scale');
    if (!els.map || !els.tiles) return;

    var loc = store.state.location;
    /* 先落位经纬度，再算缩放级别（fitZoom 依赖纬度） */
    view = { lat: Geo.clampLat(loc.lat), lng: Geo.normalizeLng(loc.lng), z: 15 };
    view.z = fitZoom(store.state.radius, view.lat);
    lastFit = { lat: loc.lat, lng: loc.lng, radius: store.state.radius };
    mounted = true;

    els.map.addEventListener('pointerdown', onPointerDown);
    els.map.addEventListener('pointermove', onPointerMove);
    els.map.addEventListener('pointerup', onPointerUp);
    els.map.addEventListener('pointercancel', onPointerUp);
    els.map.addEventListener('wheel', onWheel, { passive: false });

    els.markers.addEventListener('click', function (e) {
      var btn = e.target.closest('.marker__btn');
      if (!btn) return;
      var holder = btn.closest('[data-store-id]');
      if (holder && tapHandler) tapHandler(holder.getAttribute('data-store-id'));
    });

    if (global.ResizeObserver) {
      new ResizeObserver(function () { scheduleRender(); }).observe(els.map);
    } else {
      global.addEventListener('resize', function () { scheduleRender(); });
    }

    render();
    /* 首帧后重算一次：容器刚从隐藏变为可见时尺寸可能还没生效 */
    setTimeout(function () { if (mounted) render(); }, 120);
  }

  /* =========================================================
     七、与业务状态同步
     ========================================================= */
  /**
   * 由 app/ui 在数据变化时调用：
   *  - 位置或搜索半径变了 → 重新取景（用户手动拖动/缩放时不干预）
   *  - 其它情况 → 只重画标记
   */
  function render() {
    if (!mounted) return;
    var loc = store.state.location;
    var radius = store.state.radius;
    if (lastFit.lat !== loc.lat || lastFit.lng !== loc.lng || lastFit.radius !== radius) {
      lastFit = { lat: loc.lat, lng: loc.lng, radius: radius };
      view.lat = Geo.clampLat(loc.lat);
      view.lng = Geo.normalizeLng(loc.lng);
      view.z = fitZoom(radius);
    }
    var s = size();
    renderTiles(s);
    renderRings(s);
    renderMe(s);
    renderMarkers(s);
    updateScale(s);
  }

  global.BentoMap = {
    mount: mount,
    render: render,
    recenter: recenter,
    focusStore: focusStore,
    zoomBy: zoomBy,
    setTapHandler: setTapHandler,
    isMounted: function () { return mounted; },
    getView: function () { return { z: view.z, lat: view.lat, lng: view.lng }; },
    tileStats: function () { return Object.assign({}, tileStats); },
    /* 供单元测试直接验证的不变量 */
    Geo: Geo
  };
})(window);
