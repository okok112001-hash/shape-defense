'use strict';
/* 따봉 뒤집힘 검사 (T71, 사용자 2026-12-23: 같은 등급이면 따봉이 뜬 쪽이 더 세야 한다).
   무기 하나를 정해 두고 고르는 창(증강 고르기, 대장간 파츠 고르기)에서 같은 등급의 (따봉, 안 뜬 것) 짝 가운데 안 뜬 쪽이 더 센 비율.
   값은 수치 대응표(ntable.js). 사용: node tools/fit_check.js [part|aug] */
const NT = require('./ntable.js');
const { Core: C } = require('./value.js');
const HERO = { part: 30, aug: 40 }, GRADE_RATIO = [0.25, 0.5, 1, 2.5];
function table(kind) {   // V[무기][id] = [등급마다 공격력 %어치 (없으면 null)]
  const TB = kind === 'aug' ? C.AUGS : C.PARTS, V = {};
  const ids = kind === 'aug' ? Object.keys(TB).filter((id) => TB[id].for === 'all') : C.WEAPON_PART_IDS.slice();
  for (const t of C.WEAPON_IDS) { V[t] = {}; for (const id of ids) {
    if (kind === 'part' && !C.partOn(id, t)) continue;
    const D = TB[id], a = [0, 1, 2, 3].map((g) => { if (g < (D.min || 0) || g > (D.max != null ? D.max : 3)) return null; const x = NT.valueAt(id, g, id === 'core' ? 'blaster' : t); return x ? x.val : null; });
    if (a.some((x) => x != null)) V[t][id] = a; } }
  return V;
}
function test(V, fit) {
  let on = 0, all = 0, pairs = 0, bad = 0, bad10 = 0; const ex = [];
  for (const t in V) for (let g = 0; g < 4; g++) { const c = Object.keys(V[t]).filter((id) => V[t][id][g] != null);
    for (const a of c) { all++; if (!fit(a, t, g)) continue; on++;
      for (const b of c) { if (fit(b, t, g)) continue; pairs++; const r = V[t][b][g] / V[t][a][g]; if (r > 1) bad++; if (r > 1.1) { bad10++; ex.push([r, t, g, a, V[t][a][g], b, V[t][b][g]]); } } } }
  ex.sort((a, b) => b[0] - a[0]);
  return { on: on / all, bad: bad / pairs, bad10: bad10 / pairs, ex };
}
module.exports = { table, test, HERO, GRADE_RATIO };
if (require.main === module) for (const kind of process.argv[2] ? [process.argv[2]] : ['aug', 'part']) {
  const V = table(kind), r = test(V, kind === 'aug' ? C.augFits : (C.partPicks || C.partFits)), p = (x) => (x * 100).toFixed(1) + '%';
  console.log(`${kind === 'aug' ? '증강' : '파츠'}: 따봉 비율 ${p(r.on)}, 같은 등급에서 뒤집힘 ${p(r.bad)} (10% 넘게 ${p(r.bad10)})`);
  for (const e of r.ex.slice(0, 6)) console.log(`   ${e[1]} ${C.GRADES[e[2]]}: 따봉 ${e[3]} ${e[4].toFixed(1)} < ${e[5]} ${e[6].toFixed(1)}`);
}
