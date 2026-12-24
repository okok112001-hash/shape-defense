'use strict';
/* 난이도 표 (T53d4): 기준 플레이어의 팀이 버티는 적 체력 배수를 웨이브 1~40 의 적 체력 식과 견주고, 개편 전(태그 before-overhaul)과 비교한다. 수치를 바꾸지 않고 재기만 한다.
   여유(웨이브 n) = 팀이 버티는 배수 / 실제 적 체력 배수 BAL.hpMul(tD). 1 = 그 웨이브 하나에 기지 체력(기본 최대 체력)의 FRAC 를 잃는 세기, 1 아래 = 벽.
   버티는 배수 = 맨 무기 M0(시험장, 강화 40, 평소·거대체, 4개 이음) x 강화 x 진화 스킬 x 파츠·증강
     강화     econ.js 의 기준 강화 (이 판 것은 재화의 67%, 개편 전 것은 생성 조각)
     스킬     단계에서 받는 점수마다. 이 판: form_gap.js 의 찍기별 측정(무기 하나를 바꾼 팀 M* 배수, 다섯 자루면 5제곱), 개편 전: 5점 = x1.5 (노드 세기 기준 SKV)
     파츠     웨이브마다 들어오는 무기 파츠를 등급 확률로 굴려(몬테카를로) 가장 좋은 15개를 단다. 이 판: 상점 재화의 0.7 + 보스 보상, 개편 전: 생성의 18% + 보스 보상
     증강     단계마다의 확률로 셋 중 하나를 골라 무기마다 좋은 셋을 남긴다
     파츠·증강 하나 = ln(1 + 영웅 예산(30·40%) x 등급 가치(0.25/0.5/1/2.5)) x FIT. FIT 0.75 = 아무것이나 단 빌드의 실제(combo.js: 영웅 여섯 개에 x3.88), 0.85 = 골라 단다고 봄 (가정)
   빠진 것: 기지 강화·기지 파츠, 재화·아이템 카드, 천칭 거래, 보스·도전 파츠의 특별한 세기, 옮기는 손. 그래서 절대값(어느 웨이브에서 벽)은 어림이고, 개편 전과의 비가 볼 것이다.
   사용: node tools/hard.js m0 [--root 폴더] [--waves 2,5,10,15,20,30,40] [--seeds 3] --out 파일   맨 무기 M0 재기 (--root 는 개편 전 src·tools 를 푼 폴더: git archive before-overhaul src tools)
         node tools/hard.js table [--root 폴더]     표 (tools/hard_new.json·hard_old.json 을 읽음, 몇 초) */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const FRAC = 1 / 3, FIT = 0.85, GV = [0.25, 0.5, 1, 2.5], HERO_P = 0.30, HERO_A = 0.40, LV0 = 40;

if (!isMainThread && require.main === module) {
  const T = path.join(workerData.root, 'tools'), A = require(path.join(T, 'arena.js')), C = A.init();
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const seeds = Array.from({ length: j.seeds }, (_, i) => 1 + i), nl = A.noneLeak({ wn: Math.max(2, j.wn), v: 'mix', boss: 'giant' }, seeds), hp = C.CFG.baseHp;
    const r = A.findM({ team: j.team, wn: j.wn, v: 'mix', boss: j.boss, lv: LV0 }, seeds, { guess: j.wn <= 4 ? 25 : 13, target: FRAC * hp * seeds.length / nl });
    parentPort.postMessage({ wn: j.wn, t: j.t, lnM: r.fail ? null : r.lnM, fail: r.fail || null, nl: nl / seeds.length / hp });
  });
} else if (require.main === module && process.argv[2] === 'm0') {
  const root = path.resolve(arg('root', path.join(__dirname, '..'))), T = path.join(root, 'tools');
  const Wj = JSON.parse(fs.readFileSync(path.join(T, 'wgap.json'), 'utf8')), G = require(path.join(T, 'wgap.js')), TEAMS = require(path.join(T, 'btab.js')).TEAMS;
  const waves = arg('waves', '2,5,10,15,20,30,40').split(',').map(Number), seeds = +arg('seeds', 3), jobs = [], res = [], outF = arg('out', path.join(__dirname, 'hard_new.json'));
  const BOSS = ['giant', 'summon', 'charge', 'split'];   // 판이 없는 보스 넷을 돌아가며 (판 보스는 움직임 셈이 느리고 평균은 같음, btab.js)
  for (const wn of waves) TEAMS.forEach((t, i) => jobs.push({ wn, t: i, team: Wj.arr[G.tk(t)] || t, boss: BOSS[i % 4], seeds }));
  let next = 0, live = Math.min(+arg('cpu', os.cpus().length), jobs.length); const t0 = Date.now(), nW = live;
  for (let k = 0; k < nW; k++) {
    const w = new Worker(__filename, { workerData: { root } }), feed = () => w.postMessage(next < jobs.length ? jobs[next++] : null);
    w.on('message', (r) => { res.push(r); if (res.length % 10 === 0) process.stderr.write(`[${res.length}/${jobs.length}] ${((Date.now() - t0) / 6e4).toFixed(1)}분\n`); feed(); });
    w.on('error', (e) => console.error(e));
    w.on('exit', () => { if (!--live) { fs.writeFileSync(outF, JSON.stringify({ waves, seeds, frac: FRAC, nT: TEAMS.length, res })); console.log('끝 ' + outF); } });
    feed();
  }
}

