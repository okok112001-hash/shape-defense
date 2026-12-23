'use strict';
/* 시험장 (T47a): 연결 모드 웨이브 하나를 정해진 상태로 돌려 M*(팀이 버티는 적 체력 배수) 하나를 낸다.
   입력: 웨이브 번호 wn, 무기 5종(칸 순서)과 강화 단계 lv, 웨이브 종류 v, 보스, 더할 것(ev: Core 를 받는 함수 글).
   판은 고정: 무기마다 자기 열 0~3행 = 4개 이음(공속 x1.25), 4행은 옆 열 종류라 아무 데도 안 이어진다.
   spec.links = 5 면 열 전체 = 5개 이음 (T47h, 사용자 2026-12-18: 판 거래는 실제 플레이의 평균 이음 5개 판으로, 거래 없는 기준도 같은 판으로 잰다).
   보스는 기본 거대체. 판 보스(부식·봉쇄·망령·교란·석화·황금)는 가상 플레이어가 mv 초(기본 1)마다 블록 하나를 옮겨 고정 판(4개 이음)으로 되돌린다
   (T47b, boss_sim.js 의 빔 탐색 + 망치를 가까운 돌로 끌고 가 깸. 판이 고정 판 그대로면 아무것도 안 함). 보급 상자 없음, 기지 무적.
   M*: 기지 피해 = 기준 피해 x TARGET 이 되는 적 체력 배수 (eq_lib.findM 과 같은 방식: 구간 잡기 + 이분법 + 직선 맞춤).
   기준 피해 = 같은 웨이브 번호의 평소 웨이브·거대체에서 무기 없을 때 기지 피해 (T47b: 웨이브 종류·보스와 상관없이 같은 절대 피해. 예전엔 그 상황의 무기 없을 때 피해라
   무기 없을 때 덜 새는 정예 같은 상황이 어렵게 나왔다). opt.self 면 예전처럼 그 상황의 것.
   강화 단계는 모든 무기에 같은 배수(1.05^L)라 무기끼리의 비에는 거의 상관없다(M* 만 같이 움직임).
   spec.lv 를 안 주거나 'ref' 면 보상 환산식(tools/econ.js)의 그 웨이브 기준 강화 단계(100 까지, T47c).
   모듈로 쓴다: const A = require('./arena.js'); A.init(); A.findM(spec, seeds). spec = { team, lv, wn, v, boss, mv, add, tick, post } (add(Core, S): 웨이브 앞에 상태를 바꿈, tick(Core, S, t): 한 걸음마다, post(Core, S, d, 시작 처치 수): 기지 피해를 바꿔 셈) */
const path = require('path');
const E = require('./econ.js');
let Core = null, crateP = null;
const DT = 1 / 30, CAP = 320;
const TARGET = 0.05;                              // T47b: 0.15 -> 0.05. 0.15 는 웨이브 10 에서 기지 체력 약 2개어치(이미 진 판). 0.05 = 웨이브 3 에서 기지 체력 약 1/4, 웨이브 10 에서 약 2/3 (버티기 끝자락)

