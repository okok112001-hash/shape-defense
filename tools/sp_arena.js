'use strict';
/* 특별 파츠를 시험장에서 재기 (T47k 4, 2026-12-18): 판 특별 파츠(유격 동력기·충전 코일·순발 회로·석판 각인기·결정 배양기)는 판이 없는 벤치(item_eq.js)로 못 재서
   시험장(tools/arena.js, 연결 모드 웨이브 하나, 판 5개 이음)에서 가상 플레이어가 '제대로 썼을 때'의 행동을 흉내 내며 잰다. 기지 특별 파츠(결전의 북·철벽 문장·거인의 심장)도.
   팀: 무기 파츠는 [o0, o1, W, o2, o3] (W = 운반 무기, 가운데 칸. o = 블래스터·산탄포·레이저·전격기·펄스·저격포 중 W 아닌 앞의 넷), 기지 파츠는 BASE_TEAM.
   환산: 무기 파츠는 W 칸 가짜 공격력 +25/100/300% 의 M* 꺾은선 = "W 공격력 +몇 %어치", 기지 파츠는 다섯 칸 모두 = "모든 무기 공격력 +몇 %어치" (기지 예산 단위).
   가상 플레이어 (PLAY 표, 이름 = 파츠 id + 안):
     roamA  유격 동력기 (사용자 안 2026-12-18): 유격 무기 블록 5개는 버리고, 유격 칸과 오른쪽 칸 바로 아래 0행 두 칸을 모두 오른쪽 무기 블록으로(오른쪽 무기는 0행 두 칸 + 자기 열 1~3행 = 5개 이음,
            자기 열 4행은 유격 무기 블록), 2.9초마다 두 칸을 맞바꿈 (유격은 늘 +77%, 오른쪽 무기는 어느 자리에서든 5개 이음. 레인이 바뀌고 바꿀 때 0.2초 쉼)
     roamB  유격 동력기: 판은 그대로(자기 열은 놀림), 칸을 안 바꾸고 +77% 가 늘 켜진 것으로 침 (파츠 몫만)
     coilA  충전 코일: 6 x (1 + COIL.k) 초(지금 18초)마다 무기 바로 아래 블록을 다른 종류로 6초 끊었다가 다시 이음 (끊은 시간 x2 = 12초 동안 공속 +100%, 충전 상한 12초)
     coilB  충전 코일: 9초마다 3초 끊음 (평균은 같고 더 잦음)
     quickA 순발 회로: 늘 켜진 것으로 침 (판 손해 없이 4초마다 모양을 바꿈)
     quickB 순발 회로: 2초마다 자기 줄 끝(4행)과 오른쪽 무기 줄 끝을 맞바꿈 (두 무기가 4·5개 이음을 오감)
     slab   석판 각인기: 석판 3개를 깨서 자기 줄 끝에 붙인 판 (4행의 다른 무기 세 칸 = 석판, 그 세 무기는 4개 이음, W 는 5 + 3 x SLAB_N)
     cryst  결정 배양기: 할 일 없음 (판 그대로, 결정이 번짐)
     clutchA·B·C 사신의 서약: 보스가 나타나고 2·6·12초 뒤에 운반 칸 둘을 함께 켬 (clutch0 은 안 켬). 후보는 환경변수 CLUTCH_CAND
     rally·wall·heart 기지 특별 파츠 (heart 는 기지 무적이라 체력 90% 이상이 늘 켜짐 = 위 끝)
   사용: node tools/sp_arena.js 무기[,무기…]|all 안[,안…] [--seeds 6] [--wn 10] [--v mix] [--boss giant] [--tag 이름]
        node tools/sp_arena.js base rally,wall,heart
   결과: tools/sp_arena_<태그>.json, 화면에 표 */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const A = require('./arena.js');
