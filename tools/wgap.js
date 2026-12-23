'use strict';
/* 무기 격차 표 (T47a, T53d1 에서 11종과 새 규칙으로): 시험장(tools/arena.js)으로 무기마다 x 상황(웨이브 종류 7 x 웨이브 3개)을 잰다.
   팀: 11종 중 5종의 조합 462개 가운데 고르게 뽑은 묶음. 묶음 하나 = 11팀이고 무기마다 5번, 짝마다 2번(블록 설계 {1,3,4,5,9} mod 11 에 무기 순서를 섞은 것)이라 무기끼리 견주기에 치우침이 없다.
   칸 순서는 플레이어처럼 팀마다 가장 좋은 배치(1단계):
   웨이브 10 평소에서 처음 배치로 M* 를 찾고, 그 1.15배 세기에서 배치 60개(좌우 뒤집기는 같다고 봄)의 기지 피해를 다른 시드로 재어 가장 적은 것.
   배치는 상황마다 다시 고르지 않는다(모든 상황에 같은 배치).
   상황마다 ln M*(팀) = c + Σ a_w 를 최소제곱으로 맞추고(Σ a_w = 0), 무기 값 = exp(a_w)
   = 평균 무기 하나를 그 무기로 바꾸면 팀 M* 가 몇 배가 되나 (1.10 = +10%). 표의 흔들림 = 맞춤 오차에서 셈한 무기 값의 표준 오차.
   사용: node tools/wgap.js [--wn 3,10,20] [--types mix,heavy,...] [--nt 66] [--set 0] [--seeds 4] [--s0 1] [--out tools/wgap.json] [--report tools/wgap_report.txt] [--resume] [--arr json[,json…]]
         --arr 는 이미 고른 칸 배치를 다시 씀 (약 6분 아낌). --nt 0 이면 모든 조합, 11의 배수면 고른 묶음을 그만큼. 66팀이면 약 40분이고 무기 값의 흔들림은 상황 하나에 ±0.02~0.05, 전체 ±0.02쯤 (T53d1: 33팀끼리는 전체 값이 0.10 까지 벌어진 무기가 있었음). --set 6 은 앞의 묶음 6개를 건너뛰고 다음 것부터 (다른 팀으로 한 번 더 재서 흔들림을 볼 때). --s0 는 첫 시드
         --eval "Core.WEAPONS.rail.dmg=80" 은 바꾼 값으로 잼 (예산표로는 안 옮겨짐)
         node tools/wgap.js --show [json[,json…]]   (측정 없이 표만 다시. 여럿이면 합쳐서 맞춤)
         node tools/wgap.js --with blade --nt 24 --out tools/wgap_blade.json --report tools/wgap_blade.txt   (새 무기의 처음 맞춤, T53c3: 절반 남짓에 그 무기)
   한 무기의 후보 수치는 node tools/wgap_cand.js (그 무기가 든 팀만 다시 재어 빠르다) */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js');

const ARR = { wn: 10, over: 1.15, seeds: [101, 102, 103] };
const PERMS = []; { const pm = (a, r) => { if (!a.length) { PERMS.push(r); return; } a.forEach((x, i) => pm(a.slice(0, i).concat(a.slice(i + 1)), r.concat([x]))); }; pm([0, 1, 2, 3, 4], []); }
const tk = (t) => t.slice().sort().join(',');
const GUESS = (wn) => (wn <= 4 ? 25 : wn <= 15 ? 13 : 12);
const NAME = { blaster: '블래스터', shotgun: '샷건', laser: '레이저', pulse: '펄스', mortar: '캐논', tesla: '스파크', rail: '스나이퍼', acid: '애시드', blade: '블레이드', drone: '드론', cloud: '스콜' };
// 격차 규칙 (사용자 확정 2026-12-22, docs/overhaul.md 1절): ① 전체(상황 기하 평균) avg ② 잘하는 상황(top 위 안)이 good 개 이상, 못하는 상황(뒤에서 top 위 안)이 poor 개 이상 ③ 상황의 all 몫 넘게 top 위 안이면 만능
// near: 3위(뒤에서 3위)와 값 차이가 이 안이면 ② 에서는 3위 안으로 친다 (사용자 2026-12-23: 11종이라 3위 근처가 흔들림보다 촘촘함). ③ 만능은 순위 그대로
const RULE = { avg: [0.9, 1.1], top: 3, good: 2, poor: 1, all: 1 / 2, near: 0.03 };
const OWNLANE = ['laser'];  // 자기 레인을 지우는 힘을 잘하는 상황으로 인정 (사용자 2026-12-23). 시험장의 팀 값에는 안 나타난다
const SUPPORT = ['acid'];   // 서포트 무기: 만능(③)이어도 괜찮다 (사용자 2026-12-17·22). 그래서 못하는 상황이 없어도 괜찮다고 본다
const VN = { mix: '평소', heavy: '대형', fast: '질주', swarm: '무리', focus: '몰림', line: '일렬', elite: '정예' };

