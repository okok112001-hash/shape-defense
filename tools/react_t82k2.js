'use strict';
/* 화학 반응의 값을 상태이상을 거는 자루 수마다 잰다 (T82k2). 섞은 팀(애시드 + 넷, cloud_t82f.js 와 같은 팀·찍기·웨이브 20·95강 10점).
   상태이상 파츠: 애시드 말고 넷 가운데 n 자루에 그 무기에 가장 잘 맞는 것(발화·냉각·충격, 대응표) 하나씩. n = 5 는 애시드에도. 어느 자루에 다는지는 돌려 가며.
   share (빠름): 화학 반응을 뺀 팀의 M* 에서 화학 반응을 켜고 한 판씩, 반응이 준 피해 / 나머지 피해. 같은 판의 값이라 흔들림이 작다.
   mstar: 켬 / 끔의 팀 M* 비 (share 가 실제 세기와 맞는지 확인용)
   사용: node tools/react_t82k2.js share|mstar|own [--nt 10] [--set 0] [--g 1] [--n 0,1,2,3,4,5] [--types mix,swarm,elite] [--seeds 3] [--cpu 3] [--rk 3] [--ev "Core.AC.rx=0.06"] [--noskill 1] [--out 파일]
     --noskill 1: 캐논·스콜이 스킬로 거는 상태이상을 끔 (자루 수를 파츠로만)
     --alt 1: 상태이상 파츠 대신 같은 등급의 다른 파츠(무작위 셋 중 가장 좋은 것의 평균만 한 것)를 단다 (끔끼리 lnM 을 견줌). --force ember: 넷 모두 그 파츠
     mstar 의 --sk '{"strongac":3,...}' --base '{...}' --f 0 : 다른 애시드 스킬을 같은 자로 (화학 반응 대신) */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js'), G = require('./wgap.js'), F = require('./form_gap.js');
const mode = process.argv[2], NOSK = arg('noskill', '0') === '1';
const KS = ['ember', 'frost', 'stun'];
if (!isMainThread) {
  const Core = A.init(workerData.core), C0 = {}; for (const k of F.KEEP) C0[k] = JSON.stringify(Core[k]);
  const setup = (j, sk) => (C, S) => {
    j.sk.forEach((s, k) => { const w = S.slots[k]; w.evo = true; w.form = s.f; w.skp = 10; w.sk = Object.assign({}, w.type === 'acid' ? sk.sk : s.sk); if (w.type === 'acid') w.form = sk.f; if (NOSK) { if (w.type === 'mortar') { w.sk = {}; } delete w.sk.clap; } const p = j.pt[k]; if (p) w.parts[0] = { id: p, g: j.g }; if (j.b3 && w.type === 'acid') { w.augs = [['a_rate', 3], ['a_range', 3], ['a_dbl', 2]].map(([id, g]) => ({ id, g })); w.parts = [['light', 3], ['area', 3], j.b3 > 1 ? ['ember', 2] : ['big', 2]].map(([id, g]) => ({ kind: 'p', id, g })); } C.dirty(w); }); C.bdirty(); };
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    for (const k of F.KEEP) { for (const q in Core[k]) delete Core[k][q]; Object.assign(Core[k], JSON.parse(C0[k])); } if (j.ev) new Function('Core', j.ev)(Core);
    const spec = (sk) => ({ team: j.team, wn: 20, v: j.v, lv: 95, add: setup(j, sk), tick: F.useActs });
    if (j.M == null) { const r = A.findM(spec(j.a), j.seeds, { guess: j.guess || 20, prec: 0.06 }); parentPort.postMessage({ key: j.key, v: r.fail ? null : r.lnM }); return; }
    let rx = 0, all = 0, c = 0, own = 0, top = 0;
    for (const s of j.seeds) { A.runWave(Object.assign(spec(j.a), { post: (C, S, d) => { rx += S.rxD || 0; c += S.rxC || 0; all += S.dealt || 0; const a0 = S.slots.find((w) => w.type === 'acid').dealt || 0; own += a0; if (S.slots.every((w) => (w.dealt || 0) <= a0)) top++; return d; } }), Math.exp(j.M), s); }
    parentPort.postMessage({ key: j.key, v: { sh: rx / (all - rx), c: c / j.seeds.length, own: own / all, top: top / j.seeds.length } });
  });
} else main();

