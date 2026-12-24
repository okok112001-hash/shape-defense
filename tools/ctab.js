'use strict';
/* 도전 조건·거래 표 (T47d): 시험장(tools/arena.js)의 M* 와 보상 환산식(tools/econ.js)으로 도전 조건 7개와 거래 28개를 잰다.
   팀은 보스 표(btab.js)와 같은 11개, 칸 배치는 무기 격차 표(wgap.json)가 고른 것. 강화 40 (비에 상관없음).
   도전 조건: 도전 웨이브(난이도 n+2, S.ch)를 조건 없이 / 조건 하나로 돌려 세기 = M*(조건 없음) / M*(조건). 웨이브 4·10 (도전은 웨이브 4 부터 나옴).
     목표(메인 안, 사용자 승인 2026-12-17): 조건마다 세기가 조건 7개 평균의 ±10% (보스처럼 어느 조건이 걸려도 비슷하게). 급습·밀물·선봉은 같은 묶음이라 셋끼리도 봄.
     잡석은 가상 플레이어가 판을 옮긴다(arena.js boardMove). 저항은 상태이상이 있는 팀에서만 세다(기본 무기만이라 약하게 나올 수 있음).
   거래: 값 = 전투 몫(시험장, 거래 맺은 팀 M* / 안 맺은 팀, 웨이브 10) x 성장 몫(환산식, 웨이브 N0 에 맺고 H 웨이브 뒤 팀 공격력 비).
     성장 몫: 기준 플레이어(econ.js: 재화의 67% 를 다섯 자루 강화에 고르게, 나머지는 상점)를 거래의 수치로 굴린다. 파츠·아이템은 상점 값(W)으로 쳐서 끝에 공격력으로 바꾼다.
     목표(사용자 2026-12-17, 어림 값): 웬만하면 이익. 아무 생각 없이 고르면(팀 평균) 1.2~1.4배, 잘 맞는 조합(가장 좋은 팀, 이자는 재화를 쌓아 둠)은 1.5~1.8배까지 괜찮음.
     기지 피해를 바꾸는 거래: 배수진은 최대 체력 -30% 라 기지 피해를 1/0.7 배로 셈, 피의 계약은 처치 회복을 기지 피해에서 뺌(시험장은 기지 무적).
     벼랑 끝은 켜졌을 때(기지 체력 40% 아래) 값. 장기전은 H 웨이브 막은 뒤(k = H). 현자의 눈은 증강 값으로 판단(측정 아님).
   사용: node tools/ctab.js [--seeds 4] [--only chal|pact] [--resume] [--out tools/ctab.json] [--report tools/ctab_report.txt]
         node tools/ctab.js --show [json]     (측정 없이 표만. 성장 몫은 늘 지금 core 로 다시 셈)
         node tools/ctab.js econ [N0] [H]     (성장 몫만, 몇 초) */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const A = require('./arena.js');
const G = require('./wgap.js');
const { TEAMS, TSIG, sameTeams } = require('./btab.js');

const CH_WN = [4, 10], PA_WN = 10, LV = 40;
const N0 = 7, H = 7;                     // 거래: 첫 천칭(웨이브 7)에 맺고 다음 천칭(7웨이브 뒤)까지 (T47d. 시험장의 장기전 k 만 이것)
// T47g (사용자 2026-12-17: 웨이브 25~35 까지 가므로 앞쪽 한 점으로 매기면 뒤에서 어긋남): 평생 값 = 맺는 시점 N0S(천칭 웨이브) 마다
//   맺은 다음 웨이브부터 END 까지 웨이브마다의 값(전투 x 그 웨이브까지의 성장)의 기하 평균, 그것을 맺는 시점끼리 기하 평균
const N0S = [7, 14, 21], END = 30;
const TOL = 0.10;
const NOMEAS = ['resist'];
const JUDGE = ['blood', 'sage'];   // 판단 값인 거래 (T47h: 검사에서 '밖' 을 따로 묶음. 피의 계약 = 회복을 시험장이 못 잼, 현자의 눈 = 증강 값으로 셈)   // 시험장으로 못 재는 도전 조건 (기본 무기에 상태이상이 없음)
// 거래 목표 (사용자 2026-12-17, T47e): 기준값 = 값 / base (거래는 안 맺을 때보다 20% 세야 '1'). 목표 = 운용 난이도 수치 OP[op] (1 / 1.15 / 1.3 / 1.5) ±tol.
// 잘 맞으면(가장 좋은 팀) 기준값이 OP x best 를 넘으면 너무 셈 (예전 어림 목표 '잘 맞으면 1.8 까지' = 1.8/1.2)
const PT = { base: 1.2, tol: 0.05, best: 1.5 };

