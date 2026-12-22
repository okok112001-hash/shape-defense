'use strict';
/* 웨이브 종류 난이도 맞추기 (T40): 연결 모드의 웨이브 하나(core PREP 의 등장 시간 60초, 30초에 보스 하나, 일반 적 절반)를 종류마다 돌려
   평소(mix) 웨이브와 기지 피해가 같아지는 세기 배수 k 를 찾는다.
   사용: node tools/wave_eq.js [--tm 300,900,1800] [--seeds 8] [--target 0.12] [--types fast,swarm,...] [--out tools/wave_eq.json] [--core 경로] [--formula] [--gap 15,4]
   --formula: core 의 지금 웨이브 세기 식(waveK)을 그대로 쓰고 k 배를 더 곱해 찾는다 (식이 맞으면 k 가 1 근처)
   팀: 무기 다섯 종 40강, 파츠·증강 없음, 4개 이음(공속 x1.25). 체력 배수 M 은 (팀, 시점)마다 평소 웨이브의 기지 피해가 무기 없을 때의 target 배가 되게 맞춘다.
   등장은 core 의 waveSpawn 을 따라 이 도구가 한다(종류·레인·무리·일렬·몰림·정예). 판·보스 능력은 없다(보스는 거대체). */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path');
const fs = require('fs');
const os = require('os');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const CORE = path.resolve(arg('core', path.join(__dirname, '..', 'src', 'core.js')));
const TEAMS = {
  A: ['laser', 'shotgun', 'mortar', 'tesla', 'pulse'],
  B: ['blaster', 'rail', 'acid', 'shotgun', 'laser'],
  C: ['pulse', 'tesla', 'rail', 'blaster', 'mortar'],
};
const DT = 1 / 60, CAP_T = 160, LV = 40;

/* ---------- 한 웨이브 ---------- */
let Core = null, ORIG = null;
function init() {
  Core = require(CORE);
  Core.CFG.waves = false;
  Core.BAL.leakMul = () => 1;
  ORIG = { spawnWeights: Core.BAL.spawnWeights, spawnRate: Core.BAL.spawnRate, baseRate: Core.BAL.baseRate };
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const EV_T = ['basic', 'runner', 'swarm', 'heavy'];
function evHp(ws, grp) { let a = 0, b = 0; for (let i = 0; i < 4; i++) { a += ws[i] * Core.ENEMIES[EV_T[i]].hp * (i === 2 ? grp : 1); b += ws[i]; } return a / b; }
// team: 무기 이름 5개 또는 null(무기 없음). v: 웨이브 종류, k: 세기 배수 (formula 면 core 식에 곱함)
// gap [every, dur]: 무기마다 평균 every 초에 한 번 dur 초 동안 꺼진다 (판 연결이 끊기거나 보스 능력에 막히는 것. 시드마다 같은 일정)
function gapPlan(seed, gap) {
  if (!gap) return null;
  const r = mulberry(seed * 104729 + 7), P = [];
  for (let i = 0; i < 5; i++) { const a = []; let t = -Math.log(1 - r()) * gap[0] * r(); while (t < CAP_T) { a.push([t, t + gap[1]]); t += gap[1] - Math.log(1 - r()) * gap[0]; } P.push(a); }
  return P;
}
function runWave(team, tm, v, k, seed, M, formula, gap) {
  Core.BAL.baseRate = ORIG.baseRate * 1.25;
  Core.seed(seed);
  Core.newGame(520);
  const S = Core.S;
  S.slots = (team || [null, null, null, null, null]).map((t) => { if (!t) return null; const w = Core.newWeapon(t); w.lv = LV; Core.dirty(w); return w; });
  S.t = tm; S.nextBoss = Infinity; S.spawnAcc = -1e9;
  Core.BAL.hpMul = () => M;
  const D = Core.WAVES[v], base = ORIG.spawnWeights(tm), SG = 4, grp = D.grp || SG;
  const ws = v === 'line' ? [base[0], base[1], 0, base[3]] : D.w || base;
  const WT = Core.PREP.spawnT, BT = Core.PREP.bossAt;
  const hp0 = ORIG.spawnRate(tm) * WT * evHp(base, SG);
  const per = v === 'line' ? 5 : v === 'elite' ? Core.ELITE_HP : 1;
  const kk = formula ? Core.waveK(v, tm) * k : k;
  const n = hp0 * kk * 0.5 / (per * evHp(ws, grp)), rate = n / WT;
  const rs = mulberry(seed * 7919 + 13);
  let lanes = null;
  if (v === 'focus') { const a = Math.floor(rs() * 5); lanes = [a]; if (rs() < 0.6) lanes.push(a === 0 ? 1 : a === 4 ? 3 : a + (rs() < 0.5 ? -1 : 1)); }
  const LW = Core.LW;
  const one = (type, lane, x, y) => { const e = Core.spawn(type, lane, x, y); if (v === 'elite') { e.hp *= Core.ELITE_HP; e.maxHp *= Core.ELITE_HP; e.r *= 1.15; e.leak *= 2; } };
  const wpick = (w) => { let s = 0; for (const x of w) s += x; let r = rs() * s; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; } return w.length - 1; };
  const spawnOne = () => {
    const type = EV_T[wpick(ws)];
    if (v === 'line') { for (let l = 0; l < 5; l++) one(type, l, (l + 0.5) * LW); return; }
    const lane = lanes ? lanes[Math.floor(rs() * lanes.length)] : Math.floor(rs() * 5);
    if (type === 'swarm') for (let q = 0; q < grp; q++) one(type, lane, (lane + 0.5) * LW + (rs() - 0.5) * 56, -10 - q * 24);
    else one(type, lane);
  };
  const GP = gapPlan(seed, gap), WS = S.slots.slice();
  let acc = 0, leak = 0, boss = false;
  const total = Math.round(CAP_T / DT);
  for (let i = 0; i < total; i++) {
    const t = i * DT;
    if (t < WT) { acc += rate * DT; while (acc >= 1) { acc -= 1; spawnOne(); } }
    if (!boss && t >= BT) { boss = true; const l = 1 + Math.floor(rs() * 3); Core.spawn('giant', l, (l + 0.5) * LW, Core.BAL.bossY * Core.H); }
    if (GP && team) for (let q = 0; q < 5; q++) S.slots[q] = GP[q].some(([a, b]) => t >= a && t < b) ? null : WS[q];
    S.spawnAcc = -1e9; S.nextBoss = Infinity; S.bossN = 0;
    Core.step(DT);
    S.over = false;
    leak += Math.max(0, S.maxHp - S.hp); S.hp = S.maxHp;
    if (t > WT + 2 && !S.enemies.some((e) => !e.dead)) break;
  }
  Core.seed(null);
  return leak;
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

/* ---------- 작업: 한 (팀, 시점) 묶음을 통째로 ---------- */
function job({ team, tm, types, seeds, target, formula, gap }) {
  const T = TEAMS[team], sd = Array.from({ length: seeds }, (_, i) => i + 1);
  const L = (tt, v, k, M) => mean(sd.map((s) => runWave(tt, tm, v, k, s, M, formula, gap)));
  // M: 평소 웨이브(k=1) 의 기지 피해 / 무기 없을 때 = target
  const none = L(null, 'mix', 1, 1);
  let lo = Math.log(0.05), hi = Math.log(400);
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (L(T, 'mix', 1, Math.exp(m)) / none > target) hi = m; else lo = m; }
  const M = Math.exp((lo + hi) / 2), ref = L(T, 'mix', 1, M);
  const out = { team, tm, M: +M.toPrecision(4), ref: +ref.toFixed(1), ratio: +(ref / none).toFixed(3), k: {} };
  for (const v of types) {
    // leak(v, k) = ref 인 k (로그 이분법). leak 는 k 에 따라 늘어난다
    let a = Math.log(0.15), b = Math.log(4);
    for (let i = 0; i < 11; i++) { const m = (a + b) / 2; if (L(T, v, Math.exp(m), M) > ref) b = m; else a = m; }
    out.k[v] = +Math.exp((a + b) / 2).toFixed(3);
  }
  return out;
}