function init(corePath) {
  Core = require(path.resolve(corePath || path.join(__dirname, '..', 'src', 'core.js')));
  E.init(Core);
  lvOf({ wn: 10 });                                  // 환산식을 미리 굴려 둔다 (CRATE.p 를 끄기 전에: 들어오는 재화에 보급 상자 몫이 든다)
  crateP = Core.CRATE.p; Core.CRATE.p = 0;   // 원래 값은 crateP() (환산식을 다시 쓰는 도구용, T47d)
  return Core;
}
// 강화 단계: 주면 그대로, 안 주거나 'ref' 면 환산식의 기준 (진화 무기는 안 재므로 100 까지)
function lvOf(spec) { return spec.lv == null || spec.lv === 'ref' ? Math.min(Core.CFG.maxLv, Math.round(E.refLv(spec.wn))) : spec.lv; }
// 고정 판: 열 k 의 0~(LK-1)행 = 무기 k 종류, 나머지 행 = 무기 (k+1)%5 종류 (LK = 무기마다 이음 수, 기본 4)
let LK = 4;
function fixBoard(types) {
  const b = Core.S.m3;
  for (let r = 0; r < b.R; r++) for (let c = 0; c < b.C; c++) {
    const o = b.g[r * b.C + c];
    for (const k of Object.keys(o)) if (k !== 'id') delete o[k];
    o.s = types[r < LK ? c : (c + 1) % b.C]; o.fy = 0;
  }
  b.jw = null; b.sw = null;
}
// 가상 플레이어 (T47b): 판이 고정 판(무기마다 LK 개 이음, 능력 블록 없음)에서 벗어났을 때만 움직인다.
// 값 = 무기마다 f x (0.5 + 0.25 x (min(이음, 4) − 1)) + 블록이 제 무기 열 가까이 있는 작은 값. f: 봉쇄 0, 부식 0.5, 망령 −1, 예고(부식 0.8, 망령 0.2)
// LK 개를 넘는 이음은 값에 안 쳐서, 보스가 없을 때와 같은 판을 목표로 한다 (보스끼리 비교하려고). 망치가 있으면(위험한 블록이 없을 때) 망치를 가까운 돌 쪽으로 한 칸씩.
const E25 = []; for (let i = 0; i < 25; i++) { if (i % 5 < 4) E25.push([i, i + 1]); if (i < 20) E25.push([i, i + 5]); }
function boardVal(b, S) {
  let v = 0; const g = b.g, L = Core.pipeLinks(b);
  for (let k = 0; k < 5; k++) {
    const w = S.slots[k]; if (!w) continue; const t = w.type;
    for (let i = 0; i < 25; i++) if (g[i].s === t && !g[i].st) v += 0.03 / (1 + Math.abs(i % 5 - k) + 0.4 * Math.floor(i / 5));
    const [n, cells] = L[k]; if (!n) continue;
    let f = 1;
    for (const i of cells) { const o = g[i]; if (o.sl) f = 0; else if (o.gh) f = -1; else if (o.ru) f = Math.min(f, 0.5); else if (o.ruw) f = Math.min(f, 0.8); else if (o.ghw) f = Math.min(f, 0.2); }
    v += f * (0.5 + 0.25 * (Math.min(n, LK) - 1));
  }
  return v;
}
function boardOk(b, S) {   // 고정 판 그대로인가 (움직일 일이 없나)
  const L = Core.pipeLinks(b);
  for (let k = 0; k < 5; k++) if (S.slots[k] && L[k][0] < LK) return false;
  for (const o of b.g) if (o.sl || o.gh || o.ru || o.ruw || o.ghw || o.hm || o.pt) return false;
  return true;
}
const danger = (b) => b.g.some((o) => o.sl || o.gh || o.ghw || o.ru || o.ruw);
function hammerStep(b) {   // 망치 하나를 가장 가까운 석화체 돌 옆까지 한 칸, 붙어 있으면 깬다. 움직였으면 true
  const g = b.g, nb = (i) => { const r = (i / 5) | 0, c = i % 5; return [r > 0 ? i - 5 : -1, r < 4 ? i + 5 : -1, c > 0 ? i - 1 : -1, c < 4 ? i + 1 : -1].filter((j) => j >= 0); };
  const stones = []; for (let i = 0; i < 25; i++) if (g[i].st && g[i].pt) stones.push(i);
  if (!stones.length) return false;
  let best = null;
  for (let h = 0; h < 25; h++) {
    if (!g[h].hm || g[h].st) continue;
    for (const j of nb(h)) if (stones.indexOf(j) >= 0) { Core.m3Swap(h, j); return true; }
    const prev = new Int8Array(25).fill(-1), q = [h]; prev[h] = h;   // 돌이 아닌 칸으로 너비 우선, 돌 옆 칸에 닿으면 그 길
    for (let qi = 0; qi < q.length; qi++) {
      const i = q[qi];
      if (i !== h && nb(i).some((j) => stones.indexOf(j) >= 0)) {
        let d = 0, x = i; while (prev[x] !== h) { x = prev[x]; d++; }
        if (!best || d < best.d) best = { d, from: h, to: x };
        break;
      }
      for (const j of nb(i)) if (prev[j] < 0 && !g[j].st) { prev[j] = i; q.push(j); }
    }
  }
  if (!best) return false;
  Core.m3Swap(best.from, best.to); return true;
}
function boardMove(S) {
  const b = S.m3; if (!b || !S.slots.some(Boolean) || boardOk(b, S)) return;
  if (!danger(b) && hammerStep(b)) return;
  const BW = 14, DP = 5, g = b.g;
  const can = (a) => !g[a[0]].st && !g[a[1]].st;
  const sw = (a) => { const x = g[a[0]]; g[a[0]] = g[a[1]]; g[a[1]] = x; };
  const odd = (o) => o.ru || o.sl || o.gh || o.ghw || o.ruw;
  const v0 = boardVal(b, S); let best = v0 + 0.01, m = null, beam = [{ s: [], v: v0 }];
  for (let d = 0; d < DP; d++) {
    const nx = [], had = new Set();
    for (const n of beam) {
      for (const a of n.s) sw(a);
      for (const a of E25) {
        if (!can(a) || g[a[0]].s === g[a[1]].s && !odd(g[a[0]]) && !odd(g[a[1]])) continue;
        sw(a); const v = boardVal(b, S); sw(a); nx.push({ s: n.s.concat([a]), v });
      }
      for (let i = n.s.length - 1; i >= 0; i--) sw(n.s[i]);
    }
    nx.sort((x, y) => y.v - x.v); beam = [];
    for (const x of nx) { const k = x.v.toFixed(7); if (had.has(k)) continue; had.add(k); beam.push(x); if (beam.length >= BW) break; }
    if (beam.length && beam[0].v - 0.02 * d > best) { best = beam[0].v - 0.02 * d; m = beam[0].s[0]; }
  }
  if (m) Core.m3Swap(m[0], m[1]);
}
// 한 웨이브: 기지 피해 (기지 피해 배수는 같은 웨이브끼리 같아 그대로 둠)
function runWave(spec, M, seed) {
  const team = spec.team, v = spec.v || 'mix', lv = lvOf(spec);
  LK = spec.links || 4;
  for (const k of Core.WAVE_IDS) Core.WAVES[k].p = k === v ? 1 : 0;
  Core.seed(seed);
  const pick = team && team.every(Boolean) ? team : Core.WEAPON_IDS.slice(0, 5);
  Core.newGame(520, 'pipe', pick);
  const S = Core.S;
  S.cheat = { god: true };
  S.wn = Math.max(2, spec.wn) - 1; S.wLast = null; S.bossN = 0;   // startWave 가 S.wn++ (웨이브 1 은 늘 평소라 2 부터)
  S.bossOnly = spec.boss && spec.boss !== 'none' ? spec.boss : 'giant';
  if (team) for (let k = 0; k < 5; k++) { const w = S.slots[k]; if (!team[k]) { S.slots[k] = null; continue; } w.lv = lv; w.hi = w.lv; Core.dirty(w); }
  else S.slots = [null, null, null, null, null];
  fixBoard(pick);
  Core.BAL.hpMul = () => M;
  if (spec.add) spec.add(Core, S);
  const k0 = S.kills;
  let started = false, t = 0, mt = 0;
  const MV = spec.mv == null ? 1 : spec.mv;
  for (; t < CAP; t += DT) {
    Core.step(DT);
    if (MV > 0 && (mt -= DT) <= 0) { mt = MV; boardMove(S); }
    if (!started) { started = true; S.prep.rdy = 0; }
    if (spec.tick) spec.tick(Core, S, t);   // 가상 플레이어의 행동 (T47k: 판 특별 파츠, tools/sp_arena.js)
    if (S.pendingAug || S.pendingPact) { S.pendingAug = null; S.pendingPact = null; }
    if (spec.boss === 'none') for (const e of S.enemies) if (e.boss && !e.cr && !e.dead) e.dead = true;
    if (S.prep.phase === 'rest') break;
  }
  let d = S.wr ? S.wr.d : 0;
  if (spec.post) d = spec.post(Core, S, d, k0);   // T47d: 기지 피해를 바꿔 셈 (배수진 = 최대 체력이 줄어든 몫, 피의 계약 = 처치 회복을 뺌)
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
  const T = opt.target || TARGET, nl = noneLeak(opt.self ? spec : { wn: spec.wn, v: 'mix', boss: 'giant' }, seeds), memo = new Map();
  let sims = 0;
  const f = (x) => {
    const key = x.toFixed(9); if (memo.has(key)) return memo.get(key);
    let l = 0; for (const s of seeds) l += runWave(spec, Math.exp(x), s);
    sims += seeds.length; const r = l / nl; memo.set(key, r); return r;
  };
  let x = Math.log((opt.guess || 3) * Math.pow(1.05, lvOf(spec) - 40)),   // 어림값은 강화 40 기준
     st = opt.st || Math.log(1.6), lo, hi;   // opt.st: 어림값이 가까울 때 처음 구간을 좁게 (T53d2 form_gap.js)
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
module.exports = { crateP: () => crateP, init, runWave, findM, noneLeak, fixBoard, boardMove, boardOk, lvOf, TARGET, DT, core: () => Core };