const FAKE_D = [0.25, 1, 3];
const POOL = ['blaster', 'shotgun', 'laser', 'tesla', 'pulse', 'rail', 'mortar', 'acid'];
const BASE_TEAM = ['blaster', 'shotgun', 'laser', 'pulse', 'tesla'];
// X2 팀 (part_arena.js 와 비슷하게 W 두 칸 운반): [A, W, B, W, C], A·B·C = 블래스터·산탄포·전격기·펄스 중 W 아닌 앞의 셋 (서로 달라야 판 블록이 안 붙음. 레이저가 끼면 레이저 레인이 병목이라 블래스터 운반의 가짜 공격력 +100%·+300% 가 같게 나옴.
// 레이저 운반도 같은 까닭으로 못 잼 = ntable.js 처럼 I5 가 필요하나 판 플레이와 안 맞음), 운반 칸 1·3, 짝(옆 무기) = 바깥 칸 0·4.
// (섞인 팀 가운데 칸 하나로는 블래스터·레이저가 자기 레인을 이미 다 잡아 가짜 공격력 +100% 와 +300% 가 같게 나와 환산이 안 됐음)
const CAR = [[1, 0], [3, 4]];

function teamOf(W) { if (W === 'base') return BASE_TEAM.slice(); const f = ['blaster', 'shotgun', 'tesla', 'pulse'].filter((x) => x !== W); return [f[0], W, f[1], W, f[2]]; }   // 바깥 세 칸은 서로 다른 무기 (같은 종류 열이 붙어 한 덩어리가 되지 않게)
const setPart = (C, w, id) => { w.parts[0] = { id, g: 3 }; C.dirty(w); };
const carryOn = (C, S, id) => { for (const [c] of CAR) setPart(C, S.slots[c], id); };
const carries = (S, id) => S.slots.filter((w) => w && w.parts[0] && w.parts[0].id === id);
const basePart = (C, S, id) => { S.base.parts[0] = { id, g: 3 }; C.bdirty(); S.wallN = C.bstats().wall; };
// 가상 플레이어. add(C, S, team, st) 는 판마다 웨이브 앞(판 고정 뒤), tick(C, S, t, team, st) 은 한 걸음마다. st 는 판마다 새로
const PLAY = {
  roamA: { add: (C, S, tm) => { carryOn(C, S, 'roam'); const g = S.m3.g; for (const [c, p] of CAR) { g[c].s = tm[p]; g[20 + p].s = tm[c]; } },   // 사용자 안: 운반 칸·짝 칸 바로 아래 0행을 모두 짝 블록으로 (짝은 0행 둘 + 자기 열 1~3행 = 5개 이음, 자기 열 4행은 유격 무기 블록 = 버림)
    tick: (C, S, t, tm, st) => { if (t >= st.nx) { st.nx += 2.9; for (const [c, p] of CAR) C.swapSlots(c, p); } } },
  roamB: { add: (C, S) => carryOn(C, S, 'roam'), tick: (C, S) => { for (const w of carries(S, 'roam')) w.mvT = C.ROAM.t; } },
  coilA: { add: (C, S) => carryOn(C, S, 'coil'), tick: (C, S, t, tm) => coilT(S, t, tm, 6 * (1 + C.COIL.k), 6) },
  coilB: { add: (C, S) => carryOn(C, S, 'coil'), tick: (C, S, t, tm) => coilT(S, t, tm, 3 * (1 + C.COIL.k), 3) },
  quickA: { add: (C, S) => carryOn(C, S, 'quick'), tick: (C, S) => { for (const w of carries(S, 'quick')) w.qT = C.QUICK.t; } },
  quickB: { add: (C, S) => carryOn(C, S, 'quick'),
    tick: (C, S, t, tm, st) => { if (t >= st.nx) { st.nx += 2; const g = S.m3.g; for (const [c, p] of CAR) { const a = g[20 + c], b = g[20 + p], x = a.s; a.s = b.s; b.s = x; } } } },
  slab: { add: (C, S, tm) => { carryOn(C, S, 'slab'); for (const [c, p] of CAR) for (const r of [4, 3, 2].slice(0, C.PARTS.slab.v[3])) { const o = S.m3.g[r * 5 + p]; o.s = tm[c]; o.sv = tm[c]; } } },   // 석판 3개를 짝 열 2~4행에 (운반 열과 맞닿음): 운반 5 + 3 x SLAB_N, 짝 2개 이음
  cryst: { add: (C, S) => carryOn(C, S, 'cryst') },
  clutchA: clutchP(2), clutchB: clutchP(6), clutchC: clutchP(12),   // 사신의 서약: 보스가 전장에 나타난 뒤 2·6·12초에 켬 (T59)
  clutch0: { add: (C, S) => carryOn(C, S, 'clutch') },   // 안 켬 (나머지 시간의 손해만)
  rally: { add: (C, S) => basePart(C, S, 'rally') },
  wall: { add: (C, S) => basePart(C, S, 'wall') },
  heart: { add: (C, S) => basePart(C, S, 'heart') },
  medal: { add: (C, S) => basePart(C, S, 'medal') },
};
function clutchP(d, c) {   // 사신의 서약: 보스가 처음 보인 때부터 d 초 뒤에 운반 칸 둘을 함께 켠다. c = [켜는 시간, 공격력·공속 배수, 나머지 시간 %] 후보
  return { add: (C, S) => { if (c) { C.CLUTCH.t = c[0]; C.CLUTCH.m = c[1]; C.PARTS.clutch.v = [c[2], c[2], c[2], c[2]]; } carryOn(C, S, 'clutch'); }, tick: (C, S, t, tm, st) => { if (st.bt == null || t < st.bt) st.bt = S.enemies.some((e) => e.boss && !e.cr) ? t : null; if (st.bt != null && t >= st.bt + d) for (const [c] of CAR) if (C.clutchReady(c)) C.clutch(c); } };
}
if (process.env.CLUTCH_CAND) for (const [id, a] of Object.entries(JSON.parse(process.env.CLUTCH_CAND))) PLAY[id] = clutchP(a[0], a.slice(1));   // 사신의 서약 후보: {"이름": [보스 뒤 초, 켜는 시간, 배수, 나머지 %]}
function coilT(S, t, tm, per, off) {   // 충전 코일: 주기 per 초 중 앞 off 초 동안 운반 칸 바로 아래 블록을 팀에 없는 종류로
  const X = POOL.find((x) => tm.indexOf(x) < 0);
  for (const [c] of CAR) S.m3.g[c].s = (t % per) < off ? X : tm[c];
}

