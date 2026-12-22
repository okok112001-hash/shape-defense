'use strict';
/* 보상 환산식 (T47c, T53b2 에서 재화 고정에 맞춰 다시): 재화 -> 강화 단계 -> 팀 공격력 %. 측정 없이 core 의 식만 쓴다.
   단위: W = 웨이브 재화 1개치 (core BAL.waveG, 웨이브 번호와 상관없이 같다).
   기준 플레이어(가정): 들어오는 재화의 UPS 를 무기 5자루에 고르게 강화(기지 강화 없음, 100강에서 CFG.evoCost 로 진화해 이어 감, 스킬 값은 안 셈), 나머지는 상점.
     UPS 0.67 = 웨이브마다 무기 하나에 약 7번 시도 (설계서 docs/overhaul.md 3절). 실패해도 재화는 나간다(core tryUpgrade).
   들어오는 재화(웨이브 하나) = 1 W(처치) + 보스 처치 재화 + 보급 상자 CRATE.p x CRATE.waves + 황금체 GOLD.waves x 나올 확률
     (황금체 확률 = 보스 11종 중 하나(천칭 차례 빼고) 6/7 x 1/11).
   기대값으로 굴린다(난수 없음): 강화 한 단계 기대 비용 = CFG.upCost / 성공률.
   팀 공격력: 무기 5자루가 같은 몫이라 보고, 재화 x 를 한 무기에 쓰면 그 무기 x1.05^(오른 단계) -> 팀 ln 은 1/5.
   사용: node tools/econ.js [--to 40]          웨이브별 표 (들어온 W 합, 기준 강화 단계, 1 W 의 값)
         node tools/econ.js w 10 3.2           웨이브 10 에서 3.2 W 의 값 (강화에 다 쓸 때의 단계, 팀 공격력 %)
   모듈: const E = require('./econ.js'); E.refLv(wn), E.wVal(wn, W) */
const path = require('path');
let Core = null;
const UPS = 0.67;                                    // 들어온 재화 중 강화에 쓰는 몫 (나머지는 상점)
const NW = 5;                                        // 무기 자루 수

function init(c) { Core = c || require(path.resolve(__dirname, '..', 'src', 'core.js')); return Core; }
function core() { return Core || init(); }
function W() { return core().BAL.waveG; }            // 웨이브 재화 1개치 (모든 웨이브가 같다)
// 웨이브 n 하나에서 들어오는 재화 (W 단위)
function incomeW(n) {
  const C = core();
  const boss = C.ENEMIES.giant.gold * C.BAL.bossG / W();
  const crate = C.CRATE.p * C.CRATE.waves;
  const gold = (1 - 1 / C.SCALE_EVERY) / C.BOSS_IDS.length * C.GOLD.waves;
  return { kill: 1, boss, crate, gold, sum: 1 + boss + crate + gold };
}
// 강화 단계는 진화까지 이어서 센다: E = 0~100 은 강화 단계, 100 에서 재화 CFG.evoCost 로 진화(값 ev 0~1 = 낸 몫), 그 뒤 E = 100 + 진화 단계 (core effLv 와 같음)
function stepCost(E) {                                                 // E -> E+1 기대 재화
  const C = core(), M = C.CFG.maxLv;
  return E < M ? C.CFG.upCost / C.BAL.success(E + 1) : C.CFG.evoUp / C.BAL.success(E - M + 1);
}
const atkLn = (E) => { const M = core().CFG.maxLv; return Math.min(E, M) * Math.log(1.05) + Math.max(0, E - M) * Math.log(1.03); };
// 무기 하나에 재화 x 를 쓴 뒤의 상태 {E, ev}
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
  if (!ROWS.length) ROWS.push({ n: 1, shop: 0, st: { E: 0, ev: 0 }, inW: 0 });
  while (ROWS.length < n) {
    const p = ROWS[ROWS.length - 1], w = incomeW(p.n).sum, g = w * W();
    ROWS.push({ n: p.n + 1, inW: p.inW + w, shop: p.shop + (1 - UPS) * g, st: lvUp(p.st, UPS * g / NW) });
  }
  return ROWS[n - 1];
}
function refSt(n) { return roll(Math.max(1, n)).st; }
function refLv(n) { return refSt(n).E; }                              // 진화 뒤는 100 + 진화 단계 (시험장은 100 까지만 씀: 진화 무기는 따로 안 잼)
// 웨이브 n 에서 w 개치 W 를 모두 강화에 쓸 때의 값: 오른 단계(다섯 자루에 고르게 / 한 자루에 몰아), 팀 공격력 %
function wVal(n, w) {
  const r = roll(n), gold = w * W();
  const s5 = lvUp(r.st, gold / NW), s1 = lvUp(r.st, gold);
  const atk = Math.exp(atkLn(s5.E) - atkLn(r.st.E)) - 1;               // 팀 공격력 (다섯 자루가 같은 몫)
  return { W: gold, lv5: s5.E - r.st.E, lv1: s1.E - r.st.E, atk };
}
// 파츠 하나의 W: 보급형 파츠 금고(BOX_W.pbox)에서 나오는 파츠의 상점 값 평균
function partW() { const C = core(), w = C.BOX_W.pbox, t = w.reduce((a, b) => a + b, 0); return w.reduce((a, x, g) => a + x / t * C.SHOP.price[g], 0) / W(); }

