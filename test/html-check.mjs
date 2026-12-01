/* 一次性校验脚本：HTML 结构 + CSS 类覆盖（不参与交付，可删除） */
import fs from 'node:fs';

const html = fs.readFileSync('index.html', 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const css = fs.readFileSync('css/styles.css', 'utf8');

const VOID = new Set(['meta', 'link', 'br', 'hr', 'img', 'input', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);
const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(\/?)>/g;
let m;
const stack = [];
const errors = [];
while ((m = re.exec(html))) {
  const close = m[1];
  const tag = m[2].toLowerCase();
  const selfClose = m[4];
  if (VOID.has(tag) || selfClose) continue;
  if (!close) stack.push(tag);
  else {
    const last = stack.pop();
    if (last !== tag) errors.push(`mismatch: </${tag}> vs <${last}>`);
  }
}
if (stack.length) errors.push('unclosed: ' + stack.join(','));
console.log(errors.length ? 'HTML 结构问题:\n' + errors.slice(0, 10).join('\n') : 'HTML 标签配对正常 ✅');

const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1]);
const dup = ids.filter((v, i, a) => a.indexOf(v) !== i);
console.log('元素 id 数:', ids.length, '| 重复:', dup.join(',') || '无 ✅');

const classes = new Set();
for (const c of html.matchAll(/class="([^"]+)"/g)) c[1].split(/\s+/).filter(Boolean).forEach((x) => classes.add(x));
const missing = [...classes].filter((c) => !new RegExp('\\.' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w-])').test(css));
console.log('index.html 用到但 CSS 未定义的 class:', missing.join(', ') || '无 ✅');

/* 简单统计 */
const stat = (re2) => (html.match(re2) || []).length;
console.log('统计 | 视图:', stat(/class="view/g), '| 底部 tab:', stat(/class="tab/g), '| data-i18n:', stat(/data-i18n/g));
console.log('外部依赖:', (html.match(/https?:\/\/[^"']+/g) || []).join('\n  ') || '无（完全离线可运行）✅');