/* ---------- 시험장에 얹는 것 ---------- */
// 도전 조건: S.ch 를 걸면 난이도가 n+2 (tD), 조건은 startWave·waveSpawn 이 읽는다. 잡석은 첫 웨이브라 waveGo 를 안 거쳐 여기서 놓는다
const chalAdd = (c) => (C, S) => { S.ch = { c: c ? [c] : [], n: S.wn + 1 }; if (c === 'rubble') C.boardPut(S.m3, 0, 0, C.CHAL.rubble); };
// 전투 거래: S.pacts 에 넣으면 core 가 읽는다. 따로 할 일만 여기
const PSET = {
  glass: { post: (C, S, d) => d / C.PACT.glassHp },                          // 최대 체력 -30% = 같은 피해가 1/0.7 배 아픔
  overheat: {}, greed: {}, rush: {}, hunt: {}, giant: {}, sweep: {}, path: {}, fat: {}, warm: {}, thick: {}, rapid: {}, gate: {},
  focus: { add: (C, S) => { S.slots[C.PACT.focusSlot] = null; } },          // 5번 칸 무기가 사라짐
  long: { add: (C, S) => { S.longK = H; } },
  brink: { add: (C, S) => { S.hp = S.maxHp * C.PACT.brinkHp * 0.75; } },   // 켜졌을 때 (기지 무적이라 그대로 남음)
  blood: { post: (C, S, d, k0) => Math.max(0, d - Math.floor((S.kills - k0) / C.PACT.bloodEvery) * C.PACT.bloodHeal * S.maxHp) },
  mixed: { add: (C, S) => C.mixedPut(S.m3) },
};
const pactAdd = (id) => (C, S) => { if (!id) return; S.pacts.push(id); const f = PSET[id] && PSET[id].add; if (f) f(C, S); for (const w of S.slots) if (w) C.dirty(w); };
/* 실제 조건에 가깝게 (T47h, 사용자 2026-12-18): 거래마다 재는 판 여럿(변형 x)과 그 기준 판(b, 거래 없음).
   x 글: 'L5' = 판 5개 이음(판 거래), '@보스' = 그 보스 웨이브, 'u칸' = 그 칸 무기 +1강(외길의 대상, 기준도 같이), 'd칸' = 그 칸 무기를 5번 칸으로 옮김(집중이 버릴 무기).
   합치기: max = 팀마다 가장 좋은 변형(플레이어가 고름. 레인이 비어 M* 를 못 찾은 변형은 뺌, T53d4), mean = 팀마다 변형의 평균(보스는 무작위). 나머지 거래는 x '' 하나 (판 4개 이음, 거대체). */
const BOARD = ['thick', 'mixed', 'rapid', 'gate'];
function vars(C, id) {
  if (id === 'focus') return { c: 'max', v: [0, 1, 2, 3, 4].map((k) => ({ x: 'd' + k, b: '' })) };
  if (id === 'path') return { c: 'max', v: [0, 1, 2, 3, 4].map((k) => ({ x: 'u' + k, b: 'u' + k })) };
  if (id === 'gate') return { c: 'mean', v: C.BOSS_IDS.map((bo) => ({ x: 'L5' + (bo === 'giant' ? '' : '@' + bo), b: 'L5' + (bo === 'giant' ? '' : '@' + bo) })) };
  if (BOARD.indexOf(id) >= 0) return { c: 'max', v: [{ x: 'L5', b: 'L5' }] };
  return { c: 'max', v: [{ x: '', b: '' }] };
}
const perm = (x) => { const m = /^d(\d)$/.exec(x || ''); if (!m) return null; const k = +m[1], p = [0, 1, 2, 3, 4].filter((i) => i !== k); p.push(k); return p; };
const spec = (j) => {
  const x = j.x || '', s = { team: j.team, wn: j.wn, lv: LV, boss: 'giant', mv: 1 };
  if (/L5/.test(x)) s.links = 5;
  const bo = /@(\w+)/.exec(x); if (bo) s.boss = bo[1];
  if (j.k === 'chal') s.add = chalAdd(j.id);
  else { s.add = pactAdd(j.id); if (j.id && PSET[j.id].post) s.post = PSET[j.id].post; }
  const up = /^u(\d)$/.exec(x);
  if (up) { const a0 = s.add, k = +up[1]; s.add = (C, S) => { const w = S.slots[k]; if (w) { w.lv += 1; w.hi = w.lv; C.dirty(w); } a0(C, S); }; }
  return s;
};

