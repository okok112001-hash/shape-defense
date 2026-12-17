'use strict';
/* 거래 후보 재기 (T47g): ctab.js 와 같은 시험장·환산식으로 거래 후보 여럿을 한 번에 잰다 (core 를 고치기 전에).
   후보 = { tag, id, ev, o, base, note }
     id: 거래 id ('' 면 거래 없음 = 다른 후보의 기준으로 쓰는 판)
     ev: 재기 전에 core 에 실행할 글 (예 "Core.PACT.sweepMob = 1.6"). 일꾼은 판마다 PACT·PIPE_THICK 을 처음 값으로 되돌린 뒤 실행
     o:  시험장 선택 { lvUp: 칸 (그 칸 무기 +1강: 외길의 대상), perm: [칸 순서] (팀 배치를 바꿈: 집중의 재배치), b5: 1 (판을 5개 이음으로),
           boss: 보스 id (기본 거대체) }
     base: 기준 판의 tag (없으면 o.boss 가 거대체 밖이면 btab.json 의 그 보스, 아니면 ctab.json 의 거래 없음)
     pick: 같은 팀에서 tag 들 중 가장 좋은 것을 그 팀 값으로 (외길 대상·집중 배치를 플레이어가 고른다)
   사용: node tools/ctab_cand.js 후보.json [--seeds 6] [--out tools/ctab_cand.json] [--fresh]   (같은 tag 는 다시 안 잼, --fresh 면 처음부터)
         node tools/ctab_cand.js --show [후보.json]
   표: 전투(팀 8개 기하 평균, 최저·최고), 성장(ev 를 건 core 로 econ), 값, 기준값(값/1.2), 목표(운용 난이도). */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js');
const G = require('./wgap.js');
const { TEAMS } = require('./btab.js');
const CT = require('./ctab.js');
const WN = 10, LV = 40;

// PACT·PIPE_THICK 을 처음 값으로 (후보가 더한 키도 지움)
function reset(C, P0, T0) { for (const [o, j] of [[C.PACT, P0], [C.PIPE_THICK, T0]]) { const v = JSON.parse(j); for (const k of Object.keys(o)) if (!(k in v)) delete o[k]; Object.assign(o, v); } }
function jobSpec(Core, j) {
  const s = CT.spec({ k: 'pact', id: j.id, team: j.team, wn: WN, x: j.x });
  const o = j.o || {}, add0 = s.add;
  if (o.boss) s.boss = o.boss;
  s.add = (C, S) => {
    if (o.b5) { const b = S.m3, pick = S.slots.map((w) => w && w.type); for (let r = 0; r < b.R; r++) for (let c = 0; c < b.C; c++) if (pick[c]) b.g[r * b.C + c].s = pick[c]; }
    add0(C, S);
    if (o.lvUp != null && S.slots[o.lvUp]) { S.slots[o.lvUp].lv += o.lvN || 1; S.slots[o.lvUp].hi = S.slots[o.lvUp].lv; C.dirty(S.slots[o.lvUp]); }
  };
  return s;
}

