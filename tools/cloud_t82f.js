'use strict';
/* 한 무기의 찍기를 섞은 팀에서 잰다 (T82f 스콜, T82i 에서 --w 무기 를 더함. 안 주면 스콜). 값 = 같은 팀에서 스킬을 안 찍은 그 무기 대비 팀 M* 배수 (form_gap.js screen 과 같은 자, 팀 3개).
   앞 버전의 폴더를 --root 로 주면 그 core 로 잰다 (안 찍은 스콜은 두 버전이 같아 바로 견줘진다).
   사용: node tools/cloud_t82f.js 찍기.json [--w laser] [--root 폴더] [--cpu 2] [--types mix,swarm,focus,elite] [--nt 3] [--seeds 4] [--ev "Core.CLD.rd=1"] [--out 결과.json]
     --add "글(C, S, W0)": 안 찍은 기준에도 똑같이 거는 준비 (다른 무기에 파츠를 다는 것 등, T82k). 결과 파일은 따로 줄 것
     찍기.json = [{ pt: 6|10, f: 0|1, sk: {...}, ev?: '...' }] */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = isMainThread ? path.resolve(arg('root', path.join(__dirname, '..'))) : workerData.root;
const A = require(path.join(ROOT, 'tools/arena.js')), G = require(path.join(ROOT, 'tools/wgap.js')), F = require(path.join(ROOT, 'tools/form_gap.js'));
const LV = { 6: 77, 10: 95 }, W0 = arg('w', 'cloud'), X = arg('add', '') ? new Function('C', 'S', 'W0', arg('add', '')) : null;
if (!isMainThread) {
  const Core = A.init(), C0 = {}; for (const k of F.KEEP) C0[k] = JSON.stringify(Core[k]);
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    for (const k of F.KEEP) { for (const q in Core[k]) delete Core[k][q]; Object.assign(Core[k], JSON.parse(C0[k])); } if (j.ev) new Function('Core', j.ev)(Core);
    const r = A.findM({ team: j.team, wn: 20, v: j.v, lv: j.lv, add: (C, S) => { j.sk.forEach((s, k) => { const w = S.slots[k]; w.evo = true; w.form = s.f; w.skp = 10; w.sk = Object.assign({}, s.sk); C.dirty(w); }); if (X) X(C, S, W0); C.bdirty(); }, tick: F.useActs }, j.seeds, { guess: j.guess || 20, prec: 0.06 });
    parentPort.postMessage({ key: j.key, lnM: r.fail ? null : r.lnM });
  });
} else {
  const C = A.init(), arr = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/wgap.json'), 'utf8')).arr, pick = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/form_gap.json'), 'utf8')).pick || {};
  const WS = C.WEAPON_IDS, types = arg('types', 'mix,swarm,focus,elite').split(','), B = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), EV = arg('ev', '');
  const T = G.evenTeams(WS, 11, 0).map((t) => arr[G.tk(t)]).map((t, i) => [t, i]).filter(([t]) => t.includes(W0)).slice(0, +arg('nt', 3));
  const outF = arg('out', ''), res = outF && fs.existsSync(outF) ? JSON.parse(fs.readFileSync(outF, 'utf8')) : {}, jobs = [];
  const job = (pt, f, sk, ev, t, ti, v) => { const s = t.map((W) => { if (W === W0) return { f, sk }; const g = (ti + WS.indexOf(W) * 3) % 2, p = pick[pt + '|' + W + '.' + g]; return { f: g, sk: p ? p[ti % p.length] : {} }; }); const key = [pt, f, JSON.stringify(sk), ev, ti, v].join('|'); if (!(key in res) && !jobs.some((j) => j.key === key)) jobs.push({ key, team: t, sk: s, v, lv: LV[pt], ev, seeds: Array.from({ length: +arg('seeds', 4) }, (_, i) => 1 + i) }); return key; };
  const rows = B.map((b) => { const ev = [EV, b.ev].filter(Boolean).join(';'), c = types.map((v) => T.map(([t, ti]) => [job(b.pt, b.f, b.sk, ev, t, ti, v), job(b.pt, 0, {}, '', t, ti, v)])); return { b, ev, c }; });
  const show = () => { for (const { b, ev, c } of rows) { const m = c.map((L) => { const d = L.map(([a, z]) => res[a] == null || res[z] == null ? NaN : res[a] - res[z]); return d.reduce((x, y) => x + y, 0) / d.length; }), all = m.reduce((x, y) => x + y, 0) / m.length; console.log(`${b.pt}점 ${Math.exp(all).toFixed(2)}  (${m.map((x, i) => types[i] + ' ' + Math.exp(x).toFixed(2)).join(', ')})  ${Object.entries(b.sk).map(([k, r]) => C.SKILLS[W0].by[k].nw.name + r).join(' ')} ${ev}`); } };
  const save = () => { if (outF) fs.writeFileSync(outF, JSON.stringify(res)); };
  const n = Math.min(jobs.length, +arg('cpu', 2)); let nx = 0, live = n, dn = 0; process.stderr.write(jobs.length + '판\n'); if (!n) show();
  for (let i = 0; i < n; i++) { const w = new Worker(__filename, { argv: process.argv.slice(2), workerData: { root: ROOT } }), feed = () => w.postMessage(jobs[nx++] || null); w.on('message', (r) => { res[r.key] = r.lnM; if (++dn % 10 === 0) { save(); process.stderr.write(dn + '/' + jobs.length + '\n'); } feed(); }); w.on('error', (e) => console.error(e)); w.on('exit', () => { if (!--live) { save(); show(); } }); feed(); }
}
