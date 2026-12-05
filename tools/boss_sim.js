'use strict';
// 보스 세기 비교 (T30): 연결 모드 웨이브 10(평소), 무작위 무기 5종 40강, 블록을 mv 초마다 한 번 옮기는 가상 플레이어 (무기는 옮기지 않는다)
// 사용: node tools/boss_sim.js --n 128 --m 4 --mv 1.7 [--b none,giant,…] [--eval "Core.GIANT.hp=3"]
// d = 기지가 받은 피해(기지 피해 배수 뺌). 보스 없는 none 과의 차이가 그 보스의 세기. m: 적 체력 배수
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const run = (Core, boss, M, seed, MV) => {
  Core.seed(seed); const S0 = Core.newGame(520, 'pipe'), S = Core.S;
  S.cheat = { god: true }; S.wn = 9;
  for (const w of S.slots) { w.lv = 40; w.hi = 40; Core.dirty(w); }
  Core.BAL.hpMul = () => M;
  S.wd = boss === 'none' ? 'giant' : boss;
  const b = S.m3, N = 5, R = 5, types = S.slots.map(w => w.type);
  const seen = new Int32Array(25), q = new Int32Array(25); let stamp = 0;
  let blocked = null;
  const val = () => {
    let v = 0; const g = b.g;
    for (let k = 0; k < 5; k++) {
      const t = types[k], ok = (o) => o && !o.rb && !o.st && (o.s === t || o.s === 'gold');
      for (let i = 0; i < 25; i++) if (g[i].s === t && !g[i].st) v += 0.03 / (1 + Math.abs(i % 5 - k) + 0.4 * Math.floor(i / 5));
      if (!ok(g[k])) continue;
      stamp++; let h = 0, e = 0, n = 0, f = 1; q[e++] = k; seen[k] = stamp;
      while (h < e) { const i = q[h++], r = (i / 5) | 0, c = i % 5; n++; const o = g[i];
        if (o.sl) f = 0; else if (o.ru) f = Math.min(f, 0.5); else if (o.gh) f = -1; else if (o.ruw) f = Math.min(f, 0.8); else if (o.ghw) f = Math.min(f, 0.2);
        for (let d = 0; d < 4; d++) { const j = d === 0 ? (r > 0 ? i - 5 : -1) : d === 1 ? (r < 4 ? i + 5 : -1) : d === 2 ? (c > 0 ? i - 1 : -1) : (c < 4 ? i + 1 : -1);
          if (j >= 0 && seen[j] !== stamp && ok(g[j])) { seen[j] = stamp; q[e++] = j; } } }
      if (blocked === S.slots[k]) f *= 0.5;
      v += f * (0.5 + 0.25 * (n - 1));
    }
    return v;
  };
  const E = []; for (let i = 0; i < 25; i++) { if (i % 5 < 4) E.push([i, i + 1]); if (i < 20) E.push([i, i + 5]); }
  const can = (a) => !b.g[a[0]].st && !b.g[a[1]].st;
  const sw = (a) => { const x = b.g[a[0]]; b.g[a[0]] = b.g[a[1]]; b.g[a[1]] = x; };
  const BW = 14, DP = 5;
  const move = () => {   // 빔 탐색: DP 수 앞까지 보고 첫 수를 둔다
    const v0 = val(); let best = v0 + 0.01, m = null, beam = [{ s: [], v: v0 }];
    for (let d = 0; d < DP; d++) {
      const nx = [], had = new Set();
      for (const n of beam) {
        for (const a of n.s) sw(a);
        for (const a of E) { if (!can(a) || b.g[a[0]].s === b.g[a[1]].s && !(b.g[a[0]].ru || b.g[a[1]].ru || b.g[a[0]].sl || b.g[a[1]].sl || b.g[a[0]].gh || b.g[a[1]].gh || b.g[a[0]].ghw || b.g[a[1]].ghw)) continue;
          sw(a); const v = val(); sw(a); nx.push({ s: n.s.concat([a]), v }); }
        for (let i = n.s.length - 1; i >= 0; i--) sw(n.s[i]);
      }
      nx.sort((x, y) => y.v - x.v); beam = [];
      for (const x of nx) { const k = x.v.toFixed(7); if (had.has(k)) continue; had.add(k); beam.push(x); if (beam.length >= BW) break; }
      if (beam.length && beam[0].v - 0.02 * d > best) { best = beam[0].v - 0.02 * d; m = beam[0].s[0]; }
    }
    if (m) Core.m3Swap(m[0], m[1]);
  };
  const DT = 1 / 30; let mt = 0, t = 0, rate = 0, rn = 0, bt = 0, reach = 0, bossSeen = null;
  for (; t < 260; t += DT) {
    Core.step(DT);
    if (S.pendingAug || S.pendingPact) { S.pendingAug = null; S.pendingPact = null; }
    if (S.prep.phase === 'rest') break;
    if (!bossSeen) { bossSeen = S.enemies.find(e => e.boss && !e.cr) || null; if (bossSeen && boss === 'none') { bossSeen.dead = true; } }
    if (bossSeen && !bossSeen.dead) { bt += DT; let r = 0; const L = Core.pipeLinks();
      for (let k = 0; k < 5; k++) { const w = S.slots[k]; r += L[k][0] ? Core.pipeRate(L[k][0]) * (w.sz ? 0 : w.rz ? 0.5 : w.gz ? -1 : 1) : 0; } rate += r / 5; rn++;
      if (bossSeen.y + bossSeen.r * 0.3 >= 520 - 3) reach = 1; }
    { const z = S.enemies.find(e => e.sh && e.sh.up); blocked = z ? z.shW : null; }
    if ((mt -= DT) <= 0) { mt = MV; move(); }
  }
  return { d: S.wr.d / Core.BAL.leakMul(Core.tD()), bt, rate: rn ? rate / rn : 0, reach };
};
if (!isMainThread) {
  const Core = require(path.resolve(__dirname, '../src/core.js'));
  for (const k of Core.WAVE_IDS) Core.WAVES[k].p = k === 'mix' ? 1 : 0;
  Core.CRATE.p = 0;
  if (workerData.ev) new Function('Core', workerData.ev)(Core);
  parentPort.on('message', (j) => { if (!j) process.exit(0); const o = { d: 0, bt: 0, rate: 0, reach: 0 };
    for (let s = 0; s < j.n; s++) { const r = run(Core, j.boss, j.M, 1000 + s, j.MV); for (const k in o) o[k] += r[k] / j.n; }
    parentPort.postMessage(Object.assign(j, o)); });
} else {
  const MV = +arg('mv', 1), n = +arg('n', 24), Ms = arg('m', '10,20,40,80').split(',').map(Number);
  const bosses = arg('b', 'none,giant,split,summon,shield,charge,jammer,corrode,ghost,jumble,stone,gold,scale').split(',');
  const jobs = []; for (const boss of bosses) for (const M of Ms) jobs.push({ boss, M, n, MV });
  const out = []; let live = 0;
  for (let i = 0; i < 4; i++) { const w = new Worker(__filename, { workerData: { ev: arg('eval', '') } }); live++; const nx = () => w.postMessage(jobs.shift() || null);
    w.on('message', (r) => { out.push(r); nx(); }); w.on('error', (e) => { console.error(e); }); w.on('exit', () => { if (--live) return;
      for (const boss of bosses) console.log(boss.padEnd(8), Ms.map(M => { const r = out.find(o => o.boss === boss && o.M === M); return r ? `M${M}: d${r.d.toFixed(1)} t${r.bt.toFixed(0)} 연결${r.rate.toFixed(2)} 닿음${(r.reach * 100).toFixed(0)}%` : '-'; }).join(' | '));
      if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(out)); }); nx(); }
}
