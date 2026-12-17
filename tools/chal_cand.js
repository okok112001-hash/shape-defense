'use strict';
/* 도전 조건 후보 재기 (T47f): ctab.js 와 같은 시험장(도전 웨이브, 팀 8개)으로 도전 조건 후보를 잰다 (core 를 고치기 전에).
   웨이브는 4·10·20·30 (사용자 2026-12-17: 25~35 웨이브까지 가므로 4·10 만으로는 초반만 봄). ctab.json 의 웨이브 4·10 측정(조건 없음 'none', 지금 조건 'cur:id')은 그대로 가져온다.
   후보 = { tag, id, ev }   id: 도전 조건 id ('' = 조건 없음), ev: 재기 전에 core 에 실행할 글 (예 "Core.CHAL.rush = 70"). 일꾼은 판마다 CHAL 을 처음 값으로 되돌린 뒤 실행.
   세기 = M*(조건 없음 'none') / M*(후보), 같은 웨이브·팀끼리. 평균 대비 = 후보로 그 조건을 바꿨을 때의 조건 평균(저항 뺌, 나머지는 지금 조건 'cur:id') 대비.
   사용: node tools/chal_cand.js [후보.json] [--waves 4,10,20,30] [--seeds 6] [--out tools/chal_cand.json] [--fresh]   (같은 tag 는 다시 안 잼, 'none'·'cur:id' 는 늘 잼)
         node tools/chal_cand.js --show */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js');
const G = require('./wgap.js');
const { TEAMS } = require('./btab.js');
const CT = require('./ctab.js');
const WNS = String(arg('waves', '4,10,20,30')).split(',').map(Number);

function reset(C, C0) { const v = JSON.parse(C0); for (const k of Object.keys(C.CHAL)) if (!(k in v)) delete C.CHAL[k]; Object.assign(C.CHAL, v); }

if (!isMainThread && require.main === module) {
  const Core = A.init(), C0 = JSON.stringify(Core.CHAL);
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    reset(Core, C0);
    if (j.ev) new Function('Core', j.ev)(Core);
    const seeds = Array.from({ length: j.seeds }, (_, i) => 1 + i);
    const r = A.findM(CT.spec({ k: 'chal', id: j.id, team: j.team, wn: j.wn }), seeds, { guess: G.GUESS(j.wn) / 2 });
    parentPort.postMessage({ tag: j.tag, t: j.t, wn: j.wn, lnM: r.fail ? null : r.lnM, fail: r.fail || null, sims: r.sims });
  });
} else if (require.main === module) {
  const outF = arg('out', path.join(__dirname, 'chal_cand.json')), repF = outF.replace(/\.json$/, '_report.txt');
  const Core = require(path.resolve(__dirname, '..', 'src', 'core.js'));
  let inF = null; { const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) { if (a[i] === '--seeds' || a[i] === '--out' || a[i] === '--waves') i++; else if (!a[i].startsWith('--')) inF = a[i]; } }
  const J = fs.existsSync(outF) && !process.argv.includes('--fresh') ? JSON.parse(fs.readFileSync(outF, 'utf8')) : { res: [], cands: {}, ms: 0 };
  if (inF) for (const c of JSON.parse(fs.readFileSync(inF, 'utf8'))) {
    const old = J.cands[c.tag];
    if (old && JSON.stringify(old) !== JSON.stringify(c)) J.res = J.res.filter((r) => r.tag !== c.tag);
    J.cands[c.tag] = c;
  }
  const seedsN = +arg('seeds', 6);
  // 기준(조건 없음)과 지금 조건: 후보로 늘 넣고, ctab.json 에 있는 웨이브는 가져온다
  J.cands.none = { tag: 'none', id: '', ev: '' };
  for (const id of Core.CHAL_IDS) if (CT.NOMEAS.indexOf(id) < 0) J.cands['cur:' + id] = { tag: 'cur:' + id, id, ev: '' };
  { const have0 = new Set(J.res.map((r) => r.tag + '|' + r.wn + '|' + r.t));
    for (const r of JSON.parse(fs.readFileSync(path.join(__dirname, 'ctab.json'), 'utf8')).res) if (r.k === 'chal' && CT.NOMEAS.indexOf(r.id) < 0) {
      const tag = r.id ? 'cur:' + r.id : 'none'; if (!have0.has(tag + '|' + r.wn + '|' + r.t)) J.res.push({ tag, t: r.t, wn: r.wn, lnM: r.lnM, fail: r.fail, sims: r.sims }); } }
  const Wj = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8'));
  const arr = TEAMS.map((t) => Wj.arr && Wj.arr[G.tk(t)] || t);
  const save = () => fs.writeFileSync(outF, JSON.stringify(J));
  const fin = () => { save(); const txt = report(J, Core); fs.writeFileSync(repF, txt + '\n'); console.log(txt); };
  if (process.argv.includes('--show')) { fin(); process.exit(0); }
  const have = new Set(J.res.map((r) => r.tag + '|' + r.wn + '|' + r.t)), jobs = [];
  for (const c of Object.values(J.cands)) for (const wn of WNS) for (let t = 0; t < TEAMS.length; t++) {
    if (have.has(c.tag + '|' + wn + '|' + t)) continue;
    jobs.push({ tag: c.tag, id: c.id, ev: c.ev || '', wn, t, team: arr[t], seeds: seedsN });
  }
  const pri = (j) => (j.tag === 'none' || j.tag.startsWith('cur:') ? 2 : 0) + (j.id === 'rubble' ? 1 : 0);   // 기준·지금 조건 먼저 (후반 그림부터 보려고)
  jobs.sort((a, b) => pri(b) - pri(a) || b.wn - a.wn);
  const t0 = Date.now(), ms0 = J.ms || 0, nW = Math.min(jobs.length, os.cpus().length);
  let next = 0, done = 0, live = nW;
  if (!jobs.length) fin();
  for (let k = 0; k < nW; k++) {
    const wk = new Worker(__filename);
    const feed = () => wk.postMessage(next < jobs.length ? jobs[next++] : null);
    wk.on('message', (r) => { J.res.push(r); done++; J.ms = ms0 + Date.now() - t0; if (done % 8 === 0 || done === jobs.length) { process.stderr.write(`[${done}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분\n`); save(); } feed(); });
    wk.on('error', (e) => console.error(e));
    wk.on('exit', () => { if (!--live) fin(); });
    feed();
  }
}

