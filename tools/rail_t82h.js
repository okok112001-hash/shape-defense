'use strict';
/* 스나이퍼 찍기 재기 (T82h). form_gap.js screen 과 같은 자: 섞은 팀에서 스킬을 안 찍은 스나이퍼 대비 팀 M* 배수.
   node tools/rail_t82h.js 후보.json [--core 경로] [--types mix,elite,focus] [--teams 5] [--seeds 4] [--cpu 2] [--pt 10] [--res 파일]
   후보: [{ tag, f: 0·1, sk: {…}, ev: 'Core.RL.wg = 0.04' }]. 안 찍은 값과 짝의 찍기는 screen 과 같다 (짝은 큰 줄기 고정) */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs'), A = require('./arena.js'), G = require('./wgap.js'), FG = require('./form_gap.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
if (!isMainThread) {
  const Core = A.init(workerData.core), C0 = JSON.stringify(Core.RL);
  parentPort.on('message', (j) => { if (!j) process.exit(0);
    Object.assign(Core.RL, JSON.parse(C0)); if (j.ev) new Function('Core', j.ev)(Core);
    const r = A.findM({ team: j.team, wn: 20, v: j.v, lv: j.lv, add: (C, S) => { j.sk.forEach((s, k) => { const w = S.slots[k]; w.evo = true; w.form = s.f; w.skp = 10; w.sk = Object.assign({}, s.sk); C.dirty(w); }); C.bdirty(); }, tick: FG.useActs }, Array.from({ length: j.seeds }, (_, i) => 1 + i), { guess: j.guess, prec: 0.06 });
    parentPort.postMessage({ key: j.key, lnM: r.fail ? null : r.lnM }); });
} else {
  const cs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), core = path.resolve(arg('core', path.join(__dirname, '..', 'src', 'core.js'))), C = A.init(core), PT = +arg('pt', 10), lv = PT === 6 ? 77 : 95, seeds = +arg('seeds', 4), types = arg('types', 'mix,elite,focus').split(','), nT = +arg('teams', 5);
  const WS = C.WEAPON_IDS, arr = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8')).arr, all = G.evenTeams(WS, 11, 0).map((t) => arr[G.tk(t)]);
  const formAt = (ti, W) => (ti + WS.indexOf(W) * 3) % 2, resF = arg('res', path.join(__dirname, 'rail_t82h.json')), J = fs.existsSync(resF) ? JSON.parse(fs.readFileSync(resF, 'utf8')) : {};
  const teams = all.map((t, ti) => ({ t, ti })).filter((x) => x.t.includes('rail')).slice(0, nT);
  const b0 = {}; const first = (W, f) => b0[W + f] || (b0[W + f] = FG.builds(C, W, f, PT)[0]);
  const plate = ({ t, ti }, v, c) => ({ team: t, v, lv, seeds, ev: c.ev || '', guess: 20, sk: t.map((W) => (W === 'rail' ? { f: c.f, sk: c.sk } : { f: formAt(ti, W), sk: first(W, formAt(ti, W)) })) });
  const key = (q) => [q.lv, q.v, q.seeds, q.team.map((W, k) => W + q.sk[k].f + FG.bk(q.sk[k].sk)).join(), q.ev].join('|'), Z = { f: 0, sk: {} };
  const list = [Z].concat(cs), P = list.map((c) => types.map((v) => teams.map((x) => plate(x, v, c)))), jobs = [], seen = new Set();
  for (const q of P.flat(2)) { q.key = key(q); if (!(q.key in J) && !seen.has(q.key)) { seen.add(q.key); jobs.push(q); } }
  const done = () => { fs.writeFileSync(resF, JSON.stringify(J)); const m = (x) => x.reduce((a, b) => a + b, 0) / x.length;
    cs.forEach((c, i) => { const by = types.map((v, a) => teams.map((_, b) => J[P[i + 1][a][b].key] - J[P[0][a][b].key])); console.log(c.tag.padEnd(28), Math.exp(m(by.map(m))).toFixed(3), '(' + by.map((d) => Math.exp(m(d)).toFixed(2)).join(' ') + ')', c.ev || ''); }); };
  let nx = 0, live = Math.min(jobs.length, +arg('cpu', 2)); console.error('판 ' + jobs.length); if (!live) done();
  const near = {};
  for (let i = 0, n = live; i < n; i++) { const wk = new Worker(__filename, { workerData: { core }, argv: process.argv.slice(2) }), feed = () => { const j = jobs[nx++]; if (j) { const g = near[j.v + j.team]; if (g != null) j.guess = Math.exp(g) / Math.pow(1.05, lv - 40); } wk.postMessage(j || null); };
    wk.on('message', (r) => { J[r.key] = r.lnM; const j = jobs.find((q) => q.key === r.key); if (r.lnM != null) near[j.v + j.team] = r.lnM; fs.writeFileSync(resF, JSON.stringify(J)); feed(); }); wk.on('error', (e) => console.error(e)); wk.on('exit', () => { if (!--live) done(); }); feed(); }
}
