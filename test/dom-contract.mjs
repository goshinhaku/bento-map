/* =============================================================
   test/dom-contract.mjs — 检查 JS 引用的 DOM 节点与 CSS 类是否存在
   （在没有浏览器环境的机器上替代端到端检查）
   用法： node test/dom-contract.mjs
   ============================================================= */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const html = read('index.html');
const css = read('css/styles.css');
const jsFiles = ['js/ui.js', 'js/app.js', 'js/map.js', 'js/store.js'];
const js = jsFiles.map(read).join('\n');

let failed = 0;
function ok(name, cond, extra) {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !extra ? '' : '  →  ' + extra));
  if (!cond) failed++;
}

/* ---------- 1. id 契约 ---------- */
console.log('\n[ids]');
const htmlIds = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
/* 弹层/表单等动态节点由 JS 生成，同样视为合法 id */
for (const m of js.matchAll(/id="([A-Za-z0-9_-]+)"/g)) htmlIds.add(m[1]);
for (const m of js.matchAll(/\.id = '([A-Za-z0-9_-]+)'/g)) htmlIds.add(m[1]);
const referenced = new Set();
for (const m of js.matchAll(/getElementById\('([^']+)'\)/g)) referenced.add(m[1]);
for (const m of js.matchAll(/querySelector\('#([A-Za-z0-9_-]+)'\)/g)) referenced.add(m[1]);

const missingIds = [...referenced].filter((id) => !htmlIds.has(id));
ok('JS 引用的 ' + referenced.size + ' 个 id 均已定义（HTML 或动态生成）', missingIds.length === 0, missingIds.join(', '));

const duplicated = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
  .filter((id, i, arr) => arr.indexOf(id) !== i);
ok('index.html 中 id 无重复', duplicated.length === 0, duplicated.join(', '));

/* ---------- 2. 视图与导航 ---------- */
console.log('\n[views]');
const views = [...html.matchAll(/id="view-([a-z]+)"/g)].map((m) => m[1]);
ok('四个视图齐全', JSON.stringify(views.sort()) === JSON.stringify(['alerts', 'deals', 'home', 'me']), views.join(','));
const tabs = [...html.matchAll(/data-tab="([a-z]+)"/g)].map((m) => m[1]);
ok('底部导航与视图一一对应', tabs.length === 4 && tabs.every((v) => views.includes(v)), tabs.join(','));

/* ---------- 3. 脚本加载顺序 ---------- */
console.log('\n[scripts]');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const expectedOrder = ['js/i18n.js', 'js/data.js', 'js/config.js', 'js/store.js',
  'js/map.js', 'js/ui.js', 'js/app.js'];
ok('脚本按依赖顺序加载', JSON.stringify(scripts) === JSON.stringify(expectedOrder), scripts.join(' → '));
ok('所有脚本文件存在', scripts.every((s) => fs.existsSync(path.join(root, s))));
ok('没有任何外部 script 依赖（离线可运行）', !/<script[^>]+src="(https?:)?\/\//.test(html));

/* ---------- 4. 地图挂载点 ---------- */
console.log('\n[map]');
ok('地图容器存在', html.includes('id="map"'));
ok('瓦片层容器存在', html.includes('id="map-tiles"'));
ok('标记层容器存在', html.includes('id="map-markers"'));
ok('半径圈容器存在', html.includes('id="map-rings"'));
ok('只有一个地图引擎文件', fs.existsSync(path.join(root, 'js/map.js')) &&
  !['js/map-osm.js', 'js/map-google.js', 'js/map-provider.js']
    .some((f) => fs.existsSync(path.join(root, f))));
ok('CSS 定义了瓦片、标记针与署名样式',
  css.includes('.map-tile') && css.includes('.marker__pin') && css.includes('.map__credit'));
ok('标记针按针尖锚定（translate(-50%, -100%)）',
  /\.marker__pin\s*\{[^}]*translate\(-50%,\s*-100%\)/.test(css));

/* ---------- 5. JS 用到的关键 class 在 CSS 中有定义 ---------- */
console.log('\n[css]');
const usedClasses = new Set();
const plainClass = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
for (const m of js.matchAll(/class="([^"]*)"/g)) {
  if (/['+$]/.test(m[1])) continue; // 跳过运行时拼接的 class 字符串
  m[1].split(/\s+/).filter((c) => plainClass.test(c)).forEach((c) => usedClasses.add(c));
}
const cssMissing = [...usedClasses].filter((c) =>
  !new RegExp('\\.' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w-])').test(css));
ok('JS 拼接的 class 都在 CSS 中定义', cssMissing.length === 0, cssMissing.join(', '));
ok('地图容器禁用了浏览器默认手势（自绘拖动）', /\.map\s*\{[^}]*touch-action:\s*none/.test(css));
ok('瓦片与标记都用 px 绝对定位（不再靠 CSS 缩放，避免偏移）',
  !css.includes('scale(var(--inv') && /\.marker\s*\{[^}]*position:\s*absolute/.test(css));

/* ---------- 6. 可访问性 ---------- */
console.log('\n[a11y]');
const iconBtns = [...html.matchAll(/<button class="icon-btn[^>]*>/g)].map((m) => m[0]);
ok('图标按钮都有 aria-label', iconBtns.every((b) => b.includes('aria-label')), iconBtns.length + ' 个按钮');
ok('底栏使用 role=tablist', html.includes('role="tablist"'));
ok('弹层使用 role=dialog', html.includes('role="dialog"'));
ok('toast 使用 aria-live', html.includes('aria-live="polite"'));

console.log('\n' + (failed === 0 ? '全部通过 ✅' : failed + ' 项失败 ❌') + '\n');
process.exit(failed === 0 ? 0 : 1);
