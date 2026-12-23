'use strict';
/* 무기 빠른 측정 (T63): 전체 격차 표(wgap.js, 40분 넘음)를 다시 재지 않고, 한 무기의 수치를 바꾼 뒤 무기 값이 얼마가 됐는지 약 4~5분에 어림한다.
   방법: 기준 = 마지막 전체 측정 tools/wgap.json. 그 무기가 든 팀의 절반(15팀) x 웨이브 3·10 x 평소·몰림·질주만 같은 배치·시드로 다시 재어
   ln M* 의 차 d 를 내고, 무기 값 = 기준 값 x exp(d x (1 - 1/무기 수)). 다른 무기는 기준을 잴 때의 수치로 되돌려 놓고 재므로, 여러 무기를 바꿨어도 하나씩 따로 나온다.
   정확도 (T53d1 의 후보 24개로 확인): 웨이브 3·10 의 모든 상황을 잰 것과 보통 0.6%p, 최대 2.1%p 차이. 격차 규칙 ②③(잘하는·못하는 상황)은 못 본다.
   기준 확인: 바꾸지 않은 팀 몇 개를 먼저 재어 wgap.json 과 똑같이 나오는지 본다. 다르면 그 뒤 코드(기구)가 바뀐 것이라, 지금 코드로 기준도 같이 잰다(시간 두 배).
   사용: node tools/wgap_quick.js blaster                       지금 core 의 수치로 (표에 안 적음. 적으려면 node tools/budget.js --quick blaster)
         node tools/wgap_quick.js blaster --set dmg=20,cd=0.5   core 를 안 고치고 이 수치로 (칼·드론·구름·펄스 집중의 딸린 수치는 x.thM=1.8 처럼)
   모듈: await require('./wgap_quick.js').quick(['blaster']) -> { blaster: { val, base, d, se, n, paired, sig } } */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const A = require('./arena.js'), G = require('./wgap.js');
const FILE = path.join(__dirname, 'wgap.json');
const WN = [3, 10], TYPES = ['mix', 'focus', 'fast'], NTEAM = 15;
const XT = { blade: 'BLD', drone: 'DRN', cloud: 'CLD', pulse: 'PULSE_FOC' };   // 딸린 수치(정의 사본의 x)가 든 표. 산성의 부식(CORR)은 상수라 못 되돌림 (바뀌면 기준 확인에서 걸림)

const sigOf = (J) => { let h = 7; for (const r of J.res) { const s = r.key + r.team + r.lnM; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; } return h.toString(36); };
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);

