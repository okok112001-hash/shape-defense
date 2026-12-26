'use strict';
/* 상태이상(화상·얼림·기절)을 거는 무기가 팀에 몇 자루나 되나 (T82k2). 전투는 안 돌리고 파츠를 얻는 길만 core 의 진짜 함수로 굴린다:
     웨이브마다 보스 보상(bossDrop) 1 + 상점(shopRoll, 들어온 재화의 1 - UPS 만큼 씀) + 보급 상자(CRATE.p) + 황금체 + 용해로 제조(남는 파츠를 모두 녹임).
   팀 = 애시드 + 나머지 10종에서 무작위 4종. 파츠 값은 수치 대응표(ntable.js, 그 무기 공격력 +%어치). 없는 칸은 0.
   고르는 법 셋: grade = 표준 봇처럼 등급만 보고 빈 칸부터 / value = 대응표 값이 가장 많이 오르는 자리에 / seek = 상태이상이 없는 무기에 거는 파츠를 먼저(값과 상관없이, 상점 새로고침도 함)
     lean = value 와 같되 무기마다 첫 상태이상 파츠의 값을 --bonus(공격력 %어치) 만큼 더 쳐 줌 (화학 반응을 찍은 사람)
   한계: 거래·기지 건물·도전 보상·상인·골동품은 안 셈. 스킬(핵탄두·대지진·천둥)은 따로 적음. 대응표가 재지 못한 애시드 + 부식의 어울림은 모름.
   사용: node tools/status_env.js [--n 1500] [--bonus 10] [--waves 5,10,15,20,30] */
