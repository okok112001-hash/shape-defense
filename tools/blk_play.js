'use strict';
/* 판 보스를 사람처럼 대처했을 때의 부담 (사용자 2026-12-23). btab.js 의 가상 플레이어는 1초마다 가장 좋은 수로 판 전체를 다시 맞추지만,
   실제로는 능력이 걸린 블록만 떼어 놓고, 풀리면 도로 가져와 원래 판으로 되돌린다(그동안 옆 레인도 끊긴 채). 그 방식의 플레이어로 다시 잰다.
   플레이어: user = 떼어 놓기만 하고 풀리면 되돌림 / keep = 아무것도 안 함 / solve = btab.js 처럼 판 전체를 다시 맞춤 (교란체·석화체는 떼어 놓을 것이 없어 늘 이것)
   손 빠르기: rt 초 뒤에 알아채고 mt 초마다 블록 하나를 옮김
   사용: node tools/blk_play.js board [--n 200] [--rt 0.8] [--mt 0.7] [--sec 40] [--eval "Core.RUST.every=12"]
           판만 본다(빠름): 보스가 살아 있는 sec 초 동안 팀 화력(공격 속도 x 능력, 능력 없는 판 = 100%)과 옮긴 수
         node tools/blk_play.js arena [--wn 3,10] [--seeds 4] [--boss giant,corrode,…] [--style user] [--rt 0.8] [--mt 0.7] [--eval …] [--out 파일]
           시험장 M*: 세기 = 거대체의 M* / 그 보스의 M* (1.10 = 10% 셈) */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const A = require('./arena.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const NB = []; for (let i = 0; i < 25; i++) { const r = (i / 5) | 0, c = i % 5; NB.push([r > 0 ? i - 5 : -1, r < 4 ? i + 5 : -1, c > 0 ? i - 1 : -1, c < 4 ? i + 1 : -1].filter((j) => j >= 0)); }
const ab = (o) => o.ru || o.ruw ? 'ru' : o.sl ? 'sl' : o.gh || o.ghw ? 'gh' : '';

// 팀 화력: 무기마다 공격 속도 배수 x (봉쇄 0, 부식 1-cut, 망령 -1). full = 예고도 이미 걸린 것으로 침 (떼어 놓을 자리를 고를 때)
function fire(Core, S, g, full) {
  const L = Core.pipeLinks({ g, R: 5, C: 5 }); let v = 0;
  for (let k = 0; k < 5; k++) {
    if (!S.slots[k] || !L[k][0]) continue; let f = 1;
    for (const i of L[k][1]) { const o = g[i]; if (o.sl) f = Math.min(f, 0); else if (o.gh || full && o.ghw) f = -1; else if (o.ru || full && o.ruw) f = Math.min(f, 1 - Core.RUST.cut); }
    v += f * Core.pipeRate(L[k][0]);
  }
  return v;
}
// 능력이 걸린 블록이 떨어져 있나: 어느 무기와도 안 이어지고, 부식이면 같은 종류와 닿아 있지도 않음(번지므로)
function loose(Core, g, i, linked) {
  if (linked.has(i)) return false;
  if (ab(g[i]) !== 'ru') return true;
  return !NB[i].some((j) => g[j].s === g[i].s && !g[j].st);
}
const linkedOf = (Core, g) => { const s = new Set(); for (const [, cells] of Core.pipeLinks({ g, R: 5, C: 5 })) for (const i of cells) s.add(i); return s; };

function player(Core, o) {
  const P = { moves: 0, plan: [], next: 0, seen: new Map(), home: null, out: new Set(), need: [], fv: 0, ft: 0, stuck: 0 };
  const sw = (g, a, b) => { const x = g[a]; g[a] = g[b]; g[b] = x; };
  const detach = (S, g, bad) => {   // 걸린 블록만 움직여 모두 떨어질 때까지의 가장 짧은 수순 (같으면 그동안 화력이 가장 좋은 곳)
    const lim = bad.length === 1 ? 5 : bad.length === 2 ? 4 : 3; let best = null, part = null;
    const left = () => { const L = linkedOf(Core, g); let n = 0; for (let i = 0; i < 25; i++) if (ab(g[i]) && !loose(Core, g, i, L)) n++; return n; };
    const go = (d, seq) => {
      const n = left(), f = fire(Core, S, g, true);
      if (!n) { if (!best || f > best.f + 1e-9) best = { f, s: seq.slice() }; return; }
      if (seq.length && (!part || n < part.n || n === part.n && f - 0.05 * seq.length > part.f)) part = { n, f: f - 0.05 * seq.length, s: seq.slice() };
      if (!d) return;
      const L = linkedOf(Core, g);
      for (let i = 0; i < 25; i++) {
        if (!ab(g[i]) || g[i].st || loose(Core, g, i, L)) continue;
        for (const j of NB[i]) { if (g[j].st || seq.length && seq[seq.length - 1][0] === j && seq[seq.length - 1][1] === i) continue; sw(g, i, j); seq.push([i, j]); go(d - 1, seq); seq.pop(); sw(g, i, j); }
      }
    };
    for (let d = 1; d <= lim && !best; d++) { part = null; go(d, []); }
    return best || part;
  };
  const paths = (a, b) => {   // a 에서 b 로 가는 가장 짧은 길들
    const out = [], go = (i, seq) => { if (i === b) { out.push(seq); return; } const r = (i / 5) | 0, c = i % 5, R = (b / 5) | 0, C = b % 5; if (r !== R) go(i + (R > r ? 5 : -5), seq.concat([[i, i + (R > r ? 5 : -5)]])); if (c !== C) go(i + (C > c ? 1 : -1), seq.concat([[i, i + (C > c ? 1 : -1)]])); };
    go(a, []); return out;
  };
  const back = (S, g, i, to) => {   // 풀린 블록을 제자리로: 지금 떼어 놓은 다른 블록은 건드리지 않고
    let best = null;
    for (const p of paths(i, to)) {
      if (p.some(([a, b]) => ab(g[b]) || g[b].st || g[a].st)) continue;
      for (const [a, b] of p) sw(g, a, b);
      const L = linkedOf(Core, g), ok = g.every((q, k) => !ab(q) || loose(Core, g, k, L)), f = fire(Core, S, g, true);
      let hm = 0; for (let k = 0; k < 25; k++) if (g[k].id === P.home[k]) hm++;
      for (let k = p.length - 1; k >= 0; k--) sw(g, p[k][0], p[k][1]);
      if (ok && (!best || hm + f * 0.1 > best.v)) best = { v: hm + f * 0.1, s: p };
    }
    return best;
  };
  P.tick = (S, t) => {
    const b = S.m3, g = b.g; if (!P.home) P.home = g.map((q) => q.id);
    if (o.style === 'keep') return;
    if (o.style === 'solve') {   // 판 전체를 다시 맞춤: 바뀐 것을 알아챈 뒤부터 mt 초마다
      const ok = A.boardOk(b, S); if (ok) { P.next = 0; return; }
      if (!P.next) P.next = t + o.rt;
      if (t >= P.next) { const k = g.map((q) => q.id).join(); A.boardMove(S); if (g.map((q) => q.id).join() !== k) P.moves++; P.next = t + o.mt; }
      return;
    }
    const now = new Set();
    for (const q of g) if (ab(q)) { now.add(q.id); if (!P.seen.has(q.id)) { P.seen.set(q.id, t); P.plan = []; } P.out.add(q.id); }
    for (const id of [...P.seen.keys()]) if (!now.has(id)) { P.seen.delete(id); P.free = t; }
    if (t < P.next) return;
    if (!P.plan.length) {
      const L = linkedOf(Core, g), bad = [];
      for (let i = 0; i < 25; i++) if (ab(g[i]) && !loose(Core, g, i, L)) bad.push(i);
      if (bad.length) {
        if (!bad.some((i) => t - P.seen.get(g[i].id) >= o.rt)) return;   // 아직 못 알아챔
        const d = detach(S, g, bad); if (d && d.s.length) { P.plan = d.s; P.need.push(d.s.length); } else { P.stuck++; P.next = t + o.mt; return; }
      } else {
        if (t - (P.free == null ? -9 : P.free) < o.rt) return;
        for (const id of P.out) {   // 풀린 블록을 제자리로
          if (now.has(id)) continue;
          const i = g.findIndex((q) => q.id === id), to = P.home.indexOf(id);
          if (i < 0 || i === to) { P.out.delete(id); continue; }
          const d = back(S, g, i, to); if (d) { P.plan = d.s; P.out.delete(id); break; }
        }
        if (!P.plan.length && !now.size) {   // 남은 흐트러짐: 앞 칸부터 하나씩
          for (let i = 0; i < 25 && !P.plan.length; i++) if (g[i].id !== P.home[i]) { const j = g.findIndex((q) => q.id === P.home[i]); if (j >= 0) { const c = j % 5, C = i % 5; const n = c !== C && !((((j / 5) | 0) === ((i / 5) | 0)) && false) ? j + (C > c ? 1 : -1) : j - 5; P.plan = [[j, n]]; } }
        }
      }
    }
    if (P.plan.length) { const [a, c] = P.plan.shift(); const r = Core.m3Swap(a, c); if (!r.ok) P.plan = []; P.moves++; P.next = t + o.mt; }
  };
  return P;
}
// 진짜 같은 판: 무작위 25칸을 맞바꾸기로 잘 이어 놓은 것 (제 열에 가까운 모양을 조금 좋아함)
function randBoard(Core, S, rnd) {
  const b = S.m3; Core.m3Fill(b); const g = b.g, T = S.slots.map((w) => w.type);
  const val = () => { let v = 0; for (const [n] of Core.pipeLinks(b)) v += Core.pipeRate(n); for (let i = 0; i < 25; i++) { const k = T.indexOf(g[i].s); v -= 0.012 * Math.abs(i % 5 - k); } return v; };
  let v = val();
  for (let n = 0; n < 5000; n++) { const i = (rnd() * 25) | 0, j = (rnd() * 25) | 0; if (g[i].s === g[j].s) continue; const x = g[i]; g[i] = g[j]; g[j] = x; const u = val(), tp = 0.25 * Math.pow(0.02, n / 5000); if (u >= v || rnd() < Math.exp((u - v) / tp)) v = u; else { g[j] = g[i]; g[i] = x; } }
}
const STY = (boss, s) => boss === 'jumble' || boss === 'stone' ? 'solve' : s;

// 판만 보기: 죽지 않고 멈춰 선 보스 앞에서 sec 초
function boardRun(Core, boss, kind, style, o, seed) {
  let x = seed * 7919 + 13; const rnd = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
  Core.seed(seed); const pk = Core.WEAPON_IDS.slice(0, 5); Core.newGame(520, 'pipe', pk); const S = Core.S;
  S.cheat = { god: true }; S.wn = 9; S.bossOnly = boss;
  A.fixBoard(pk); if (kind === 'rand') randBoard(Core, S, rnd);
  for (const w of S.slots) { w.lv = 0; }
  const f0 = fire(Core, S, S.m3.g, false), P = player(Core, Object.assign({}, o, { style }));
  let t = 0, t0 = null, F = 0, n = 0, un = 0, casts = 0;
  const DT = 1 / 30;
  for (; t < 200; t += DT) {
    for (const e of S.enemies) if (!e.boss) e.dead = true;
    const e = S.enemies.find((q) => q.boss && !q.cr);
    if (e) { e.hp = e.maxHp; if (e.y > 60) e.spdMul = 0; }
    Core.step(DT); S.prep.rdy = 0; if (S.pendingAug) S.pendingAug = null;
    if (t0 == null && e && (e.abT != null && e.y > 0)) t0 = t;
    if (t0 == null) continue;
    P.tick(S, t);
    for (const ev of S.m3.ev) if (ev.k === 'cast') casts++; S.m3.ev.length = 0;
    F += fire(Core, S, S.m3.g, false) / f0; n++;
    if (S.m3.g.some(ab)) un++;
    if (t - t0 >= o.sec) break;
  }
  Core.seed(null);
  return { f: F / n, un: un / n, mv: P.moves, need: P.need, casts, f0 };
}

if (!isMainThread) {
  const Core = A.init(); if (workerData.ev) new Function('Core', workerData.ev)(Core);
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const seeds = Array.from({ length: j.seeds }, (_, i) => 1 + i); let P = null, last = null, bt = 0, bn = 0;
    const spec = { team: j.team, wn: j.wn, v: 'mix', lv: 40, boss: j.boss, mv: 0, links: 5,
      add: (C, S) => { P = j.boss === 'giant' ? null : player(C, { style: STY(j.boss, j.style), rt: j.rt, mt: j.mt }); bn++; },
      tick: (C, S, t) => { if (P) P.tick(S, t); S.m3.ev.length = 0; if (S.enemies.some((e) => e.boss && !e.cr && !e.dead && e.y > 0)) bt += A.DT; } };
    const r = A.findM(spec, seeds, { guess: require('./wgap.js').GUESS(j.wn) });
    parentPort.postMessage({ boss: j.boss, wn: j.wn, t: j.t, lnM: r.fail ? null : r.lnM, fail: r.fail || null, bt: bt / bn });
  });
} else if (process.argv[2] === 'board') {
  const Core = A.init(), ev = arg('eval', ''); if (ev) new Function('Core', ev)(Core);
  const N = +arg('n', 100), o = { rt: +arg('rt', 0.8), mt: +arg('mt', 0.7), sec: +arg('sec', 40) };
  const NM = { jammer: '봉쇄체', ghost: '망령체', corrode: '부식체', jumble: '교란체', stone: '석화체' }, SN = { user: '떼고 되돌림', keep: '그냥 둠', solve: '다 맞춤' };
  console.log(`판만 보기: 보스 앞 ${o.sec}초, 알아챔 ${o.rt}초, 블록 하나 ${o.mt}초, 판 ${N}개${ev ? ', ' + ev : ''}`);
  for (const kind of arg('kind', 'col,rand').split(',')) for (const boss of arg('boss', 'jammer,ghost,corrode,jumble,stone').split(',')) for (const st of arg('style', 'user,keep,solve').split(',')) {
    if (STY(boss, st) !== st && !(st === 'keep')) continue; if (kind === 'rand' && st === 'solve') continue;
    const R = []; for (let s = 1; s <= N; s++) R.push(boardRun(Core, boss, kind, st, o, s));
    const av = (f) => R.reduce((a, r) => a + f(r), 0) / N, need = R.flatMap((r) => r.need), nd = need.length ? [1, 2, 3].map((k) => Math.round(need.filter((x) => k < 3 ? x === k : x >= 3).length / need.length * 100)).join('/') : '-';
    console.log(`${kind === 'col' ? '세로줄 판' : '무작위 판'} ${NM[boss]} ${SN[st]}: 화력 ${(av((r) => r.f) * 100).toFixed(1)}%  능력 블록이 있는 시간 ${(av((r) => r.un) * 100).toFixed(0)}%  건 횟수 ${av((r) => r.casts).toFixed(1)}  옮긴 수 ${av((r) => r.mv).toFixed(1)}  떼는 데 1/2/3+수 ${nd}`);
  }
} else {
  const B = require('./btab.js'), G = require('./wgap.js'), Core = A.init(), ev = arg('eval', ''), out = arg('out', '');
  const Wj = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8')), arr = B.TEAMS.map((t) => Wj.arr && Wj.arr[G.tk(t)] || t);
  const wn = arg('wn', '3,10').split(',').map(Number), bs = arg('boss', 'giant,jammer,ghost,corrode,jumble,stone').split(','), o = { style: arg('style', 'user'), rt: +arg('rt', 0.8), mt: +arg('mt', 0.7), seeds: +arg('seeds', 4) };
  const jobs = []; for (const w of wn) for (const b of bs) for (let t = 0; t < arr.length; t++) jobs.push(Object.assign({ boss: b, wn: w, t, team: arr[t] }, o));
  const res = [], t0 = Date.now(), nW = Math.min(jobs.length, os.cpus().length); let next = 0, live = nW;
  const fin = () => {
    if (out) fs.writeFileSync(out, JSON.stringify({ o, ev, res }));
    const m = new Map(res.map((r) => [r.boss + r.wn + '|' + r.t, r]));
    console.log(`시험장, 판 5개 이음, ${JSON.stringify(o)}${ev ? ' ' + ev : ''}, ${((Date.now() - t0) / 60000).toFixed(1)}분`);
    for (const b of bs) { let s = b.padEnd(9), all = []; for (const w of wn) { const d = [], bt = []; for (let t = 0; t < arr.length; t++) { const g = m.get('giant' + w + '|' + t), x = m.get(b + w + '|' + t); if (x) bt.push(x.bt); if (g && x && g.lnM != null && x.lnM != null) d.push(g.lnM - x.lnM); } all.push(...d); const a = d.reduce((p, q) => p + q, 0) / d.length; s += `  w${w} ${Math.exp(a).toFixed(3)} (${Math.exp(Math.min(...d)).toFixed(2)}~${Math.exp(Math.max(...d)).toFixed(2)}, 보스 ${(bt.reduce((p, q) => p + q, 0) / bt.length).toFixed(0)}초)`; } console.log(s + `  합 ${Math.exp(all.reduce((p, q) => p + q, 0) / all.length).toFixed(3)}`); }
  };
  for (let k = 0; k < nW; k++) { const wk = new Worker(__filename, { workerData: { ev } }), feed = () => wk.postMessage(next < jobs.length ? jobs[next++] : null); wk.on('message', (r) => { res.push(r); if (res.length % 20 === 0) process.stderr.write(`[${res.length}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분\n`); feed(); }); wk.on('error', (e) => console.error(e)); wk.on('exit', () => { if (!--live) fin(); }); feed(); }
}
