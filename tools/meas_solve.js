// 측정 보정을 넣은 판정 비가 1 이 되는 수치를 찾는다 (T17m). 사용: node tools/meas_solve.js id:등급:v|w:하한:상한[:i(정수)] ...  (예산 상수는 value.js 와 같게 둔다)
const V = require('./value.js');
const { Core, P, partVal, augVal, baseFSG, measK } = V;
const { PARTS, AUGS, WEAPON_IDS, WEAPONS } = Core;
const GRADE_RATIO = [0.25, 0.5, 1, 2.5], HB = { part: 0.21, aug: 0.5, basepart: 0.086, baseaug: 0.103 };
const TRADE = { glass: 1, heavy: 1, light: 1, nolimit: 1 };
const AREA_W = WEAPON_IDS.filter((t) => WEAPONS[t].cap && !WEAPONS[t].capSk);
const prem = (b, m) => (b > 0 ? 1 + 0.3 * (1 - Math.max(0, Math.min(b, m)) / b) : 1);
function ratio(id, g) {
  const isP = !!PARTS[id], D = isP ? PARTS[id] : AUGS[id];
  if (D.base || D.for === 'base') { const f = baseFSG(isP ? 'part' : 'aug', id, g, null, null, P), m = measK(id, null, g, { all: f.tot / 100 }, P); const v = m ? m.val : f.tot / 100; return { v, r: v / (GRADE_RATIO[g] * HB[isP ? 'basepart' : 'baseaug']), t: '기지' }; }
  const ws = isP ? (D.area ? AREA_W : WEAPON_IDS) : D.for === 'all' ? WEAPON_IDS : [D.for];
  const per = {}; for (const t of (isP ? WEAPON_IDS : ws)) { const e = (isP ? partVal : augVal)(id, g, t, P), m = measK(id, t, g, e, P); per[t] = m ? m.val : e.all; }
  let best = ws[0]; for (const t of ws) if (per[t] > per[best]) best = t;
  const mean = ws.reduce((a, t) => a + per[t], 0) / ws.length, pr = isP || D.for === 'all' ? prem(per[best], mean) : 1;
  const bud = GRADE_RATIO[g] * (isP ? HB.part * (TRADE[id] ? 1.3 : 1) : HB.aug) * pr;
  return { v: per[best], r: per[best] / bud, t: best };
}
for (const a of process.argv.slice(2)) {
  const [id, gs, fld, los, his, ints] = a.split(':'), g = +gs, D = PARTS[id] || AUGS[id], arr = D[fld], old = arr[g];
  const f = (x) => { arr[g] = x; return ratio(id, g).r; };
  const r0 = f(old);
  let lo = +los, hi = +his, flo = f(lo), fhi = f(hi), x;
  if ((flo - 1) * (fhi - 1) > 0) x = Math.abs(flo - 1) < Math.abs(fhi - 1) ? lo : hi;
  else { for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2, fm = f(m); if ((fm - 1) * (flo - 1) > 0) { lo = m; flo = fm; } else { hi = m; } } x = (lo + hi) / 2; }
  if (ints) { const a1 = Math.floor(x), a2 = Math.ceil(x); x = Math.abs(f(a1) - 1) <= Math.abs(f(a2) - 1) ? a1 : a2; }
  const rr = ratio(id, (arr[g] = x, g)); arr[g] = old;
  console.log(`${id} ${['일반', '희귀', '영웅', '전설'][g]} ${fld}: ${old} (x${r0.toFixed(2)}) -> ${+x.toPrecision(3)} (x${rr.r.toFixed(2)}, ${rr.t}, 가치 ${(rr.v * 100).toFixed(1)})`);
}