if (!isMainThread) {
  init();
  parentPort.on('message', (j) => { if (!j) process.exit(0); parentPort.postMessage(job(j)); });
} else {
  const tms = arg('tm', '300,900,1800').split(',').map(Number);
  const types = arg('types', 'heavy,fast,swarm,focus,line,elite').split(',');
  const seeds = +arg('seeds', 8), target = +arg('target', 0.12), formula = process.argv.includes('--formula');
  const gap = arg('gap', '') ? arg('gap').split(',').map(Number) : null;
  const teams = arg('teams', Object.keys(TEAMS).join(',')).split(',');
  const outF = arg('out', path.join(__dirname, 'wave_eq.json'));
  const jobs = [];
  for (const team of teams) for (const tm of tms) jobs.push({ team, tm, types, seeds, target, formula, gap });
  const res = [], nW = Math.min(jobs.length, Math.max(1, os.cpus().length - 1));
  let next = 0, done = 0;
  const t0 = Date.now();
  for (let w = 0; w < nW; w++) {
    const wk = new Worker(__filename);
    const feed = () => { wk.postMessage(next < jobs.length ? jobs[next++] : null); };
    wk.on('message', (r) => {
      res.push(r); done++;
      console.log(`[${done}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분 팀 ${r.team} t=${r.tm} M=${r.M} 비 ${r.ratio} ` + Object.entries(r.k).map(([v, k]) => `${v} ${k}`).join(' '));
      fs.writeFileSync(outF, JSON.stringify({ formula, seeds, target, gap, res }, null, 1));
      if (done === jobs.length) {
        console.log('\n-- 평균 k (팀 평균) --');
        for (const tm of tms) { const rr = res.filter((r) => r.tm === tm); console.log(`t=${tm}  ` + types.map((v) => `${v} ${mean(rr.map((r) => r.k[v])).toFixed(3)}`).join('  ')); }
      }
      feed();
    });
    feed();
  }
}
