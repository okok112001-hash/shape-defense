'use strict';
/* 보스·웨이브 종류 표 (T47b): 시험장(tools/arena.js)의 M* 로 보스 11종(+ 천칭, 보스 없음)과 웨이브 종류 7개의 세기를 비교한다.
   보스: 팀 8개(8종 중 5종, 무기마다 5번, 짝도 고르게) x 웨이브 3·10, 평소 웨이브, 칸 배치는 무기 격차 표(wgap.json)가 고른 가장 좋은 배치.
     판 보스는 가상 플레이어가 1초마다 블록 하나를 옮겨 고정 판(4개 이음)으로 되돌린다(arena.js boardMove).
     세기 = 보스 평균(11종, 기하)의 M* / 그 보스의 M*, 팀마다 낸 뒤 기하 평균 (1.10 = 평균 보스보다 10% 셈). 최저·최고는 팀 사이.
   웨이브 종류: 새로 재지 않고 wgap.json(팀 56개, 보스 거대체)에서. 세기 = 평소의 M* / 그 종류의 M*, 팀마다 낸 뒤 기하 평균.
   사용: node tools/btab.js [--wn 3,10] [--seeds 4] [--out tools/btab.json] [--report tools/btab_report.txt] [--resume]
         node tools/btab.js --show [json]   (측정 없이 표만) */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js');
const G = require('./wgap.js');

// 팀 8개: 무기마다 5번, 두 무기가 같이 드는 횟수 2~3번 (56개 중 고름)
const TEAMS = [
  ['blaster', 'shotgun', 'laser', 'pulse', 'tesla'], ['shotgun', 'laser', 'tesla', 'rail', 'acid'],
  ['blaster', 'shotgun', 'mortar', 'rail', 'acid'], ['blaster', 'shotgun', 'mortar', 'tesla', 'rail'],
  ['laser', 'pulse', 'mortar', 'tesla', 'acid'], ['pulse', 'mortar', 'tesla', 'rail', 'acid'],
  ['blaster', 'laser', 'pulse', 'mortar', 'rail'], ['blaster', 'shotgun', 'laser', 'pulse', 'acid'],
];
const BNAME = { none: '보스 없음', giant: '거대체', split: '분열체', summon: '소환체', jammer: '봉쇄체', shield: '방패체', jumble: '교란체', corrode: '부식체', charge: '돌격체', stone: '석화체', ghost: '망령체', gold: '황금체', scale: '천칭' };
const BOARD = ['jammer', 'jumble', 'corrode', 'stone', 'ghost', 'gold'];

const width = (s) => [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - width(s)));
const lpad = (s, n) => ' '.repeat(Math.max(0, n - width(s))) + String(s);
const gm = (xs) => Math.exp(xs.reduce((a, b) => a + b, 0) / xs.length);

function report(J, W) {
  const L = [];
  L.push(`보스·웨이브 종류 표 (T47b 시험장). 세기 = 기준 M* / 그것의 M* (1.10 = 10% 셈). 강화 ${J.lv}, 판 4개 이음 고정`);
  L.push('');
  L.push(`== 보스 (팀 ${TEAMS.length}개, 시드 ${J.seeds}개, 평소 웨이브, 기준 = 보스 11종 평균. 판 보스는 1초에 블록 하나 옮김) ==`);
  L.push(`측정 ${J.res.length}개, 걸린 시간 ${(J.ms / 60000).toFixed(1)}분 (CPU ${J.cpu}개)`);
  const ln = (b, wn, t) => { const r = J.res.find((x) => x.boss === b && x.wn === wn && x.t === t); return r && r.lnM != null ? r.lnM : null; };
  const hdr = pad('', 11) + J.wn.map((wn) => lpad('웨이브' + wn, 9) + lpad('최저', 6) + lpad('최고', 6)).join('  ');
  L.push(hdr);
  const ids = J.bosses;
  const base = {};   // [wn][t] = 보스 11종 평균 lnM
  for (const wn of J.wn) { base[wn] = {}; for (let t = 0; t < TEAMS.length; t++) { const xs = J.pool.map((b) => ln(b, wn, t)); if (xs.every((x) => x != null)) base[wn][t] = xs.reduce((a, b) => a + b, 0) / xs.length; } }
  const all = {};
  for (const b of ids) {
    let row = pad(BNAME[b] + (BOARD.indexOf(b) >= 0 ? '*' : ''), 11); all[b] = [];
    for (const wn of J.wn) {
      const d = []; for (let t = 0; t < TEAMS.length; t++) { const x = ln(b, wn, t); if (x != null && base[wn][t] != null) d.push(base[wn][t] - x); }
      if (!d.length) { row += lpad('-', 9) + lpad('', 12) + '  '; continue; }
      all[b].push(...d);
      row += lpad(gm(d).toFixed(2), 9) + lpad(Math.exp(Math.min(...d)).toFixed(2), 6) + lpad(Math.exp(Math.max(...d)).toFixed(2), 6) + '  ';
    }
    L.push(row);
  }
  L.push('* 판 보스. 보스 없음 = 보스가 나오자마자 지움(일반 적은 그대로 절반). 천칭은 평균에 안 넣음');
  { const sp = J.pool.map((b) => all[b] && all[b].length ? gm(all[b]) : null).filter((x) => x != null);
    if (sp.length) L.push(`보스 11종 세기(두 시점 합침) 최저 ${Math.min(...sp).toFixed(2)} ~ 최고 ${Math.max(...sp).toFixed(2)}`); }
  // 웨이브 종류 (wgap.json)
  const wf = path.join(__dirname, 'wgap.json');
  if (fs.existsSync(wf)) {
    const Wj = JSON.parse(fs.readFileSync(wf, 'utf8')), T = G.teams(Wj.W);
    const lnW = new Map(); for (const r of Wj.res) if (r.lnM != null) lnW.set(r.key + '|' + G.tk(r.team), r.lnM);
    L.push('');
    L.push(`== 웨이브 종류 (wgap.json 을 다시 읽음: 팀 ${T.length}개, 시드 ${Wj.seeds}개, 보스 거대체, 기준 = 평소) ==`);
    L.push(pad('', 9) + Wj.wn.map((wn) => lpad('웨이브' + wn, 9) + lpad('최저', 6) + lpad('최고', 6)).join('  '));
    for (const v of Wj.types) {
      let row = pad(G.VN[v] || v, 9);
      for (const wn of Wj.wn) {
        const d = []; for (const t of T) { const a = lnW.get(wn + '|mix|' + G.tk(t)), b = lnW.get(wn + '|' + v + '|' + G.tk(t)); if (a != null && b != null) d.push(a - b); }
        row += d.length ? lpad(gm(d).toFixed(2), 9) + lpad(Math.exp(Math.min(...d)).toFixed(2), 6) + lpad(Math.exp(Math.max(...d)).toFixed(2), 6) + '  ' : lpad('-', 9) + lpad('', 12) + '  ';
      }
      L.push(row);
    }
    L.push('웨이브 종류 세기는 T40 식(waveK)을 넣은 뒤의 값 (식이 맞으면 1). 최저·최고는 팀 사이');
  }
  return L.join('\n');
}

