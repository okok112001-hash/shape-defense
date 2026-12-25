'use strict';
/* 형태 격차 (T53d2): 진화 형태 22개(무기 11종 x 2)를 섞은 팀의 한 칸에 바꿔 넣고 시험장(arena.js)의 팀 M* 로 견준다.
   상태: 웨이브 20, 다섯 자루 모두 진화 77강 6점 (사용자가 정한 자, 설계서 1절), 4개 이음, 거대체. --pt 10 은 95강 10점, --pt 1 은 51강 1점.
   팀: wgap.js 의 고른 묶음 (한 묶음 11팀: 무기마다 5번, 짝마다 2번)과 그 배치(tools/wgap.json 의 arr). 짝이 되는 무기도 진화해 자기 형태의 대표 찍기를 쓴다 (형태는 팀마다 번갈아).
   찍기: 덜 찍은 노드가 하나까지인 것만 후보 (노드를 여럿 조금씩 찍는 것은 뺌, 6점에 형태마다 2~5가지). 후보를 모두 재어(1단계 screen) **가장 좋은 둘의 평균**을 그 형태의 값으로 쓴다:
     최고 하나면 여러 후보 가운데 운 좋게 높게 재어진 것을 고르게 되고 (찍기가 많은 형태가 이득), 모두의 평균이면 안 찍을 찍기가 형태를 끌어내린다.
   팀이 버티는 세기(M*)라 부식·표식·보급처럼 옆 무기를 돕는 몫도 그대로 잡힌다. 액티브는 쓸 수 있을 때마다 바로 쓴다 (한붓 베기는 core brushAuto 가 긋는 길).
   값: 상황마다 ln M* = c + 형태 값의 합으로 맞춘 무기의 높이 + 같은 팀에서 형태만 바꾼 짝 차이(잰 것이 바로 견줘져 흔들림이 작다)의 절반. 모든 형태의 기하 평균이 1.
   사용: node tools/form_gap.js screen [--pt 6] [--types mix,swarm] [--only blaster,mortar.1]     찍기 고르기. 같은 팀에서 스킬 없는 그 무기 대비 (진화만 한 것)
         node tools/form_gap.js gap [--pt 6] [--types mix,…] [--nb 1]                            형태 값 (nb 묶음 = 11팀 x (1 + 5) 판). 고른 찍기는 screen 의 결과 파일에서
         node tools/form_gap.js cand 후보.json [--pt 6] [--types mix]                            후보 [{tag, f: 'mortar.1', ev: 'Core.MT.dlM = 1.2'}]: 그 형태의 고른 찍기 둘을 바꾼 값으로 다시 재어 기준과의 차이 (sk: [찍기,…] 를 주면 바꾼 쪽은 그 찍기로)
         node tools/form_gap.js show [--pt 6]                                                    표만
     공통: --res tools/form_gap.json (결과. 같은 판은 다시 안 잼, 이어서 됨) --seeds 4 --cpu 2 --wn 20 --ev "모두에 거는 글" */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs');
const A = require('./arena.js'), G = require('./wgap.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const KEEP = ['BL', 'SG', 'LS', 'PL', 'MT', 'TS', 'RL', 'AC', 'BLD', 'DRN', 'CLD'];
const LV = { 0: 51, 1: 51, 6: 77, 10: 95 };

// 가상 플레이어: 액티브는 쓸 수 있을 때마다
function useActs(C, S) {
  for (let k = 0; k < 5; k++) { const w = S.slots[k]; if (!w || !C.actReady(k)) continue;
    const st = C.stats(w); if (st.cm && C.nkMass(w, st) < 1) continue;   // 임계 질량 (T82e): 다 쌓인 뒤에 쏜다
    C.act(k); if (S.br) C.brushTool(k); }
}
if (!isMainThread && require.main === module) {
  const Core = A.init(), C0 = {}; for (const k of KEEP) C0[k] = JSON.stringify(Core[k]);
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    for (const k of KEEP) Object.assign(Core[k], JSON.parse(C0[k]));
    if (j.ev) new Function('Core', j.ev)(Core);
    const t0 = Date.now();
    const r = A.findM({ team: j.team, wn: j.wn, v: j.v, boss: j.boss, lv: j.lv,
      add: (C, S) => { j.sk.forEach((s, k) => { const w = S.slots[k]; if (!w || !s) return; w.evo = true; w.form = s.f; w.skp = 10; w.sk = Object.assign({}, s.sk); C.dirty(w); }); C.bdirty(); },
      tick: useActs }, Array.from({ length: j.seeds }, (_, i) => 1 + i), { guess: j.guess, st: j.st, prec: 0.06 });
    parentPort.postMessage({ key: j.key, lnM: r.fail ? null : r.lnM, fail: r.fail, ms: Date.now() - t0 });
  });
}

