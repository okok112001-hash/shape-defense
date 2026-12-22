'use strict';
/* 템포 후보 재기 (T53b1): 웨이브 길이를 바꿔도 같은 웨이브 번호의 난이도가 예전(90초)과 같은가, 웨이브가 실제로 몇 초에 끝나는가.
   M* 비 = 후보의 M* / 90초 웨이브의 M* (1 = 같음, 1 아래 = 후보가 더 어려움). 둘 다 같은 절대 기지 피해(90초 평소 웨이브 무기 없을 때 피해의 0.05)를 목표로 한다
   (한 판의 웨이브 수는 그대로라 웨이브 하나에 견딜 수 있는 기지 체력도 그대로). 보스는 돌아가며(BOSS), 팀 8개(btab.js), 강화는 환산식 기준.
   끝 = 적이 다 쓰러진 때(초), 체력 배수 M*·M* 의 0.7배·0.5배(여유 있는 판)에서. 사용: node tools/tempo.js [--seeds 4] [--waves 3,10,20] */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js'), G = require('./wgap.js');
const { TEAMS } = require('./btab.js');
const CFGS = {   // spawnT, fill, bossAt, 보스 체력 배수 (90초 때의)
  old: [90, 1, 45, 1],
  b30h1: [60, 2 / 3, 30, 1], b20h1: [60, 2 / 3, 20, 1], b15h1: [60, 2 / 3, 15, 1],
  b30h8: [60, 2 / 3, 30, 0.8], b20h8: [60, 2 / 3, 20, 0.8], b20h67: [60, 2 / 3, 20, 2 / 3], b30h67: [60, 2 / 3, 30, 2 / 3],
};
const BOSS = ['giant', 'summon', 'charge', 'split'];
if (!isMainThread) {
  const C = A.init(), HP0 = C.BAL.bossHp;
  const set = (c) => { const q = CFGS[c]; C.PREP.spawnT = q[0]; C.PREP.fill = q[1]; C.PREP.bossAt = q[2]; C.BAL.bossHp = HP0 * q[3]; };
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const seeds = Array.from({ length: j.seeds }, (_, i) => 1 + i), NL = (c) => { set(c); let l = 0; for (const s of seeds) l += A.runWave({ wn: j.wn, v: 'mix', boss: 'giant', team: null }, 1, s); return l; };
    const nlO = NL('old'), nlC = NL(j.c); set(j.c);
    const spec = { team: j.team, wn: j.wn, v: 'mix', boss: j.boss };
    // findM 의 기준 피해는 처음 부른 설정으로 기억되므로(noneLeak), 시드 묶음 글을 설정마다 다르게 하지 않고 target 으로 맞춘다
    const nlM = A.noneLeak({ wn: j.wn, v: 'mix', boss: 'giant' }, seeds);
    const r = A.findM(spec, seeds, { guess: G.GUESS(j.wn), target: A.TARGET * nlO / nlM });
    const end = r.fail ? [] : [1, 0.7, 0.5].map((k) => { let a = 0; for (const s of seeds) { let last = 0; A.runWave(Object.assign({ tick: (C2, S, t) => { last = t; } }, spec), Math.exp(r.lnM) * k, s); a += last; } return a / seeds.length; });
    parentPort.postMessage(Object.assign({ lnM: r.fail ? null : r.lnM, nl: nlC / nlO, end }, j));
  });
} else {
  A.init(); const jobs = [], res = [], W = arg('waves', '3,10,20').split(',').map(Number), seeds = +arg('seeds', 4), only = arg('only', Object.keys(CFGS).join(',')).split(',');
  for (const c of only) for (const wn of W) TEAMS.forEach((team, t) => jobs.push({ c, wn, t, team, boss: BOSS[t % BOSS.length], seeds }));
  let live = os.cpus().length, k = 0; const t0 = Date.now();
  const fin = () => {
    const ref = {}; for (const r of res) if (r.c === 'old') ref[r.wn + '|' + r.t] = r.lnM;
    const av = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    console.log('후보'.padEnd(8) + W.map((w) => ` | 웨이브${w}: M*비 (최저~최고) 끝 M*/0.7/0.5`).join(''));
    for (const c of only) console.log(c.padEnd(8) + W.map((w) => { const rs = res.filter((r) => r.c === c && r.wn === w && r.lnM != null), d = rs.map((r) => r.lnM - ref[w + '|' + r.t]);
      return ` | ${Math.exp(av(d)).toFixed(3)} (${Math.exp(Math.min(...d)).toFixed(2)}~${Math.exp(Math.max(...d)).toFixed(2)}) ${[0, 1, 2].map((i) => av(rs.map((r) => r.end[i])).toFixed(0)).join('/')} n${rs.length}`; }).join(''));
    console.log(((Date.now() - t0) / 60000).toFixed(1) + '분');
  };
  for (let i = live; i > 0; i--) { const w = new Worker(__filename); const feed = () => w.postMessage(jobs[k++] || null); w.on('message', (r) => { res.push(r); if (res.length % 16 === 0) process.stderr.write(res.length + '/' + jobs.length + ' '); feed(); }); w.on('error', (e) => console.error(e)); w.on('exit', () => { if (!--live) fin(); }); feed(); }
}
