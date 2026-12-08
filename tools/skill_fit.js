'use strict';
/* 스킬 줄 세기 맞추기 (T17r). skill_eq.js 와 같은 방법(같은 무기 다섯 자루, M* 의 비 R)으로
   뿌리 R 1.5, 완성 R 3.5 가 되는 "핵심 수치의 배율 x" 를 찾는다. core.js 는 고치지 않고 노드가 능력치에 더한 몫에 x 를 곱해 본다.
   KN[줄] = [뿌리에서 곱할 능력치, 완성에서 곱할 것 [[노드 번호, 능력치], ...]]
   사용: node tools/skill_fit.js [--only blaster.0,laser] [--runs 4] [--root x 를 이미 정한 뿌리는 1 로 둠] */
const { isMainThread, parentPort } = require('worker_threads');
const B = require('./bench.js'), L = require('./eq_lib.js');
const ROOT = 1.5, FULL = 3.5, TOL = 0.02;
const KN = {
  'blaster.0': [['ratePct'], [[2, 'spray']]], 'blaster.1': [['pk'], [[2, 'gntM']]], 'blaster.2': [['turD'], [[1, 'turRate'], [2, 'turTwin']]],
  'shotgun.0': [['slug'], [[2, 'slug']]], 'shotgun.1': [['flame'], [[1, 'sea'], [2, 'dragon']]], 'shotgun.2': [['mine'], [[2, 'mineChain']]],
  'laser.0': [['holdD'], [[2, 'alwaysM']]], 'laser.1': [['prism'], [[1, 'prismUp']]], 'laser.2': [['melt'], [[1, 'melt'], [2, 'vap']]],
  'pulse.0': [['nova'], [[2, 'twinStar']]], 'pulse.1': [['orbDps'], [[2, 'orbChainD']]], 'pulse.2': [['fldDps'], [[1, 'fldVuln'], [2, 'counter']]],
  'tesla.0': [['thD'], [[1, 'efD'], [2, 'cloud']]], 'tesla.1': [['arc'], [[2, 'arcHv']]], 'tesla.2': [['ball'], [[2, 'ballBoom']]],
  'rail.0': [['carryMin'], [[1, 'carryAmp']]], 'rail.1': [['mkD'], [[2, 'crk'], [2, 'crkY']]], 'rail.2': [['bstD'], [[1, 'bstD'], [2, 'bstD']]],
  'acid.0': [['dsvD'], [[1, 'dsvD']]], 'acid.1': [['rain'], [[2, 'rain']]], 'acid.2': [['slime'], [[1, 'slime'], [2, 'rot']]],
};
B.init(); const Core = B.core();
// 노드가 능력치에 더한 몫에 x 를 곱한다 (MOD = { 'tier:field': x })
let MOD = {};
const key = (W, l) => `${W}.${l}`;
function wrap(id) {
  const [W, l] = id.split('.');
  Core.SKILLS[W].br[+l].nodes.forEach((n, t) => {
    const ap0 = n.nw.ap; n.nw.ap = (s, k, c) => {
      const b = {}; for (const m in MOD) { const [tt, f] = m.split(':'); if (+tt === t) b[f] = s[f] || 0; }
      ap0(s, k, c);
      for (const f in b) s[f] = b[f] + (s[f] - b[f]) * MOD[t + ':' + f];
    };
  });
}
function solve(m) {
  const [W, l] = m.id.split('.'), [rf, ff] = KN[m.id];
  const team = (r) => { const sk = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; sk[+l] = r; return Array.from({ length: 5 }, () => ({ t: W, p: [], a: [], evo: 1, sk })); };
  MOD = {}; const z = L.findM(team([0, 0, 0]), 'wave', 1, m.N, 0.2, 400);
  const find = (ranks, tgt, set, ok) => {
    const log = []; let g = Math.exp(z.lnM) * tgt;
    const R = (x) => { set(x); const r = L.findM(team(ranks), 'wave', 1, m.N, 0.2, g); const v = r.fail ? (r.fail === 'high' ? 99 : 0.1) : Math.exp(r.lnM - z.lnM); log.push([+x.toFixed(3), +v.toFixed(3)]); return v; };
    let x = 1, v = R(1), px = null, pv = null, e = 0.6;
    if (Math.abs(Math.log(v / tgt)) < ok) return { x: 1, R: v, log };       // 이미 충분히 가까우면 그대로
    for (let i = 0; i < 6 && Math.abs(Math.log(v / tgt)) > TOL; i++) {
      if (px) { const q = Math.log(v / pv) / Math.log(x / px); e = isFinite(q) ? Math.min(2, Math.max(0.12, q)) : 0.6; }
      px = x; pv = v; x = Math.min(12, Math.max(0.05, x * Math.exp(Math.log(tgt / v) / e))); if (x === px) break; v = R(x);
    }
    let best = log.reduce((a, q) => (Math.abs(Math.log(q[1] / tgt)) < Math.abs(Math.log(a[1] / tgt)) ? q : a)); set(best[0]);
    return { x: best[0], R: best[1], log };
  };
  const a = find([5, 0, 0], ROOT, (x) => { for (const f of rf) MOD['0:' + f] = x; }, 0.06);
  const b = find([5, 5, 1], FULL, (x) => { for (const [t, f] of ff) MOD[t + ':' + f] = x; }, 0.04);
  return { a, b };
}
if (!isMainThread) {
  for (const id in KN) wrap(id);
  parentPort.on('message', (m) => { try { parentPort.postMessage({ id: m.id, res: solve(m) }); } catch (e) { parentPort.postMessage({ id: m.id, err: String(e.stack) }); } });
} else (async () => {
  const args = process.argv.slice(2), val = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
  const only = val('--only') ? val('--only').split(',') : null, N = +(val('--runs') || 4), errs = [];
  const ids = Object.keys(KN).filter((id) => !only || only.includes(id) || only.includes(id.split('.')[0]));
  const out = await L.runJobs(__filename, ids.map((id) => ({ key: id, msg: { id, N } })), 'fit', errs);
  for (const id of ids) { const r = out.get(id); if (!r) continue; const [W, l] = id.split('.');
    console.log(`${id} ${Core.SKILLS[W].br[l].name}\n  뿌리 ${KN[id][0]} x${r.a.x} (R ${r.a.R})  ${JSON.stringify(r.a.log)}\n  완성 ${KN[id][1].map((q) => q.join(':'))} x${r.b.x} (R ${r.b.R})  ${JSON.stringify(r.b.log)}`); }
  if (errs.length) console.log(errs);
  process.exit(0);
})();
