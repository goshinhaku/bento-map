/* =============================================================
   test/smoke.mjs — 无需浏览器的逻辑冒烟测试
   用法： node test/smoke.mjs
   检查：i18n 键覆盖、地理距离、筛选、通知匹配、实时事件、上报、
        卡片渲染、地图引擎选择、OSM 瓦片投影数学
   ============================================================= */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

let failed = 0;
function ok(name, cond, extra) {
  if (cond) {
    console.log('  ✓ ' + name);
  } else {
    failed++;
    console.log('  ✗ ' + name + (extra ? '  →  ' + extra : ''));
  }
}

/* ---------- 1. 在 vm 中加载浏览器脚本 ---------- */
const sandbox = {
  console,
  localStorage: (() => {
    const m = new Map();
    return {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k)
    };
  })(),
  setTimeout, clearTimeout, setInterval, clearInterval,
  document: { documentElement: { setAttribute() {} }, querySelectorAll: () => [], title: '' },
  navigator: {}
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const f of ['js/i18n.js', 'js/data.js', 'js/store.js']) {
  vm.runInContext(read(f), sandbox, { filename: f });
}

const I18N = sandbox.window.I18N;
const store = sandbox.window.AppStore;
const SeedData = sandbox.window.SeedData;

/* ---------- 2. i18n 键覆盖 ---------- */
console.log('\n[i18n]');
const missing = I18N.missingKeys();
ok('三种语言键完整', Object.keys(missing).length === 0, JSON.stringify(missing));

