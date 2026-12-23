'use strict';
/* 보스·웨이브 종류 표 (T47b): 시험장(tools/arena.js)의 M* 로 보스 11종(+ 천칭, 보스 없음)과 웨이브 종류 7개의 세기를 비교한다.
   팀 11개(11종 중 5종, 무기마다 5번, 짝마다 2번. T53d4) x 웨이브 3·10, 칸 배치는 무기 격차 표(wgap.json)가 고른 가장 좋은 배치.
   보스: 평소 웨이브. 판 보스는 가상 플레이어가 1초마다 블록 하나를 옮겨 고정 판(4개 이음)으로 되돌린다(arena.js boardMove).
     세기 = 기준(황금체를 뺀 보스 10종 기하 평균)의 M* / 그 보스의 M*, 팀마다 낸 뒤 기하 평균 (1.10 = 10% 셈). 최저·최고는 팀 사이.
   웨이브 종류: 보스 거대체. 세기 = 평소의 M* / 그 종류의 M*.
   검사(사용자 2026-12-17): 보스는 기준 ±10% (황금체는 쉬운 보스로 둠, 천칭도 봄), 웨이브 종류도 ±10% (사용자가 메인에게 맡김). 두 시점을 합친 기하 평균으로 본다.
   사용: node tools/btab.js [--wn 3,10] [--seeds 4] [--only giant,summon,...] [--out tools/btab.json] [--report tools/btab_report.txt] [--resume]
         --only giant,focus,...: 이 보스(평소 웨이브 줄)·웨이브 종류(거대체 줄)만 다시 잰다. 나머지는 --from(기본 --out) json 그대로.
           거대체는 웨이브 종류의 보스라 거대체를 바꾸면 웨이브 종류도 다시 재야 한다. 보스를 바꾸면 기준(10종 평균)도 조금 움직인다
         --eval "Core.GIANT.hp=2": 재기 전에 core 에 실행할 글 (수치를 고치기 전에 후보를 볼 때)
         node tools/btab.js --show [json]   (측정 없이 표만) */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js');
const G = require('./wgap.js');

// 팀 11개 (T53d4: 무기 11종): 무기마다 5번, 두 무기가 같이 드는 횟수가 모두 2번. wgap.js evenTeams(…, 11, 0) 의 첫 묶음과 같아 칸 배치를 안다.
// 팀을 바꾸면 결과의 t(팀 번호)가 다른 팀을 가리키므로, 결과 파일에 팀을 같이 적고(teams) 다르면 이어 쓰지 않는다
const TEAMS = [
  ['shotgun', 'laser', 'pulse', 'tesla', 'cloud'], ['blaster', 'pulse', 'rail', 'blade', 'cloud'], ['pulse', 'tesla', 'acid', 'blade', 'drone'],
  ['shotgun', 'mortar', 'acid', 'blade', 'cloud'], ['blaster', 'laser', 'pulse', 'mortar', 'acid'], ['laser', 'mortar', 'tesla', 'rail', 'blade'],
  ['laser', 'rail', 'acid', 'drone', 'cloud'], ['shotgun', 'pulse', 'mortar', 'rail', 'drone'], ['blaster', 'shotgun', 'laser', 'blade', 'drone'],
  ['blaster', 'shotgun', 'tesla', 'rail', 'acid'], ['blaster', 'mortar', 'tesla', 'drone', 'cloud'],
];
const TSIG = TEAMS.map((t) => t.join(',')).join('|');
const sameTeams = (o) => o.teams === TSIG;
const BNAME = { none: '보스 없음', giant: '거대체', split: '분열체', summon: '소환체', jammer: '봉쇄체', shield: '방패체', jumble: '교란체', corrode: '부식체', charge: '돌격체', stone: '석화체', ghost: '망령체', gold: '황금체', scale: '천칭' };
const BOARD = ['jammer', 'jumble', 'corrode', 'stone', 'ghost', 'gold'];
const EASY = ['gold'];      // 쉬운 보스로 둠 (사용자 2026-12-17): 기준에 안 넣고 검사도 안 함
const TOL = 0.10;

const width = (s) => [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - width(s)));
const lpad = (s, n) => ' '.repeat(Math.max(0, n - width(s))) + String(s);
const gm = (xs) => Math.exp(xs.reduce((a, b) => a + b, 0) / xs.length);
const key = (r) => r.boss + '|' + r.v + '|' + r.wn + '|' + r.t;

