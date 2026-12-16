'use strict';
/* 보상 환산식 (T47c): 재화·조각 -> 강화 단계 -> 팀 공격력 %. 측정 없이 core 의 식만 쓴다.
   단위: W = 그 웨이브의 웨이브 재화 1개치 (core waveGold, T43 의 '웨이브 재화 몇 개치'와 같은 것).
   기준 플레이어(가정): 웨이브마다 들어오는 재화를 모두 생성에 쓰고(파츠 18% · 조각 82%, 설계 도면·거래 없음),
     조각은 무기 5자루에 고르게 강화(기지 강화 없음, 100강에서 조각 CFG.evoCost 로 진화해 이어 감, 스킬 값은 안 셈). 실패해도 조각은 나간다(core tryUpgrade).
   들어오는 재화(웨이브 하나) = 1 W(처치) + 보스 처치 재화 + 보급 상자 CRATE.p x CRATE.waves + 황금체 GOLD.waves x 나올 확률
     (보스 처치 재화 = 그 웨이브의 거대체 gold, 황금체 확률 = 보스 11종 중 하나(천칭 차례 빼고) 6/7 x 1/11).
   기대값으로 굴린다(난수 없음): 조각 묶음 = 4.5 (c/10)^0.9, 강화 한 단계 기대 조각 = 다음 단계 / 성공률.
   팀 공격력: 무기 5자루가 같은 몫이라 보고, 조각 x 개를 한 무기에 쓰면 그 무기 x1.05^(오른 단계) -> 팀 ln 은 1/5.
   사용: node tools/econ.js [--to 40]          웨이브별 표 (W, 들어온 W 합, 생성 횟수, 기준 강화 단계, 1 W 의 값)
         node tools/econ.js w 10 3.2           웨이브 10 에서 3.2 W 의 값 (조각, 강화 단계, 팀 공격력 %)
   모듈: const E = require('./econ.js'); E.refLv(wn), E.wVal(wn, W) */
const path = require('path');
let Core = null;
const PART_P = 0.18;                                 // 생성에서 파츠가 나올 몫 (core generate, 연결 모드)
const NW = 5;                                        // 무기 자루 수

