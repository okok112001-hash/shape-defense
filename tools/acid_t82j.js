'use strict';
/* 애시드 기본 공격 견주기 (T82j): 바꾸기 전 core 와 지금 core 를 같은 판(섞은 팀, 시험장 arena.js)에 놓고 애시드 한 자루의 빌드마다 팀 M* 와 피해 몫을 잰다.
   팀: wgap.json 의 배치에서 애시드가 든 것 --nt 개 (고르게). 다른 네 자루는 맨 무기(--evo 면 진화 77강, 스킬 없음). 빌드는 애시드에만.
   값: 빌드마다 ① 팀 M* 의 비 = 지금 / 전 ② 그 core 의 맨 애시드 대비 M* 배수 ③ 피해 몫 % 와 피해 1위인 판의 수 (적 체력을 그 팀의 전·맨 애시드 M* 로 놓고, x0.6 은 쉬운 판)
   사용: node tools/acid_t82j.js --old 전core.js [--nt 6] [--wn 3,10] [--types mix,swarm,focus] [--seeds 3] [--builds base,rate,area,both] [--evo] [--ev "Core.WEAPONS.acid.dmg=12"] [--out 파일] [--cpu 3]
   T82k: --skold 와 --sknew 에 찍기(JSON)와 --f 0|1 을 주면 애시드만 그 형태·찍기로 (--evo 와 함께, 95강). 액티브는 쓸 수 있을 때마다. 전 core 는 --skold, 지금은 --sknew.
   전 core 의 결과는 --out 파일에 남아 다시 안 잰다. */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs');