if (!isMainThread && require.main === module) {
  const Core = A.init();
  const P0 = JSON.stringify(Core.PACT), T0 = JSON.stringify(Core.PIPE_THICK);
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    reset(Core, P0, T0);
    if (j.ev) new Function('Core', j.ev)(Core);
    const seeds = Array.from({ length: j.seeds }, (_, i) => 1 + i);
    const r = A.findM(jobSpec(Core, j), seeds, { guess: G.GUESS(WN) });
    parentPort.postMessage({ tag: j.tag, t: j.t, x: j.x || undefined, lnM: r.fail ? null : r.lnM, fail: r.fail || null, sims: r.sims });
  });
} else if (require.main === module) {
  const outF = arg('out', path.join(__dirname, 'ctab_cand.json')), repF = outF.replace(/\.json$/, '_report.txt');
  const C0 = require(path.resolve(__dirname, '..', 'src', 'core.js'));
  const show = process.argv.includes('--show');
  let inF = null; { const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) { if (a[i] === '--seeds' || a[i] === '--out') i++; else if (!a[i].startsWith('--')) inF = a[i]; } }
  const J = fs.existsSync(outF) && !process.argv.includes('--fresh') ? JSON.parse(fs.readFileSync(outF, 'utf8')) : { res: [], cands: {}, ms: 0 };
  if (inF) for (const c of JSON.parse(fs.readFileSync(inF, 'utf8'))) {
    const old = J.cands[c.tag];
    if (old && JSON.stringify(old) !== JSON.stringify(c)) J.res = J.res.filter((r) => r.tag !== c.tag);   // 바뀐 후보는 다시 잼
    J.cands[c.tag] = c;
  }
  const seedsN = +arg('seeds', 6);
  const Wj = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8'));
  const arr = TEAMS.map((t) => Wj.arr && Wj.arr[G.tk(t)] || t);
  const save = () => fs.writeFileSync(outF, JSON.stringify(J));
  const fin = () => { save(); const txt = report(J, C0); fs.writeFileSync(repF, txt + '\n'); console.log(txt); };
  if (show) { fin(); process.exit(0); }
  const have = new Set(J.res.map((r) => r.tag + '|' + r.t + '|' + (r.x || ''))), jobs = [];
  for (const c of Object.values(J.cands)) for (let t = 0; t < TEAMS.length; t++) for (const v of vx(C0, c)) {
    if (c.pick || c.econOnly || have.has(c.tag + '|' + t + '|' + v.x)) continue;
    const pm = c.o && c.o.perm || CT.perm(v.x), tm = pm ? pm.map((i) => arr[t][i]) : arr[t];
    jobs.push({ tag: c.tag, id: c.id, ev: c.ev || '', o: c.o || {}, x: v.x || undefined, t, team: tm, seeds: seedsN });
  }
  jobs.sort((a, b) => (/rapid|mixed|gate/.test(b.id) || !!(b.o && b.o.boss)) - (/rapid|mixed|gate/.test(a.id) || !!(a.o && a.o.boss)));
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