function table(L, J, rows, refOf, label, nm, lim) {
  const ln = new Map(); for (const r of J.res) if (r.lnM != null) ln.set(key(r), r.lnM);
  L.push(pad('', 11) + J.wn.map((wn) => lpad('웨이브' + wn, 9) + lpad('최저', 6) + lpad('최고', 6)).join('  ') + lpad('합침', 7) + '  판정');
  const out = {};
  for (const row of rows) {
    let s = pad(nm(row), 11); const all = [];
    for (const wn of J.wn) {
      const d = [];
      for (let t = 0; t < TEAMS.length; t++) { const ref = refOf(wn, t, ln), x = ln.get(row.k(wn, t)); if (ref != null && x != null) d.push(ref - x); }
      all.push(...d);
      s += d.length ? lpad(gm(d).toFixed(2), 9) + lpad(Math.exp(Math.min(...d)).toFixed(2), 6) + lpad(Math.exp(Math.max(...d)).toFixed(2), 6) + '  ' : lpad('-', 9) + lpad('', 12) + '  ';
    }
    const g = all.length ? gm(all) : null; out[row.id] = g;
    s += lpad(g == null ? '-' : g.toFixed(2), 7);
    if (g != null && lim(row)) s += '  ' + (Math.abs(g - 1) <= TOL + 1e-9 ? '안' : `밖 ${g > 1 ? '+' : ''}${((g - 1) * 100).toFixed(0)}%`);
    L.push(s);
  }
  return out;
}

