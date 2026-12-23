'use strict';
/* 조합 검사: 항목 하나하나의 값(ntable.js)을 합친 예상이 실제 빌드의 세기와 맞는가 (예산 체계가 새 항목이 들어와도 버티는지 보는 도구).
   빌드 하나 = 서로 다른 무기 5종 + 무기마다 파츠 3 · 증강 3 (등급은 영웅, 없으면 가까운 등급. 달 수 있는 것만, 같은 무기에 같은 항목 없음).
   시험장(arena.js, 웨이브 10 평소·거대체, 판 5개 이음)에서 같은 팀·같은 배치로 네 번 잰다:
     none  맨 무기
     real  파츠·증강을 실제로 단 팀
     sum   실제 항목 대신 칸마다 가짜 공격력 +(값의 합)%            = '값은 더해진다'
     prod  실제 항목 대신 칸마다 가짜 공격력 x(1+값)을 모두 곱한 것   = '값은 곱해진다'
   보는 것:
     치우침  실제 / 예상의 기하 평균 (1 = 맞음). sum·prod 중 어느 쪽에 가까운지
     흩어짐  빌드끼리 실제 / 예상이 흔들리는 정도. 이것이 '식으로 못 맞추는 몫'(상성·조합)의 크기
     항목    실제 / 예상이 큰(작은) 빌드에 자주 든 항목 (릿지 회귀). 표의 값이 시험장과 어긋나거나 다른 항목과 상성이 센 후보
     빌드    가장 벗어난 빌드 몇 개
   빼는 것: 채굴 칩·재화 증강(화력 아님), 코어 증폭기(옆 칸을 키움). 보스·도전·기지 파츠, 진화 스킬은 안 봄.
   사용: node tools/combo.js [--n 120] [--pick 1] [--g 2] [--seeds 4] [--wn 10] [--from 1] [--tag 이름]
           --pick 2 = 칸마다 후보 둘 중 그 무기에 값이 큰 것 (잘 맞는 것을 고르는 플레이어)
         node tools/combo.js --one                  빌드 대신 항목을 하나씩 (대응표의 값이 시험장에서도 맞나. 조합 검사가 이 결과를 읽어 '하나씩의 차이'와 '합칠 때의 차이'를 나눔)
         node tools/combo.js --one --ids a_mob,light   그 항목만 다시 재서 combo_one.json 의 줄을 바꿈 (T53d3)
         node tools/combo.js --show [--one | --tag 이름]     측정 없이 표만
   결과: tools/combo[_이름].json · combo_report[_이름].txt */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const SKIP = ['gold', 'a_gold', 'core'];
const ARMS = ['none', 'real', 'sum', 'prod'];