function init(c) { Core = c || require(path.resolve(__dirname, '..', 'src', 'core.js')); return Core; }
function core() { return Core || init(); }
// 웨이브 n 의 W (도전 아님). newGame 한 번만 하고 S.wn 만 바꾼다
let G0 = false;
function W(n) {
  const C = core();
  if (!G0) { C.seed(1); C.newGame(520, 'pipe'); C.seed(null); G0 = true; }
  const S = C.S, k = S.wn, ch = S.ch; S.wn = n; S.ch = null;
  const v = C.waveGold(); S.wn = k; S.ch = ch; return v;
}
// 웨이브 n 하나에서 들어오는 재화 (W 단위)
function incomeW(n) {
  const C = core(), tm = C.PREP.span * (Math.max(1, n) - 0.5);
  const boss = C.ENEMIES.giant.gold * C.BAL.goldMul(tm) / W(n);
  const crate = C.CRATE.p * C.CRATE.waves;
  const gold = (1 - 1 / C.SCALE_EVERY) / C.BOSS_IDS.length * C.GOLD.waves;
  return { kill: 1, boss, crate, gold, sum: 1 + boss + crate + gold };
}
const bundle = (c) => Math.max(3, 4.5 * Math.pow(c / 10, core().BAL.bundleExp));
// 강화 단계는 진화까지 이어서 센다: E = 0~100 은 강화 단계, 100 에서 조각 CFG.evoCost 로 진화(값 ev 0~1 = 낸 몫), 그 뒤 E = 100 + 진화 단계 (core effLv 와 같음)
function stepCost(E) {                                                 // E -> E+1 기대 조각
  const C = core(), M = C.CFG.maxLv;
  if (E < M) return (E + 1) / C.BAL.success(E + 1);
  const l = E - M; return (C.CFG.evoCostAdd + C.CFG.evoCostMul * (l + 1)) / C.BAL.success(l + 1);
}
const atkLn = (E) => { const M = core().CFG.maxLv; return Math.min(E, M) * Math.log(1.05) + Math.max(0, E - M) * Math.log(1.03); };
// 무기 하나에 조각 x 를 쓴 뒤의 상태 {E, ev}
function lvUp(st, x) {
  const C = core(), M = C.CFG.maxLv, top = 2 * M;
  let E = st.E, ev = st.ev || 0;
  while (x > 1e-9 && E < top) {
    if (E >= M && ev < 1) { const left = (1 - ev) * C.CFG.evoCost; if (x >= left) { x -= left; ev = 1; } else { ev += x / C.CFG.evoCost; x = 0; } continue; }
    const fl = Math.floor(E + 1e-9), c = stepCost(fl), left = (fl + 1 - E) * c;
    if (E < M && fl + 1 > M) { E = M; continue; }
    if (x >= left) { x -= left; E = fl + 1; } else { E += x / c; x = 0; }
  }
  return { E: Math.min(E, top), ev };
}
// 웨이브 1 부터 굴린 기준 상태 (웨이브 n 을 시작할 때 = 웨이브 n-1 까지 받은 것을 다 씀)
const ROWS = [];
function roll(n) {
  const C = core();
  if (!ROWS.length) ROWS.push({ n: 1, gold: C.CFG.startGold, gen: 0, sh: 0, parts: 0, st: { E: 0, ev: 0 }, inW: 0 });
  while (ROWS.length < n) {
    const p = ROWS[ROWS.length - 1], q = { n: p.n + 1, gen: p.gen, sh: p.sh, parts: p.parts, inW: p.inW };
    let gold = p.gold + incomeW(p.n).sum * W(p.n), sh = 0;
    q.inW += incomeW(p.n).sum;
    for (;;) { const c = C.BAL.genCost(q.gen); if (gold < c) break; gold -= c; q.gen++; sh += (1 - PART_P) * bundle(c); q.parts += PART_P; }
    q.gold = gold; q.sh = p.sh + sh;
    q.st = lvUp(p.st, sh / NW);
    ROWS.push(q);
  }
  return ROWS[n - 1];
}
function refSt(n) { return roll(Math.max(1, n)).st; }
function refLv(n) { return refSt(n).E; }                              // 진화 뒤는 100 + 진화 단계 (시험장은 100 까지만 씀: 진화 무기는 따로 안 잼)
// 웨이브 n 에서 w 개치 W 의 값: 조각(생성에 썼을 때), 파츠 수, 무기 하나 기준 단계, 팀 공격력 %
function wVal(n, w) {
  const C = core(), r = roll(n), gold = w * W(n);
  let g = r.gen, left = gold, sh = 0, parts = 0, gens = 0;
  while (left > 0) { const c = C.BAL.genCost(g), f = Math.min(1, left / c); left -= c; g++; gens += f; sh += f * (1 - PART_P) * bundle(c); parts += f * PART_P; }
  const s5 = lvUp(r.st, sh / NW), s1 = lvUp(r.st, sh);                 // 다섯 자루에 고르게 / 한 자루에 몰아
  const atk = Math.exp(atkLn(s5.E) - atkLn(r.st.E)) - 1;               // 팀 공격력 (다섯 자루가 같은 몫)
  return { W: gold, gens, sh, parts, lv5: s5.E - r.st.E, lv1: s1.E - r.st.E, atk };
}
// 조각 x 개의 W (웨이브 n, 생성 비용 기준)
function shardW(n, x) { const C = core(), c = C.BAL.genCost(roll(n).gen); return x / ((1 - PART_P) * bundle(c)) * c / W(n); }
// 파츠 하나의 W = 파츠가 나올 때까지 생성 1/PART_P 번의 비용에서 같이 나온 조각 몫을 뺀 것 (T43: 조각은 덤으로 봄 -> 뺄지 말지 둘 다)
function partW(n) { const C = core(), c = C.BAL.genCost(roll(n).gen); return { gross: c / PART_P / W(n), net: c / W(n) }; }

