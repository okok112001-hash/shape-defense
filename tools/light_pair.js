'use strict';
/* 넘치는 빛 (T82i3): 옆 무기에 따라 덕이 얼마나 다른가. 레이저를 맨 끝 칸에 두어 빛을 옆 무기 하나가 다 받게 하고, 그 무기만 바꿔 가며 잰다 (웨이브 20, 95강, 다른 무기는 진화만).
   값: 넘치는 빛을 찍은 팀 M* / 상시 빔까지 찍은 팀 M*, 그리고 상시 빔까지의 M* 에서 옆 무기가 1초에 쓴 빛 (적 몇 마리 몫. 남는 빛은 최대 6)과 남은 빛 가운데 쓴 몫.
   사용: node tools/light_pair.js [--seeds 2] [--types mix,swarm,elite] [--cpu 4] [--only blaster,rail] */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const A = require('./arena.js'), F = require('./form_gap.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SEEDS = Array.from({ length: +arg('seeds', 2) }, (_, i) => 1 + i), B0 = { holdb: 3, always: 1 }, B1 = { holdb: 3, always: 1, overload: 1 };
if (!isMainThread) {
  const C = A.init();
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const team = ['laser', j.W].concat(['shotgun', 'tesla', 'pulse', 'mortar'].filter((x) => x !== j.W).slice(0, 3));
    const add = (sk) => (Co, S) => { S.slots.forEach((w, k) => { w.evo = true; w.form = 0; w.skp = 10; w.sk = k ? {} : Object.assign({}, sk); Co.dirty(w); }); Co.bdirty(); };
    const M = (sk) => A.findM({ team, wn: 20, v: j.v, lv: 95, add: add(sk), tick: F.useActs }, SEEDS, { guess: 20, prec: 0.06 }).lnM, m0 = M(B0), m1 = M(B1);
    let mk = 0, us = 0, T = 0;
    for (const s of SEEDS) { let u0 = 0, bk = -1, t0 = 0; A.runWave({ team, wn: 20, v: j.v, lv: 95, add: add(B1), tick: (Co, S) => { F.useActs(Co, S); const w = S.slots[0], X = w.lx; if (!X || !S.enemies.length) return; const D = Co.stats(w), P = D.dmg * (1 + D.alwaysM) / D.cd;
      if (t0) T += Math.max(0, S.t - t0); t0 = S.t; const g = w.bk !== bk ? 6 * Co.LS.odS * (1 - Co.lightUse(X.n)) * 0.1 : 0; bk = w.bk; mk += g; us += (X.us - u0) / P; u0 = X.us; } }, Math.exp(m0), s); }
    parentPort.postMessage({ j, r: Math.exp(m1 - m0), u: us / T, p: us / mk });
  });
} else {
  const C = A.init(), WS = arg('only', '') ? arg('only').split(',') : C.WEAPON_IDS.filter((x) => x !== 'laser'), V = arg('types', 'mix,swarm,elite').split(','), J = [], R = {}; for (const W of WS) for (const v of V) J.push({ W, v });
  let live = Math.min(J.length, +arg('cpu', 4)), nx = 0;
  for (let i = live; i > 0; i--) { const w = new Worker(__filename, { argv: process.argv.slice(2) }), go = () => w.postMessage(J[nx++] || null); w.on('message', (x) => { R[x.j.W + x.j.v] = x; go(); }); w.on('error', (e) => console.error(e)); w.on('exit', () => { if (--live) return; for (const W of WS) { const L = V.map((v) => R[W + v]).filter(Boolean); console.log(C.WEAPONS[W].name.padEnd(6), '팀', Math.exp(L.reduce((a, x) => a + Math.log(x.r), 0) / L.length).toFixed(2), ' ', L.map((x) => `${x.j.v} ${x.r.toFixed(2)} (초당 ${x.u.toFixed(1)}마리 몫, 쓴 몫 ${(100 * x.p).toFixed(0)}%)`).join(' · ')); } }); go(); }
}