/* ---------- 모델 ---------- */
function rng(a) { return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wp = (w, r) => { let s = w.reduce((a, b) => a + b, 0) * r(); for (let i = 0; i < w.length; i++) { s -= w[i]; if (s < 0) return i; } return w.length - 1; };
const lnP = GV.map((g) => Math.log(1 + HERO_P * g) * FIT), lnA = GV.map((g) => Math.log(1 + HERO_A * g) * FIT);
// 웨이브마다의 파츠·증강 몫 (팀 ln, 다섯 자루 평균)
function items(o, to, N) {
  const out = new Array(to + 1).fill(0).map(() => ({ p: 0, a: 0 }));
  for (let s = 0; s < N; s++) {
    const r = rng(9000 + s), best = [];
    const put = (g) => { if (r() < o.base) return; best.push(lnP[g]); best.sort((a, b) => b - a); if (best.length > 15) best.pop(); };
    const augs = [], got = [0, 0, 0, 0, 0], jt = []; for (let k = 0; k < 5; k++) { augs.push([]); jt.push(0.85 + 0.3 * r()); }   // jt: 무기마다 강화가 조금씩 다름 (다섯 자루가 한꺼번에 10강을 넘는 계단을 없앰)
    let acc = 0;
    for (let n = 1; n <= to; n++) {   // 웨이브 n 을 시작할 때의 상태
      if (n > 1) { const q = o.parts(n - 1); acc += q.n; while (acc >= 1) { acc--; put(wp(q.w, r)); } if (r() < 0.96) put(wp(o.boss, r)); }
      for (let k = 0; k < 5; k++) while ((got[k] + 1) * o.augEvery <= Math.min(o.augTop, Math.floor(o.lv(n) * jt[k]))) {
        got[k]++; const L = got[k] * o.augEvery, w = o.aug(L), top = L >= o.augTop; let g = 0;
        for (let q = 0; q < 3; q++) g = Math.max(g, top ? 3 : wp(w, r));
        augs[k].push(lnA[g]); augs[k].sort((a, b) => b - a); if (augs[k].length > 3) augs[k].pop();
      }
      out[n].p += best.reduce((a, b) => a + b, 0) / 5 / N; out[n].a += augs.reduce((a, x) => a + x.reduce((p, q) => p + q, 0), 0) / 5 / N;
    }
  }
  return out;
}
const interp = (xs, ys) => (x) => { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[ys.length - 1]; };
function m0(J) { const by = J.waves.map((wn) => { const v = J.res.filter((r) => r.wn === wn && r.lnM != null).map((r) => r.lnM); return v.reduce((a, b) => a + b, 0) / v.length; }); return interp(J.waves, by); }
// 진화 스킬: form_gap.js 의 찍기별 표(가장 좋은 찍기의 팀 배수)에서 점수마다 형태 22개 평균 ln (무기 하나) x 5
function skNew() {
  const f = (p) => { const t = fs.readFileSync(path.join(__dirname, `form_screen_${p}.txt`), 'utf8').split(/\r?\n/); const xs = []; let on = false; for (const l of t) { if (/^\[/.test(l)) on = true; const m = /^\s+\*\s+([\d.]+)/.exec(l); if (m && on) { xs.push(Math.log(+m[1])); on = false; } } return { m: xs.reduce((a, b) => a + b, 0) / xs.length, n: xs.length }; };
  const a = f('6'), b = f('10_all');
  return { at: interp([0, 6, 10], [0, 5 * a.m, 5 * b.m]), a, b };
}
function build(root) {   // 이 판(root 없음)과 개편 전을 같은 꼴로
  const old = !!root, T = path.join(root || path.join(__dirname, '..'), 'tools'), C = require(path.join(T, '..', 'src', 'core.js')), E = require(path.join(T, 'econ.js')); E.init(C);
  const lv = (n) => E.refLv(n), bw = C.BOSS_PG.base;
  const o = { base: C.CFG.basePartShare, boss: bw, lv, augEvery: C.CFG.augEvery, augTop: old ? 100 : C.CFG.augTop };
  if (old) {
    o.parts = (n) => ({ n: E.roll ? 0 : 0, w: [66, 25, 7.5, 1.5] });
    const gen = (n) => { let g = 0, gold = C.CFG.startGold; for (let k = 1; k < n; k++) { gold += E.incomeW(k).sum * E.W(k); for (;;) { const c = C.BAL.genCost(g); if (gold < c) break; gold -= c; g++; } } return g; };
    const G = []; for (let n = 1; n <= 41; n++) G[n] = gen(n);
    o.parts = (n) => ({ n: 0.18 * (G[n + 1] - G[n]), w: [66, 25, 7.5, 1.5] });
    o.aug = (L) => { const f = L / 100; return [72 - 32 * f, 23 + 7 * f, 4.5 + 17.5 * f, 0.5 + 7.5 * f]; };
    o.sk = (e) => (e <= 100 ? 0 : (1 + Math.floor((e - 100) / 5)) * Math.log(1.5) / 5);
  } else {
    o.parts = (n) => { const h = n / (n + C.SHOP.hiN), t = (w) => { const s = w.reduce((a, b) => a + b, 0); return w.map((x) => x / s); }, a = t(C.BOX_W.pbox), b = t(C.BOX_W.sbox), w = a.map((x, i) => (1 - h) * x + h * b[i]); const pr = w.reduce((s, x, g) => s + x * C.SHOP.price[g], 0); return { n: 0.7 * (1 - E.UPS) * E.incomeW(n).sum * C.BAL.waveG / pr, w }; };
    o.aug = (L) => { const f = Math.min(1, L / C.CFG.augTop); return [75 * (1 - f), 25 + 30 * f - 20 * f * f, 45 * f, 20 * f * f]; };
    const sk = skNew(); o.sk = (e) => (e < C.CFG.evoLv + 0.01 ? 0 : sk.at(Math.min(10, 1 + Math.floor((Math.min(e, C.CFG.skEnd) - C.CFG.evoLv) / 5)))); o.skN = sk;
  }
  return { C, E, o, hp: (n, B) => (B || C.BAL).hpMul(C.PREP.span * (n - 0.5)) };
}
function rowsOf(X, J, to) {
  const it = items(X.o, to, 400), M = m0(J), R = [];
  for (let n = 1; n <= to; n++) {
    const e = X.o.lv(n), up = X.E.atkLn(e, X.E.refSt(n).ev) - X.E.atkLn(LV0), sk = X.o.sk(e), s = M(n) + up + sk + it[n].p + it[n].a;
    R[n] = { e, m0: M(n), up, sk, p: it[n].p, a: it[n].a, s, hp: Math.log(X.hp(n)), mg: s - Math.log(X.hp(n)) };
  }
  return R;
}
if (isMainThread && require.main === module && process.argv[2] === 'table') {
  const root = arg('root', ''), rd = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')), to = 40;
  const N = build(''), O = root ? build(path.resolve(root)) : null;
  const rn = rowsOf(N, rd('hard_new.json'), to), f = (x) => Math.exp(x), p = (s, n) => String(s).padStart(n);
  let ro; if (O) { ro = rowsOf(O, rd('hard_old.json'), to); fs.writeFileSync(path.join(__dirname, 'hard_oldrows.json'), JSON.stringify(ro)); } else ro = rd('hard_oldrows.json');
  const L = [`난이도 표 (tools/hard.js, T53d4). 여유 = 버티는 배수 / 적 체력 배수 (1 = 한 웨이브에 기지 체력의 1/3 을 잃음). 전 = 태그 before-overhaul`, '',
    '        ---------------- 지금 ----------------        -------------- 개편 전 --------------', '웨이브 적 체력  강화 맨무기M0 스킬 파츠 증강   여유 |  강화 맨무기M0 스킬 파츠 증강   여유 | 지금/전'];
  for (let n = 1; n <= to; n++) { if (n > 12 && n % 2 && n !== 15 && n !== 25) continue; const a = rn[n], b = ro[n], c = (x) => p(x.e.toFixed(0), 5) + p(f(x.m0).toFixed(1), 8) + p(f(x.sk).toFixed(2), 6) + p(f(x.p).toFixed(2), 6) + p(f(x.a).toFixed(2), 6) + p(f(x.mg).toFixed(2), 8); L.push(p(n, 4) + p(f(a.hp).toFixed(f(a.hp) < 100 ? 1 : 0), 9) + c(a) + ' |' + c(b) + ' |' + p(f(a.mg - b.mg).toFixed(2), 7)); }
  const sk = N.o.skN; L.push('', `스킬: 무기 하나를 찍은 것으로 바꾼 팀 배수 6점 ${f(sk.a.m).toFixed(3)} (형태 ${sk.a.n}), 10점 ${f(sk.b.m).toFixed(3)} (형태 ${sk.b.n}), 다섯 자루로 5제곱`);
  // 적 체력 식의 안 (BAL.hpMul 의 계수): c (1 + (t/K)^p)^q e^(a t + (t/b)^2). T74 앞은 c 1.2 K 350 p 3.1 q 0.9 a 0.0014 b 3000
  const hpF = (q) => (n) => { const t = N.C.PREP.span * (n - 0.5); return q.c * Math.pow(1 + Math.pow(t / q.K, q.p), q.q) * Math.exp(q.a * t + Math.pow(t / q.b, 2)); };
  const cur = { nm: '지금', c: 1.2, K: 520, p: 1.65, q: 2.5, a: 0.000892, b: 2800 }, base = hpF(cur), WN = [3, 5, 8, 10, 12, 15, 20, 25, 30, 35, 40];
  for (const n of [1, 10, 40]) if (Math.abs(base(n) / N.hp(n) - 1) > 1e-6) console.error('식이 core 와 다름', n);
  const CS = [cur].concat(JSON.parse(arg('cand', '[]')).map((q) => Object.assign({}, cur, q)));
  // 벽: 개편 전 팀이 웨이브 w0 에서 갖던 여유와 같아지는 웨이브 (사람은 모델보다 몇 배 세므로 절대값 대신 이것을 본다)
  const wall = (mg, x) => { for (let n = 2; n <= to; n++) if (mg(n) <= x) return n - 1 + (mg(n - 1) - x) / (mg(n - 1) - mg(n)); return to; };
  L.push('', '== 적 체력 식의 안: 적 체력이 지금의 몇 % 달라지나 / (괄호) 그때의 여유가 개편 전의 몇 배인가 ==', p('', 6) + WN.map((n) => p('웨이브' + n, 11)).join('') + '   개편 전 웨이브 15·20·25·30 의 벽이 오는 웨이브');
  for (const q of CS) { const h = hpF(q), mg = (n) => rn[n].s - Math.log(h(n)); L.push(`${q.nm}: c ${q.c} · K ${q.K} · p ${q.p} · q ${q.q} · a ${q.a} · b ${q.b}`); L.push(p('', 6) + WN.map((n) => p(((h(n) / base(n) - 1) * 100).toFixed(0) + '%', 6) + p('(' + f(mg(n) - ro[n].mg).toFixed(2) + ')', 7)).join('') + '   ' + [15, 20, 25, 30].map((w) => wall(mg, ro[w].mg).toFixed(1)).join(' · ')); }
  fs.writeFileSync(path.join(__dirname, 'hard_report.txt'), L.join('\n') + '\n'); console.log(L.join('\n'));
}
module.exports = { build, rowsOf };