function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const defOf = (C, id) => C.PARTS[id] || C.AUGS[id];
const gradeOf = (D, g) => Math.max(D.min || 0, Math.min(D.max != null ? D.max : 3, g));
function pool(C, N, t, g) {   // 무기 t 에 달 수 있고 값이 있는 항목 { part: [[id, g, 값]…], aug: […] }
  const area = !!(C.WEAPONS[t].cap && !C.WEAPONS[t].capSk);
  const val = (id) => { const gg = gradeOf(defOf(C, id), g), x = N.valueAt(id, gg, t); return x ? [id, gg, x.val] : null; };
  return {
    part: C.WEAPON_PART_IDS.filter((id) => !SKIP.includes(id) && (!C.PARTS[id].ws || C.PARTS[id].ws.includes(t)) && (!C.PARTS[id].area || area)).map(val).filter(Boolean),
    aug: Object.keys(C.AUGS).filter((id) => C.AUGS[id].for === 'all' && C.AUGS[id].pool !== false && !SKIP.includes(id)).map(val).filter(Boolean),
  };
}
// 칸 배치: 무기 격차 표(wgap.json)에서 고른 그 다섯 무기의 가장 좋은 배치 (나쁜 배치면 새는 레인이 병목이라 레인을 넓히는 항목이 부푼다)
let ARR = null;
function arrange(ts) { if (!ARR) { const f = path.join(__dirname, 'wgap.json'); ARR = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).arr : {}; } return ARR[ts.slice().sort().join(',')] || ts; }
// 하나씩 재기(--one): 팀 다섯(무기마다 2~3번)에 항목 하나만, 달 수 있는 칸 모두에
const ONE_TEAMS = [['blaster', 'drone', 'laser', 'pulse', 'rail'], ['blade', 'blaster', 'mortar', 'pulse', 'shotgun'], ['blade', 'cloud', 'laser', 'mortar', 'tesla'], ['acid', 'cloud', 'pulse', 'rail', 'shotgun'], ['acid', 'blaster', 'drone', 'shotgun', 'tesla']];   // T53d3: 무기 11종이 2~3번씩 (wgap.js 의 66팀 가운데)
// 빌드의 다섯 무기: 배치를 아는 wgap.js 의 고른 팀(66팀, 11종이 30번씩) 가운데 하나 (T53d3. 그 밖의 다섯은 좋은 배치를 몰라 새는 레인이 병목이 된다)
let TL = null;
function teamList() { if (!TL) { const f = path.join(__dirname, 'wgap.json'), j = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; TL = [...new Set((j.res || []).map((q) => q.team.slice().sort().join(',')))].sort().filter((k) => j.arr && j.arr[k]); } return TL; }
function oneBuilds(C, N, g) {
  const out = [], ids = C.WEAPON_PART_IDS.concat(Object.keys(C.AUGS).filter((id) => C.AUGS[id].for === 'all' && C.AUGS[id].pool !== false)).filter((id) => !SKIP.includes(id));
  ONE_TEAMS.forEach((T, ti) => { const ts = arrange(T), P = ts.map((t) => pool(C, N, t, g));
    for (const id of ids) {
      const b = ts.map((t, k) => { const x = P[k].part.concat(P[k].aug).find((q) => q[0] === id), v = x ? x[2] / 100 : 0; return { t, parts: x && C.PARTS[id] ? [x] : [], augs: x && !C.PARTS[id] ? [x] : [], sum: v, prod: v }; });
      if (b.some((w) => w.parts.length + w.augs.length)) out.push({ id, ti, b });
    } });
  return out;
}
function build(C, N, seed, o) {
  const R = rng(seed), types = C.WEAPON_IDS.slice();
  for (let i = types.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [types[i], types[j]] = [types[j], types[i]]; }
  const TS = teamList();
  return arrange(TS.length ? TS[Math.floor(R() * TS.length)].split(',') : types.slice(0, 5)).map((t) => {
    const P = pool(C, N, t, o.g), take = (xs) => {
      xs = xs.slice(); const out = [];
      while (out.length < 3 && xs.length) {
        let b = -1; for (let q = 0; q < o.pick; q++) { const i = Math.floor(R() * xs.length); if (b < 0 || xs[i][2] > xs[b][2]) b = i; }
        out.push(xs.splice(b, 1)[0]);
      }
      return out;
    };
    const parts = take(P.part), augs = take(P.aug), v = parts.concat(augs).map((x) => x[2] / 100);
    return { t, parts, augs, sum: Math.max(-0.8, v.reduce((a, b) => a + b, 0)), prod: v.reduce((a, b) => a * Math.max(0.2, 1 + b), 1) - 1 };
  });
}

if (!isMainThread && require.main === module) {
  const A = require('./arena.js'), C = A.init();
  // 가짜 공격력: 칸마다 값이 달라 파츠 다섯 개를 두고 판마다 수치만 바꾼다
  for (let k = 0; k < 5; k++) C.PARTS['_cb' + k] = { name: 'fake', min: 0, v: [0, 0, 0, 0], ap: (s, v) => { s.dmgPct += v; } };
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const B = j.b;
    if (j.arm === 'sum' || j.arm === 'prod') for (let k = 0; k < 5; k++) C.PARTS['_cb' + k].v = [0, 1, 2, 3].map(() => B[k][j.arm]);
    const r = A.findM({ team: B.map((w) => w.t), lv: 40, wn: j.wn, v: 'mix', boss: 'giant', links: 5, mv: 0,
      add: (Core, S) => S.slots.forEach((w, k) => {
        if (j.arm === 'real') { w.parts = B[k].parts.map(([id, g]) => ({ id, g })); w.augs = B[k].augs.map(([id, g]) => ({ id, g })); }
        else if (j.arm !== 'none') w.parts = [{ id: '_cb' + k, g: 0 }, null, null];
        Core.dirty(w);
      }) }, j.seeds);
    parentPort.postMessage({ i: j.i, arm: j.arm, lnM: r.lnM, fail: r.fail });
  });
}

