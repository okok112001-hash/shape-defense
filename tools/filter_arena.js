'use strict';
/* 정화 필터 안 A·B·C 를 시험장(tools/arena.js)에서 따로 재기 (2026-12-20).
   A(n): n 개 이음부터 2개까지의 공격 속도 감소만 없앰 (영웅 n=2, 전설 n=1). core FILT.b = 0
   B(n): A + n 개 이음부터 (3−n) 개 더 이은 것으로 침 (n+1 개부터 +25% 씩). core FILT.b = 1 (지금 구현)
   C(m): 부식·봉쇄·망령 블록 지속 −m% (blkCut)
   판: aligned = 게임과 같은 무작위 판(m3Fill)을 정렬 장치(boardAlign, 필터를 반영해 가장 좋게)로 맞춘 판 = 사람이 제 종류 블록을 다 이은 판 (무기마다 이음 수가 다름, 1·2개도 나옴)
       fixed5 = 예산 기준 판 (무기마다 5개 이음, T47h). A 는 여기서 0 이라 B 만.
   C 는 부식체·봉쇄체(jammer)·망령체 웨이브를 fixed5 판 + 가상 플레이어(1초에 블록 하나)로 재고, 보스가 11종 중 무작위라 셋의 합 / 11 = 웨이브 하나의 기댓값.
   환산: 다섯 칸 모두 가짜 공격력 +25/100/300% 의 M* 꺾은선 = "모든 무기 공격력 +몇 %어치" (기지 예산 단위, sp_arena.js 와 같음).
   사용: node tools/filter_arena.js [--seeds 8] [--wn 10] [--teams a,b] [--tag 이름]  → tools/filter_arena_<태그>.json/.txt */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const A = require('./arena.js');
const FAKE_D = [0.25, 1, 3];
const TEAMS = { a: ['blaster', 'shotgun', 'laser', 'pulse', 'tesla'], b: ['rail', 'mortar', 'acid', 'shotgun', 'pulse'] };
// 변형: g = 필터 등급 (2 영웅 n=2, 3 전설 n=1), b = FILT.b, c = blkCut (필터 없이 따로)
const VAR = { hA: { g: 2, b: 0 }, hB: { g: 2, b: 1 }, lA: { g: 3, b: 0 }, lB: { g: 3, b: 1 }, c50: { c: 0.5 }, c100: { c: 1 }, r2: { h: 2 }, r4: { h: 4 }, r8: { h: 8 },
  p0: { g: 0, b: 0 }, p1: { g: 1, b: 0 }, p2: { g: 2, b: 0 }, p3: { g: 3, b: 0 } };   // r = 물길 잔류 초만 (D), p = 지금 정화 필터 등급 그대로
