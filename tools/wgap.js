'use strict';
/* 무기 격차 표 (T47a): 시험장(tools/arena.js)으로 무기마다 x 상황(웨이브 종류 7 x 웨이브 3개)을 잰다.
   팀: 5종의 모든 조합 (8종이던 때 56개). 칸 순서는 플레이어처럼 팀마다 가장 좋은 배치(1단계):
   웨이브 10 평소에서 처음 배치로 M* 를 찾고, 그 1.15배 세기에서 배치 60개(좌우 뒤집기는 같다고 봄)의 기지 피해를 다른 시드로 재어 가장 적은 것.
   배치는 상황마다 다시 고르지 않는다(모든 상황에 같은 배치).
   상황마다 ln M*(팀) = c + Σ a_w 를 최소제곱으로 맞추고(Σ a_w = 0), 무기 값 = exp(a_w)
   = 평균 무기 하나를 그 무기로 바꾸면 팀 M* 가 몇 배가 되나 (1.10 = +10%).
   사용: node tools/wgap.js [--wn 3,10] [--types mix,heavy,...] [--seeds 4] [--out tools/wgap.json] [--report tools/wgap_report.txt] [--resume]
         node tools/wgap.js --show [json]   (측정 없이 표만 다시)
         node tools/wgap.js --with blade --nt 18 --out tools/wgap_blade.json --report tools/wgap_blade.txt   (새 무기의 처음 맞춤, T53c3: 팀을 골고루 18개만, 그중 절반 남짓에 그 무기. 약 10~15분)
   무기가 9종이면 모든 조합은 126팀이다 (10종 252, 11종 462): 전체를 다시 잴 때도 --nt 로 줄인다 */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js');

const ARR = { wn: 10, over: 1.15, seeds: [101, 102, 103] };
const PERMS = []; { const pm = (a, r) => { if (!a.length) { PERMS.push(r); return; } a.forEach((x, i) => pm(a.slice(0, i).concat(a.slice(i + 1)), r.concat([x]))); }; pm([0, 1, 2, 3, 4], []); }
const tk = (t) => t.slice().sort().join(',');
const GUESS = (wn) => (wn <= 4 ? 25 : wn <= 15 ? 13 : 12);
const NAME = { blaster: '블래스터', shotgun: '산탄포', laser: '레이저', pulse: '펄스', mortar: '박격포', tesla: '전격기', rail: '저격포', acid: '산성', blade: '칼', drone: '드론', cloud: '구름' };
const RULE3 = { avg: 0.95, spread: 1.4 };   // ③ 은 전체가 avg 아래거나 최고/최저가 spread 넘는 무기만 본다 (사용자 2026-12-17: 모든 무기가 1위일 필요는 없음. 값은 메인 제안)
const SUPPORT = ['acid'];   // 서포트 무기: 만능(②)이어도 괜찮다 (사용자 2026-12-17: 피해를 주는 무기가 만능이면 조정을 생각한다)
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
  return { a: o, c: b[0], rmse: Math.sqrt(ss / Math.max(1, rows.length - n)) };
}

const width = (s) => [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - width(s)));
const lpad = (s, n) => ' '.repeat(Math.max(0, n - width(s))) + String(s);

