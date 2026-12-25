'use strict';
/* 무기 기본 수치 후보 재기 (T53d1): 무기 격차 표(wgap.js)와 같은 시험장·팀·배치·시드로, 바꾼 무기가 든 팀만 다시 잰다 (11종이면 절반 아래).
   후보 = { tag, w, ev }   w: 바꾸는 무기 id (여럿이면 쉼표), ev: 재기 전에 core 에 실행할 글 (예 "Core.WEAPONS.rail.dmg = 80"). 일꾼은 판마다 무기 표와 무기별 상수를 처음 값으로 되돌린 뒤 실행.
   값 = 그 후보를 넣고 다시 맞춘 무기 값 (다른 팀은 기준 측정 그대로). 여러 후보를 합친 예상(--mix)은 팀마다 ln M* 의 차를 더한다 (끝에는 wgap.js 로 다시 잰다).
   사용: node tools/wgap_cand.js 후보.json --base tools/wgap.json [--wn 3,10] [--types mix,focus] [--part 1] [--out tools/wgap_cand.json]   (같은 tag 와 같은 수치는 다시 안 잼. --part 0.5 = 그 무기가 든 팀의 절반만, 빨리 훑을 때)
         node tools/wgap_cand.js --show --base …            (후보마다 그 무기의 줄)
         node tools/wgap_cand.js --mix 태그,태그 --base …    (합친 예상 표와 규칙 검사. --wn 으로 잰 웨이브만) */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js'), G = require('./wgap.js');
const KEEP = ['WEAPONS', 'BLD', 'DRN', 'CLD', 'PULSE_FOC', 'CORR'];   // 후보가 바꿔도 되는 표