const lvTxt = (st) => { const M = core().CFG.maxLv; return st.E < M ? st.E.toFixed(1) : st.ev < 1 ? `100 진화${Math.round(st.ev * 100)}%` : '진화 ' + (st.E - M).toFixed(1); };
// 적 체력 배수가 웨이브 하나에 오르는 몫 (웨이브 n -> n+1, 난이도 시간 tD 기준)
function hpGrow(n) { const C = core(), t = (k) => C.PREP.span * (k - 0.5); return C.BAL.hpMul(t(n + 1)) / C.BAL.hpMul(t(n)) - 1; }
function table(to) {
  const L = [];
  L.push('보상 환산식 (tools/econ.js). W = 그 웨이브의 웨이브 재화 1개치. 기준 플레이어: 재화는 모두 생성, 조각은 무기 5자루에 고르게 강화');
  const inc = incomeW(10);
  L.push(`들어오는 재화(웨이브 하나, W): 처치 1 + 보스 처치 ${inc.boss.toFixed(2)} + 보급 상자 ${inc.crate.toFixed(3)} + 황금체 ${inc.gold.toFixed(3)} = ${inc.sum.toFixed(2)} (웨이브 10)`);
  L.push('');
  L.push('웨이브     W   생성 비용  생성 합  조각 합   기준 강화   1 W = 조각  단계(5자루)  팀 공격력   적 체력 +   파츠 하나(W)');
  for (let n = 1; n <= to; n++) {
    if (n > 12 && n % 2 && n !== to) continue;
    const r = roll(n), v = wVal(n, 1), c = core().BAL.genCost(r.gen), pw = partW(n);
    L.push([String(n).padStart(4), W(n).toFixed(0).padStart(8), String(c).padStart(9), String(r.gen).padStart(8), r.sh.toFixed(0).padStart(8), lvTxt(r.st).padStart(11),
      v.sh.toFixed(0).padStart(12), v.lv5.toFixed(2).padStart(12), ('+' + (v.atk * 100).toFixed(1) + '%').padStart(10), ('+' + (hpGrow(n) * 100).toFixed(1) + '%').padStart(10), pw.gross.toFixed(2).padStart(12)].join(''));
  }
  L.push('');
  L.push('기준 강화 = 그 웨이브를 시작할 때 무기마다의 강화 단계(기대값, 100 에서 진화). 시험장(tools/arena.js)의 기본 강화 단계로 쓴다(100 까지).');
  L.push('적 체력 + = 웨이브 n -> n+1 에 적 체력 배수가 오르는 몫 (같은 칸의 팀 공격력과 견줌: 1 W 가 한 웨이브 버틸 만큼인가).');
  L.push('팀 공격력 = 1 W 를 생성에 써서 나온 조각을 다섯 자루에 고르게 쓸 때. 파츠(1 W 에 약 0.18 x 생성 횟수 개)는 빼고 셈.');
  L.push('파츠 하나(W) = 생성 1/0.18 번의 비용 (조각은 덤, T43 기준).');
  L.push('한계: 기지 강화·스킬·설계 도면·거래·보스 보상 파츠는 안 셈. 실제 플레이는 강화를 더 고르지 않게 하고 파츠로 화력이 더 큼.');
  return L.join('\n');
}

if (require.main === module) {
  init();
  const a = process.argv.slice(2);
  if (a[0] === 'w') {
    const n = +a[1], w = +(a[2] || 1), v = wVal(n, w);
    console.log(`웨이브 ${n}, ${w} W = 재화 ${v.W.toFixed(0)}: 생성 ${v.gens.toFixed(1)}번, 조각 ${v.sh.toFixed(0)}, 파츠 ${v.parts.toFixed(2)}개, 기준 강화 ${lvTxt(refSt(n))} 에서 다섯 자루 +${v.lv5.toFixed(2)}단계(한 자루면 +${v.lv1.toFixed(2)}) = 팀 공격력 +${(v.atk * 100).toFixed(1)}%`);
  } else {
    const i = a.indexOf('--to'); console.log(table(i >= 0 ? +a[i + 1] : 40));
  }
}
module.exports = { init, W, incomeW, refLv, refSt, wVal, shardW, partW, roll, lvUp, stepCost, atkLn, hpGrow };