// 상황마다 맞춘 무기 값과 규칙 검사 (report 와 예산표 tools/budget.js 가 같이 씀)
function wstats(J) {
  const W = J.W, sits = []; for (const wn of J.wn) for (const v of J.types) sits.push({ wn, v, key: wn + '|' + v });
  const F = {};
  for (const s of sits) { const rows = J.res.filter((r) => r.key === s.key && r.lnM != null); if (rows.length >= W.length + 2) F[s.key] = fit(W, rows); }
  const done = sits.filter((s) => F[s.key]);
  const rank = {}; for (const w of W) rank[w] = { top1: 0, top2: 0, ln: [] };
  for (const s of done) {
    const o = W.slice().sort((x, y) => F[s.key].a[y] - F[s.key].a[x]);
    rank[o[0]].top1++; rank[o[0]].top2++; rank[o[1]].top2++;
    for (const w of W) rank[w].ln.push(F[s.key].a[w]);
  }
  const out = {};
  for (const w of W) {
    const r = rank[w]; if (!r.ln.length) continue;
    const g = Math.exp(r.ln.reduce((a, b) => a + b, 0) / r.ln.length), lo = Math.exp(Math.min(...r.ln)), hi = Math.exp(Math.max(...r.ln));
    const bad = [];
    if (g < 0.9 || g > 1.1) bad.push(`① 전체 ${g > 1 ? '+' : ''}${((g - 1) * 100).toFixed(0)}%`);
    if (r.top2 > done.length * 2 / 3) bad.push(SUPPORT.indexOf(w) >= 0 ? '② 만능(서포트라 괜찮음)' : '② 만능');
    if (!r.top1 && (g < RULE3.avg || hi / lo > RULE3.spread)) bad.push('③ 1위 없음');   // 평균이 낮거나 편차가 큰 무기만 (특색이 있다는 증거로 1위 상황이 하나는 있어야)
    out[w] = { g, lo, hi, top1: r.top1, top2: r.top2, n: done.length, bad };
  }
  return { F, done, out };
}
function report(J) {
  const W = J.W, L = [], { F, done, out } = wstats(J);
  L.push(`무기 격차 표 (T47a 시험장). 값 = 평균 무기 하나를 그 무기로 바꿀 때 팀 M* 배수. 팀 ${J.nTeam}개, 시드 ${J.seeds}개, 강화 ${J.lv}, 보스 거대체, 판 4개 이음 고정`);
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
    L.push('');
  }
  L.push(`-- 규칙 검사 (상황 ${done.length}개) --`);
  L.push(pad('무기', 9) + lpad('전체', 7) + lpad('최저', 7) + lpad('최고', 7) + lpad('1위', 6) + lpad('2위안', 7) + '  판정');
  for (const w of W) {
    const o = out[w]; if (!o) continue;
    L.push(pad(NAME[w] || w, 9) + lpad(o.g.toFixed(2), 7) + lpad(o.lo.toFixed(2), 7) + lpad(o.hi.toFixed(2), 7) + lpad(o.top1, 6) + lpad(o.top2, 7) + '  ' + (o.bad.join(', ') || '안'));
  }
  L.push('규칙(사용자 확정 2026-12-17): ① 전체(상황 기하 평균) 0.9~1.1 ② 상황의 2/3 넘게 2위 안이면 만능(서포트 무기 산성은 괜찮음) ③ 전체 0.95 아래거나 최고/최저 1.4 넘는 무기는 1위인 상황 하나 이상');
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
  A.init();
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    if (j.kind === 'arr') { parentPort.postMessage(arrange(j)); return; }
    const seeds = Array.from({ length: j.seeds }, (_, i) => j.s0 + i);
    const r = A.findM({ team: j.team, wn: j.wn, v: j.v, lv: j.lv }, seeds, { guess: GUESS(j.wn) });
    parentPort.postMessage({ key: j.key, team: j.team, lnM: r.fail ? null : r.lnM, fail: r.fail || null, sims: r.sims });
  });
} else if (require.main === module) {
  const outF = arg('out', path.join(__dirname, 'wgap.json')), repF = arg('report', path.join(__dirname, 'wgap_report.txt'));
  if (process.argv.includes('--show')) { const f = process.argv[process.argv.indexOf('--show') + 1]; const J = JSON.parse(fs.readFileSync(f && !f.startsWith('--') ? f : outF, 'utf8')); console.log(report(J)); process.exit(0); }
  const Core = A.init();
  const W = Core.WEAPON_IDS.slice(), NT = +arg('nt', 0), T = NT ? someTeams(teams(W), W, NT, arg('with', '')) : teams(W);
  const J = { W, wn: arg('wn', '3,10').split(',').map(Number), types: arg('types', Core.WAVE_IDS.join(',')).split(','), seeds: +arg('seeds', 4), lv: arg('lv', '40') === 'ref' ? 'ref' : +arg('lv', 40), nTeam: T.length, cpu: os.cpus().length, res: [], ms: 0 };
  if (process.argv.includes('--resume') && fs.existsSync(outF)) { const o = JSON.parse(fs.readFileSync(outF, 'utf8')); J.res = o.res; J.arr = o.arr || {}; J.ms = o.ms || 0; }
  J.arr = J.arr || {};
  const t0 = Date.now(), ms0 = J.ms, save = () => { J.ms = ms0 + Date.now() - t0; fs.writeFileSync(outF, JSON.stringify(J)); };
  const pool = (jobs, onRes, label) => new Promise((resolve) => {
    if (!jobs.length) { resolve(); return; }
    const nW = Math.min(jobs.length, J.cpu); let next = 0, done = 0, live = nW;
    for (let k = 0; k < nW; k++) {
      const wk = new Worker(__filename);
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
    for (const wn of J.wn) for (const v of J.types) for (const t of T) { const key = wn + '|' + v; if (!have.has(key + '|' + tk(t))) jobs.push({ key, team: J.arr[tk(t)], wn, v, lv: J.lv, seeds: J.seeds, s0: 1 }); }
    jobs.sort((a, b) => b.wn - a.wn || (b.v === 'swarm') - (a.v === 'swarm'));   // 오래 걸리는 것부터
    await pool(jobs, (r) => { J.res.push(r); }, '측정');
    save(); const txt = report(J); fs.writeFileSync(repF, txt + '\n'); console.log(txt);
  })();
}
module.exports = { teams, fit, wstats, report, NAME, VN, GUESS, tk };