const SCN = {
  aligned: { boss: 'giant', mv: 0, keys: ['hA', 'hB', 'lA', 'lB'], align: 1 },
  fixed5: { boss: 'giant', mv: 1, keys: ['hB', 'lB'] },
  corrode: { boss: 'corrode', mv: 1, keys: ['c50', 'c100'] },
  jammer: { boss: 'jammer', mv: 1, keys: ['c50', 'c100'] },
  ghost: { boss: 'ghost', mv: 1, keys: ['c50', 'c100'] },
  jumble: { boss: 'jumble', mv: 1, keys: [] },
  stone: { boss: 'stone', mv: 1, keys: [] },
};
// --keys 로 장면마다 잴 변형을 바꿈 (예: --keys r2,r4,r8)
function spec(Core, j) {
  const team = TEAMS[j.team], sc = SCN[j.scn], vr = VAR[j.key];
  return { team, wn: j.wn, v: 'mix', boss: sc.boss, links: 5, mv: sc.mv,
    add: (C, S) => {
      C.FILT.b = vr && vr.b != null ? vr.b : 1;
      for (let k = 0; k < 5; k++) S.slots[k].parts = [null, null, null];
      if (j.key.startsWith('f')) for (let k = 0; k < 5; k++) { S.slots[k].parts[0] = { id: '_pa' + j.key.slice(1), g: 3 }; C.dirty(S.slots[k]); }
      S.base.parts = [vr && vr.g != null ? { id: 'filter', g: vr.g } : vr && vr.c ? { id: '_c' + Math.round(vr.c * 100), g: 3 } : vr && vr.h ? { id: '_h' + vr.h, g: 3 } : null, null, null, null]; C.bdirty();
      for (const w of S.slots) C.dirty(w);
      if (sc.align) { C.m3Fill(S.m3, 0); C.boardAlign(S.m3); }
    } };
}
if (!isMainThread) {
  const Core = A.init(process.env.BENCH_CORE);
  for (const d of FAKE_D) Core.PARTS['_pa' + d] = { name: 'fake', min: 0, v: [d, d, d, d], ap: (s, v) => { s.dmgPct += v; } };
  for (const h of [2, 4, 8]) Core.PARTS['_h' + h] = { base: true, name: 'fakeH', min: 0, v: [h, h, h, h], ap: (s, v) => { s.pipeHold = v; } };
  for (const c of [50, 100]) Core.PARTS['_c' + c] = { base: true, name: 'fakeC', min: 0, v: [c, c, c, c], ap: (s, v) => { s.blkCut = v / 100; } };
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    if (j.keys) SCN[j.scn].keys = j.keys;
    const r = A.findM(spec(Core, j), j.seeds);
    parentPort.postMessage(Object.assign({}, j, { lnM: r.lnM, fail: r.fail }));
  });
} else {
  const args = process.argv.slice(2), val = (f, d) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : d; };
  const N = +val('--seeds', 8), WN = +val('--wn', 10), TS = val('--teams', 'a,b').split(','), TAG = val('--tag', 'w' + WN), SC = val('--scn', Object.keys(SCN).join(',')).split(','), KS = val('--keys', '');
  if (KS) for (const k of SC) SCN[k].keys = KS.split(',');
  const seeds = Array.from({ length: N }, (_, i) => i + 1), jobs = [];
  for (const team of TS) for (const scn of SC) for (const key of ['none', ...FAKE_D.map((d) => 'f' + d), ...SCN[scn].keys]) jobs.push({ team, scn, key, wn: WN, seeds, keys: SCN[scn].keys });
  const out = [], t0 = Date.now(); let next = 0, done = 0;
  const finish = () => {
    const R = {}, L = [`정화 필터 시험장 (tools/filter_arena.js) 웨이브 ${WN}, 시드 ${N}, ${((Date.now() - t0) / 60000).toFixed(1)}분`, '단위: 모든 무기 공격력 +%어치 (기지 파츠 영웅 예산 12, 전설 30)'];
    for (const team of TS) {
      R[team] = {}; L.push(`팀 ${team}: ${TEAMS[team].join(',')}`);
      for (const scn of SC) {
        const g = (k) => { const o = out.find((x) => x.team === team && x.scn === scn && x.key === k); return o && !o.fail ? o.lnM : NaN; };
        const b = g('none'), Pt = [[0, 0], ...FAKE_D.map((d) => [Math.log(1 + d), g('f' + d) - b])];
        const eq = (y) => { for (let i = 0; i < Pt.length - 1; i++) if (y <= Pt[i + 1][1] || i === Pt.length - 2) { const s = (Pt[i + 1][1] - Pt[i][1]) / (Pt[i + 1][0] - Pt[i][0]); return (Math.exp(Pt[i][0] + (y - Pt[i][1]) / s) - 1) * 100; } };
        R[team][scn] = {}; for (const k of SCN[scn].keys) { const y = g(k) - b; R[team][scn][k] = { lnR: y, eq: eq(y) }; }
        L.push(`  ${scn.padEnd(8)} ` + SCN[scn].keys.map((k) => `${k} ${R[team][scn][k].eq.toFixed(1)}`).join('  '));
      }
    }
    console.log(L.join('\n'));
    fs.writeFileSync(path.join(__dirname, `filter_arena_${TAG}.json`), JSON.stringify({ WN, N, TS, SC, R, raw: out }, null, 1));
    fs.writeFileSync(path.join(__dirname, `filter_arena_${TAG}.txt`), L.join('\n') + '\n');
  };
  const nw = Math.min(os.cpus().length - 1, 6, jobs.length);
  for (let i = 0; i < nw; i++) {
    const wk = new Worker(__filename);
    const feed = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else wk.postMessage(null); };
    wk.on('message', (r) => { out.push(r); done++; if (done % 5 === 0) process.stderr.write(`[${done}/${jobs.length}] `); if (done === jobs.length) finish(); feed(); });
    feed();
  }
}