const usedKeys = new Set();
const files = ['index.html', 'js/ui.js', 'js/app.js', 'js/store.js', 'js/map.js', 'js/config.js'];
const keyRe = /(?:data-i18n(?:-placeholder|-title|-aria)?="([a-zA-Z0-9_.]+)")|\bt\(\s*'([a-zA-Z0-9_.]+)'/g;
for (const f of files) {
  const src = read(f);
  let m;
  while ((m = keyRe.exec(src))) usedKeys.add(m[1] || m[2]);
}
const dynamicChecks = [
  ...SeedData.CATEGORIES.map((c) => 'category.' + c.id),
  'category.all',
  ...['active', 'expiring', 'expired', 'sold_out'].map((s) => 'status.' + s),
  ...['community', 'manual', 'partner', 'predict'].map((s) => 'source.' + s),
  ...['distance', 'discount', 'recent', 'price'].map((s) => 'sort.' + s),
  ...['typePrice', 'typeExpired', 'typeInfo', 'typeAbuse'].map((s) => 'report.' + s)
];
const unknown = [...usedKeys, ...dynamicChecks]
  .filter((k) => !k.endsWith('.'))
  .filter((k) => !I18N.dict.zh[k]);
ok('源码引用的键均已定义', unknown.length === 0, unknown.join(', '));
console.log('    使用中的键：' + usedKeys.size + ' 个（含动态键 ' + dynamicChecks.length + ' 个）');

/* ---------- 3. 地理距离 ---------- */
console.log('\n[geo]');
const d = store.distanceMeters(34.666, 133.9186, 34.66475, 133.9198);
ok('1 度纬度 ≈ 111.2 km', Math.abs(store.distanceMeters(0, 0, 1, 0) - 111195) < 500,
  String(Math.round(store.distanceMeters(0, 0, 1, 0))));
ok('冈山站前 → MaxValu 约 160 m', d > 120 && d < 220, Math.round(d) + ' m');

/* ---------- 4. 筛选逻辑 ---------- */
console.log('\n[filter]');
const all = store.visibleItems({ radius: 5000 });
ok('未过期条目全部落在 5km 内', all.length > 0 && all.every((i) => i._distance <= 5000), 'n=' + all.length);
const half = store.visibleItems({ radius: 5000, onlyHalf: true });
ok('只看半价：全部 discount_rate >= 50', half.length > 0 && half.every((i) => i.discount_rate >= 50), 'n=' + half.length);
const near = store.visibleItems({ radius: 500 });
ok('500m 内至少 1 条', near.length >= 1, 'n=' + near.length);
const sorted = store.visibleItems({ radius: 5000, sort: 'discount' });
ok('按折扣排序单调不增',
  sorted.every((it, i) => i === 0 || sorted[i - 1].discount_rate >= it.discount_rate));
const q = store.visibleItems({ radius: 5000, query: '弁当' });
ok('搜索“弁当”能命中便当类', q.length > 0 && q.some((i) => i.category === 'bento'), 'n=' + q.length);
const expired = store.state.items.filter((i) => store.liveStatus(i) === 'expired');
ok('种子数据含过期条目且默认被过滤', expired.length >= 1 && all.every((i) => i._status !== 'expired'));

/* ---------- 5. 通知匹配 ---------- */
console.log('\n[notify]');
store.updateSettings({ enabled: true, radius: 2000, min_discount: 50, category: 'all', store_id: 'all', hour_from: 0, hour_to: 23 });
const candidate = store.state.items.find((it) => it.discount_rate >= 50);
ok('半价条目符合通知条件', candidate ? store.matchesSettings(candidate) : false);
store.updateSettings({ min_discount: 90 });
ok('阈值调高后不再匹配', !store.matchesSettings(candidate));
store.updateSettings({ enabled: false, min_discount: 50 });
ok('关闭通知后不匹配', !store.matchesSettings(candidate));
store.updateSettings({ enabled: true });

/* ---------- 6. 实时事件 ---------- */
console.log('\n[realtime]');
const before = store.state.items.length;
store.updateSettings({ radius: 5000, min_discount: 30, enabled: true, hour_from: 0, hour_to: 23 });
const injected = store.injectNewItem();
ok('注入新折扣后条目数 +1', store.state.items.length === before + 1 && !!injected.item_id);
ok('新折扣被标记为未读通知',
  store.state.notifications.length > 0 && store.state.notifications[0].is_read === false);
const dropped = store.injectPriceDrop();
ok('降价事件提升折扣率', !!dropped && dropped.discount_rate > 0);
store.injectExpire();
ok('过期事件后存在 expired 条目',
  store.state.items.some((i) => i.status === 'expired'));

/* ---------- 7. 用户上报 ---------- */
console.log('\n[report]');
const rep = store.submitReport({
  store_id: 'str_001',
  product_name: 'テスト弁当',
  category: 'bento',
  original_price: 500,
  discount_price: 250
});
ok('上报后折扣率自动算成 50%', rep.discount_rate === 50, String(rep.discount_rate));
ok('上报条目 source = community', rep.source === 'community');
ok('上报记录进入待审核列表',
  store.state.reports[0].item_id === rep.item_id && store.state.reports[0].status === 'pending');

/* ---------- 8. 持久化 ---------- */
console.log('\n[storage]');
store.persist();
ok('localStorage 已写入', !!sandbox.localStorage.getItem('bentomap.state.v1'));
store.markAllRead();
ok('全部已读后未读数为 0', store.unreadCount() === 0);

/* ---------- 9. 格式化 ---------- */
console.log('\n[format]');
I18N.setLang('zh');
ok('价格格式化带千分位', store.fmtPrice(1234) === '¥1,234', store.fmtPrice(1234));
ok('距离 <1km 用米', /米/.test(store.fmtDistance(350)), store.fmtDistance(350));
ok('距离 >=1km 用公里', /公里/.test(store.fmtDistance(1520)), store.fmtDistance(1520));
I18N.setLang('en');
ok('英文距离单位', store.fmtDistance(350) === '350 m', store.fmtDistance(350));
ok('英文相对时间', /min ago|just now/.test(store.fmtRelative(new Date(Date.now() - 120000).toISOString())),
  store.fmtRelative(new Date(Date.now() - 120000).toISOString()));
I18N.setLang('ja');
ok('日文相对时间', /分前|たった今/.test(store.fmtRelative(new Date(Date.now() - 300000).toISOString())),
  store.fmtRelative(new Date(Date.now() - 300000).toISOString()));
I18N.setLang('zh');

/* ---------- 10. 卡片渲染（模板字符串层） ---------- */
console.log('\n[render]');
vm.runInContext(read('js/ui.js'), sandbox, { filename: 'js/ui.js' });
const UI = sandbox.window.UI;

const sample = store.decorate(store.itemById('itm_001'));
const cardHtml = UI.cardHtml(sample);
ok('卡片包含现价与划线原价', cardHtml.includes('¥249') && cardHtml.includes('¥498'));
ok('卡片包含折扣角标', cardHtml.includes('50% OFF') && cardHtml.includes('off-badge'));
ok('卡片包含店铺名与距离', cardHtml.includes('MaxValu 冈山站前店') && /米|公里/.test(cardHtml));
ok('卡片包含来源标签', cardHtml.includes('用户上报'));
ok('卡片绑定 item_id', cardHtml.includes('data-item-id="itm_001"'));
ok('卡片使用按钮语义', cardHtml.startsWith('<button'));

const evil = Object.assign({}, sample, { product_name: '<img src=x onerror=alert(1)>', name_i18n: {} });
const evilHtml = UI.cardHtml(evil);
ok('商品名中的 HTML 被转义', !evilHtml.includes('<img src=x') && evilHtml.includes('&lt;img'));

const expiredSample = store.decorate(store.itemById('itm_013'));
ok('过期条目带灰化与过期标签',
  UI.cardHtml(expiredSample).includes('is-expired') &&
  UI.cardHtml(expiredSample).includes('已失效'));

ok('存在红色（半价）标记店铺', !!store.storeGroups().find((g) => g.level === 'red'));

/* ---------- 11. 地图引擎：单一引擎 + 视图数学不变量 ---------- */
console.log('\n[map-engine]');
sandbox.document.getElementById = () => null;      // 没有真实 DOM，只验证接口与纯数学
sandbox.document.head = { appendChild() {} };
sandbox.location = { search: '', href: 'http://127.0.0.1:5173/index.html', pathname: '/index.html' };
sandbox.history = { replaceState() {} };
sandbox.addEventListener = () => true;
sandbox.requestAnimationFrame = (fn) => setTimeout(fn, 0);

for (const f of ['js/config.js', 'js/map.js']) {
  vm.runInContext(read(f), sandbox, { filename: f });
}
const BentoMap = sandbox.window.BentoMap;
const Geo = BentoMap.Geo;
const CFG = sandbox.window.BENTO_CONFIG;

ok('引擎暴露最小接口',
  ['mount', 'render', 'recenter', 'focusStore', 'zoomBy', 'setTapHandler', 'isMounted', 'getView']
    .every((k) => typeof BentoMap[k] === 'function'));
ok('只保留一个地图引擎（无多引擎残留）',
  !sandbox.window.BentoMapLocal && !sandbox.window.BentoMapGoogle && !sandbox.window.BentoMapOsm);
ok('瓦片配置是 https 且带 OSM 署名',
  /^https:\/\//.test(CFG.osm.tileUrl) && /OpenStreetMap/.test(CFG.osm.attribution),
  CFG.osm.tileUrl);

/* --- 投影正确性 --- */
const lat = 34.666, lng = 133.9186;
ok('世界像素尺寸正确', Geo.worldSize(0) === 256 && Geo.worldSize(12) === 256 * 4096,
  String(Geo.worldSize(12)));
ok('赤道 z0 分辨率为 156543 m/px', Math.abs(Geo.metersPerPixel(0, 0) - 156543.03392) < 0.01,
  String(Geo.metersPerPixel(0, 0)));
ok('经度往返无损', Math.abs(Geo.xToLng(Geo.lngToX(lng, 15), 15) - lng) < 1e-9);
ok('纬度往返无损', Math.abs(Geo.yToLat(Geo.latToY(lat, 15), 15) - lat) < 1e-9);
ok('冈山在 z12 落在瓦片列 3571',
  Math.floor(Geo.lngToX(lng, 12) / Geo.TILE) === 3571,
  String(Math.floor(Geo.lngToX(lng, 12) / Geo.TILE)));

/* --- 缩放不偏移：以任意焦点缩放，焦点下的地理点必须原地不动 --- */
const size = { w: 360, h: 300 };
const center = { lat, lng };
const focals = [[180, 150], [0, 0], [360, 300], [40, 260], [300, 60]];
for (const [fx, fy] of focals) {
  const before = Geo.geoOf(fx, fy, center, 14, size);
  for (const dir of [1, -1]) {
    const z2 = 14 + dir;
    const nextCenter = Geo.zoomedCenter(center, 14, z2, fx, fy, size);
    const after = Geo.screenOf(before.lat, before.lng, nextCenter, z2, size);
    ok(`缩放 ${dir > 0 ? '+1' : '-1'} 级 @焦点(${fx},${fy}) 后该点零偏移`,
      Math.abs(after.x - fx) < 1e-6 && Math.abs(after.y - fy) < 1e-6,
      `Δ=(${(after.x - fx).toExponential(2)}, ${(after.y - fy).toExponential(2)})`);
  }
}

/* --- 连续缩放不累积漂移（这是原来“缩放偏移”的核心 bug） --- */
{
  let c = { lat, lng };
  let z = 14;
  for (let i = 0; i < 6; i++) { c = Geo.zoomedCenter(c, z, z + 1, size.w / 2, size.h / 2, size); z++; }
  for (let i = 0; i < 6; i++) { c = Geo.zoomedCenter(c, z, z - 1, size.w / 2, size.h / 2, size); z--; }
  ok('放大 6 级再缩小 6 级，中心零漂移',
    Math.abs(c.lat - lat) < 1e-9 && Math.abs(c.lng - lng) < 1e-9,
    JSON.stringify({ lat: c.lat, lng: c.lng }));
}

/* --- 拖动往返 --- */
{
  const p1 = Geo.pannedCenter(center, 14, 120, -80);
  const p2 = Geo.pannedCenter(p1, 14, -120, 80);
  ok('拖动后再拖回，中心复原',
    Math.abs(p2.lat - lat) < 1e-9 && Math.abs(p2.lng - lng) < 1e-9, JSON.stringify(p2));
}

/* --- 标记锚定：店铺坐标 → 针尖位置 --- */
{
  const p = Geo.screenOf(lat, lng, center, 15, size);
  ok('位于中心的店铺，标记落在视口正中', Math.abs(p.x - 180) < 1e-9 && Math.abs(p.y - 150) < 1e-9);
  const p2 = Geo.screenOf(lat, lng, center, 17, size);
  ok('放大到 17 级后该标记仍在视口正中', Math.abs(p2.x - 180) < 1e-9 && Math.abs(p2.y - 150) < 1e-9);

  const east = Geo.screenOf(lat, 133.9286, center, 14, size);
  const east2 = Geo.screenOf(lat, 133.9286, center, 15, size);
  ok('同一店铺放大一级后像素距离翻倍（锚定一致）',
    Math.abs((east2.x - 180) - 2 * (east.x - 180)) < 1e-6,
    `${(east.x - 180).toFixed(1)} → ${(east2.x - 180).toFixed(1)}`);
}

/* --- 瓦片网格 --- */
{
  const list = Geo.tilesFor(center, 14, size);
  ok('视口瓦片数量合理（360×300 为 4–12 块）', list.length >= 4 && list.length <= 12, 'n=' + list.length);
  ok('瓦片左上角落在视口附近',
    list.every((t) => t.left > -256 && t.left < 360 && t.top > -256 && t.top < 300));
  ok('瓦片 key 唯一', new Set(list.map((t) => t.key)).size === list.length);
  const wrap = Geo.tilesFor({ lat, lng: -179.9 }, 14, size);
  ok('跨 180° 经线时瓦片索引仍然合法',
    wrap.every((t) => t.x >= 0 && t.x < Math.pow(2, 14)),
    JSON.stringify(wrap.slice(0, 2).map((t) => t.x)));
}

/* --- 半径像素换算 --- */
ok('500m 半径在 z13 ≈ 32px（冈山约 15.7 m/px）',
  Math.abs(500 / Geo.metersPerPixel(lat, 13) - 32) < 8,
  (500 / Geo.metersPerPixel(lat, 13)).toFixed(1));

console.log('\n' + (failed === 0 ? '全部通过 ✅' : failed + ' 项失败 ❌') + '\n');
process.exit(failed === 0 ? 0 : 1);
