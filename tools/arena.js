'use strict';
/* 시험장 (T47a): 연결 모드 웨이브 하나를 정해진 상태로 돌려 M*(팀이 버티는 적 체력 배수) 하나를 낸다.
   입력: 웨이브 번호 wn, 무기 5종(칸 순서)과 강화 단계 lv, 웨이브 종류 v, 보스, 더할 것(ev: Core 를 받는 함수 글).
   판은 고정: 무기마다 자기 열 0~3행 = 4개 이음(공속 x1.25), 4행은 옆 열 종류라 아무 데도 안 이어진다.
   보스는 기본 거대체(능력 없음. 판 보스의 블록 옮기기는 T47b 에서 boss_sim.js 의 것을 옮겨 온다). 보급 상자 없음, 기지 무적.
   M*: 기지 피해 / 무기 없을 때 기지 피해 = TARGET 이 되는 적 체력 배수 (eq_lib.findM 과 같은 방식: 구간 잡기 + 이분법 + 직선 맞춤).
   강화 단계는 모든 무기에 같은 배수(1.05^L)라 무기끼리의 비에는 거의 상관없다(M* 만 같이 움직임).
   모듈로 쓴다: const A = require('./arena.js'); A.init(); A.findM(spec, seeds). spec = { team, lv, wn, v, boss, ev } */
const path = require('path');
let Core = null;
const DT = 1 / 30, CAP = 320;
const TARGET = 0.15;                              // 무기 없을 때 기지 피해의 15% 만 새는 세기 (실제 플레이는 거의 안 샘. 낮을수록 흔들림이 커서 이 값)

function init(corePath) {
  Core = require(path.resolve(corePath || path.join(__dirname, '..', 'src', 'core.js')));
  Core.CRATE.p = 0;
  return Core;
}
// 고정 판: 열 k 의 0~3행 = 무기 k 종류, 4행 = 무기 (k+1)%5 종류
function fixBoard(types) {
  const b = Core.S.m3;
  for (let r = 0; r < b.R; r++) for (let c = 0; c < b.C; c++) {
    const o = b.g[r * b.C + c];
    for (const k of Object.keys(o)) if (k !== 'id') delete o[k];
    o.s = types[r < 4 ? c : (c + 1) % b.C]; o.fy = 0;
  }
  b.jw = null; b.sw = null;
}
// 한 웨이브: 기지 피해 (기지 피해 배수는 같은 웨이브끼리 같아 그대로 둠)
function runWave(spec, M, seed) {
  const team = spec.team, v = spec.v || 'mix';
  for (const k of Core.WAVE_IDS) Core.WAVES[k].p = k === v ? 1 : 0;
  Core.seed(seed);
  const pick = team && team.every(Boolean) ? team : Core.WEAPON_IDS.slice(0, 5);
  Core.newGame(520, 'pipe', pick);
  const S = Core.S;
  S.cheat = { god: true };
  S.wn = Math.max(2, spec.wn) - 1; S.wLast = null; S.bossN = 0;   // startWave 가 S.wn++ (웨이브 1 은 늘 평소라 2 부터)
  S.bossOnly = spec.boss && spec.boss !== 'none' ? spec.boss : 'giant';
  if (team) for (let k = 0; k < 5; k++) { const w = S.slots[k]; if (!team[k]) { S.slots[k] = null; continue; } w.lv = spec.lv || 40; w.hi = w.lv; Core.dirty(w); }
  else S.slots = [null, null, null, null, null];
  fixBoard(pick);
  Core.BAL.hpMul = () => M;
  if (spec.add) spec.add(Core, S);
  let started = false, t = 0;
  for (; t < CAP; t += DT) {
    Core.step(DT);
    if (!started) { started = true; S.prep.rdy = 0; }
    if (S.pendingAug || S.pendingPact) { S.pendingAug = null; S.pendingPact = null; }
    if (spec.boss === 'none') for (const e of S.enemies) if (e.boss && !e.cr && !e.dead) e.dead = true;
    if (S.prep.phase === 'rest') break;
  }
  const d = S.wr ? S.wr.d : 0;
  Core.seed(null);
  return d;
}
const none = new Map();
function noneLeak(spec, seeds) {
  const k = [spec.wn, spec.v, spec.boss, seeds.join(',')].join('|');
  if (!none.has(k)) { let l = 0; for (const s of seeds) l += runWave(Object.assign({}, spec, { team: null }), 1, s); none.set(k, l); }
  return none.get(k);
}
// M* 찾기 (eq_lib.findM 과 같은 순서). 돌려주는 lnM, 쓴 판 수 sims
function findM(spec, seeds, opt) {
  opt = opt || {};
  const T = opt.target || TARGET, nl = noneLeak(spec, seeds), memo = new Map();
  let sims = 0;
  const f = (x) => {
    const key = x.toFixed(9); if (memo.has(key)) return memo.get(key);
    let l = 0; for (const s of seeds) l += runWave(spec, Math.exp(x), s);
    sims += seeds.length; const r = l / nl; memo.set(key, r); return r;
  };
  let x = Math.log(opt.guess || 3), st = Math.log(1.6), lo, hi;
  if (f(x) > T) { hi = x; lo = x - st; while (f(lo) > T) { hi = lo; st *= 1.5; lo -= st; if (lo < -8) return { fail: 'low', sims }; } }
  else { lo = x; hi = x + st; while (f(hi) <= T) { lo = hi; st *= 1.5; hi += st; if (hi > 20) return { fail: 'high', sims }; } }
  while (hi - lo > (opt.prec || 0.04)) { const m = (lo + hi) / 2; if (f(m) > T) hi = m; else lo = m; }
  const x0 = (lo + hi) / 2, D = 0.03, K = 2;
  // 계단 완화: x0 ± K*D 의 2K+1 점에 직선
  const xs = [], ys = [];
  for (let j = -K; j <= K; j++) { xs.push(j * D); ys.push(f(x0 + j * D)); }
  const n = xs.length, mx = 0, my = ys.reduce((a, v) => a + v, 0) / n;
  let sxx = 0, sxy = 0; for (let i = 0; i < n; i++) { sxx += xs[i] ** 2; sxy += xs[i] * (ys[i] - my); }
  const b = sxy / sxx, dx = b > 1e-6 ? Math.max(-K * D, Math.min(K * D, (T - my) / b)) : 0;
  return { lnM: x0 + dx, sims };
}
module.exports = { init, runWave, findM, noneLeak, fixBoard, TARGET, DT, core: () => Core };