if (!isMainThread && require.main === module) {
  const Core = A.init(), C0 = {}; for (const k of KEEP) if (Core[k]) C0[k] = JSON.stringify(Core[k]);
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    for (const k of Object.keys(C0)) { const v = JSON.parse(C0[k]); for (const q of Object.keys(Core[k])) if (!(q in v)) delete Core[k][q]; Object.assign(Core[k], v); }
    new Function('Core', j.ev)(Core);
    const r = A.findM({ team: j.team, wn: j.wn, v: j.v, lv: j.lv }, Array.from({ length: j.seeds }, (_, i) => j.s0 + i), { guess: j.guess });
    parentPort.postMessage({ tag: j.tag, key: j.key, team: j.team, lnM: r.fail ? null : r.lnM, fail: r.fail || null });
  });
} else if (require.main === module) {
  const B = G.merge(arg('base', path.join(__dirname, 'wgap.json')).split(',').map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))));
  const outF = arg('out', path.join(__dirname, 'wgap_cand.json')), J = fs.existsSync(outF) ? JSON.parse(fs.readFileSync(outF, 'utf8')) : { cands: {}, res: [] };
  const id = (r) => r.key + '|' + G.tk(r.team), base = {}; for (const r of B.res) base[id(r)] = r;
  const lnp = (x) => (x == null ? '    -' : Math.exp(x).toFixed(2).padStart(5));
  // 후보 하나: 상황마다 그 무기가 든 (잰) 팀들의 ln M* 차 평균 d -> 무기 값 = 기준 + d x (1 - 1/무기 수)
  const line = (c) => {
    const R = J.res.filter((r) => r.tag === c.tag && r.lnM != null), w = c.w.split(',')[0], st = G.wstats(B), xs = [], by = {};
    const cells = B.wn.map((wn) => B.types.map((v) => {
      const k = wn + '|' + v, D = R.filter((r) => r.key === k && base[id(r)] && base[id(r)].lnM != null).map((r) => r.lnM - base[id(r)].lnM);
      if (!D.length || !st.F[k]) return null;
      const a = st.F[k].a[w] + D.reduce((p, q) => p + q, 0) / D.length * (1 - 1 / B.W.length); xs.push(a); (by[wn] = by[wn] || []).push(a); return a;
    }));
    const m = (q) => (q && q.length ? q.reduce((p, r) => p + r, 0) / q.length : null);
    return `${c.tag.padEnd(16)} ${lnp(m(xs))} | ` + cells.map((q, i) => q.map(lnp).join(' ') + ' =' + lnp(m(by[B.wn[i]]))).join(' | ') + '   ' + c.ev;
  };
  const show = (tags) => {
    const st = G.wstats(B), L = ['값: 전체 | ' + B.wn.map((n) => '웨이브 ' + n + ' ' + B.types.map((v) => G.NAME && ({ mix: '평소', heavy: '대형', fast: '질주', swarm: '무리', focus: '몰림', line: '일렬', elite: '정예' })[v]).join(' ') + ' =평균').join(' | ')], had = new Set();
    for (const c of tags.map((t) => J.cands[t]).filter(Boolean).sort((p, q) => (p.w < q.w ? -1 : p.w > q.w ? 1 : 0))) {
      const w = c.w.split(',')[0];
      if (!had.has(w)) { had.add(w); const o = st.out[w]; L.push(`${('[' + w + ' 지금]').padEnd(16)} ${lnp(Math.log(o.g))} | ` + B.wn.map((n) => B.types.map((v) => lnp(st.F[n + '|' + v] && st.F[n + '|' + v].a[w])).join(' ') + ' =' + lnp(Math.log(o.by[n]))).join(' | ')); }
      L.push(line(c));
    }
    console.log(L.join('\n'));
  };
  if (process.argv.includes('--show')) { show(arg('only', '') ? arg('only', '').split(',') : Object.keys(J.cands)); process.exit(0); }
  if (process.argv.includes('--mix')) {
    const tags = arg('mix', '').split(','), wns = arg('wn', B.wn.join(',')).split(',').map(Number), d = {};   // d[상황][태그] = { 팀: 차, avg: 잰 팀의 평균 (안 잰 팀은 이것) }
    for (const t of tags) { if (!J.cands[t]) { console.log('없는 태그 ' + t); process.exit(1); } for (const r of J.res) if (r.tag === t && r.lnM != null && base[id(r)] && base[id(r)].lnM != null) { const q = (d[r.key] = d[r.key] || {}); (q[t] = q[t] || {})[G.tk(r.team)] = r.lnM - base[id(r)].lnM; } }
    const add = (r) => { let x = 0; for (const t of tags) { const q = (d[r.key] || {})[t]; if (!q || !r.team.some((w) => J.cands[t].w.split(',').indexOf(w) >= 0)) continue; const k = G.tk(r.team), v = Object.values(q); x += k in q ? q[k] : v.reduce((a, b) => a + b, 0) / v.length; } return x; };
    const M = Object.assign({}, B, { wn: wns, res: B.res.map((r) => Object.assign({}, r, { lnM: r.lnM == null ? null : r.lnM + add(r) })), ev: '합친 예상 ' + tags.join(', ') });
    console.log(G.report(M)); process.exit(0);
  }
  const cs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), wns = arg('wn', B.wn.join(',')).split(',').map(Number), types = arg('types', B.types.join(',')).split(','), part = +arg('part', 1), jobs = [];
  for (const c of cs) {
    if (J.cands[c.tag] && JSON.stringify(J.cands[c.tag]) !== JSON.stringify(c)) J.res = J.res.filter((r) => r.tag !== c.tag);
    J.cands[c.tag] = c;
    const have = new Set(J.res.filter((r) => r.tag === c.tag).map(id)), ws = c.w.split(','), nth = {};
    for (const r of B.res) {
      const [wn, v] = r.key.split('|'); if (wns.indexOf(+wn) < 0 || types.indexOf(v) < 0 || !r.team.some((x) => ws.indexOf(x) >= 0)) continue;
      const h = [...G.tk(r.team)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 997, 7) / 997; if (h >= part) continue;   // 팀을 고정된 몫만
      if (have.has(id(r))) continue;
      jobs.push({ tag: c.tag, ev: c.ev, key: r.key, team: r.team, wn: +wn, v, lv: B.lv, seeds: B.seeds, s0: r.s0 || B.s0 || 1, guess: r.lnM == null ? G.GUESS(+wn) : Math.exp(r.lnM) });
    }
  }
  jobs.sort((a, b) => b.wn - a.wn || (b.v === 'swarm') - (a.v === 'swarm'));
  const t0 = Date.now(), nW = Math.min(jobs.length, os.cpus().length), save = () => fs.writeFileSync(outF, JSON.stringify(J)); let next = 0, done = 0, live = nW;
  const fin = () => { save(); show(cs.map((c) => c.tag)); };
  if (!jobs.length) fin();
  for (let k = 0; k < nW; k++) {
    const wk = new Worker(__filename), feed = () => wk.postMessage(next < jobs.length ? jobs[next++] : null);
    wk.on('message', (r) => { J.res.push(r); done++; if (done % 40 === 0) { process.stderr.write(`[${done}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분\n`); save(); } feed(); });
    wk.on('error', (e) => console.error(e));
    wk.on('exit', () => { if (!--live) fin(); });
    feed();
  }
}