const path = require('path');
const NT = require('./ntable.js'), E = require('./econ.js'), C = require(path.join(__dirname, '..', 'src', 'core.js'));
E.init(C);
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const N = +arg('n', 1500), BONUS = +arg('bonus', 10), WV = arg('waves', '5,10,15,20,30').split(',').map(Number), TO = Math.max(...WV);
const ST = { ember: 1, frost: 1, stun: 1 }, P = C.PARTS;
const on = (id, t) => { const D = P[id]; if (D.base) return false; if (D.ws && !D.ws.includes(t)) return false; if (D.area && !['laser', 'pulse', 'mortar', 'acid', 'blade', 'cloud'].includes(t)) return false; return true; };
const memo = {};
const val = (id, g, t) => { const k = id + g + t; if (k in memo) return memo[k]; let v = 0; if (on(id, t)) { if (id === 'core') v = 74; else { const x = NT.valueAt(id, g, t); v = x && isFinite(x.val) ? Math.max(0, x.val) : g === 3 ? 2.5 * val(id, 2, t) : 0; } } return memo[k] = v; };
const has = (w, but) => w.parts.some((p, i) => p && i !== but && ST[p.id]);
function best(ws, p, mode, base) {        // 가장 이득인 자리 { d, k, i }
  let b = { d: 0 };
  ws.forEach((w, k) => {
    if (!on(p.id, w.type)) return;
    for (let i = 0; i < 3; i++) {
      if (P[p.id].one && w.parts.some((q, j) => q && j !== i && q.id === p.id)) continue;
      const o = w.parts[i];
      let d;
      if (mode === 'grade') d = o ? (p.g > o.g ? p.g - o.g : 0) : 100 - k * 0.01;
      else {
        const bo = mode === 'seek' ? 1000 : mode === 'lean' ? BONUS : 0;
        const f = (q) => q ? val(q.id, q.g, w.type) + (ST[q.id] && !has(w, i) ? bo * (w.type === 'acid' && mode === 'seek' ? 0.5 : 1) : 0) : -0.01;
        d = f(p) - f(o);
      }
      if (d > b.d) b = { d, k, i };
    }
  });
  return b;
}
function run(seed, mode, rows) {
  C.seed(seed);
  let s = seed * 7919 + 13; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pool = C.WEAPON_IDS.filter((t) => t !== 'acid'), team = ['acid']; while (team.length < 5) team.push(pool.splice(Math.floor(R() * pool.length), 1)[0]);
  C.newGame(520, 'pipe', team); const S = C.S; S.prep.phase = 'rest'; S.gold = 0; S.pendingAug = null;
  const ws = S.slots.filter(Boolean), W = E.incomeW(2), boss = C.BOSS_IDS;
  const give = (p) => { if (!p || p.kind !== 'p') return; if (P[p.id].base || P[p.id].sp) { if (!P[p.id].sp) S.melt += C.CFG.meltPts[p.g]; return; }   // 기지 파츠는 녹이는 셈, 보스 파츠는 안 셈
    const b = best(ws, p, mode); if (!(b.d > 0)) { S.melt += C.CFG.meltPts[p.g]; return; } const o = ws[b.k].parts[b.i]; ws[b.k].parts[b.i] = { id: p.id, g: p.g }; if (o) give(Object.assign({ kind: 'p' }, o)); };
  const box = (id) => { S.inv[0] = { kind: 'i', id, g: 0, n: 1 }; const r = C.useItem(0, 1); const got = r.got ? r.got.map((x) => x.item) : []; S.inv.fill(null); got.forEach(give); };
  for (let n = 1; n <= TO; n++) {
    S.wn = n; S.inv.fill(null); S.drops.length = 0; S.rewq.length = 0;
    S.gold += (W.kill + W.boss) * C.BAL.waveG * (1 - E.UPS);
    if (n % 7) { if (R() < 1 / boss.length) { { const L = (R() < C.CFG.basePartShare ? C.BASE_PART_IDS : C.WEAPON_PART_IDS).filter((id) => (P[id].max == null ? 3 : P[id].max) >= 3); give({ kind: 'p', id: L[Math.floor(R() * L.length)], g: 3 }); } S.gold += C.GOLD.waves * C.BAL.waveG * (1 - E.UPS); } else give(C.bossDrop('giant')); }
    if (R() < C.CRATE.p) { const g0 = S.gold; C.crateOpen({ x: 0, y: 0, r: 1 }); if (S.gold > g0) S.gold = g0 + (S.gold - g0) * (1 - E.UPS); for (const it of S.drops.splice(0)) if (it.kind === 'p') give(it); else for (let q = 0; q < it.n; q++) box(it.id); }
    C.shopRoll(true);
    for (let turn = 0; turn < 40; turn++) {
      let b = null;
      S.shop.it.forEach((o, i) => {
        if (!o || o.n < 1 || C.shopPrice(i) > S.gold) return; const c = C.shopPrice(i); let v;
        if (o.k === 'p') { if (P[o.id].base) return; v = best(ws, { id: o.id, g: o.g }, mode).d / c; if (mode !== 'grade' && v < 0.03) return; }
        else if (o.id === 'pbox' || o.id === 'sbox') v = mode === 'grade' ? 0.01 : 0.03; else return;
        if (!b || v > b.v) b = { v, i };
      });
      if (!b) { const c = C.shopRrCost(); if (mode === 'seek' && ws.some((w) => !has(w)) && c <= 40 && S.gold >= c + 150) { C.shopReroll(); continue; } break; }
      const r = C.shopBuy(b.i); if (!r.ok) break; const it = r.item; S.inv.fill(null); if (it.kind === 'p') give(it); else box(it.id);
    }
    for (let q = 0; q < 30 && S.melt >= C.craftCost(); q++) { S.inv.fill(null); const r = C.craftPart(); if (!r.ok) break; S.inv.fill(null); give(r.item); }
    if (WV.includes(n)) {
      const oth = ws.filter((w) => w.type !== 'acid'), c4 = oth.filter((w) => has(w)).length, sk = (w) => n >= 14 && (w.type === 'mortar' || (w.type === 'cloud' && seed % 2 === 0));
      rows[n] = rows[n] || { c: [0, 0, 0, 0, 0], k: [0, 0, 0, 0, 0], a: 0, eq: 0, m: 0, np: 0 }; const q = rows[n];
      q.c[c4]++; q.k[oth.filter((w) => has(w) || sk(w)).length]++; q.m += c4; q.a += has(ws.find((w) => w.type === 'acid')) ? 1 : 0;
      for (const w of oth) for (const p of w.parts) if (p) { q.eq += val(p.id, p.g, w.type); q.np++; }
    }
  }
  C.seed(null);
}
if (require.main === module) {
  if (!('UPS' in E)) E.UPS = 0.67;
  if (process.argv[2] === 'bot') {    // 표준 봇(bot.js)이 실제로 전투까지 하는 판 (기지 무적, 예전 방식 시간): 다섯 자루 가운데 거는 자루 수
    const { makeBot } = require('./bot.js'), out = {}, G = +arg('n', 12), s0 = +arg('s0', 1);
    for (let sd = s0; sd < s0 + G; sd++) {
      C.seed(sd); C.newGame(520); const S = C.S, bot = makeBot(C, sd, {}); S.cheat = { god: true }; let acc = 0, wi = 0;
      while (wi < WV.length && !S.over) { C.step(1 / 30); acc += 1 / 30; if (acc >= 0.5) { acc = 0; bot.tick(); if (S.pendingAug) C.skipAug(true); } if (S.t >= WV[wi] * C.PREP.span) { const ps = S.slots.filter(Boolean).filter((w) => has(w)).length, sk = S.slots.filter(Boolean).filter((w) => { const st = C.stats(w); return has(w) || st.nkCd || st.eq || st.clp; }).length; (out[WV[wi]] = out[WV[wi]] || []).push([ps, sk]); wi++; } }
      console.log('시드', sd, S.over ? '끝남 ' + (S.t / C.PREP.span).toFixed(0) : '', JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v[v.length - 1]]))));
    }
    for (const n of WV) { const L = out[n] || [], h = (j) => [0, 1, 2, 3, 4, 5].map((c) => Math.round(L.filter((x) => x[j] === c).length / L.length * 100)).join(' '); console.log('웨이브', n, '파츠만 0~5자루 %', h(0), '| 스킬까지', h(1), '| 판', L.length); }
    process.exit(0);
  }
  if (process.argv[2] === 'loss') {   // 같은 등급의 다른 파츠와 견줌 (공격력 %어치): 다른 파츠 하나를 무작위로 / 셋 중 좋은 것 / 가장 좋은 것
    for (let g = 0; g < 4; g++) { console.log('등급 ' + ['일반', '희귀', '영웅', '전설'][g] + '  (무기: 발화 / 냉각 / 충격 | 다른 파츠 평균, 셋 중 가장 좋은 것의 평균, 1등)'); const sum = [0, 0, 0, 0, 0, 0]; let nn = 0;
      for (const t of C.WEAPON_IDS) { if (t === 'acid') continue; const L = C.WEAPON_PART_IDS.filter((id) => !ST[id] && id !== 'core' && on(id, t) && (P[id].min || 0) <= g && g <= (P[id].max == null ? 3 : P[id].max)).map((id) => val(id, g, t)).sort((a, b) => a - b), n = L.length;
        const av = L.reduce((a, b) => a + b, 0) / n; let b3 = 0, wt = 0; for (let i = 2; i < n; i++) { const w = i * (i - 1) / 2; b3 += w * L[i]; wt += w; } b3 /= wt; const s = ['ember', 'frost', 'stun'].map((id) => on(id, t) ? val(id, g, t) : NaN), bs = Math.max(...s.filter(isFinite)); nn++; [bs, av, b3, L[n - 1]].forEach((x, i) => { sum[i] += x; });
        console.log('  ' + t.padEnd(8), s.map((x) => isFinite(x) ? x.toFixed(1).padStart(5) : '    -').join(' '), '|', av.toFixed(1).padStart(5), b3.toFixed(1).padStart(5), L[n - 1].toFixed(1).padStart(5)); }
      console.log('  평균: 가장 잘 맞는 상태이상 파츠', (sum[0] / nn).toFixed(1), '| 평균', (sum[1] / nn).toFixed(1), ' 셋 중', (sum[2] / nn).toFixed(1), ' 1등', (sum[3] / nn).toFixed(1)); }
    process.exit(0);
  }
  for (const mode of arg('modes', 'grade,value,lean,seek').split(',')) {
    const rows = {}; for (let i = 1; i <= N; i++) run(i, mode, rows);
    console.log('\n' + mode + (mode === 'lean' ? ' (+' + BONUS + ')' : '') + '   웨이브: 다른 네 무기 가운데 파츠로 거는 자루 수 0/1/2/3/4 % (평균) | 스킬까지 | 애시드도 % | 네 무기 파츠 수, 값 합');
    for (const n of WV) { const q = rows[n], f = (a) => a.map((x) => String(Math.round(x / N * 100)).padStart(3)).join(' '); console.log('  ' + String(n).padStart(2), f(q.c), '(' + (q.m / N).toFixed(2) + ') |', f(q.k), '|', Math.round(q.a / N * 100), '|', (q.np / N).toFixed(1), (q.eq / N).toFixed(0)); }
  }
}
