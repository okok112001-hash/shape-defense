'use strict';
/* 드론의 자리에 따른 세기 (T55c): 드론이 든 팀에서 드론을 칸 1·2·3 (끝·사이·가운데) 로 바꿔 놓고 (나머지 무기의 차례는 그대로) 시험장 M* 를 잰다.
   사거리를 자르기 전(zone 없음 = 전장 전체 폭)과 자른 뒤(지금)를 같은 팀·같은 자리·같은 시드로 견준다. 값 = 자른 뒤 / 자르기 전.
   사용: node tools/drone_slot.js [--base tools/wgap.json] [--n 10] [--wn 3,10] [--seeds 4] */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const fs = require('fs'), os = require('os'), path = require('path'), A = require('./arena.js'), G = require('./wgap.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
if (!isMainThread) {
  const C = A.init(), Z = C.WEAPONS.drone.zone;
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    C.WEAPONS.drone.zone = j.old ? null : Z;
    const r = A.findM({ team: j.team, wn: j.wn, v: 'mix', lv: 40 }, Array.from({ length: j.seeds }, (_, i) => 1 + i), { guess: G.GUESS(j.wn) });
    parentPort.postMessage(Object.assign(j, { lnM: r.fail ? null : r.lnM }));
  });
} else {
  const J = JSON.parse(fs.readFileSync(arg('base', path.join(__dirname, 'wgap.json')))), T = Object.values(J.arr).filter((t) => t.includes('drone')).slice(0, +arg('n', 10)), jobs = [], res = [];
  const wns = arg('wn', '3,10').split(',').map(Number);
  for (const wn of wns) T.forEach((t, k) => { for (const s of [0, 1, 2]) for (const old of [0, 1]) { const o = t.filter((x) => x !== 'drone'); o.splice(s, 0, 'drone'); jobs.push({ wn, k, s, old, team: o, seeds: +arg('seeds', 4) }); } });
  let nx = 0, live = Math.min(os.cpus().length, jobs.length);
  const gm = (x) => Math.exp(x.reduce((a, b) => a + b, 0) / x.length).toFixed(3);
  for (let i = live; i--;) {
    const w = new Worker(__filename), feed = () => w.postMessage(jobs[nx++] || null);
    w.on('message', (r) => { res.push(r); feed(); });
    w.on('exit', () => {
      if (--live) return;
      const at = (wn, k, s, old) => res.find((r) => r.wn === wn && r.k === k && r.s === s && r.old === old).lnM;
      for (const wn of wns) for (const s of [0, 1, 2]) {
        const ks = T.map((_, k) => k).filter((k) => [0, 1].every((o) => at(wn, k, s, o) != null && at(wn, k, 2, o) != null));
        console.log(`웨이브 ${wn} ${['끝 칸', '사이 칸', '가운데'][s]}: 자른 뒤 / 전 ${gm(ks.map((k) => at(wn, k, s, 0) - at(wn, k, s, 1)))}   가운데 대비 지금 ${gm(ks.map((k) => at(wn, k, s, 0) - at(wn, k, 2, 0)))} (전 ${gm(ks.map((k) => at(wn, k, s, 1) - at(wn, k, 2, 1)))})  팀 ${ks.length}`);
      }
    });
    feed();
  }
}
