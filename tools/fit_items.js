'use strict';
/* 예산 맞추기 풀이 (T17n): 예산 0.9~1.1 밖인 항목의 수치를 계산기(value.js, 측정 보정 포함)로 1.0배가 되게 찾는다.
   node tools/fit_items.js [id[:knob] ...]   knob: v (첫째 수치, 기본), w (둘째 수치), vw (둘 다 같은 비로)
   결과는 화면에만 (core.js 는 손으로 고친다). 정수 개수인 항목은 knob 을 w 로 주거나 손으로 정한다. */
const V = require('./value.js');
const { Core } = V;
const { PARTS, AUGS } = Core;

const want = process.argv.slice(2);
function judgeAll() {
  const T = V.buildTables();
  const out = new Map();
  for (const r of T.parts) if (r.id !== 'gold') for (const g in r.g) { const x = r.g[g]; out.set(r.id + '|' + g, x.avg / V.partBudget(r, +g, T)); }
  for (const r of T.augs) for (const g in r.g) out.set(r.id + '|' + g, r.g[g].e.all / V.augBudget(r, +g, T));
  for (const r of T.base) for (const g in r.g) out.set(r.id + '|' + g, r.g[g].tot / 100 / (V.GRADE_RATIO[g] * T['base' + r.kind + 'Hero']));
  return out;
}
const defOf = (id) => PARTS[id] || AUGS[id];
const r0 = judgeAll();
const knobOf = {};
for (const a of want) { const [id, k] = a.split(':'); knobOf[id] = k || 'v'; }
const targets = [];
for (const [key, r] of r0) {
  const [id, g] = key.split('|');
  if (want.length && !knobOf[id]) continue;
  if (id === 'filter') continue;
  if (r >= 0.9 && r <= 1.1 && !want.length) continue;
  targets.push({ id, g: +g, knob: knobOf[id] || 'v', hist: [] });
}
const get = (t) => { const D = defOf(t.id); return t.knob === 'w' ? D.w[t.g] : D.v[t.g]; };
const set = (t, x) => {
  const D = defOf(t.id);
  if (t.knob === 'vw') { const f = x / D.v[t.g]; D.v[t.g] = x; D.w[t.g] *= f; }
  else if (t.knob === 'w') D.w[t.g] = x; else D.v[t.g] = x;
};
for (const t of targets) { t.x0 = get(t); if (t.knob === 'vw') t.w0 = defOf(t.id).w[t.g]; t.r0 = r0.get(t.id + '|' + t.g); if (t.knob === 'w' && !t.x0) { set(t, 5); } t.hist.push([get(t), null]); }
let r = r0;
for (let it = 0; it < 14; it++) {
  r = judgeAll();
  let left = 0;
  for (const t of targets) {
    const rr = r.get(t.id + '|' + t.g), x = get(t);
    t.hist[t.hist.length - 1][1] = rr; t.r = rr;
    if (Math.abs(Math.log(rr)) < 0.01 || t.stuck) continue;
    left++;
    let nx;
    const h = t.hist.filter((q) => q[1] > 0 && q[0] > 0);
    if (h.length >= 2) {
      const [a, b] = h.slice(-2), sl = (Math.log(b[1]) - Math.log(a[1])) / (Math.log(b[0]) - Math.log(a[0]) || 1e-9);
      nx = sl > 0.05 ? x * Math.exp(-Math.log(rr) / sl) : x / rr;
    } else nx = x / rr;
    nx = Math.max(x * 0.25, Math.min(x * 4, nx));
    if (Math.abs(nx - x) < 1e-6 * Math.max(1, x)) { t.stuck = 1; continue; }
    set(t, nx); t.hist.push([nx, null]);
  }
  if (!left) break;
}
const f2 = (x) => (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toPrecision(3));
const GR = ['일반', '희귀', '영웅', '전설'];
targets.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.g - b.g));
for (const t of targets) console.log(`${t.id.padEnd(10)} ${defOf(t.id).name.padEnd(8)} ${GR[t.g]} ${t.knob}  ${f2(t.x0)} -> ${f2(get(t))}  (x${t.r0.toFixed(2)} -> x${t.r.toFixed(3)})`);