/* ---------- 성장 몫 (환산식) ---------- */
const GV = [0.25, 0.5, 1, 2.5];                                  // 등급 가치 (영웅 = 1)
const PART_W = [66, 25, 7.5, 1.5];
// fire: 파츠를 화력 값으로 (영웅 파츠 = 한 무기 공격력 +21% 를 강화로 살 때의 W, budget.js 의 '화력'. 기본은 T43 판단 값)
const SHOP_PART = 0.7;                                           // 상점에 쓰는 재화 중 파츠·파츠 금고 몫 (판단: 다섯 칸 중 파츠 셋 + 금고 0.6 x 둘, 아이템은 비싸 덜 삼)
function econ(C, IW, id, n0, h, smart, fire) {
  const E = require('./econ.js'); E.init(C);
  const P = C.PACT, tot = PART_W.reduce((a, b) => a + b, 0), avgG = PART_W.reduce((a, w, g) => a + w / tot * GV[g], 0);
  if (fire) {
    const a = Math.pow(1.21, 1 / 5) - 1; let lo = 0, hi = 50; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (E.wVal(n0 + h, m).atk < a) lo = m; else hi = m; }
    const hf = (lo + hi) / 2; IW = Object.assign({}, IW, { part: hf * avgG, gold: C.GOLD.waves + GV[3] * hf });
  }
  const hero = IW.part / avgG;                                   // 영웅 파츠 하나의 W (상점 값, T53b2)
  const pv = (pg) => { const s = pg.reduce((a, b) => a + b, 0); return hero * pg.reduce((a, w, g) => a + w / s * GV[g], 0); };
  const tk = C.GOLD.ticket, bossRew = (coin) => (coin ? P.coinTicket : tk) * IW.gold + (1 - (coin ? P.coinTicket : tk)) * pv(C.BOSS_PG[coin ? 'coin' : 'base']);
  const MG = { gen: PART_W.reduce((a, w, g) => a + w / tot * C.CFG.meltPts[g], 0), boss: (() => { const t = C.BOSS_PG.base, s = t.reduce((a, b) => a + b, 0); return t.reduce((a, w, g) => a + w / s * C.CFG.meltPts[g], 0); })() };
  const craftGV = (m) => { const cw = C.CFG.craftW, ct = cw.reduce((a, b) => a + b, 0); let acc = 0, prev = 0, e = 0; for (let g = 0; g < 4; g++) { acc += cw[g] / ct; const c = Math.pow(acc, m); e += (c - prev) * GV[g]; prev = c; } return e; };
  const M = C.CFG.evoLv, top = 2 * C.CFG.maxLv;
  // 강화 한 단계(E -> E+1) 기대 재화. succ(p): 거래로 바뀐 성공률, 도박사는 실패에 하락, 불굴은 실패마다 오름
  const p = { kill: 1, boss: 1, rew: bossRew(false), crate: C.CRATE.p, gen: 1, miss: 0, nW: 5, gold0: 0, side0: 0, succ: 0, drop: 0, grit: 0, upC: 1, intr: false, atk: 1 };
  const sw = {
    overheat: () => {},                                                     // T47g: 성공률 손해를 헛방(전투)으로 바꿈
    greed: () => { p.kill = p.boss = 1 + P.greedGold; },
    hunt: () => { p.boss = P.huntAt.length; p.rew = hero * GV[3]; },        // T47g: 보스 셋 = 보스 재화 셋, 보상은 웨이브마다 보스 파츠(전설) 하나
    forge: () => { p.forge = 1; },                                       // 상점에 파츠·파츠 금고가 없음: 상점 재화의 SHOP_PART 몫이 강화로 (용해로 비용은 아래 craft)
    focus: () => { p.nW = 4; p.refund = true; },                                   // T47g: 사라진 무기에 쓴 재화를 돌려받음
    gamble: () => { p.succ = P.gambleSucc; p.drop = P.gambleDrop; },
    relic: () => { p.side0 = hero * GV[3] * (P.relicN || 1); p.ban = P.relicBan; },   // T47g: 전설 파츠 하나, 다음 relicBan 웨이브 동안 상점 못 씀 (상점 몫이 쌓였다가 뒤에)
    smuggle: () => { p.gen = P.smuggleCost; p.miss = P.smuggleOut / 4; },   // T69 입고 안 됨: 재화는 안 잃고 고를 것만 줄어 시험장으로 못 잼. 어림(docs/tasks.md T69) = 같은 수의 상품을 보려고 더 드는 새로고침이 상점 재화의 30% 8%·25% 6%·20% 5% ≈ out/4
    grit: () => { p.grit = P.gritSucc; p.upC = P.gritCost; },
    interest: () => { p.intr = true; p.kill *= P.intrKill; p.boss *= P.intrKill; },
    loan: () => { p.gold0 = 'loan'; p.kill *= P.loanKill; p.boss *= P.loanKill; },
    supply: () => { p.crate = P.supplyN || 1; if (P.supplyCost) p.gen = P.supplyCost; else if (P.supplyKill) { p.kill *= P.supplyKill; p.boss *= P.supplyKill; } },   // 상점 가격 + 또는 처치 재화 -
    focusR: () => { p.nW = 4; p.refund = true; },
    coin: () => { p.rew = bossRew(true); },
    sage: () => { p.atk = sageMul(C); },
  };
  const cost = (E0, q) => {   // 기대 재화
    const lv = E0 + 1, c = C.CFG.upCost * q.upC;
    const b = Math.max(P.minSucc, Math.min(1, C.BAL.success(lv) + q.succ));
    let n;
    if (q.grit) { n = 0; let s = 1; for (let k = 0; k < 200 && s > 1e-6; k++) { n += s; s *= 1 - Math.min(1, b + q.grit * k); } }
    else n = 1 / Math.max(1e-3, b - (E0 >= 1 ? q.drop * (1 - b) : 0));   // 도박사: 실패의 drop 몫은 한 단계 내려감 = 그만큼 더 올라야 함
    return c * n;
  };
  const lvUp = (st, x, q) => {
    let E0 = st.E, ev = st.ev || 0;
    while (x > 1e-9 && E0 < top) {
      if (E0 >= M - 1e-9 && ev < 1) { const left = (1 - ev) * C.CFG.evoCost; if (x >= left) { x -= left; ev = 1; } else { ev += x / C.CFG.evoCost; x = 0; } continue; }
      const fl = Math.floor(E0 + 1e-9), c = cost(fl, q), left = (fl + 1 - E0) * c;
      if (x >= left) { x -= left; E0 = fl + 1; } else { E0 += x / c; x = 0; }
    }
    return { E: Math.min(E0, top), ev };
  };
  const run = (q) => {
    const r0 = E.roll(n0), Wn = E.W();
    let gold = 0, st = { E: r0.st.E, ev: r0.st.ev }, side = q.side0, gauge = 0, kc = 0, keep = 0;
    // 녹이기 (T47g, 용광로의 축복만): 거래를 맺은 뒤 받는 파츠는 모두 칸이 차 남는 것으로 보고 녹여 제조한다 (맺기 전 제조 0번). 맺은 쪽·안 맺은 쪽 모두 같은 방식
    const craft = () => { for (;;) { const cb = C.BAL.craftCost(kc), c = Math.round(cb * (q.forge ? P.forgeMul : 1)); if (gauge < c) break; gauge -= c; kc++; side += hero * craftGV(cb / C.CFG.craftCost); } };
    if (q.gold0 === 'loan') gold += P.loanG;
    if (q.refund) { let x = 0; for (let e = 0; e < Math.floor(st.E); e++) x += cost(e, q); if (st.ev >= 1) x += C.CFG.evoCost; st = lvUp(st, x * (P.focusBack == null ? 1 : P.focusBack) / q.nW, q); }   // 집중 (T47g): 사라진 무기에 쓴 강화 재화를 돌려받아 남은 넷에
    // T53b2: 받은 재화의 E.UPS 는 강화, 나머지는 상점(값 1 어치 = 1, 할인 q.gen 이면 1 / q.gen 어치, 밀수는 miss 몫이 새로고침에 더 듦). 상점 재화 중 SHOP_PART 는 파츠
    for (let n = n0; n < n0 + h; n++) {
      const inc = E.incomeW(n), g0 = gold;   // g0: 웨이브를 시작할 때 가진 재화 (이자의 원금, T47g)
      gold += (inc.kill * q.kill + inc.boss * q.boss + q.crate * C.CRATE.waves + inc.gold) * Wn;
      if (q.melt) { side += C.GOLD.ticket * IW.gold; gauge += (1 - C.GOLD.ticket) * MG.boss; } else side += q.rew;
      if (q.intr) gold += Math.min(P.intrRate * g0, P.intrCap * Wn);            // 이자: 웨이브를 시작할 때 가진 재화로, 막을 때 받음 (T47g)
      const res = q.intr && smart && n < n0 + h - 1 ? P.intrCap / P.intrRate * Wn : 0;   // 잘 맞게: 다음 웨이브 이자 상한만큼 남겨 둠 (끝 웨이브엔 다 씀)
      const x = Math.max(0, gold - res); gold -= x;
      let up = E.UPS * x, sh = (1 - E.UPS) * x + keep; keep = 0;
      if (q.ban && n < n0 + q.ban) { keep = sh; sh = 0; }
      if (q.melt) { const pt = SHOP_PART * sh; if (q.forge) { up += pt; sh -= pt; } else gauge += pt / Wn / IW.part * MG.gen; side += (sh - (q.forge ? 0 : pt)) / Wn; craft(); }
      else side += sh / Wn / q.gen * (1 - q.miss);
      st = lvUp(st, up / q.nW, q);
    }
    side += (gold + keep) / Wn;                                  // 남은 재화(이자로 쌓은 것, 유물 거래로 못 쓴 것)는 끝에 W 로
    return { st, side };
  };
  if (id === 'forge') p.melt = 1;
  const b = run(Object.assign({}, p));
  if (sw[id]) sw[id]();
  const q = run(p), nE = n0 + h;
  const sideAtk = (w) => (w >= 0 ? E.wVal(nE, w).atk : 1 / (1 + E.wVal(nE, -w).atk) - 1);
  const f = Math.exp(E.atkLn(q.st.E, q.st.ev) - E.atkLn(b.st.E, b.st.ev)) * (1 + sideAtk(q.side - b.side)) * p.atk;
  return { f, dLv: q.st.E - b.st.E, dSide: q.side - b.side };
}
// 평생 성장 (위 N0S·END). perK(k): 맺은 뒤 k 웨이브째 전투 몫 (장기전), 없으면 1
function econH(C, IW, id, smart, fire, perK) {
  let s = 0;
  for (const n0 of N0S) { let t = 0, c = 0; for (let w = n0 + 1; w <= END; w++) { t += Math.log(econ(C, IW, id, n0, w - n0, smart, fire).f * (perK ? perK(w - n0) : 1)); c++; } s += t / c; }
  return { f: Math.exp(s / N0S.length) };
}
const longK = (C) => (k) => C.longMul ? (C.PACT.longBase + C.PACT.longStep * k) / (C.PACT.longBase + C.PACT.longStep * H) : 1;   // 장기전: 시험장은 k = H 로 잼, 다른 k 는 피해 배수의 비 (전투 ≈ 피해 배수, T47g 확인)
// 현자의 눈 (판단): 증강 칸 셋의 값 = 선택지 중 가장 좋은 것의 기대 가치. 기준 3개 중 / 현자 2개(등급 +1). 영웅 증강 = 그 무기 +50% (HERO_BUDGET)
function sageMul(C) {
  const lv = 60, f = lv / C.CFG.maxLv, ws = [72 - 32 * f, 23 + 7 * f, 4.5 + 17.5 * f, 0.5 + 7.5 * f], s = ws.reduce((a, b) => a + b, 0);
  const best = (n, up) => { const F = (g) => ws.slice(0, g + 1).reduce((a, b) => a + b, 0) / s; let e = 0; for (let g = 0; g < 4; g++) { const pr = Math.pow(F(g), n) - (g ? Math.pow(F(g - 1), n) : 0); e += pr * GV[Math.min(3, g + up)]; } return e; };
  return (1 + 3 * 0.5 * best(2, 1)) / (1 + 3 * 0.5 * best(3, 0));
}

