'use strict';
/* 파츠를 시험장에서 웨이브 종류마다 재기 (T47j 다음, 사용자 2026-12-18): 평소 웨이브 하나로는 적이 몰리는 상황이 잘 안 나와
   최대 타격 수 같은 파츠(제한 해제기·다중 타격기)가 작게 나온다. 시험장(tools/arena.js, 연결 모드 웨이브 하나)을 웨이브 종류마다 돌려
   "운반 무기의 공격력 +몇 %어치"(eq)를 낸다. 환산: 같은 팀 운반 칸에 가짜 공격력 +25/100/300% 를 단 M* 꺾은선 (item_eq.js 와 같은 뜻).
   팀: X2 = [블래스터, W, 블래스터, W, 블래스터] 의 W 두 칸 운반, I5 = W 다섯 자루 모두 운반 (레이저는 I5, ntable.js 와 같음).
   사용: node tools/part_arena.js 무기 id:등급[,id:등급...] [--ev "Core.PARTS.spread.v[3]=6"] [--seeds 4] [--wn 10] [--waves normal,swarm,...] [--tag 이름]
         [--team w1,w2,w3,w4,w5 --carry i[,j]] = 정한 팀의 정한 칸만 운반 (박격포는 ntable.js 와 같은 섞인 팀 가운데 칸). 증강 id 도 됨 (T53d3). --waves mix@split 처럼 @ 뒤에 보스 (없으면 거대체)
   결과: 웨이브 종류마다 eq, 종류 평균(ln 을 웨이브 뽑기 무게 WAVES.p 로 평균한 eq). tools/part_arena_<태그>.json */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const A = require('./arena.js');
const FAKE_D = [0.25, 1, 3];

function spec(Core, j) {
  const team = j.team || (j.i5 ? [j.w, j.w, j.w, j.w, j.w] : ['blaster', j.w, 'blaster', j.w, 'blaster']);
  const carry = j.carry || (j.i5 ? [0, 1, 2, 3, 4] : [1, 3]);
  return { team, wn: j.wn, v: j.v.split('@')[0], boss: j.v.split('@')[1], add: (C, S) => { for (let k = 0; k < 5; k++) if (S.slots[k].type !== team[k]) { const o = S.slots[k], w = C.newWeapon(team[k]); w.lv = o.lv; w.hi = o.hi; S.slots[k] = w; }   // newGame 은 겹치지 않는 5종만 받아 같은 무기 팀은 칸을 바꿔 넣는다
    for (const k of carry) { const w = S.slots[k]; if (j.p) (C.AUGS[j.p[0]] ? w.augs : w.parts)[0] = { id: j.p[0], g: j.p[1] }; C.dirty(w); } } };
}
if (!isMainThread) {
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
  const W = args[0], items = (args[1] || '').split(',').filter(Boolean).map((x) => { const [id, g] = x.split(':'); return [id, +g]; });
  const Core = require(process.env.BENCH_CORE ? path.resolve(process.env.BENCH_CORE) : path.join(__dirname, '..', 'src', 'core.js'));
  const EV = val('--ev', ''), N = +val('--seeds', 4), WN = +val('--wn', 10), TAG = val('--tag', W);
  const WV = val('--waves') ? val('--waves').split(',') : Core.WAVE_IDS.slice();   // mix = 평소
  const team = val('--team') ? val('--team').split(',') : null, carry = val('--carry') ? val('--carry').split(',').map(Number) : null;
  const i5 = W === 'laser', seeds = Array.from({ length: N }, (_, i) => i + 1);
  const jobs = [];
  for (const v of WV) {
    const b = { w: W, i5, team, carry, wn: WN, v, seeds, ev: EV };
    jobs.push(Object.assign({ key: 'none' }, b));
    for (const d of FAKE_D) jobs.push(Object.assign({ key: 'f' + d, p: ['_pa' + d, 0] }, b));
    for (const p of items) jobs.push(Object.assign({ key: p.join(':'), p }, b));
  }
  const out = [], t0 = Date.now(); let next = 0, done = 0;
  const nw = Math.min(os.cpus().length, 4, jobs.length);
  const finish = () => {
    const R = {};
    for (const v of WV) {
      const g = (k) => (out.find((o) => o.v === v && o.key === k) || {}).lnM;
      const b = g('none'), P = [[0, 0], ...FAKE_D.map((d) => [Math.log(1 + d), g('f' + d) - b])];
      const eq = (y) => { for (let i = 0; i < P.length - 1; i++) if (y <= P[i + 1][1] || i === P.length - 2) { const s = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]); return (Math.exp(P[i][0] + (y - P[i][1]) / s) - 1) * 100; } };
      R[v] = {}; for (const p of items) { const k = p.join(':'), y = g(k) - b; R[v][k] = { lnR: y, eq: eq(y) }; }
    }
    const lines = [`파츠 시험장 (tools/part_arena.js) 무기 ${W} ${team ? team.join('-') + ':' + carry.join('-') : i5 ? 'I5' : 'X2'}, 웨이브 ${WN}, 시드 ${N}${EV ? ', ev ' + EV : ''}, ${((Date.now() - t0) / 60000).toFixed(1)}분`];
    lines.push('항목'.padEnd(14) + WV.map((v) => v.padStart(8)).join('') + '   평균');
    for (const p of items) {
      const k = p.join(':'), ys = WV.map((v) => R[v][k].eq);
      const pw = WV.map((v) => Core.WAVES[v.split('@')[0]].p), m = ys.reduce((a, y, i) => a + pw[i] * Math.log(1 + y / 100), 0) / pw.reduce((a, b) => a + b, 0);   // 실제 뽑기 무게(평소 2, 나머지 1)로 평균
      R.avg = R.avg || {}; R.avg[k] = (Math.exp(m) - 1) * 100;
      lines.push(k.padEnd(14) + ys.map((y) => y.toFixed(1).padStart(8)).join('') + R.avg[k].toFixed(1).padStart(8));
    }
    console.log(lines.join('\n'));
    fs.writeFileSync(path.join(__dirname, `part_arena_${TAG}.json`), JSON.stringify({ W, WN, N, EV, waves: WV, R, raw: out }, null, 1));
  };
  for (let i = 0; i < nw; i++) {
    const wk = new Worker(__filename);
    const feed = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else wk.postMessage(null); };
    wk.on('message', (r) => { out.push(r); done++; if (done % 5 === 0) process.stderr.write(`[${done}/${jobs.length}] `); if (done === jobs.length) finish(); feed(); });
    feed();
  }
}