if (!isMainThread) {
  A.init();
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const seeds = Array.from({ length: j.seeds }, (_, i) => 1 + i);
    const r = A.findM({ team: j.team, wn: j.wn, v: 'mix', lv: j.lv, boss: j.boss, mv: 1 }, seeds, { guess: G.GUESS(j.wn) });
    parentPort.postMessage({ boss: j.boss, wn: j.wn, t: j.t, lnM: r.fail ? null : r.lnM, fail: r.fail || null, sims: r.sims });
  });
} else {
  const outF = arg('out', path.join(__dirname, 'btab.json')), repF = arg('report', path.join(__dirname, 'btab_report.txt'));
  if (process.argv.includes('--show')) { const f = process.argv[process.argv.indexOf('--show') + 1]; const J = JSON.parse(fs.readFileSync(f && !f.startsWith('--') ? f : outF, 'utf8')); console.log(report(J)); process.exit(0); }
  const Core = A.init();
  const Wj = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8'));
  const J = { wn: arg('wn', '3,10').split(',').map(Number), seeds: +arg('seeds', 4), lv: +arg('lv', 40), cpu: os.cpus().length, pool: Core.BOSS_IDS.slice(),
    bosses: Core.BOSS_IDS.concat(['scale', 'none']), res: [], ms: 0 };
  if (process.argv.includes('--resume') && fs.existsSync(outF)) { const o = JSON.parse(fs.readFileSync(outF, 'utf8')); J.res = o.res; J.ms = o.ms || 0; }
  const arr = TEAMS.map((t) => Wj.arr && Wj.arr[G.tk(t)] || t);   // 무기 격차 표가 고른 칸 배치
  const t0 = Date.now(), ms0 = J.ms, save = () => { J.ms = ms0 + Date.now() - t0; fs.writeFileSync(outF, JSON.stringify(J)); };
  const have = new Set(J.res.map((r) => r.boss + '|' + r.wn + '|' + r.t));
  const jobs = [];
  for (const wn of J.wn) for (const boss of J.bosses) for (let t = 0; t < TEAMS.length; t++) if (!have.has(boss + '|' + wn + '|' + t)) jobs.push({ boss, wn, t, team: arr[t], lv: J.lv, seeds: J.seeds });
  jobs.sort((a, b) => (BOARD.indexOf(b.boss) >= 0) - (BOARD.indexOf(a.boss) >= 0) || b.wn - a.wn);   // 오래 걸리는 것부터
  const nW = Math.min(jobs.length, J.cpu); let next = 0, done = 0, live = nW;
  const fin = () => { save(); const txt = report(J); fs.writeFileSync(repF, txt + '\n'); console.log(txt); };
  if (!jobs.length) fin();
  for (let k = 0; k < nW; k++) {
    const wk = new Worker(__filename);
    const feed = () => wk.postMessage(next < jobs.length ? jobs[next++] : null);
    wk.on('message', (r) => { J.res.push(r); done++; if (done % 10 === 0 || done === jobs.length) { process.stderr.write(`[${done}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분\n`); save(); } feed(); });
    wk.on('error', (e) => console.error(e));
    wk.on('exit', () => { if (!--live) fin(); });
    feed();
  }
}
