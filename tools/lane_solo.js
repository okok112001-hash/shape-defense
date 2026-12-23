'use strict';
/* 자기 레인에서의 세기 (T53d1): 무기 하나만 가운데 칸에 두고 연결 모드 평소 웨이브(실제 난이도의 적 체력, 환산식의 기준 강화, 4개 이음, 거대체)를 돌려
   그 레인으로 온 일반 적을 얼마나, 얼마나 빨리 쓰러뜨리는지 본다. 격차 표(wgap.js)는 팀이 버티는 세기라 한 레인 무기의 '자기 레인을 지우는 힘'은 잘 안 보인다.
   사용: node tools/lane_solo.js [--wn 3,10] [--seeds 8] [--hp 1] ["이름|무기|core 에 실행할 글" …]  (글이 없으면 지금 수치)
         진화한 무기 (T53d2): "이름|무기|글|형태 번호:노드3+노드2" (예 "지연|mortar||1:crackb3+aftersh2+delayf1"). 액티브는 쓸 수 있을 때마다. --lv 77 로 강화 단계를 정함 */
const A = require('./arena.js'), E = require('./econ.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const Core = A.init(), HP0 = Core.BAL.hpMul, W0 = JSON.stringify(Core.WEAPONS), F = require('./form_gap.js'), K0 = {}; for (const k of F.KEEP) K0[k] = JSON.stringify(Core[k]);
const wns = arg('wn', '3,10').split(',').map(Number), seeds = +arg('seeds', 8), hpK = +arg('hp', 1);
let cs = process.argv.slice(2).filter((x) => x.includes('|')).map((x) => x.split('|'));
if (!cs.length) cs = Core.WEAPON_IDS.map((w) => [w, w, '']);
const hpAt = (n) => HP0.call(Core.BAL, 90 * n - 45) * hpK;
console.log('자기 레인의 일반 적 (평소 웨이브, 시드 ' + seeds + '): 처치 % · 화면에 들어와 쓰러질 때까지(초, 쓰러진 적) · 가장 아래까지 온 깊이 평균(0 위 ~ 1 기지) · 그 무기가 한 웨이브에 준 피해(적 체력 단위로 나눈 값)');
for (const wn of wns) {
  const M = hpAt(wn), lv = +arg('lv', Math.min(50, Math.round(E.refLv(wn))));
  console.log(`-- 웨이브 ${wn}: 적 체력 x${M.toFixed(1)}, 강화 ${lv} --`);
  for (const [nm, w, ev, sk] of cs) {
    Object.assign(Core.WEAPONS, JSON.parse(W0)); for (const k of F.KEEP) Object.assign(Core[k], JSON.parse(K0[k]));
    if (ev) new Function('Core', ev)(Core);
    let n = 0, k = 0, T = 0, dep = 0, dmg = 0; const oth = Core.WEAPON_IDS.filter((x) => x !== w).slice(0, 4), team = [oth[0], oth[1], w, oth[2], oth[3]];
    for (let s = 1; s <= seeds; s++) {
      const seen = new Map(); let S0 = null;
      A.runWave({ team, wn, v: 'mix', lv, add: (C, S) => { S0 = S; for (let i = 0; i < 5; i++) if (i !== 2) S.slots[i] = null; if (sk) { const q = S.slots[2], [f, n] = sk.split(':'); q.evo = true; q.form = +f; q.skp = 10; q.sk = {}; for (const x of (n || '').split('+').filter(Boolean)) q.sk[x.slice(0, -1)] = +x.slice(-1); C.dirty(q); } },
        tick: (C, S, t) => { F.useActs(C, S); for (const e of S.enemies) { if (e.boss || e.cr) continue; let o = seen.get(e); if (!o) { if (Math.floor(e.x / C.LW) !== 2 || e.y < 0 || e.dead) continue; seen.set(e, o = { t0: t, y: 0, tk: null }); } o.y = Math.max(o.y, e.y / C.H); o.t = t; } } }, M, s);
      for (const [e, o] of seen) { n++; if (e.hp <= 0) { k++; T += o.t - o.t0; } dep += Math.min(1, o.y); }
      dmg += S0.slots[2].dealt || 0;
    }
    console.log(`${nm.padEnd(14)} 처치 ${(100 * k / n).toFixed(0).padStart(3)}%  ${(T / Math.max(1, k)).toFixed(1).padStart(5)}초  깊이 ${(dep / n).toFixed(2)}  피해 ${(dmg / seeds / M).toFixed(0).padStart(6)}  (적 ${(n / seeds).toFixed(0)})`);
  }
}