/* ---------- 표 ---------- */
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };
function corr(a, b) { const x = mean(a), y = mean(b); let p = 0, q = 0, r = 0; a.forEach((v, i) => { p += (v - x) * (b[i] - y); q += (v - x) ** 2; r += (b[i] - y) ** 2; }); return p / Math.sqrt(q * r); }
function inv(M) { const n = M.length, A = M.map((r, i) => r.concat(r.map((_, j) => (i === j ? 1 : 0)))); for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; const d = A[i][i]; for (let j = 0; j < 2 * n; j++) A[i][j] /= d; for (let k = 0; k < n; k++) if (k !== i) { const f = A[k][i]; if (f) for (let j = 0; j < 2 * n; j++) A[k][j] -= f * A[i][j]; } } return A.map((r) => r.slice(n)); }
// 빌드마다 ln(실제 / 맨 무기) 와 예상. 예상은 sum·prod 사이를 a 로 섞은 것 (a = 가장 잘 맞는 섞기)
function stats(J) {
  const rows = J.rows.filter((r) => ARMS.every((a) => r.m[a] != null)).map((r) => ({ r, y: r.m.real - r.m.none, s: r.m.sum - r.m.none, p: r.m.prod - r.m.none }));
  let num = 0, den = 0; for (const q of rows) { num += (q.y - q.s) * (q.p - q.s); den += (q.p - q.s) ** 2; }
  const a = den ? num / den : 0;
  for (const q of rows) { q.e = q.s + a * (q.p - q.s); q.d = q.y - q.e; }
  return { rows, a, ratio: (k) => rows.map((q) => q.y - q[k]) };
}
function items(st, lam) {   // 릿지 회귀: 나머지 d = Σ (그 항목이 든 칸 수) x b
  const ids = [...new Set(st.rows.flatMap((q) => q.r.b.flatMap((w) => w.parts.concat(w.augs).map((x) => x[0]))))].sort(), n = ids.length, m = mean(st.rows.map((q) => q.d));
  const X = st.rows.map((q) => { const v = new Array(n).fill(0); for (const w of q.r.b) for (const x of w.parts.concat(w.augs)) v[ids.indexOf(x[0])]++; return v; });
  const mx = ids.map((_, j) => mean(X.map((r) => r[j]))), Z = X.map((r) => r.map((v, j) => v - mx[j]));
  const G = ids.map((_, i) => ids.map((_, j) => Z.reduce((a, r) => a + r[i] * r[j], 0) + (i === j ? lam : 0))), I = inv(G);
  const g = ids.map((_, i) => Z.reduce((a, r, k) => a + r[i] * (st.rows[k].d - m), 0)), b = I.map((r) => r.reduce((a, v, j) => a + v * g[j], 0));
  const res = Z.map((r, k) => st.rows[k].d - m - r.reduce((a, v, j) => a + v * b[j], 0)), s2 = res.reduce((a, v) => a + v * v, 0) / Math.max(1, st.rows.length - n);
  return { list: ids.map((id, i) => ({ id, b: b[i], t: b[i] / Math.sqrt(s2 * I[i][i]), n: X.reduce((a, r) => a + r[i], 0) })), left: Math.sqrt(s2) };
}
// 하나씩 잰 결과: 항목마다 { real, tab (팀들의 ln 세기 평균), c (한 칸에 달 때마다 표와의 ln 차이) }
function ones(J1) {
  const M = {};
  for (const r of J1.rows) { if (r.m.real == null || r.m.sum == null || r.m.none == null) continue; const k = r.b.filter((w) => w.parts.length + w.augs.length).length; (M[r.id] = M[r.id] || []).push({ y: r.m.real - r.m.none, s: r.m.sum - r.m.none, k }); }
  for (const id in M) { const q = M[id], c = q.map((x) => (x.y - x.s) / x.k); M[id] = { real: mean(q.map((x) => x.y)), tab: mean(q.map((x) => x.s)), c: mean(c), se: sd(c) / Math.sqrt(c.length) }; }
  return M;
}
function reportOne(C, J1) {
  const M = ones(J1), L = [`항목 하나씩 (tools/combo.js --one): 팀 ${ONE_TEAMS.length}개, 달 수 있는 칸 모두에 하나씩, 웨이브 ${J1.o.wn} 평소·거대체, 시드 ${J1.o.seeds}, ${J1.at}`, '팀 세기가 오른 %: 시험장(실제) / 대응표(ntable.js 값만큼의 공격력). 차이가 큰 순'];
  for (const id of Object.keys(M).sort((a, b) => Math.abs(M[b].real - M[b].tab) - Math.abs(M[a].real - M[a].tab))) { const q = M[id], d = q.real - q.tab; L.push(`  ${id.padEnd(8)} ${pc(q.real).padStart(6)} / ${pc(q.tab).padStart(6)}  ${Math.abs(d) < 0.08 ? '비슷' : d > 0 ? '시험장이 셈' : '시험장이 약함'}  ${defOf(C, id).name}`); }
  return L.join('\n');
}
const pc = (x) => (x >= 0 ? '+' : '') + ((Math.exp(x) - 1) * 100).toFixed(0) + '%';
function report(C, J, J1) {
  const st = stats(J), L = [], nm = (id) => defOf(C, id).name, x2 = (k) => { const d = st.ratio(k); return `실제 / 예상 ${Math.exp(mean(d)).toFixed(2)}, 흩어짐 ±${((Math.exp(sd(d)) - 1) * 100).toFixed(0)}%, 상관 ${corr(st.rows.map((q) => q.y), st.rows.map((q) => q[k])).toFixed(2)}`; };
  L.push(`조합 검사 (tools/combo.js): 빌드 ${st.rows.length}개, 웨이브 ${J.o.wn} 평소·거대체, 시드 ${J.o.seeds}, 등급 ${J.o.g}, 후보 ${J.o.pick}${J.at ? ', ' + J.at : ''}`);
  L.push(`맨 무기 대비 실제 세기: 기하 평균 x${Math.exp(mean(st.rows.map((q) => q.y))).toFixed(2)}, 가장 약함 x${Math.exp(Math.min(...st.rows.map((q) => q.y))).toFixed(2)}, 가장 셈 x${Math.exp(Math.max(...st.rows.map((q) => q.y))).toFixed(2)}`);
  L.push(`값을 더한 예상:   ${x2('s')}`);
  L.push(`값을 곱한 예상:   ${x2('p')}`);
  L.push(`섞은 예상(곱 쪽 ${(st.a * 100).toFixed(0)}%): ${x2('e')}`);
  const I = items(st, 2), sig = I.list.filter((q) => Math.abs(q.t) >= 2.5).sort((a, b) => b.b - a.b);
  if (J1) {   // 하나씩 잰 차이를 빼고도 남는 것 = 합칠 때 생기는 것
    const M = ones(J1), z = st.rows.map((q) => q.r.b.reduce((a, w) => a + w.parts.concat(w.augs).reduce((c, x) => c + (M[x[0]] ? M[x[0]].c : 0), 0), 0));
    const e = st.rows.map((q, i) => q.p + z[i]), d = st.rows.map((q, i) => q.y - e[i]);
    L.push(`곱한 예상 + 하나씩 잰 차이(시험장 값): 실제 / 예상 ${Math.exp(mean(d)).toFixed(2)}, 흩어짐 ±${((Math.exp(sd(d)) - 1) * 100).toFixed(0)}%, 상관 ${corr(st.rows.map((q) => q.y), e).toFixed(2)}`);
  }
  L.push(`항목 탓을 뺀 나머지 흩어짐 ±${((Math.exp(I.left) - 1) * 100).toFixed(0)}% (상성·측정 흔들림)`);
  L.push('');
  L.push(`표보다 셈·약함 (한 칸에 달 때마다 팀 세기가 예상보다 몇 % 더, |t| 2.5 이상 ${sig.length}개. 항목이 많아 우연도 섞임: 후보일 뿐 item_eq 로 다시 잰다)`);
  for (const q of sig) L.push(`  ${q.b > 0 ? '셈  ' : '약함'} ${q.id} ${nm(q.id)}: ${pc(q.b)} (t ${q.t.toFixed(1)}, ${q.n}칸)`);
  L.push('');
  L.push('가장 벗어난 빌드 (섞은 예상 대비)');
  const o = st.rows.slice().sort((a, b) => b.d - a.d);
  for (const q of o.slice(0, 5).concat(o.slice(-3))) { L.push(`  #${q.r.i} ${pc(q.d)} (맨 무기의 x${Math.exp(q.y).toFixed(2)})`); for (const w of q.r.b) L.push(`     ${C.WEAPONS[w.t].name}: ${w.parts.concat(w.augs).map((x) => nm(x[0])).join(' · ')}`); }
  return L.join('\n');
}
module.exports = { build, oneBuilds, ones, reportOne, stats, items, report };