// 재는 변형 (T47h): 후보에 o 가 없으면 ctab.js 와 같은 변형(vars: 판 거래 5개 이음, 고집 불통 보스 평균, 집중·외길 고르기), 있으면 예전처럼 하나
function vx(C, c) { return (c.o && Object.keys(c.o).length) || c.base ? [{ x: '', b: null }] : CT.vars(C, c.id).v; }
function vc(C, c) { return (c.o && Object.keys(c.o).length) || c.base ? 'max' : CT.vars(C, c.id).c; }
// 기준 판의 lnM (팀 t). x: 변형이면 ctab.json 의 같은 변형 기준 (거래 없음)
function baseLn(J, c, t, x) {
  if (x != null) { const P = JSON.parse(fs.readFileSync(path.join(__dirname, 'ctab.json'), 'utf8')); const r = P.res.find((y) => y.k === 'pact' && y.id === '' && y.wn === WN && y.t === t && (y.x || '') === x); return r ? r.lnM : null; }
  if (c.base) { const r = J.res.find((x) => x.tag === c.base && x.t === t); return r ? r.lnM : null; }
  if (c.o && c.o.boss && c.o.boss !== 'giant') {
    const B = JSON.parse(fs.readFileSync(path.join(__dirname, 'btab.json'), 'utf8'));
    const r = B.res.find((x) => x.boss === c.o.boss && x.v === 'mix' && x.wn === WN && x.t === t); return r ? r.lnM : null;
  }
  const P = JSON.parse(fs.readFileSync(path.join(__dirname, 'ctab.json'), 'utf8'));
  const r = P.res.find((x) => x.k === 'pact' && x.id === '' && x.wn === WN && x.t === t); return r ? r.lnM : null;
}
function report(J, C) {
  const width = (s) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
  const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - width(s))), lp = (s, n) => ' '.repeat(Math.max(0, n - width(s))) + String(s);
  const gm = (xs) => Math.exp(xs.reduce((a, b) => a + b, 0) / xs.length);
  const BD = require('./budget.js'), IW = (() => { const f = path.join(__dirname, 'budget.json'); const B = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; return Object.assign({ part: 0.3, gold: 3.3 }, B.itemW || {}); })();
  const L = [`거래 후보 (T47g, ctab_cand.js). 웨이브 ${WN} 시험장, 강화 ${LV}, 팀 ${TEAMS.length}개. 기준값 = 값 / ${CT.PT.base}, 목표 = 운용 난이도 수치 ±${CT.PT.tol * 100}%`, ''];
  L.push(pad('후보', 22) + lp('전투', 7) + lp('최저', 6) + lp('최고', 6) + lp('성장', 7) + lp('값', 7) + lp('기준값', 8) + lp('목표', 6) + lp('잘맞음', 8) + '  판정  바꾼 값');
  const lnOf = (tag, t, vx0) => { const r = J.res.find((x) => x.tag === tag && x.t === t && (x.x || '') === (vx0 || '')); return r ? r.lnM : null; };
  const P0 = JSON.stringify(C.PACT), T0 = JSON.stringify(C.PIPE_THICK);
  for (const c of Object.values(J.cands)) {
    if (!c.id) continue;
    const d = [];
    for (let t = 0; t < TEAMS.length; t++) {
      const tags = c.pick || [c.tag]; let best = null;
      for (const tg of tags) {
        const cc = J.cands[tg] || c, V = vx(C, cc), ds = [];
        for (const v of V) { const a = baseLn(J, cc, t, v.b), b = lnOf(tg, t, v.x); if (a != null && b != null) ds.push(b - a); }
        if (ds.length < V.length) continue;
        const g = vc(C, cc) === 'mean' ? ds.reduce((p, q) => p + q, 0) / ds.length : Math.max(...ds);
        if (best == null || g > best) best = g;
      }
      if (best != null) d.push(best);
    }
    const nd = c.econOnly ? 0 : d.length;
    if (!c.econOnly && !nd) { L.push(pad(c.tag, 22) + '  (아직 안 잼)'); continue; }
    if (c.ev) new Function('Core', c.ev)(C);
    const pk = c.id === 'long' ? CT.longK(C) : null;   // T47g: 평생 값 (ctab.js econH)
    const e = CT.econH(C, IW, c.id, false, false, pk), eb = c.id === 'interest' ? CT.econH(C, IW, c.id, true, false, pk) : e;
    reset(C, P0, T0);
    const fb = nd ? gm(d) : 1, lo = nd ? Math.exp(Math.min(...d)) : 1, hi = nd ? Math.exp(Math.max(...d)) : 1;
    const val = fb * e.f, std = val / CT.PT.base, op = c.op != null ? c.op : CT.OPS[c.id] || 0, opm = BD.OP[op], best = hi * eb.f / CT.PT.base;
    const j = std < opm * (1 - CT.PT.tol) - 1e-9 ? '약함' : std > opm * (1 + CT.PT.tol) + 1e-9 ? '셈' : best > opm * CT.PT.best ? '잘맞으면셈' : '안';
    L.push(pad(c.tag, 22) + (nd ? lp(fb.toFixed(2), 7) + lp(lo.toFixed(2), 6) + lp(hi.toFixed(2), 6) : lp('-', 7) + lp('', 12)) + lp(e.f.toFixed(2), 7) + lp(val.toFixed(2), 7) + lp(std.toFixed(2), 8) + lp(opm.toFixed(2), 6) + lp(best.toFixed(2), 8) + '  ' + pad(j, 6) + (c.ev || '') + (c.note ? '  (' + c.note + ')' : ''));
  }
  L.push('', `걸린 시간 합 ${((J.ms || 0) / 60000).toFixed(1)}분`);
  return L.join('\n');
}
module.exports = { report };