function report(J) {
  const L = [];
  L.push(`보스·웨이브 종류 표 (T47b 시험장). 세기 = 기준 M* / 그것의 M* (1.10 = 10% 셈). 팀 ${TEAMS.length}개, 시드 ${J.seeds}개, 강화 ${J.lv}, 판 4개 이음 고정, 목표 = 평소 웨이브 무기 없을 때 피해의 ${A.TARGET}`);
  if (J.ev) L.push(`바꾼 값: ${J.ev}`);
  L.push(`측정 ${J.res.length}개, 걸린 시간 ${(J.ms / 60000).toFixed(1)}분 (CPU ${J.cpu}개)`);
  L.push('');
  L.push(`== 보스 (평소 웨이브, 기준 = 황금체를 뺀 보스 10종 평균. 판 보스는 1초에 블록 하나 옮김) ==`);
  const pool = J.pool.filter((b) => EASY.indexOf(b) < 0);
  const bref = (wn, t, ln) => { const xs = pool.map((b) => ln.get(b + '|mix|' + wn + '|' + t)); return xs.every((x) => x != null) ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
  const bo = table(L, J, J.bosses.map((b) => ({ id: b, k: (wn, t) => b + '|mix|' + wn + '|' + t })), bref, '보스', (r) => BNAME[r.id] + (BOARD.indexOf(r.id) >= 0 ? '*' : ''),
    (r) => r.id !== 'none' && EASY.indexOf(r.id) < 0);
  L.push(`* 판 보스. 보스 없음 = 보스가 나오자마자 지움(일반 적은 그대로 절반). 황금체는 쉬운 보스로 둠(기준·검사 밖). 판정 = 합침이 1±${TOL}`);
  L.push('');
  L.push(`== 웨이브 종류 (보스 거대체, 기준 = 평소) ==`);
  const vref = (wn, t, ln) => ln.get('giant|mix|' + wn + '|' + t);
  const vo = table(L, J, J.types.map((v) => ({ id: v, k: (wn, t) => 'giant|' + v + '|' + wn + '|' + t })), vref, '종류', (r) => G.VN[r.id] || r.id, (r) => r.id !== 'mix');
  L.push(`웨이브 종류 세기는 지금의 waveK(속도 보정 x WAVES 의 k)를 넣은 뒤의 값. 판정 = 합침이 1±${TOL}`);
  return { txt: L.join('\n'), bo, vo };
}

if (!isMainThread && require.main === module) {   // 다른 도구가 이 파일을 불러올 때는 일꾼을 열지 않는다 (T47d: ctab.js 가 불렀더니 일을 두 번 하고 일감을 버림)
  const Core = A.init();
  if (workerData && workerData.ev) new Function('Core', workerData.ev)(Core);
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const seeds = Array.from({ length: j.seeds }, (_, i) => 1 + i);
    const r = A.findM({ team: j.team, wn: j.wn, v: j.v, lv: j.lv, boss: j.boss, mv: 1 }, seeds, { guess: G.GUESS(j.wn) });
    parentPort.postMessage({ boss: j.boss, v: j.v, wn: j.wn, t: j.t, lnM: r.fail ? null : r.lnM, fail: r.fail || null, sims: r.sims });
  });
} else if (require.main === module) {
  const outF = arg('out', path.join(__dirname, 'btab.json')), repF = arg('report', path.join(__dirname, 'btab_report.txt'));
  if (process.argv.includes('--show')) { const f = process.argv[process.argv.indexOf('--show') + 1]; const J = JSON.parse(fs.readFileSync(f && !f.startsWith('--') ? f : outF, 'utf8')); console.log(report(J).txt); process.exit(0); }
  const Core = A.init();
  const Wj = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8'));
  const J = { wn: arg('wn', '3,10').split(',').map(Number), seeds: +arg('seeds', 4), lv: arg('lv', '40') === 'ref' ? 'ref' : +arg('lv', 40), cpu: os.cpus().length, pool: Core.BOSS_IDS.slice(),
    teams: TSIG, bosses: Core.BOSS_IDS.concat(['scale', 'none']), types: Core.WAVE_IDS.slice(), res: [], ms: 0 };
  const only = arg('only', '') ? arg('only', '').split(',') : null;
  const fromF = arg('from', outF), ev = arg('eval', '');
  if ((process.argv.includes('--resume') || only) && fs.existsSync(fromF)) { const o = JSON.parse(fs.readFileSync(fromF, 'utf8')); if (!sameTeams(o)) { console.error('팀이 바뀌기 전의 결과라 이어 쓸 수 없음: 모두 다시 잴 것'); process.exit(1); } J.res = o.res; J.ms = o.ms || 0; if (o.defs) J.defs = o.defs; if (o.ev) J.ev = o.ev; }
  if (only) J.res = J.res.filter((r) => !(r.v === 'mix' && only.indexOf(r.boss) >= 0) && !(r.boss === 'giant' && r.v !== 'mix' && only.indexOf(r.v) >= 0));
  if (ev) J.ev = (J.ev ? J.ev + '; ' : '') + ev;
  else {   // 정의 사본 (T47c 예산표 tools/budget.js 가 '다시 잴 것'을 가린다): 이번에 재는 항목만 지금 core 것으로
    const BD = require('./budget.js'); J.defs = J.defs || {};
    for (const id of only || J.bosses.concat(J.types)) for (const k of ['boss.' + id, 'wave.' + id]) { const d = BD.defOf(Core, k); if (d) J.defs[k] = d; }
  }
  const arr = TEAMS.map((t) => Wj.arr && Wj.arr[G.tk(t)] || t);   // 무기 격차 표가 고른 칸 배치
  const t0 = Date.now(), ms0 = J.ms, save = () => { J.ms = ms0 + Date.now() - t0; fs.writeFileSync(outF, JSON.stringify(J)); };
  const have = new Set(J.res.map(key));
  const jobs = [], add = (boss, v, wn) => { for (let t = 0; t < TEAMS.length; t++) if (!have.has(boss + '|' + v + '|' + wn + '|' + t)) { have.add(boss + '|' + v + '|' + wn + '|' + t); jobs.push({ boss, v, wn, t, team: arr[t], lv: J.lv, seeds: J.seeds }); } };
  for (const wn of J.wn) { for (const b of J.bosses) add(b, 'mix', wn); for (const v of J.types) add('giant', v, wn); }
  jobs.sort((a, b) => (BOARD.indexOf(b.boss) >= 0) - (BOARD.indexOf(a.boss) >= 0) || b.wn - a.wn || (b.v === 'swarm') - (a.v === 'swarm'));   // 오래 걸리는 것부터
  const nW = Math.min(jobs.length, J.cpu); let next = 0, done = 0, live = nW;
  const fin = () => { save(); const txt = report(J).txt; fs.writeFileSync(repF, txt + '\n'); console.log(txt); };
  if (!jobs.length) fin();
  for (let k = 0; k < nW; k++) {
    const wk = new Worker(__filename, { workerData: { ev } });
    const feed = () => wk.postMessage(next < jobs.length ? jobs[next++] : null);
    wk.on('message', (r) => { J.res.push(r); done++; if (done % 10 === 0 || done === jobs.length) { process.stderr.write(`[${done}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분\n`); save(); } feed(); });
    wk.on('error', (e) => console.error(e));
    wk.on('exit', () => { if (!--live) fin(); });
    feed();
  }
}
module.exports = { report, TEAMS, TSIG, sameTeams };