if (isMainThread && require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const tag = arg('tag', ''), sfx = process.argv.includes('--one') ? '_one' : tag ? '_' + tag : '', F = path.join(__dirname, `combo${sfx}.json`), RF = path.join(__dirname, `combo_report${sfx}.txt`);
  const N = require('./ntable.js'), C = require('../src/core.js');
  const ONE = process.argv.includes('--one'), F1 = path.join(__dirname, 'combo_one.json');
  const out = (J) => { const t = J.one ? reportOne(C, J) : report(C, J, fs.existsSync(F1) ? JSON.parse(fs.readFileSync(F1, 'utf8')) : null); fs.writeFileSync(RF, t + '\n'); console.log(t); };
  if (process.argv.includes('--show')) out(JSON.parse(fs.readFileSync(F, 'utf8')));
  else {
    const o = { n: +arg('n', 120), pick: +arg('pick', 1), g: +arg('g', 2), seeds: +arg('seeds', 4), wn: +arg('wn', 10), from: +arg('from', 1) };
    const rows = [], jobs = [], seeds = Array.from({ length: o.seeds }, (_, i) => i + 1);
    if (ONE) {   // 맨 무기(none)는 팀마다 한 번만
      o.from = 0; const base = {};
      const IDS = arg('ids') ? arg('ids').split(',') : null;
      oneBuilds(C, N, o.g).filter((q) => !IDS || IDS.includes(q.id)).forEach((q, i) => { rows.push({ i, id: q.id, ti: q.ti, b: q.b, m: {} }); for (const arm of ['none', 'real', 'sum']) if (arm !== 'none' || base[q.ti] == null) { if (arm === 'none') base[q.ti] = i; jobs.push({ i, arm, b: q.b, wn: o.wn, seeds }); } });
    } else for (let i = o.from; i < o.from + o.n; i++) { const b = build(C, N, i, o); rows.push({ i, b, m: {} }); for (const arm of ARMS) jobs.push({ i, arm, b, wn: o.wn, seeds }); }
    let next = 0, done = 0; const t0 = Date.now();
    for (let q = 0; q < Math.min(os.cpus().length, jobs.length); q++) {
      const w = new Worker(__filename), feed = () => w.postMessage(next < jobs.length ? jobs[next++] : null);
      w.on('error', (e) => { console.error(e); process.exit(1); });
      w.on('message', (m) => {
        rows[m.i - o.from].m[m.arm] = m.fail ? null : m.lnM; done++;
        if (done % 40 === 0) process.stderr.write(`[${done}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분\n`);
        if (done === jobs.length) {
          if (ONE) for (const r of rows) if (r.m.none == null) r.m.none = rows.find((x) => x.ti === r.ti && x.m.none != null).m.none;
          if (ONE && arg('ids') && fs.existsSync(F)) { const old = JSON.parse(fs.readFileSync(F, 'utf8')).rows, has = new Set(rows.map((r) => r.id + r.ti)); rows.push(...old.filter((r) => !has.has(r.id + r.ti))); }
          const J = { at: new Date().toLocaleDateString('sv'), one: ONE || undefined, o, rows }; fs.writeFileSync(F, JSON.stringify(J) + '\n'); out(J); }
        feed();
      });
      feed();
    }
  }
}