function spec(Core, j) {
  const team = teamOf(j.w), st = {};
  const P = PLAY[j.key];
  return { team, wn: j.wn, v: j.v, boss: j.boss, links: 5, mv: 0,
    add: (C, S) => {
      st.nx = 0;   // 판마다 처음부터 (예전엔 첫 판에서만 칸을 바꾸던 버그)
      for (let k = 0; k < 5; k++) if (S.slots[k].type !== team[k]) { const o = S.slots[k], w = C.newWeapon(team[k]); w.lv = o.lv; w.hi = o.hi; S.slots[k] = w; }   // newGame 은 겹치지 않는 5종만 받아 같은 무기 팀은 칸을 바꿔 넣는다 (part_arena.js 와 같음)
      if (j.key.startsWith('f')) { const ks = j.w === 'base' ? [0, 1, 2, 3, 4] : CAR.map((x) => x[0]); for (const k of ks) setPart(C, S.slots[k], '_pa' + j.key.slice(1)); }
      else if (P && P.add) P.add(C, S, team, st);
    },
    tick: P && P.tick ? (C, S, t) => P.tick(C, S, t, team, st) : null };
}
if (require.main !== module && isMainThread) module.exports = { spec, PLAY, teamOf };   // 검사용
else if (!isMainThread) {
  const Core = A.init(process.env.BENCH_CORE);
  for (const d of FAKE_D) Core.PARTS['_pa' + d] = { name: 'fake', min: 0, v: [d, d, d, d], ap: (s, v) => { s.dmgPct += v; } };
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    if (j.ev) (new Function('Core', j.ev))(Core);
    const r = A.findM(spec(Core, j), j.seeds);
    parentPort.postMessage(Object.assign({}, j, { lnM: r.lnM, fail: r.fail }));
  });
} else {
  const args = process.argv.slice(2), val = (f, d) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : d; };
  const WS = args[0] === 'all' ? POOL.slice() : args[0].split(',');
  const PS = args[1].split(',');
  for (const p of PS) if (!PLAY[p]) { console.error('모르는 안 ' + p); process.exit(1); }
  const EV = val('--ev', ''), N = +val('--seeds', 6), WN = +val('--wn', 10), V = val('--v', 'mix'), BOSS = val('--boss', 'giant'), TAG = val('--tag', args[0] + '_' + args[1].replace(/,/g, '-'));
  const seeds = Array.from({ length: N }, (_, i) => i + 1);
  const jobs = [];
  for (const w of WS) for (const key of ['none', ...FAKE_D.map((d) => 'f' + d), ...PS]) jobs.push({ w, key, wn: WN, v: V, boss: BOSS, seeds, ev: EV });
  const out = [], t0 = Date.now(); let next = 0, done = 0;
  const nw = Math.min(os.cpus().length, 4, jobs.length);
  const finish = () => {
    const R = {};
    const lines = [`특별 파츠 시험장 (tools/sp_arena.js) 웨이브 ${WN} ${V}, 보스 ${BOSS}, 시드 ${N}, 판 5개 이음${EV ? ', ev ' + EV : ''}, ${((Date.now() - t0) / 60000).toFixed(1)}분`];
    lines.push('단위: 무기 파츠 = 그 무기 공격력 +%어치, 기지 = 모든 무기 공격력 +%어치');
    lines.push('무기'.padEnd(9) + PS.map((p) => p.padStart(8)).join(''));
    for (const w of WS) {
      const g = (k) => { const o = out.find((x) => x.w === w && x.key === k); return o && !o.fail ? o.lnM : NaN; };
      const b = g('none'), Pt = [[0, 0], ...FAKE_D.map((d) => [Math.log(1 + d), g('f' + d) - b])];
      const eq = (y) => { for (let i = 0; i < Pt.length - 1; i++) if (y <= Pt[i + 1][1] || i === Pt.length - 2) { const s = (Pt[i + 1][1] - Pt[i][1]) / (Pt[i + 1][0] - Pt[i][0]); return (Math.exp(Pt[i][0] + (y - Pt[i][1]) / s) - 1) * 100; } };
      R[w] = {}; for (const p of PS) { const y = g(p) - b; R[w][p] = { lnR: y, eq: eq(y) }; }
      lines.push(w.padEnd(9) + PS.map((p) => (isFinite(R[w][p].eq) ? R[w][p].eq.toFixed(1) : 'x').padStart(8)).join(''));
    }
    console.log(lines.join('\n'));
    fs.writeFileSync(path.join(__dirname, `sp_arena_${TAG}.json`), JSON.stringify({ WS, PS, WN, V, BOSS, N, EV, R, raw: out }, null, 1));
    fs.writeFileSync(path.join(__dirname, `sp_arena_${TAG}.txt`), lines.join('\n') + '\n');
  };
  for (let i = 0; i < nw; i++) {
    const wk = new Worker(__filename);
    const feed = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else wk.postMessage(null); };
    wk.on('message', (r) => { out.push(r); done++; if (done % 5 === 0) process.stderr.write(`[${done}/${jobs.length}] `); if (done === jobs.length) finish(); feed(); });
    feed();
  }
}
