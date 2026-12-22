'use strict';
/* 무기를 옮기는 이득 (T53d1): 시험장(arena.js)의 무기는 칸을 안 옮기지만, 사람은 웨이브 중에도 무기 칸끼리 바꿀 수 있다.
   보스가 나타나면 그 무기 하나를 보스가 있는 레인의 칸과 바꾸고(판도 같이 다시 이은 것으로 봄), 안 옮긴 것(wgap.json)과 견준다.
   이득이 큰 무기 = 격차 표가 낮게 보는 무기. 사용: node tools/wgap_move.js [--nt 33] [--wn 3,10] [--types mix,line] */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js'), G = require('./wgap.js');
if (!isMainThread) {
  A.init();
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const tick = (Core, S, t) => {
      if (S.mvDone && S.mvDone === S.wn) return;
      const b = S.enemies.find((e) => e.boss && !e.cr && !e.dead && e.y + e.r > 0); if (!b) return;
      Object.defineProperty(S, 'mvDone', { value: S.wn, configurable: true, writable: true, enumerable: false });
      const k = S.slots.findIndex((w) => w && w.type === j.w), to = Math.max(0, Math.min(4, Math.floor(b.x / Core.LW)));
      if (k < 0 || k === to) return;
      const q = S.slots[k]; S.slots[k] = S.slots[to]; S.slots[to] = q; A.fixBoard(S.slots.map((w) => w.type));
    };
    const r = A.findM({ team: j.team, wn: j.wn, v: j.v, lv: 40, tick }, [1, 2, 3, 4], { guess: Math.exp(j.ln0) });
    parentPort.postMessage({ w: j.w, key: j.key, d: r.fail ? null : r.lnM - j.ln0 });
  });
} else {
  const J = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8')), T = new Set(G.evenTeams(J.W, +arg('nt', 33), 0).map(G.tk)), wns = arg('wn', '3,10').split(','), ty = arg('types', 'mix,line').split(','), jobs = [], res = [];
  for (const r of J.res) { const [wn, v] = r.key.split('|'); if (wns.includes(wn) && ty.includes(v) && T.has(G.tk(r.team)) && r.lnM != null) for (const w of r.team) jobs.push({ w, key: r.key, team: r.team, wn: +wn, v, ln0: r.lnM }); }
  let next = 0, live = os.cpus().length;
  for (let i = 0; i < os.cpus().length; i++) {
    const wk = new Worker(__filename), feed = () => wk.postMessage(next < jobs.length ? jobs[next++] : null);
    wk.on('message', (r) => { res.push(r); if (res.length % 40 === 0) process.stderr.write(`[${res.length}/${jobs.length}]\n`); feed(); }); wk.on('error', (e) => console.error(e));
    wk.on('exit', () => {
      if (--live) return;
      const L = ['보스가 나타날 때 그 무기를 보스 레인으로 옮기면 팀 M* 가 몇 배 (평균 ± 표준 오차)']; const ks = [...new Set(res.map((r) => r.key))];
      for (const w of J.W) { const x = res.filter((r) => r.w === w && r.d != null).map((r) => r.d), m = x.reduce((a, b) => a + b, 0) / x.length, sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1) / x.length);
        L.push(`${G.NAME[w]}\t${Math.exp(m).toFixed(3)} ±${sd.toFixed(3)}\t` + ks.map((k) => { const y = res.filter((r) => r.w === w && r.key === k && r.d != null).map((r) => r.d); return k + ' ' + Math.exp(y.reduce((a, b) => a + b, 0) / y.length).toFixed(2); }).join('  ')); }
      fs.writeFileSync(path.join(__dirname, 'wgap_move_report.txt'), L.join('\n') + '\n'); console.log(L.join('\n'));
    });
    feed();
  }
}