const A = require('./arena.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
// 애시드 한 자루의 빌드 (증강 3칸, 파츠 3칸)
const BUILDS = {
  base: [[], []],
  rate: [['a_rate:2', 'a_rate:1', 'a_dbl:1'], ['light:2', 'ramp:2']],
  area: [['a_range:2', 'a_range:1'], ['area:2', 'big:2', 'area:1']],
  both: [['a_rate:2', 'a_range:2', 'a_dbl:1'], ['light:2', 'area:2', 'big:1']],
  both3: [['a_rate:3', 'a_range:3', 'a_dbl:2'], ['light:3', 'area:3', 'big:2']],
  dmg: [['a_dmg:2', 'a_dmg:1', 'a_crit:1'], ['heavy:2', 'crowd:2']],
  area1: [['a_range:2'], ['area:2']], rate1: [['a_rate:2'], ['light:2']],
};
if (!isMainThread) {
  const Core = A.init(workerData.core); if (workerData.ev) new Function('Core', workerData.ev)(Core);
  const it = (s) => { const [id, g] = s.split(':'); return { id, g: +g }; };
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const [au, pa] = BUILDS[j.b], ai = j.team.indexOf('acid');
    const spec = { team: j.team, wn: j.wn, v: j.v, lv: j.sk ? 95 : j.evo ? 77 : 40, tick: j.sk ? require('./form_gap.js').useActs : null,
      add: (C, S) => { S.slots.forEach((w, k) => { if (j.evo) { w.evo = true; w.form = 0; w.sk = {}; } if (k === ai) { if (j.sk) { w.form = j.f; w.skp = 10; w.sk = Object.assign({}, j.sk); } au.forEach((s, i) => { w.augs[i] = it(s); }); pa.forEach((s, i) => { w.parts[i] = Object.assign({ kind: 'p' }, it(s)); }); } C.dirty(w); }); C.bdirty(); } };
    const seeds = Array.from({ length: j.seeds }, (_, i) => 1 + i);
    if (j.k === 'M') { const r = A.findM(spec, seeds, { guess: j.guess, prec: 0.06 }); parentPort.postMessage({ key: j.key, v: r.fail ? null : r.lnM }); return; }
    let a = 0, all = 0, top = 0;
    for (const s of seeds) { A.runWave(spec, j.M, s); const d = Core.S.slots.map((w) => w.dealt || 0), t = d.reduce((x, y) => x + y, 0); a += d[ai]; all += t; if (d[ai] >= Math.max(...d)) top++; }
    parentPort.postMessage({ key: j.key, v: [a / all, top / seeds.length] });
  });
} else (async () => {
  const outF = arg('out', path.join(__dirname, 'acid_t82j.json')), J = fs.existsSync(outF) ? JSON.parse(fs.readFileSync(outF, 'utf8')) : {};
  const G = require('./wgap.js'), arr = Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8')).arr).filter((t) => t.includes('acid'));
  const nt = +arg('nt', 6), T = arr.filter((_, i) => Math.floor(i * nt / arr.length) !== Math.floor((i - 1) * nt / arr.length)).slice(0, nt);
  const wns = arg('wn', '3,10').split(',').map(Number), types = arg('types', 'mix,swarm,focus').split(','), seeds = +arg('seeds', 3), bs = arg('builds', 'base,rate,area,both').split(','), evo = process.argv.includes('--evo') ? 1 : 0;
  const F = +arg('f', 0), SKS = { old: JSON.parse(arg('skold', 'null')), now: JSON.parse(arg('sknew', 'null')) }, ev = arg('ev', ''), src = path.join(__dirname, '..', 'src', 'core.js'), snap = path.join(require('os').tmpdir(), 'acid_now_' + process.pid + '.js'), cores = { old: path.resolve(arg('old', '')), now: snap }, tag = arg('tag', ev || 'now' + fs.statSync(src).mtimeMs);
  fs.copyFileSync(src, snap); process.on('exit', () => { try { fs.unlinkSync(snap); } catch (e) { /* 이미 없음 */ } });   // 재는 동안 core 를 고쳐도 되게 사본으로
  const K = (c, k, b, wn, v, t) => [c === 'old' ? 'old' : tag, k, b, wn, v, seeds, evo, t.join(',')].concat(SKS[c] ? [F + JSON.stringify(SKS[c])] : []).join('|');
  const run = (c, jobs) => new Promise((res) => {
    const L = jobs.filter((j) => !(j.key in J)).map((j) => Object.assign(j, { sk: SKS[c], f: F })); let nx = 0, live = Math.min(L.length, +arg('cpu', 3)); if (!live) return res();
    for (let i = live; i > 0; i--) { const wk = new Worker(__filename, { workerData: { core: cores[c], ev: c === 'old' ? '' : ev } }), feed = () => wk.postMessage(L[nx++] || null);
      wk.on('message', (r) => { J[r.key] = r.v; feed(); }); wk.on('error', (e) => { console.error(e); }); wk.on('exit', () => { if (!--live) { fs.writeFileSync(outF, JSON.stringify(J)); res(); } }); feed(); }
  });
  const each = (f) => { const L = []; for (const wn of wns) for (const v of types) for (const t of T) for (const b of bs) L.push(...[].concat(f(wn, v, t, b) || [])); return L; };
  const mj = (c) => each((wn, v, t, b) => ({ k: 'M', key: K(c, 'M', b, wn, v, t), team: t, wn, v, b, seeds, evo, guess: G.GUESS(wn) }));
  await Promise.all([run('old', mj('old')), run('now', mj('now'))].slice(0));
  const sj = (c) => each((wn, v, t, b) => [1, 0.6].map((q) => { const m = J[K('old', 'M', 'base', wn, v, t)]; return m == null ? null : { k: 'S', key: K(c, 'S' + q, b, wn, v, t), team: t, wn, v, b, seeds, evo, M: Math.exp(m) * q }; }).filter(Boolean));
  await run('old', sj('old')); await run('now', sj('now'));
  const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length, X = (x) => Math.exp(x).toFixed(3), P = (x) => (100 * x).toFixed(1).padStart(5);
  console.log(`${tag}  팀 ${T.length}, 웨이브 ${wns}, 시드 ${seeds}${evo ? ', 진화 77강' : ''}`);
  for (const b of bs) {
    const d = (wn, v) => mean(T.map((t) => J[K('now', 'M', b, wn, v, t)] - J[K('old', 'M', b, wn, v, t)]).filter(isFinite)), g = (c) => mean(each((wn, v, t, q) => (q === b ? [J[K(c, 'M', b, wn, v, t)] - J[K(c, 'M', 'base', wn, v, t)]] : [])).filter(isFinite));
    const s = (c, q, i) => mean(each((wn, v, t, z) => (z === b ? [J[K(c, 'S' + q, b, wn, v, t)][i]] : [])));
    console.log(`${b.padEnd(6)} 지금/전 ${X(mean(wns.flatMap((n) => types.map((v) => d(n, v)))))} (${wns.map((n) => '웨' + n + ' ' + types.map((v) => G.VN[v] + ' ' + X(d(n, v))).join(' ')).join(' | ')})  맨 것 대비 전 ${X(g('old'))} 지금 ${X(g('now'))}  피해 몫 전 ${P(s('old', 1, 0))} 지금 ${P(s('now', 1, 0))} (쉬움 ${P(s('old', 0.6, 0))} → ${P(s('now', 0.6, 0))})  1위 ${P(s('old', 1, 1))} → ${P(s('now', 1, 1))} (쉬움 ${P(s('old', 0.6, 1))} → ${P(s('now', 0.6, 1))})`);
  }
})();