const lvTxt = (st) => { const M = core().CFG.maxLv; return st.E < M ? st.E.toFixed(1) : st.ev < 1 ? `100 진화${Math.round(st.ev * 100)}%` : '진화 ' + (st.E - M).toFixed(1); };
// 적 체력 배수가 웨이브 하나에 오르는 몫 (웨이브 n -> n+1, 난이도 시간 tD 기준)
function hpGrow(n) { const C = core(), t = (k) => C.PREP.span * (k - 0.5); return C.BAL.hpMul(t(n + 1)) / C.BAL.hpMul(t(n)) - 1; }
function table(to) {
  const L = [];
  L.push(`보상 환산식 (tools/econ.js). W = 웨이브 재화 1개치 = ${W()}. 기준 플레이어: 들어온 재화의 ${UPS * 100}% 를 무기 5자루에 고르게 강화 (한 번 ${core().CFG.upCost}), 나머지는 상점`);
  const inc = incomeW(10);
  L.push(`들어오는 재화(웨이브 하나, W): 처치 1 + 보스 처치 ${inc.boss.toFixed(2)} + 보급 상자 ${inc.crate.toFixed(3)} + 황금체 ${inc.gold.toFixed(3)} = ${inc.sum.toFixed(2)}. 무기 하나에 웨이브마다 ${(inc.sum * W() * UPS / NW / core().CFG.upCost).toFixed(1)}번 시도`);
  L.push('');
  L.push('웨이브   받은 W   상점에 쓴 재화   기준 강화   1 W = 단계(5자루)  팀 공격력   적 체력 +');
  for (let n = 1; n <= to; n++) {
    if (n > 12 && n % 2 && n !== to) continue;
    const r = roll(n), v = wVal(n, 1);
    L.push([String(n).padStart(4), r.inW.toFixed(1).padStart(9), r.shop.toFixed(0).padStart(12), lvTxt(r.st).padStart(14), v.lv5.toFixed(2).padStart(16), ('+' + (v.atk * 100).toFixed(1) + '%').padStart(13), ('+' + (hpGrow(n) * 100).toFixed(1) + '%').padStart(11)].join(''));
  }
  L.push('');
  L.push('기준 강화 = 그 웨이브를 시작할 때 무기마다의 강화 단계(기대값, 100 에서 진화). 시험장(tools/arena.js)의 기본 강화 단계로 쓴다(100 까지).');
  L.push('적 체력 + = 웨이브 n -> n+1 에 적 체력 배수가 오르는 몫. 팀 공격력 = 1 W 를 모두 강화에 쓸 때.');
  L.push(`파츠 하나(보급형 파츠 금고의 평균 상점 값) = ${partW().toFixed(2)} W`);
  L.push('한계: 기지 강화·스킬·거래·보스 보상 파츠는 안 셈. 실제 플레이는 강화를 더 고르지 않게 하고 파츠로 화력이 더 큼.');
  return L.join('\n');
}

if (require.main === module) {
  init();
  const a = process.argv.slice(2);
  if (a[0] === 'w') {
    const n = +a[1], w = +(a[2] || 1), v = wVal(n, w);
    console.log(`웨이브 ${n}, ${w} W = 재화 ${v.W.toFixed(0)}: 기준 강화 ${lvTxt(refSt(n))} 에서 다섯 자루 +${v.lv5.toFixed(2)}단계(한 자루면 +${v.lv1.toFixed(2)}) = 팀 공격력 +${(v.atk * 100).toFixed(1)}%`);
  } else {
    const i = a.indexOf('--to'); console.log(table(i >= 0 ? +a[i + 1] : 40));
  }
}
module.exports = { init, W, incomeW, refLv, refSt, wVal, UPS, partW, roll, lvUp, stepCost, atkLn, hpGrow };