// 56팀 (8종 중 5종)
function teams(W) {
  const out = [], comb = (s, r) => { if (r.length === 5) { out.push(r); return; } for (let i = s; i < W.length; i++) comb(i + 1, r.concat([W[i]])); };
  comb(0, []); return out;
}
// 팀을 n 개만: 무기와 짝이 고르게 나오도록 하나씩 고른다 (결정론). must 무기는 절반 남짓의 팀에 들게
function someTeams(T, W, n, must) {
  const c1 = {}, c2 = {}, out = [], left = T.slice(), pr = (t) => { const a = []; for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) a.push(t[i] + t[j]); return a; };
  while (out.length < n && left.length) {
    let b = -1, bs = Infinity;
    left.forEach((t, i) => {
      const inM = !!must && t.indexOf(must) >= 0; if (must && inM !== (out.length % 9 % 2 === 0)) return;
      let s = 0; for (const w of t) if (w !== must) s += 10 * (c1[w] || 0) * (c1[w] || 0) + 5 * (c1[w] || 0); for (const p of pr(t)) s += (c2[p] || 0) * (c2[p] || 0) + (c2[p] || 0); s += ((i * 7919) % 101) / 1000;
      if (s < bs) { bs = s; b = i; }
    });
    if (b < 0) break;
    const t = left.splice(b, 1)[0]; out.push(t); for (const w of t) c1[w] = (c1[w] || 0) + 1; for (const p of pr(t)) c2[p] = (c2[p] || 0) + 1;
  }
  return out;
}
// 고른 묶음 (T53d1): 11종이면 11팀씩, 무기마다 5번·짝마다 2번. 묶음마다 무기 순서를 결정론으로 섞고, 이미 뽑은 팀이 들면 다시 섞는다
function evenTeams(W, n, skip) {
  if (W.length !== 11 || n % 11) return null;
  const Q = [1, 3, 4, 5, 9], out = [], used = new Set(); let x = 7;
  const rn = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  for (let b = 0; b < skip + n / 11;) {
    const o = W.slice(); for (let i = 10; i > 0; i--) { const j = Math.floor(rn() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    const B = W.map((_, i) => Q.map((q) => o[(q + i) % 11]).sort((p, q) => W.indexOf(p) - W.indexOf(q)));
    if (B.some((t) => used.has(tk(t)))) continue;
    for (const t of B) { used.add(tk(t)); if (b >= skip) out.push(t); }
    b++;
  }
  return out;
}
// 상황 하나: 팀마다 lnM -> 무기 a_w (최소제곱, Σa = 0). 정규방정식을 가우스 소거로
function fit(W, rows) {
  const n = W.length, m = n + 1, X = rows.map((r) => [1].concat(W.map((w) => (r.team.indexOf(w) >= 0 ? 1 : 0)))), y = rows.map((r) => r.lnM);
  X.push([0].concat(W.map(() => 1))); y.push(0);                       // 제약 Σa = 0 을 무겁게 한 줄로
  const wt = rows.map(() => 1).concat([1e4]);
  const Aa = Array.from({ length: m }, () => new Array(m + 1).fill(0));
  for (let i = 0; i < X.length; i++) for (let p = 0; p < m; p++) { for (let q = 0; q < m; q++) Aa[p][q] += wt[i] * X[i][p] * X[i][q]; Aa[p][m] += wt[i] * X[i][p] * y[i]; }
  for (let p = 0; p < m; p++) { let r = p; for (let q = p + 1; q < m; q++) if (Math.abs(Aa[q][p]) > Math.abs(Aa[r][p])) r = q; [Aa[p], Aa[r]] = [Aa[r], Aa[p]];
    for (let q = 0; q < m; q++) if (q !== p) { const f = Aa[q][p] / Aa[p][p]; for (let c = p; c <= m; c++) Aa[q][c] -= f * Aa[p][c]; } }
  const b = Aa.map((r, i) => r[m] / r[i]);
  let ss = 0; for (let i = 0; i < rows.length; i++) { let e = y[i]; for (let p = 0; p < m; p++) e -= X[i][p] * b[p]; ss += e * e; }
  const o = {}; W.forEach((w, i) => { o[w] = b[i + 1]; });
  const rmse = Math.sqrt(ss / Math.max(1, rows.length - n)), r = rows.length * 5 / n, lam = r * 4 / (n - 1);
  return { a: o, c: b[0], rmse, se: rmse * Math.sqrt((1 - 1 / n) / (r - lam)) };   // se: 무기 값의 표준 오차 (고른 묶음일 때의 식)
}

const width = (s) => [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - width(s)));
const lpad = (s, n) => ' '.repeat(Math.max(0, n - width(s))) + String(s);

// 여러 번 잰 것(다른 팀·다른 시드)을 합침
function merge(Js) {
  if (Js.length === 1) return Js[0];
  const J = Object.assign({}, Js[0], { res: [], nTeam: 0, ms: 0, arr: {} });
  for (const o of Js) { J.res = J.res.concat(o.res.map((r) => Object.assign({ s0: o.s0 || 1 }, r))); J.nTeam += o.nTeam; J.ms += o.ms; Object.assign(J.arr, o.arr); }
  return J;
}
// 상황마다 맞춘 무기 값과 규칙 검사 (report 와 예산표 tools/budget.js 가 같이 씀)
function wstats(J) {
  const W = J.W, sits = []; for (const wn of J.wn) for (const v of J.types) sits.push({ wn, v, key: wn + '|' + v });
  const F = {};
  for (const s of sits) { const rows = J.res.filter((r) => r.key === s.key && r.lnM != null); if (rows.length >= W.length + 2) F[s.key] = fit(W, rows); }
  const done = sits.filter((s) => F[s.key]);
  const rank = {}; for (const w of W) rank[w] = { good: [], poor: [], top: 0, ln: [], wn: {} };
  for (const s of done) {
    const o = W.slice().sort((x, y) => F[s.key].a[y] - F[s.key].a[x]);
    const val = (w) => Math.exp(F[s.key].a[w]), hi = val(o[RULE.top - 1]) - RULE.near, lo = val(o[o.length - RULE.top]) + RULE.near;
    o.slice(0, RULE.top).forEach((w) => rank[w].top++);
    for (const w of W) { if (val(w) >= hi) rank[w].good.push(s); if (val(w) <= lo) rank[w].poor.push(s); }
    for (const w of W) { rank[w].ln.push(F[s.key].a[w]); (rank[w].wn[s.wn] = rank[w].wn[s.wn] || []).push(F[s.key].a[w]); }
  }
  const out = {}, gm = (xs) => Math.exp(xs.reduce((a, b) => a + b, 0) / xs.length);
  for (const w of W) {
    const r = rank[w]; if (!r.ln.length) continue;
    const g = gm(r.ln), lo = Math.exp(Math.min(...r.ln)), hi = Math.exp(Math.max(...r.ln)), sup = SUPPORT.indexOf(w) >= 0;
    const bad = [];
    if (g < RULE.avg[0] || g > RULE.avg[1]) bad.push(`① 전체 ${g > 1 ? '+' : ''}${((g - 1) * 100).toFixed(0)}%`);
    if (r.good.length < RULE.good && OWNLANE.indexOf(w) < 0) bad.push(`② 잘하는 상황 ${r.good.length}개`);
    if (r.poor.length < RULE.poor) bad.push('② 못하는 상황 없음' + (sup ? '(서포트라 괜찮음)' : ''));
    if (r.top > done.length * RULE.all) bad.push('③ 만능' + (sup ? '(서포트라 괜찮음)' : ''));
    const by = {}; for (const k of Object.keys(r.wn)) by[k] = gm(r.wn[k]);
    out[w] = { g, lo, hi, good: r.good, poor: r.poor, by, n: done.length, bad };
  }
  return { F, done, out };
}
function report(J) {
  const W = J.W, L = [], { F, done, out } = wstats(J);
  L.push(`무기 격차 표 (T47a 시험장). 값 = 평균 무기 하나를 그 무기로 바꿀 때 팀 M* 배수. 팀 ${J.nTeam}개, 시드 ${J.seeds}개${J.ev ? ', 바꾼 값 ' + J.ev : ''}, 강화 ${J.lv}, 보스 거대체, 판 4개 이음 고정`);
  L.push(`측정 ${J.res.length}개 / ${J.wn.length * J.types.length * J.nTeam}, 걸린 시간 ${(J.ms / 60000).toFixed(1)}분 (CPU ${J.cpu}개)`);
  L.push('');
  for (const wn of J.wn) {
    L.push(`-- 웨이브 ${wn} --`);
    L.push(pad('', 9) + J.types.map((v) => lpad(VN[v] || v, 7)).join('') + lpad('평균', 7));
    for (const w of W) {
      const xs = J.types.map((v) => F[wn + '|' + v] ? F[wn + '|' + v].a[w] : null);
      const ok = xs.filter((x) => x != null);
      L.push(pad(NAME[w] || w, 9) + xs.map((x) => lpad(x == null ? '-' : Math.exp(x).toFixed(2), 7)).join('') + lpad(ok.length ? Math.exp(ok.reduce((a, b) => a + b, 0) / ok.length).toFixed(2) : '-', 7));
    }
    L.push(pad('맞춤 오차', 9) + J.types.map((v) => lpad(F[wn + '|' + v] ? (F[wn + '|' + v].rmse * 100).toFixed(1) + '%' : '-', 7)).join(''));
    L.push(pad('흔들림', 9) + J.types.map((v) => lpad(F[wn + '|' + v] ? '±' + F[wn + '|' + v].se.toFixed(2) : '-', 7)).join(''));
    L.push('');
  }
  L.push(`-- 규칙 검사 (상황 ${done.length}개) --`);
  L.push(pad('무기', 9) + lpad('전체', 7) + J.wn.map((n) => lpad('웨' + n, 7)).join('') + lpad('최저', 7) + lpad('최고', 7) + lpad('잘함', 6) + lpad('못함', 6) + '  판정');
  const sn = (xs) => J.wn.map((n) => { const t = xs.filter((s) => s.wn === n).map((s) => VN[s.v] || s.v); return t.length ? `${n} ${t.join('·')}` : ''; }).filter(Boolean).join(' / ') || '-';
  for (const w of W) {
    const o = out[w]; if (!o) continue;
    L.push(pad(NAME[w] || w, 9) + lpad(o.g.toFixed(2), 7) + J.wn.map((n) => lpad(o.by[n] ? o.by[n].toFixed(2) : '-', 7)).join('') + lpad(o.lo.toFixed(2), 7) + lpad(o.hi.toFixed(2), 7) + lpad(o.good.length, 6) + lpad(o.poor.length, 6) + '  ' + (o.bad.join(', ') || '안'));
  }
  L.push(''); L.push(`-- 잘하는 상황 (${RULE.top}위 안, 차이 ${RULE.near} 까지) | 못하는 상황 (뒤에서 ${RULE.top}위 안, 차이 ${RULE.near} 까지) --`);
  for (const w of W) if (out[w]) L.push(pad(NAME[w] || w, 9) + ' ' + sn(out[w].good) + '  |  ' + sn(out[w].poor));
  L.push('규칙(사용자 확정 2026-12-22): ① 전체(상황 기하 평균) 0.9~1.1 ② 잘하는 상황(3위 안) 둘 이상, 못하는 상황(뒤에서 3위 안) 하나 이상 ③ 상황의 절반 넘게 3위 안이면 만능(서포트 산성은 괜찮음). ② 는 3위와 0.03 안이면 3위 안으로 치고, 레이저는 자기 레인을 지우는 힘을 잘하는 상황으로 인정 (사용자 2026-12-23)');
  return L.join('\n');
}

// 1단계: 팀 하나의 배치 고르기
function arrange(j) {
  const t0 = j.team, sp = { wn: ARR.wn, v: 'mix', lv: j.lv };
  const r0 = A.findM(Object.assign({ team: t0 }, sp), [1, 2, 3], { guess: GUESS(ARR.wn) }), M = Math.exp(r0.lnM) * ARR.over;
  let best = null, bl = Infinity;
  for (const p of PERMS) {
    if (p[0] > p[4]) continue;                          // 좌우 뒤집기는 같다고 본다
    const team = p.map((i) => t0[i]); let l = 0;
    for (const s of ARR.seeds) { l += A.runWave(Object.assign({ team }, sp), M, s); if (l >= bl) break; }
    if (l < bl) { bl = l; best = team; }
  }
  return { kind: 'arr', key: tk(t0), team: best };
}
if (!isMainThread && require.main === module) {
  { const Core = A.init(), ev = workerData && workerData.ev; if (ev) new Function('Core', ev)(Core); }
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    if (j.kind === 'arr') { parentPort.postMessage(arrange(j)); return; }
    const seeds = Array.from({ length: j.seeds }, (_, i) => j.s0 + i);
    const r = A.findM({ team: j.team, wn: j.wn, v: j.v, lv: j.lv }, seeds, { guess: GUESS(j.wn) });
    parentPort.postMessage({ key: j.key, team: j.team, lnM: r.fail ? null : r.lnM, fail: r.fail || null, sims: r.sims });
  });
} else if (require.main === module) {
  const outF = arg('out', path.join(__dirname, 'wgap.json')), repF = arg('report', path.join(__dirname, 'wgap_report.txt'));
  if (process.argv.includes('--show')) {
    const f = process.argv[process.argv.indexOf('--show') + 1], Js = (f && !f.startsWith('--') ? f : outF).split(',').map((x) => JSON.parse(fs.readFileSync(x, 'utf8')));
    console.log(report(merge(Js))); process.exit(0);
  }
  const Core = A.init(), ev = arg('eval', '');
  const W = Core.WEAPON_IDS.slice(), NT = +arg('nt', 66), all = teams(W), must = arg('with', '');
  const T = !NT || NT >= all.length ? all : !must && evenTeams(W, NT, +arg('set', 0)) || someTeams(all, W, NT, must);
  const J = { W, wn: arg('wn', '3,10,20').split(',').map(Number), types: arg('types', Core.WAVE_IDS.join(',')).split(','), seeds: +arg('seeds', 4), s0: +arg('s0', 1), lv: arg('lv', '40') === 'ref' ? 'ref' : +arg('lv', 40), nTeam: T.length, cpu: os.cpus().length, res: [], ms: 0 };
  if (ev) J.ev = ev;
  const old = fs.existsSync(outF) ? JSON.parse(fs.readFileSync(outF, 'utf8')) : null;
  if (process.argv.includes('--resume') && old) { J.res = old.res; J.arr = old.arr || {}; J.ms = old.ms || 0; }
  const arrF = arg('arr', ''); if (arrF) J.arr = Object.assign({}, ...arrF.split(',').map((f) => JSON.parse(fs.readFileSync(f, 'utf8')).arr), J.arr);   // 이미 고른 칸 배치를 다시 씀
  J.arr = J.arr || {};
  { const BD = require('./budget.js'); if (ev) new Function('Core', ev)(Core); J.defs = {}; for (const w of W) J.defs['weapon.' + w] = BD.defOf(Core, 'weapon.' + w); }   // 정의 사본 (예산표의 '다시 잼')
  const t0 = Date.now(), ms0 = J.ms, save = () => { J.ms = ms0 + Date.now() - t0; fs.writeFileSync(outF, JSON.stringify(J)); };
  const pool = (jobs, onRes, label) => new Promise((resolve) => {
    if (!jobs.length) { resolve(); return; }
    const nW = Math.min(jobs.length, J.cpu); let next = 0, done = 0, live = nW;
    for (let k = 0; k < nW; k++) {
      const wk = new Worker(__filename, { workerData: { ev } });
      const feed = () => wk.postMessage(next < jobs.length ? jobs[next++] : null);
      wk.on('message', (r) => { onRes(r); done++; if (done % 20 === 0 || done === jobs.length) { process.stderr.write(`[${label} ${done}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분\n`); save(); } feed(); });
      wk.on('error', (e) => console.error(e));
      wk.on('exit', () => { if (!--live) resolve(); });
      feed();
    }
  });
  (async () => {
    await pool(T.filter((t) => !J.arr[tk(t)]).map((team) => ({ kind: 'arr', team, lv: J.lv })), (r) => { J.arr[r.key] = r.team; }, '배치');
    const have = new Set(J.res.map((r) => r.key + '|' + tk(r.team)));
    const jobs = [];
    for (const wn of J.wn) for (const v of J.types) for (const t of T) { const key = wn + '|' + v; if (!have.has(key + '|' + tk(t))) jobs.push({ key, team: J.arr[tk(t)], wn, v, lv: J.lv, seeds: J.seeds, s0: J.s0 }); }
    jobs.sort((a, b) => b.wn - a.wn || (b.v === 'swarm') - (a.v === 'swarm'));   // 오래 걸리는 것부터
    await pool(jobs, (r) => { J.res.push(r); }, '측정');
    save(); const txt = report(J); fs.writeFileSync(repF, txt + '\n'); console.log(txt);
  })();
}
module.exports = { RULE, evenTeams, merge, teams, fit, wstats, report, NAME, VN, GUESS, tk };