function report(J, C) {
  const width = (s) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
  const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - width(s))), lp = (s, n) => ' '.repeat(Math.max(0, n - width(s))) + String(s);
  const lnOf = (tag, wn, t) => { const r = J.res.find((x) => x.tag === tag && x.wn === wn && x.t === t); return r && r.lnM != null ? r.lnM : null; };
  // 웨이브 하나의 세기(로그): 팀 8개 기하 평균 (덜 잰 팀은 뺌)
  const lnW = (tag, wn) => { const d = []; for (let t = 0; t < TEAMS.length; t++) { const a = lnOf('none', wn, t), b = lnOf(tag, wn, t); if (a != null && b != null) d.push(a - b); } return d.length ? d.reduce((x, y) => x + y, 0) / d.length : null; };
  const meas = C.CHAL_IDS.filter((id) => CT.NOMEAS.indexOf(id) < 0);
  const WS = WNS.filter((wn) => J.res.some((r) => r.tag === 'none' && r.wn === wn));
  const L = [`도전 조건 후보 (T47f, chal_cand.js). 도전 웨이브(난이도 n+2), 웨이브 ${WS.join('·')}, 팀 ${TEAMS.length}개, 강화 40. 세기 = M*(조건 없음) / M*(후보), 칸 = 세기(평균 대비)`,
    '평균 대비 = 그 후보로 조건 하나를 바꿨을 때의 조건 평균(저항 뺌, 나머지는 지금 조건) 대비, 같은 웨이브끼리. 목표 1±0.1. 합침 = 웨이브를 같은 무게로', ''];
  L.push(pad('후보', 14) + WS.map((w) => lp('웨이브' + w, 13)).join('') + lp('합침', 13) + '  판정  바꾼 값');
  const cell = (g, r) => (g == null ? '-' : g.toFixed(2) + (r == null ? '' : '(' + r.toFixed(2) + ')'));
  for (const c of Object.values(J.cands)) {
    if (c.tag === 'none') continue;
    const per = WS.map((wn) => {
      const m = lnW(c.tag, wn); if (m == null) return null;
      const cur = meas.map((id) => (id === c.id ? m : lnW('cur:' + id, wn)));
      if (meas.indexOf(c.id) < 0 || cur.some((v) => v == null)) return { m, r: null };
      return { m, r: Math.exp(m - cur.reduce((a, b) => a + b, 0) / cur.length) };
    });
    const ok = per.filter(Boolean);
    if (!ok.length) { L.push(pad(c.tag, 14) + '  (아직 안 잼)'); continue; }
    const G = Math.exp(ok.reduce((a, p) => a + p.m, 0) / ok.length), rs = ok.filter((p) => p.r != null);
    const R = rs.length ? Math.exp(rs.reduce((a, p) => a + Math.log(p.r), 0) / rs.length) : null;
    const jd = R == null ? '' : R < 0.9 ? '약함' : R > 1.1 ? '셈' : '안';
    L.push(pad(c.tag.replace(/^cur:(.*)$/, (x, id) => '지금 ' + C.CHAL_C[id].name), 14) + per.map((p) => lp(p ? cell(Math.exp(p.m), p.r) : '-', 13)).join('') + lp(cell(G, R), 13) + '  ' + pad(jd, 6) + (c.ev || '') + (ok.length < WS.length ? '  (덜 잼)' : ''));
  }
  L.push('', `걸린 시간 합 ${((J.ms || 0) / 60000).toFixed(1)}분 (ctab.json 에서 가져온 웨이브 4·10 의 기준·지금 조건은 안 셈)`);
  return L.join('\n');
}
module.exports = { report };