/* ---------- 표 ---------- */
const width = (s) => [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - width(s)));
const lpad = (s, n) => ' '.repeat(Math.max(0, n - width(s))) + String(s);
const gm = (xs) => Math.exp(xs.reduce((a, b) => a + b, 0) / xs.length);
const key = (r) => r.k + '|' + r.id + '|' + r.wn + '|' + r.t + '|' + (r.x || '');
// 파츠 하나 = 보급형 파츠 금고의 평균 상점 값, 황금 티켓 = 황금체 재화 + 전설 파츠 값 (T53b2: 상점 값이 있어 T43 판단 값 대신)
function itemW(C) { const E = require('./econ.js'); C = C || E.init(); return { part: E.partW(), gold: C.GOLD.waves + C.SHOP.price[3] / C.BAL.waveG }; }
// 운용 난이도 (사용자 2026-12-17, T47e): 0 자동·상시(배치 한 번·원래 하던 일 포함) 1 가끔 행동하거나 득을 보기까지 오래 버팀 2 웨이브 중 자주 행동하거나 큰 위험을 늘 안고 감 3 웨이브 중 계속.
// 근거는 docs/tasks.md T47e. 나머지는 0
// 목표 밖이지만 그대로 두고 사용자에게 안을 보낸 거래 (T53d4: ±5% 에 맞추면 밋밋해지거나, 사용자가 정한 수라서). 예산표 검사에서 따로 묶는다
const HOLD = {
  coin: '안: 티켓 확률 20 → 15% 면 1.02. 실(보상 등급)을 전부 희귀로 낮춰도 1.11',
  supply: '안: 상점 가격 +100% 면 1.17, 상자 1개·가격 그대로면 1.11',
  interest: '사용자가 상한을 그대로 두라 함. 안: 상한 1000 이면 1.33, 처치 재화 -20% 면 1.34',
  forge: '안: 제작 비용 −40% 면 1.04. 실에는 조절할 수치가 없음',
  relic: '안: 전설 파츠 1개면 0.97. 파츠를 화력으로 치면 지금 1.01',
};
const OPS = { gate: 2, interest: 2, thick: 2, rapid: 2, brink: 2, hunt: 2, supply: 1, long: 1 };   // 사냥철 2 (사용자 T47g)
const NOTE = { focus: '팀마다 사라질 무기를 골라 가장 좋은 것 (남은 넷은 왼쪽으로 당김), 강화에 쓴 재화의 절반을 돌려받음', brink: '켜졌을 때 값 (기지 체력 30% 아래일 때만)', long: `${H}웨이브 막은 뒤로 잼, 성장 칸 = 평생 동안 쌓인 수의 비`, sage: '증강 값으로 판단 (측정 아님)', forge: '맺은 뒤 받는 파츠는 모두 녹여 제조한다고 셈', interest: '판정은 재화를 쌓아 둠 (운용 2단계의 행동). T48 통장: 문구만 바뀌고 셈은 같아 다시 재지 않음', relic: '전설 파츠 둘, 다음 웨이브까지 상점 금지 (재화가 남아 뒤에 쓰므로 실의 값은 거의 0). 하나면 0.97 (T53d4 의 안)', supply: '상자를 다 깸', hunt: '보스 셋(거대체), 마지막 보스만 보스 파츠. 보스 4종 평균 기준값 약 1.23 (ctab_cand)', gate: '판 5개 이음, 보스 11종 웨이브의 평균 (보스는 무작위)', path: '팀마다 대상 칸을 골라 가장 좋은 것 (그 칸 +1강, 기준도 같이)', thick: '판 5개 이음 (기준도)', mixed: '판 5개 이음 (기준도)', rapid: '판 5개 이음 (기준도)', blood: '판단 값 (사용자 T47g: 회복으로는 시험장 값이 거의 안 오름)', sweep: '득 = 적 수 -30% (T47g)' };
function stats(J, C) {
  const ln = new Map(); for (const r of J.res) if (r.lnM != null) ln.set(key(r), r.lnM);
  const out = { chal: {}, pact: {} };
  for (const id of C.CHAL_IDS) {
    const d = [], per = {};
    for (const wn of J.chWn) { per[wn] = []; for (let t = 0; t < TEAMS.length; t++) { const a = ln.get('chal||' + wn + '|' + t + '|'), b = ln.get('chal|' + id + '|' + wn + '|' + t + '|'); if (a != null && b != null) { d.push(a - b); per[wn].push(a - b); } } }
    if (d.length) out.chal[id] = { g: gm(d), lo: Math.exp(Math.min(...d)), hi: Math.exp(Math.max(...d)), wn: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, v.length ? gm(v) : null])) };
  }
  // 저항: 시험장은 기본 무기만(파츠·스킬 없음)이라 둔화·기절·밀치기가 없어 늘 1.00 -> 평균에서 빼고 판단으로 (STATUS_FREE)
  const cs = Object.keys(out.chal).filter((id) => NOMEAS.indexOf(id) < 0).map((id) => Math.log(out.chal[id].g)), cm = cs.length ? Math.exp(cs.reduce((a, b) => a + b, 0) / cs.length) : 1;
  for (const id of Object.keys(out.chal)) out.chal[id].rel = out.chal[id].g / cm;
  out.chalMean = cm;
  const IW = itemW(C), cp = C.CRATE.p;
  if (A.crateP() != null) C.CRATE.p = A.crateP();   // 시험장이 보급 상자를 꺼 둔 core 면 성장 몫은 원래 확률로
  for (const id of C.PACT_IDS) {
    const d = [];
    const V = vars(C, id);
    if (PSET[id]) for (let t = 0; t < TEAMS.length; t++) {
      const ds = []; for (const v of V.v) { const a = ln.get('pact||' + J.paWn + '|' + t + '|' + v.b), b = ln.get('pact|' + id + '|' + J.paWn + '|' + t + '|' + v.x); if (a != null && b != null) ds.push(b - a); }
      if (V.c === 'max' ? ds.length : ds.length === V.v.length) d.push(V.c === 'mean' ? ds.reduce((p, q) => p + q, 0) / ds.length : Math.max(...ds));
    }
    if (PSET[id] && !d.length) continue;
    const cb = d.length ? gm(d) : 1, cmx = d.length ? Math.exp(Math.max(...d)) : 1, cmn = d.length ? Math.exp(Math.min(...d)) : 1;
    const pk = id === 'long' ? longK(C) : null;
    const e = econH(C, IW, id, false, false, pk), es = id === 'interest' ? econH(C, IW, id, true, false, pk) : e, ef = econH(C, IW, id, false, true, pk);
    const op = OPS[id] || 0, opm = require('./budget.js').OP[op];
    out.pact[id] = { fight: cb, fLo: cmn, fHi: cmx, econ: e.f, econS: es.f, econF: ef.f, valF: cb * ef.f, dLv: e.dLv, val: cb * e.f, best: cmx * es.f, op, opm, measured: !!PSET[id] };
    const x = out.pact[id]; x.std = x.val / PT.base; x.stdBest = x.best / PT.base; x.stdF = x.valF / PT.base;   // 기준값 (1 = 안 맺을 때보다 20% 셈)
    if (id === 'interest') x.std = es.f * cb / PT.base;   // 이자: 운용 2단계 행동(재화를 쌓아 둠)으로 판정 (T47g)
    x.j = x.std < opm * (1 - PT.tol) - 1e-9 ? '약함' : x.std > opm * (1 + PT.tol) + 1e-9 ? '셈' : x.stdBest > opm * PT.best ? '잘 맞으면 셈' : '안';
  }
  C.CRATE.p = cp;
  return out;
}
const pct = (x) => (x >= 1 ? '+' : '') + ((x - 1) * 100).toFixed(0) + '%';
function report(J, C) {
  const st = stats(J, C), L = [];
  L.push(`도전 조건·거래 표 (T47d 시험장 + 환산식). 팀 ${TEAMS.length}개, 시드 ${J.seeds}개, 강화 ${LV}, 판 4개 이음 고정(판 거래는 5개, T47h), 보스 거대체(고집 불통은 보스 11종 평균), 목표 = 평소 웨이브 무기 없을 때 피해의 ${A.TARGET}`);
  L.push(`측정 ${J.res.length}개, 걸린 시간 ${(J.ms / 60000).toFixed(1)}분 (CPU ${J.cpu}개)`);
  L.push('');
  L.push(`== 도전 조건 (도전 웨이브 = 난이도 n+${C.chalUp(4).toFixed(1)}(웨이브 4)~${C.CHAL.up}, 세기 = M*(조건 없음) / M*(조건), 1.20 = 20% 셈) ==`);
  L.push(pad('', 9) + J.chWn.map((w) => lpad('웨이브' + w, 9)).join('') + lpad('최저', 7) + lpad('최고', 7) + lpad('합침', 7) + lpad('평균 대비', 10) + '  판정');
  for (const id of C.CHAL_IDS) {
    const x = st.chal[id]; if (!x) { L.push(pad(C.CHAL_C[id].name, 9) + '  (안 잼)'); continue; }
    L.push(pad(C.CHAL_C[id].name + (C.CHAL_C[id].g ? '*' : ''), 9) + J.chWn.map((w) => lpad(x.wn[w] == null ? '-' : x.wn[w].toFixed(2), 9)).join('') + lpad(x.lo.toFixed(2), 7) + lpad(x.hi.toFixed(2), 7) + lpad(x.g.toFixed(2), 7) + lpad(x.rel.toFixed(2), 10)
      + '  ' + (NOMEAS.indexOf(id) >= 0 ? '못 잼 (기본 무기에 상태이상 없음, 판단)' : Math.abs(x.rel - 1) <= TOL + 1e-9 ? '안' : '밖 ' + pct(x.rel)));
  }
  const tg = C.CHAL_IDS.filter((id) => C.CHAL_C[id].g === 'time' && st.chal[id]);
  if (tg.length) { const m = gm(tg.map((id) => Math.log(st.chal[id].g))); L.push(`조건 평균 세기(저항 뺌) ${st.chalMean.toFixed(2)}. * 시간 묶음(${tg.map((id) => C.CHAL_C[id].name).join('·')}) 끼리: ${tg.map((id) => (st.chal[id].g / m).toFixed(2)).join(' / ')} (묶음 평균 ${m.toFixed(2)} 대비)`); }
  L.push(`판정 = 평균 대비 1±${TOL}. 최저·최고는 팀·웨이브 사이.`);
  L.push('');
  L.push(`== 거래 (값 = 전투 x 성장. 전투 = 웨이브 ${J.paWn} 시험장 M* 비, 성장 = 평생 값: 웨이브 ${N0S.join('·')} 에 맺고 웨이브 ${END} 까지 웨이브마다 팀 공격력 비의 기하 평균, T47g) ==`);
  L.push(pad('', 15) + lpad('전투', 7) + lpad('최저', 6) + lpad('최고', 6) + lpad('성장', 7) + lpad('값', 7) + lpad('기준값', 8) + lpad('목표', 6) + lpad('잘 맞으면', 10) + lpad('화력값', 8) + '  판정');
  const rows = C.PACT_IDS.filter((id) => st.pact[id]).sort((a, b) => st.pact[b].std / st.pact[b].opm - st.pact[a].std / st.pact[a].opm);
  for (const id of rows) {
    const x = st.pact[id], j = x.j === '안' ? '안' : x.j === '잘 맞으면 셈' ? '잘 맞으면 셈' : (x.j + ' ' + pct(x.std / x.opm));
    L.push(pad(C.PACTS[id].name, 15) + (x.measured ? lpad(x.fight.toFixed(2), 7) + lpad(x.fLo.toFixed(2), 6) + lpad(x.fHi.toFixed(2), 6) : lpad('-', 7) + lpad('', 12)) + lpad(x.econ.toFixed(2), 7) + lpad(x.val.toFixed(2), 7)
      + lpad(x.std.toFixed(2), 8) + lpad(x.opm.toFixed(2), 6) + lpad(x.stdBest.toFixed(2), 10) + lpad(x.stdF.toFixed(2), 8) + '  ' + j + (NOTE[id] ? '  (' + NOTE[id] + ')' : ''));
  }
  L.push(`값 = 안 맺은 것 대비. 기준값 = 값 / ${PT.base} (사용자 2026-12-17: 거래는 안 맺을 때보다 20% 세야 기준 1). 목표 = 운용 난이도 수치(0단계 1, 1단계 1.15, 2단계 1.3, 3단계 1.5) ±${PT.tol * 100}%, 맞추기 어려우면 사용자에게 물음.`);
  L.push(`잘 맞으면 = 가장 좋은 팀의 전투 x 성장(이자는 재화를 쌓아 둠)의 기준값. 목표 x ${PT.best} 를 넘으면 '잘 맞으면 셈'. 화력값도 기준값.`);
  L.push('전투: 팀 기하 평균, 최저·최고는 팀 사이. 성장 몫이 1 인 거래는 전투만, 전투가 - 인 거래는 성장만(시험장에 안 닿음).');
  { const w = itemW(C); L.push(`성장 (T53b2): 받은 재화의 ${require('./econ.js').UPS * 100}% 는 다섯 자루 강화(econ.js), 나머지는 상점. 파츠·아이템은 상점 값(평균 파츠 ${w.part.toFixed(2)} W, 황금 티켓 ${w.gold.toFixed(1)} W)으로 쳐서 끝 웨이브의 공격력으로.`); }
  L.push('화력값 = 파츠를 화력 값(영웅 파츠 = 한 무기 공격력 +21%)으로 친 값. 상점 값과 화력이 달라 파츠를 많이 주고받는 거래(사냥철·용광로·보급 독점·행운의 동전·유물)는 이쪽이 작다. 파츠 칸은 15개뿐이라 많이 받은 파츠는 실제로는 녹인다(안 셈).');
  return { txt: L.join('\n'), st };
}