async function main() {
  // 반응이 준 피해를 세는 core 사본
  const src = path.join(__dirname, '..', 'src', 'core.js'), t0 = fs.readFileSync(src, 'utf8'), a = 'acIn = true; hit(e, d, st, true, true, true);', i = t0.indexOf(a), z = t0.indexOf('acIn = false;', i);
  if (i < 0 || z < 0) throw new Error('reactGo 를 못 찾음');
  const core = path.join(os.tmpdir(), 'core_react_' + process.pid + '.js');
  fs.writeFileSync(core, t0.slice(0, i) + 'const rx0 = S.dealt || 0; S.rxC = (S.rxC || 0) + 1; ' + t0.slice(i, z) + 'S.rxD = (S.rxD || 0) + (S.dealt || 0) - rx0; ' + t0.slice(z));
  const C = A.init(), NT = require('./ntable.js'), arr = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8')).arr, pick = JSON.parse(fs.readFileSync(path.join(__dirname, 'form_gap.json'), 'utf8')).pick;
  const WS = C.WEAPON_IDS, types = arg('types', 'mix,swarm,elite').split(','), g = +arg('g', 1), rk = +arg('rk', 3), ev = arg('ev', ''), NS = arg('n', '0,1,2,3,4,5').split(',').map(Number), seeds = Array.from({ length: +arg('seeds', 3) }, (_, k) => 1 + k);
  const NTM = +arg('nt', 10), T = []; for (let s = +arg('set', 0); T.length < NTM; s++) for (const t of G.evenTeams(WS, 11, s)) { const u = arr[G.tk(t)] || t; if (u.includes('acid') && T.length < NTM) T.push([u, T.length]); }
  const bestP = (t) => KS.filter((id) => !C.PARTS[id].ws || C.PARTS[id].ws.includes(t)).map((id) => [id, t === 'acid' ? (id === 'ember' ? 1 : 0) : (NT.valueAt(id, 2, t) || { val: 0 }).val]).sort((x, y) => y[1] - x[1])[0][0];
  const ALT = arg('alt', '0') === '1', FORCE = arg('force', '');
  const altP = (t) => { const P = C.PARTS, ok = (id) => !KS.includes(id) && !P[id].one && !P[id].board && (!P[id].ws || P[id].ws.includes(t)) && !(P[id].area && !['laser', 'pulse', 'mortar', 'acid', 'blade', 'cloud'].includes(t)) && (P[id].min || 0) <= g && g <= (P[id].max == null ? 3 : P[id].max);
    const L = C.WEAPON_PART_IDS.filter(ok).map((id) => [id, (NT.valueAt(id, g, t) || { val: 0 }).val]).sort((x, y) => x[1] - y[1]); let m = 0, w = 0; L.forEach((x, i) => { const q = i * (i - 1) / 2; m += q * x[1]; w += q; }); m /= w; return L.sort((x, y) => Math.abs(x[1] - m) - Math.abs(y[1] - m))[0][0]; };
  const skT = (t, ti) => t.map((W) => { const f = (ti + WS.indexOf(W) * 3) % 2, p = pick['10|' + W + '.' + f]; return { f, sk: p ? p[ti % p.length] : {} }; });
  const B = { f: 0, sk: { strongac: 3, dsvb: 2 } }, RX = { f: 0, sk: { strongac: 3, dsvb: 2, react: rk } };
  const parts = (t, ti, n, r) => { const o = t.map((W, k) => k).filter((k) => t[k] !== 'acid'), sel = o.map((_, q) => o[(q + ti + r) % 4]).slice(0, Math.min(4, n)); if (n > 4) sel.push(t.indexOf('acid')); return t.map((W, k) => (sel.includes(k) ? (ALT ? altP(W) : FORCE || bestP(W)) : null)); };
  const res = {}, outF = arg('out', ''); if (outF && fs.existsSync(outF)) Object.assign(res, JSON.parse(fs.readFileSync(outF, 'utf8')));
  const W0 = Array.from({ length: +arg('cpu', 3) }, () => new Worker(__filename, { argv: process.argv.slice(2), workerData: { core } }));
  const go = (jobs) => new Promise((ok) => { jobs = jobs.filter((j, q) => !(j.key in res) && jobs.findIndex((x) => x.key === j.key) === q); let nx = 0, live = 0, dn = 0; if (!jobs.length) return ok(); process.stderr.write(jobs.length + '판\n');
    for (const w of W0) { w.removeAllListeners('message'); const feed = () => { if (nx < jobs.length) { live++; w.postMessage(jobs[nx++]); } else if (!live) { if (outF) fs.writeFileSync(outF, JSON.stringify(res)); ok(); } }; w.on('message', (r) => { live--; res[r.key] = r.v; if (++dn % 20 === 0) { process.stderr.write(dn + '/' + jobs.length + '\n'); if (outF) fs.writeFileSync(outF, JSON.stringify(res)); } feed(); }); w.on('error', (e) => { console.error(e); process.exit(1); }); feed(); } });
  const J = (t, ti, v, n, r, a, tag, M) => ({ key: [tag, JSON.stringify(a), n, r, g + (ALT ? 'alt' : '') + FORCE, NOSK, ti + +arg('set', 0) * 100, v, seeds.length, tag === 'off' ? '' : ev].join('|'), team: t, sk: skT(t, ti), pt: parts(t, ti, n, r), g, v, a, M, ev, seeds });
  const mean = (L) => L.reduce((x, y) => x + y, 0) / L.length, se = (L) => { const m = mean(L); return Math.sqrt(L.reduce((x, y) => x + (y - m) ** 2, 0) / (L.length - 1) / L.length); };
  if (mode === 'own') {   // 애시드의 공격 속도·범위를 모두 전설로 (acid_t82j.js 의 both3), 애시드의 피해 몫과 1위인 판: 화학 반응 없이 / 있을 때, 셋째 파츠가 대구경 / 발화 장치. 적 체력은 증강 없는 팀의 M*
    const off = T.flatMap(([t, ti]) => types.map((v) => J(t, ti, v, 0, 0, B, 'off'))); await go(off);
    for (const b3 of [1, 2]) for (const [nm, a] of [['없음', B], ['화학 반응', RX]]) for (const n of NS) { const L = T.flatMap(([t, ti]) => types.map((v) => { const j = J(t, ti, v, n, 0, a, 'own' + b3, res[J(t, ti, v, 0, 0, B, 'off').key]); j.b3 = b3; return j; })); await go(L);
      console.log(`애시드 전설${b3 > 1 ? '+발화' : ''}  ${nm}  상태이상 ${n}자루: 애시드 피해 몫 ${(mean(L.map((j) => res[j.key].own)) * 100).toFixed(1)}%  1위인 판 ${(mean(L.map((j) => res[j.key].top)) * 100).toFixed(0)}%`); }
  } else if (mode === 'share') {
    const off = T.flatMap(([t, ti]) => types.map((v) => J(t, ti, v, 0, 0, B, 'off'))); await go(off);
    const rows = []; for (const n of NS) for (const [t, ti] of T) for (const v of types) for (const r of n > 0 && n < 4 ? [0, 1, 2, 3].slice(0, +arg('rot', 2)) : [0]) { const M = res[J(t, ti, v, 0, 0, B, 'off').key]; if (M != null) rows.push({ n, v, t, ti, j: J(t, ti, v, n, r, RX, 'on', M) }); }
    await go(rows.map((x) => x.j));
    for (const n of NS) { const L = rows.filter((x) => x.n === n).map((x) => Object.assign({ v: x.v, ti: x.ti }, res[x.j.key])), by = T.map(([, ti]) => mean(L.filter((x) => x.ti === ti).map((x) => x.sh)));
      console.log(`${n}자루  반응 피해 ${(mean(L.map((x) => x.sh)) * 100).toFixed(1)}% ±${(se(by) * 100).toFixed(1)}  (${types.map((v) => v + ' ' + (mean(L.filter((x) => x.v === v).map((x) => x.sh)) * 100).toFixed(1)).join(', ')})  한 웨이브 ${mean(L.map((x) => x.c)).toFixed(0)}번`); }
    if (arg('teams', '')) for (const [t, ti] of T) console.log(t.map((W, k) => W + '.' + skT(t, ti)[k].f).join(' '), NS.map((n) => (mean(rows.filter((x) => x.n === n && x.ti === ti).map((x) => res[x.j.key].sh)) * 100).toFixed(1)).join(' '));
  } else {
    const a = arg('sk', '') ? { f: +arg('f', 0), sk: JSON.parse(arg('sk')) } : RX, b = arg('base', '') ? { f: +arg('f', 0), sk: JSON.parse(arg('base')) } : B, L = [];
    for (const n of NS) for (const [t, ti] of T) for (const v of types) L.push([n, v, ti, J(t, ti, v, n, 0, a, JSON.stringify(a) === JSON.stringify(b) ? 'off' : 'on'), J(t, ti, v, n, 0, b, 'off')]);
    await go(L.flatMap((x) => [x[3], x[4]]));
    for (const n of NS) { const D = L.filter((x) => x[0] === n && res[x[3].key] != null && res[x[4].key] != null).map((x) => [x[1], res[x[3].key] - res[x[4].key], x[2]]), all = D.map((x) => x[1]);
      const by = T.map(([, ti]) => mean(D.filter((x) => x[2] === ti).map((x) => x[1]))); console.log(`${n}자루  팀 M* x${Math.exp(mean(all)).toFixed(3)} ±${se(by).toFixed(3)}  (${types.map((v) => v + ' ' + Math.exp(mean(D.filter((x) => x[0] === v).map((x) => x[1]))).toFixed(2)).join(', ')})   끔끼리 lnM ${mean(L.filter((x) => x[0] === n).map((x) => res[x[4].key])).toFixed(3)}`); }
  }
  fs.unlinkSync(core); process.exit(0);
}