if (!isMainThread) {
  const Core = A.init(), KEEP = ['WEAPONS'].concat(Object.values(XT)), C0 = {};
  for (const k of KEEP) C0[k] = JSON.stringify(Core[k]);
  const NOTE = ['name', 'color', 'desc', 'fc'];
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    for (const k of KEEP) { const v = JSON.parse(C0[k]); for (const q of Object.keys(Core[k])) if (!(q in v)) delete Core[k][q]; Object.assign(Core[k], v); }
    for (const id of Object.keys(j.defs)) {   // 정의 사본대로 되돌림
      const d = JSON.parse(j.defs[id]), w = Core.WEAPONS[id];
      for (const q of Object.keys(w)) if (!(q in d) && !NOTE.includes(q) && typeof w[q] !== 'function') delete w[q];
      for (const q of Object.keys(d)) if (q !== 'x') w[q] = d[q];
      if (d.x && XT[id]) Object.assign(Core[XT[id]], d.x);
    }
    const r = A.findM({ team: j.team, wn: j.wn, v: j.v, lv: j.lv }, Array.from({ length: j.seeds }, (_, i) => j.s0 + i), { guess: j.guess });
    parentPort.postMessage({ i: j.i, lnM: r.fail ? null : r.lnM });
  });
}
function pool(jobs, label) {
  const t0 = Date.now(), out = new Array(jobs.length).fill(null); let next = 0, done = 0, live = Math.min(jobs.length, os.cpus().length);
  return new Promise((res, rej) => {
    if (!jobs.length) { res(out); return; }
    for (let k = live; k > 0; k--) {
      const wk = new Worker(__filename), feed = () => { const i = next++; wk.postMessage(i < jobs.length ? Object.assign({ i }, jobs[i]) : null); };
      wk.on('message', (r) => { out[r.i] = r.lnM; done++; if (done % 30 === 0 || done === jobs.length) process.stderr.write(`[${label} ${done}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분\n`); feed(); });
      wk.on('error', rej); wk.on('exit', () => { if (!--live) res(out); }); feed();
    }
  });
}
// ids: 잴 무기들. set: { 무기: 정의 사본 글 } 을 주면 core 대신 그 수치
async function quick(ids, set) {
  const J = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (J.ev || !J.defs) throw new Error('wgap.json 이 기준으로 쓸 수 없는 측정임');
  const C = A.init(), BD = require('./budget.js'), base = {}, now = {}, out = {}, st = G.wstats(J).out, sig = sigOf(J);
  for (const w of J.W) { base[w] = J.defs['weapon.' + w]; now[w] = set && set[w] || BD.defOf(C, 'weapon.' + w); }
  const job = (r, defs, guess) => { const [wn, v] = r.key.split('|'); return { team: r.team, wn: +wn, v, lv: J.lv, seeds: J.seeds, s0: r.s0 || J.s0 || 1, defs, guess }; };
  // 기준 확인: 모든 무기가 한 번은 들게 팀을 고르고 (웨이브 10 평소·웨이브 3 몰림), 전체 측정과 똑같은 어림값으로 재어 같은 수가 나오나
  const chk = [], seen = new Set();
  for (const r of J.res) if (r.lnM != null && r.key === (chk.length % 2 ? '3|focus' : '10|mix') && r.team.some((w) => !seen.has(w))) { r.team.forEach((w) => seen.add(w)); chk.push(r); }
  const cv = await pool(chk.map((r) => job(r, base, G.GUESS(+r.key.split('|')[0]))), '기준 확인'), off = chk.map((r, i) => Math.abs((cv[i] == null ? 9 : cv[i]) - r.lnM)), paired = off.some((d) => d > 1e-6);
  if (paired) console.log(`기준을 잰 뒤 코드가 바뀜 (팀 ${off.filter((d) => d > 1e-6).length}/${off.length}개에서 값이 다름, 최대 ${(Math.max(...off) * 100).toFixed(1)}%). 기준도 지금 코드로 같이 잼`);
  const jobs = [];
  for (const w of ids) {
    const tm = [...new Set(J.res.filter((r) => r.team.includes(w)).map((r) => G.tk(r.team)))].sort((a, b) => hash(a) - hash(b)).slice(0, NTEAM);
    for (const r of J.res) {
      const [wn, v] = r.key.split('|'); if (r.lnM == null || !WN.includes(+wn) || !TYPES.includes(v) || !tm.includes(G.tk(r.team))) continue;
      const g = Math.exp(r.lnM), a = job(r, Object.assign({}, base, { [w]: now[w] }), g); jobs.push(Object.assign(a, { w, key: r.key, ln0: r.lnM }));
      if (paired) jobs.push(Object.assign(job(r, base, g), { w, key: r.key, ref: 1 }));
    }
  }
  const v = await pool(jobs, '측정'), sits = {};
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i]; if (j.ref) continue;
    const l0 = paired ? v[i + 1] : j.ln0; if (v[i] == null || l0 == null) continue;
    const q = (sits[j.w] = sits[j.w] || {}); (q[j.key] = q[j.key] || []).push(v[i] - l0);
  }
  const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
  for (const w of ids) {
    const ks = Object.keys(sits[w] || {}); if (ks.length < WN.length * TYPES.length) throw new Error(w + ': 잰 상황이 모자람');
    const d = mean(ks.map((k) => mean(sits[w][k]))) * (1 - 1 / J.W.length), by = {};
    for (const k of ks) by[k] = +(mean(sits[w][k]) * (1 - 1 / J.W.length)).toFixed(4);
    out[w] = { val: st[w].g * Math.exp(d), base: st[w].g, d, by, n: jobs.filter((j) => j.w === w && !j.ref).length, paired, sig, def: now[w] };
  }
  return out;
}
const line = (w, r) => `${G.NAME[w] || w}: ${r.base.toFixed(3)} -> ${r.val.toFixed(3)} (${r.d >= 0 ? '+' : ''}${(r.d * 100).toFixed(1)}%)  [` + Object.keys(r.by).map((k) => { const [n, v] = k.split('|'); return `웨${n} ${G.VN[v]} ${(r.by[k] * 100).toFixed(1)}`; }).join(', ') + ']';
module.exports = { quick, line, sigOf };
if (isMainThread && require.main === module) (async () => {
  const C = A.init(), id = process.argv[2], i = process.argv.indexOf('--set'), set = {};
  if (!C.WEAPON_IDS.includes(id)) { console.log('무기 id: ' + C.WEAPON_IDS.join(', ')); process.exit(1); }
  if (i > 0) {
    const d = JSON.parse(require('./budget.js').defOf(C, 'weapon.' + id));
    for (const s of process.argv[i + 1].split(',')) { const [k, v] = s.split('='), p = k.split('.'), q = p.pop(), o = p.reduce((a, b) => a && a[b], d); if (!o || !(q in o) || !isFinite(v)) { console.log('없는 수치 ' + s + '. 있는 것: ' + JSON.stringify(d)); process.exit(1); } if (p[0] === 'x' && !XT[id]) { console.log('이 딸린 수치는 core 를 고쳐야 함: ' + k); process.exit(1); } o[q] = +v; }
    set[id] = JSON.stringify(d);
  }
  console.log(line(id, (await quick([id], set))[id]));
})();