if (!isMainThread && require.main === module) {   // 다른 도구가 이 파일을 불러올 때는 일꾼을 열지 않는다 (T47d: ctab.js 가 불렀더니 일을 두 번 하고 일감을 버림)
  const Core = A.init();
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const seeds = Array.from({ length: j.seeds }, (_, i) => 1 + i);
    const r = A.findM(spec(j), seeds, { guess: G.GUESS(j.wn) / (j.k === 'chal' ? 2 : 1) });
    parentPort.postMessage({ k: j.k, id: j.id, wn: j.wn, t: j.t, x: j.x || undefined, lnM: r.fail ? null : r.lnM, fail: r.fail || null, sims: r.sims });
  });
} else if (require.main === module) {
  const outF = arg('out', path.join(__dirname, 'ctab.json')), repF = arg('report', path.join(__dirname, 'ctab_report.txt'));
  const C0 = require(path.resolve(__dirname, '..', 'src', 'core.js'));
  if (process.argv[2] === 'econ') {
    const n0 = +(process.argv[3] || N0), h = +(process.argv[4] || H), IW = itemW();
    for (const id of C0.PACT_IDS) { const e = econ(C0, IW, id, n0, h, false), s = econ(C0, IW, id, n0, h, true), fr = econ(C0, IW, id, n0, h, false, true); if (Math.abs(e.f - 1) > 1e-6) console.log(pad(C0.PACTS[id].name, 15) + ` 성장 ${e.f.toFixed(3)} (화력값 ${fr.f.toFixed(3)})  강화 ${e.dLv >= 0 ? '+' : ''}${e.dLv.toFixed(1)}  파츠·아이템 ${e.dSide >= 0 ? '+' : ''}${e.dSide.toFixed(2)} W` + (s.f !== e.f ? `  (재화를 쌓아 두면 ${s.f.toFixed(3)})` : '')); }
    console.log(`현자의 눈(판단) ${sageMul(C0).toFixed(3)}`);
    process.exit(0);
  }
  if (process.argv.includes('--show')) { const f = process.argv[process.argv.indexOf('--show') + 1]; const J = JSON.parse(fs.readFileSync(f && !f.startsWith('--') ? f : outF, 'utf8')); console.log(report(J, C0).txt); process.exit(0); }
  A.init();
  const Core = A.core();
  const J = { chWn: CH_WN, paWn: PA_WN, seeds: +arg('seeds', 4), teams: TSIG, cpu: os.cpus().length, res: [], ms: 0 };
  const only = arg('only', '');
  if ((process.argv.includes('--resume') || only) && fs.existsSync(outF)) { const o = JSON.parse(fs.readFileSync(outF, 'utf8')); if (!sameTeams(o)) { console.error('팀이 바뀌기 전의 결과라 이어 쓸 수 없음: --only·--resume 없이 다시 잴 것'); process.exit(1); } J.res = o.res; J.ms = o.ms || 0; J.defs = o.defs; if (only) J.res = J.res.filter((r) => r.k !== only); }
  { const BD = require('./budget.js'); J.defs = J.defs || {}; for (const k of BD.universe(Core)) if (/^(chal|pact)\./.test(k) && (!only || k.startsWith(only + '.'))) J.defs[k] = BD.defOf(Core, k); }
  const Wj = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8'));
  const arr = TEAMS.map((t) => Wj.arr && Wj.arr[G.tk(t)] || t);
  const t0 = Date.now(), ms0 = J.ms, save = () => { J.ms = ms0 + Date.now() - t0; fs.writeFileSync(outF, JSON.stringify(J)); };
  const have = new Set(J.res.map(key)), jobs = [];
  const add = (k, id, wn, x) => { for (let t = 0; t < TEAMS.length; t++) { const j = { k, id, wn, t }; if (x) j.x = x; if (have.has(key(j))) continue; have.add(key(j)); const p = perm(x); jobs.push(Object.assign(j, { team: p ? p.map((i) => arr[t][i]) : arr[t], seeds: J.seeds })); } };
  if (only !== 'chal') {   // 거래 측정 변형이 바뀐 옛 결과는 버림 (T47h: 판 거래·집중·외길·고집 불통)
    const ok = new Set(); for (const id of Core.PACT_IDS.filter((x) => PSET[x])) for (const v of vars(Core, id).v) { ok.add(id + '|' + v.x); ok.add('|' + v.b); }
    J.res = J.res.filter((r) => r.k !== 'pact' || ok.has(r.id + '|' + (r.x || ''))); have.clear(); for (const r of J.res) have.add(key(r));
  }
  if (only !== 'pact') for (const wn of CH_WN) for (const id of [''].concat(Core.CHAL_IDS)) add('chal', id, wn);
  if (only !== 'chal') for (const id of Core.PACT_IDS.filter((x) => PSET[x])) for (const v of vars(Core, id).v) { add('pact', '', PA_WN, v.b); add('pact', id, PA_WN, v.x); }
  const heavy = (j) => j.id === 'rubble' || j.id === 'mixed' || j.id === 'rapid' || /@/.test(j.x || '');
  jobs.sort((a, b) => heavy(b) - heavy(a) || b.wn - a.wn);
  const nW = Math.min(jobs.length, J.cpu); let next = 0, done = 0, live = nW;
  const fin = () => { save(); const txt = report(J, Core).txt; fs.writeFileSync(repF, txt + '\n'); console.log(txt); };
  if (!jobs.length) fin();
  for (let k = 0; k < nW; k++) {
    const wk = new Worker(__filename);
    const feed = () => wk.postMessage(next < jobs.length ? jobs[next++] : null);
    wk.on('message', (r) => { J.res.push(r); done++; if (done % 10 === 0 || done === jobs.length) { process.stderr.write(`[${done}/${jobs.length}] ${((Date.now() - t0) / 60000).toFixed(1)}분\n`); save(); } feed(); });
    wk.on('error', (e) => console.error(e));
    wk.on('exit', () => { if (!--live) fin(); });
    feed();
  }
}
module.exports = { itemW, HOLD, report, stats, econ, econH, longK, N0S, END, sageMul, spec, vars, perm, OPS, NOTE, PT, TOL, NOMEAS, JUDGE };