/* ---------- 찍기 ---------- */
function builds(C, W, f, P) {
  const T = C.SKILLS[W], N = T.br[f].nodes, out = [];
  const ok = (sk) => N.every((n) => !sk[n.id] || (!n.par || (sk[n.par] || 0) >= T.by[n.par].max) && !(n.alt && N.some((m) => m !== n && m.alt === n.alt && sk[m.id])));
  const rec = (i, left, sk) => {
    if (i === N.length) { if (!left && ok(sk) && N.filter((n) => sk[n.id] && sk[n.id] < n.max).length <= 1) out.push(Object.assign({}, sk)); return; }
    const n = N[i]; for (let r = Math.min(n.max, Math.floor(left / n.cost)); r >= 0; r--) { if (r) sk[n.id] = r; else delete sk[n.id]; rec(i + 1, left - r * n.cost, sk); }
  };
  rec(0, P, {}); return out;
}
const bk = (sk) => Object.keys(sk).sort().map((k) => k + sk[k]).join('+') || '없음';

module.exports = { builds, bk, useActs, KEEP };
if (isMainThread && require.main === module) main();

function main() {
  const mode = process.argv[2], PT = +arg('pt', 6), WN = +arg('wn', PT === 1 ? 12 : 20), lv = LV[PT], seeds = +arg('seeds', 4), EV = arg('ev', '');
  const C = A.init(), resF = arg('res', path.join(__dirname, 'form_gap.json'));
  const J = fs.existsSync(resF) ? JSON.parse(fs.readFileSync(resF, 'utf8')) : { res: {} };
  const WS = C.WEAPON_IDS, arr = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8')).arr;
  const Fs = []; for (const W of WS) for (const f of [0, 1]) Fs.push(W + '.' + f);
  const nm = (F) => { const [W, f] = F.split('.'); return C.SKILLS[W].br[f].name; };
  const nn = (W, sk) => Object.keys(sk).map((id) => C.SKILLS[W].by[id].nw.name + (C.SKILLS[W].by[id].max > 1 ? sk[id] : '')).join(' + ') || '-';
  const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length, sd = (x) => { const m = mean(x); return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, x.length - 1)); };
  const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0)));
  const ex = (x) => (x == null || isNaN(x) ? '   -' : Math.exp(x).toFixed(2));
  const B = {}; for (const F of Fs) { const [W, f] = F.split('.'); B[F] = builds(C, W, +f, PT); }
  const teams = (n) => G.evenTeams(WS, 11 * n, 0).map((t) => arr[G.tk(t)]);
  const formAt = (ti, W) => (ti + WS.indexOf(W) * 3 + Math.floor(ti / 11)) % 2;
  const keyOf = (q) => [q.wn, q.v, q.boss || 'giant', q.lv, q.seeds, q.team.map((W, k) => W + ':' + (q.sk[k] ? q.sk[k].f + bk(q.sk[k].sk) : '')).join(','), q.ev || ''].join('|');
  const val = (q) => { const r = J.res[keyOf(q)]; return r && r.lnM != null ? r.lnM : null; };
  // 판 하나: 팀 ti, 상황 v, 칸마다 형태·찍기 (over 로 한 무기만 바꿈)
  const pickOf = (F, ti) => { const p = (J.pick || {})[PT + '|' + F]; return p ? p[ti % p.length] : B[F][0]; };
  const plate = (T, ti, v, over, ev) => {
    const q = { wn: WN, v, lv, seeds, team: T, ev: ev || EV };
    q.sk = T.map((W) => (over && over.W === W ? { f: over.f, sk: over.sk } : { f: formAt(ti, W), sk: pickOf(W + '.' + formAt(ti, W), ti) })); return q;
  };
  const run = (qs, done) => {
    const seen = new Set(), jobs = qs.filter((q) => { const k = keyOf(q); if (k in J.res || seen.has(k)) return false; seen.add(k); return true; }).map((q) => Object.assign({ key: keyOf(q), guess: 20 }, q));
    const save = () => { const t = resF + '.tmp'; fs.writeFileSync(t, JSON.stringify(J)); fs.renameSync(t, resF); }, t0 = Date.now(), n = Math.min(jobs.length, +arg('cpu', 2)); let nx = 0, dn = 0, live = n;
    process.stderr.write(`판 ${jobs.length}개 (이미 잰 것 ${qs.length - jobs.length})\n`);
    if (!n) return done();
    const near = {}, tie = {}; for (const q of qs) { const r = J.res[keyOf(q)]; if (r && r.lnM != null) near[[q.v, G.tk(q.team)]] = r.lnM; } for (const j of jobs) tie[j.key] = [j.v, G.tk(j.team)];   // 같은 팀에서 이미 잰 값이 어림값
    for (let i = 0; i < n; i++) {
      const wk = new Worker(__filename), feed = () => { const j = jobs[nx++]; if (j) { const g = near[[j.v, G.tk(j.team)]]; if (g != null) { j.guess = Math.exp(g) / Math.pow(1.05, lv - 40); j.st = 0.22; } } wk.postMessage(j || null); };
      wk.on('message', (r) => { J.res[r.key] = { lnM: r.lnM, ms: r.ms }; if (r.fail) J.res[r.key].fail = r.fail; else near[tie[r.key]] = r.lnM; if (++dn % 20 === 0) { save(); process.stderr.write(`[${dn}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분\n`); } feed(); });
      wk.on('error', (e) => { console.error(e); });
      wk.on('exit', () => { if (!--live) { save(); done(); } }); feed();
    }
  };
  const types = arg('types', mode === 'screen' ? 'mix,swarm' : 'mix,heavy,fast,swarm,focus,line,elite').split(','), VN = { mix: '평소', heavy: '대형', fast: '질주', swarm: '무리', focus: '몰림', line: '일렬', elite: '정예' };

  /* 1단계: 찍기 고르기 */
  if (mode === 'screen') {
    const only = arg('only', '').split(',').filter(Boolean), T = teams(1), P = [], sel = Fs.filter((F) => !only.length || only.includes(F) || only.includes(F.split('.')[0]));
    J.pick = J.pick || {}; const pk0 = J.pick; J.pick = arg('ref', '') ? pk0 : {};   // 짝의 찍기는 큰 줄기(첫 후보)로 고정
    T.forEach((t, ti) => { for (const v of types) for (const W of t) { if (!sel.some((F) => F.split('.')[0] === W)) continue; P.push([W, null, v, plate(t, ti, v, { W, f: 0, sk: {} })]); for (const F of sel) if (F.split('.')[0] === W) for (const sk of B[F]) P.push([F, sk, v, plate(t, ti, v, { W, f: +F.split('.')[1], sk })]); } });
    run(P.map((p) => p[3]), () => {
      const L = [`찍기마다 세기 (진화만 하고 안 찍은 같은 무기 대비 팀 M*, ${PT}점, 웨이브 ${WN}, 상황 ${types.map((v) => VN[v]).join('·')}, 팀 5개)`];
      for (const F of sel) {
        const W = F.split('.')[0], rows = B[F].map((sk) => {
          const by = types.map((v) => { const ds = P.filter((p) => p[0] === F && p[1] === sk && p[2] === v).map((p) => { const T0 = p[3].team, z = P.find((q) => q[0] === W && q[1] === null && q[2] === v && q[3].team === T0); const a = val(p[3]), b = val(z[3]); return a == null || b == null ? null : a - b; }).filter((x) => x != null); return ds; });
          const all = by.flat(); return { sk, by: by.map((d) => (d.length ? mean(d) : NaN)), m: mean(by.map((d) => mean(d))), se: sd(all) / Math.sqrt(all.length) };
        }).sort((a, b) => b.m - a.m);
        pk0[PT + '|' + F] = rows.slice(0, 2).map((r) => r.sk);
        L.push(`[${F} ${nm(F)}]`); rows.forEach((r, i) => L.push(`  ${i < 2 ? '*' : ' '} ${ex(r.m)} ±${r.se.toFixed(2)}  (${r.by.map(ex).join(' ')})  ${nn(W, r.sk)}`));
      }
      J.pick = pk0; fs.writeFileSync(resF, JSON.stringify(J)); console.log(L.join('\n'));
    });
    return;
  }
  /* 2단계: 형태 값 */
  const nb = +arg('nb', 1), T = teams(nb), plates = [];
  const flip = (t, ti, W, v, ev) => { const f = 1 - formAt(ti, W); return plate(t, ti, v, { W, f, sk: pickOf(W + '.' + f, ti) }, ev); };
  T.forEach((t, ti) => { for (const v of types) { plates.push(plate(t, ti, v)); for (const W of t) plates.push(flip(t, ti, W, v)); } });
  const table = () => {
    const res = {}, D = {}, L = [`형태 격차 표 (tools/form_gap.js): ${PT}점 ${lv}강, 웨이브 ${WN}, 팀 ${T.length}개, 시드 ${seeds}개${EV ? ', 바꾼 값 ' + EV : ''}. 값 = 평균 형태 하나를 그 형태로 바꿀 때 팀 M* 배수`];
    for (const v of types) {
      const rows = []; T.forEach((t, ti) => { const q0 = plate(t, ti, v), a = val(q0); if (a != null) rows.push({ team: q0.team.map((W, k) => W + '.' + q0.sk[k].f), lnM: a });
        for (const W of t) { const q = flip(t, ti, W, v), b = val(q); if (b == null) continue; rows.push({ team: q.team.map((X, k) => X + '.' + q.sk[k].f), lnM: b }); if (a != null) ((D[v] = D[v] || {})[W] = D[v][W] || []).push(formAt(ti, W) === 0 ? a - b : b - a); } });
      if (rows.length < 30) continue;
      // 무기 높이: 짝 차이의 절반을 뺀 값에 무기 11개로 맞춤
      const half = (F) => { const [W, f] = F.split('.'), d = D[v] && D[v][W] ? mean(D[v][W]) : 0; return f === '0' ? d / 2 : -d / 2; };
      const fit = G.fit(WS, rows.map((r) => ({ team: r.team.map((F) => F.split('.')[0]), lnM: r.lnM - r.team.reduce((s, F) => s + half(F), 0) })));
      res[v] = {}; for (const F of Fs) res[v][F] = fit.a[F.split('.')[0]] + half(F);
    }
    const vs = Object.keys(res); L.push(pad('', 26) + vs.map((v) => pad(VN[v], 6)).join('') + '전체   짝 차이(첫/둘째)  판정');
    const all = {}; for (const F of Fs) all[F] = mean(vs.map((v) => res[v][F]));
    for (const W of WS) for (const f of [0, 1]) {
      const F = W + '.' + f, d = vs.flatMap((v) => D[v][W]), dv = vs.map((v) => mean(D[v][W])), r = Math.exp(mean(dv)), o = Math.exp(all[F]), bad = [];
      if (o < 0.85 || o > 1.15) bad.push('전체 밖'); if (!f && (r > 1.1 || r < 1 / 1.1)) bad.push('짝 밖');
      L.push(pad(F + ' ' + nm(F), 26) + vs.map((v) => pad(ex(res[v][F]), 6)).join('') + pad(ex(all[F]), 7) + (f ? pad('', 18) : pad(r.toFixed(2) + ' ±' + (sd(d) / Math.sqrt(d.length)).toFixed(2), 18)) + ' ' + (bad.join(', ') || '안'));
    }
    return { txt: L.join('\n'), all, res };
  };
  if (mode === 'show') { console.log(table().txt); return; }
  if (mode === 'gap') { run(plates, () => { const t = table().txt; console.log(t); if (arg('report', '')) fs.writeFileSync(arg('report'), t + '\n'); }); return; }
  if (mode === 'cand') {
    const cs = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), P = [];
    for (const c of cs) { const [W, f] = c.f.split('.'); T.forEach((t, ti) => { if (!t.includes(W)) return; for (const v of types) { const pk = pickOf(c.f, ti), over = { W, f: +f, sk: pk }, ov2 = { W, f: +f, sk: c.sk ? c.sk[ti % c.sk.length] : pk }; P.push([c, v, plate(t, ti, v, over), plate(t, ti, v, ov2, (EV ? EV + ';' : '') + c.ev)]); } }); }
    run(P.flatMap((p) => [p[2], p[3]]), () => {
      for (const c of cs) { const by = types.map((v) => P.filter((p) => p[0] === c && p[1] === v).map((p) => { const a = val(p[3]), b = val(p[2]); return a == null || b == null ? null : a - b; }).filter((x) => x != null)), al = by.flat();
        console.log(`${pad(c.tag, 18)} ${pad(c.f, 10)} 지금 대비 ${ex(mean(by.map(mean)))} ±${(sd(al) / Math.sqrt(al.length)).toFixed(2)}  (${types.map((v, i) => VN[v] + ' ' + ex(mean(by[i]))).join(', ')})  ${c.ev}`); }
    });
  }
}
