/* 도형 디펜스: 게임 로직 (화면과 분리되어 있어 단독 실행 가능) */
(function (root) {
'use strict';

const LANES = 5, LW = 100, W = LANES * LW;
let H = 520;
const GRADES = ['일반', '희귀', '영웅', '전설'];
const CFG = {
  invSize: 15,        // 인벤토리 칸 수 (답답하면 여기만 바꾸면 됨)
  maxLv: 100,         // 기지의 끝이자 무기 공격력이 한 단계에 5%씩 오르는 끝 (진화한 무기는 그 뒤로도 공격력만 조금씩 오른다)
  evoLv: 50,          // 이 단계에서 진화한다 (T53c, 사용자 2026-12-22). 진화 전 무기는 여기서 멈추고, 진화하면 단계를 초기화하지 않고 이어 간다
  baseHp: 100,
  startGold: 80,
  bossEvery: 60,      // 연속 등장(waves: false)일 때의 보스 간격(초)
  // 웨이브 (T11). 간격은 나중에 다시 정할 수 있다(사용자: 보스가 잦게 느껴짐). 바꿀 때는 이 다섯 값만 고치면 된다
  waves: true,        // false: 예전처럼 끊임없이 나온다 (밸런스 도구 bench.js 계열이 끈다)
  waveT: 20,          // 한 웨이브 길이(초). 시간이 되면 남은 적이 있어도 다음 웨이브
  waveSpawnT: 12,     // 그중 적이 나오는 시간. 나머지는 쉬는 시간
  bossWaves: 3,       // 몇 웨이브마다 보스 웨이브인가 (3 x 20초 = 예전과 같은 60초)
  bossFill: 0.5,      // 보스 웨이브의 일반 적 양 (보통 웨이브 대비)
  waveFill: 1.2,      // 웨이브 세기 배수 (1 = 예전 연속 등장으로 같은 시간 동안 나왔을 적 체력의 합). 몰려 나오는 대신 재화를 예전과 같게 고정한 상태에서
                      // 봇 96판 생존 중앙값이 바꾸기 전(17.0분)과 비슷하도록 맞춘 값 (1.15: 18.0분, 1.2: 16.2분, 1.3: 14.1분. T11)
  augEvery: 10,       // 증강을 고르는 간격 (무기·기지, T53b1: 5 -> 10)
  augTop: 50,         // 증강 등급 확률이 다 오르는 단계. 이 단계부터는 전설 하나 확정 + 나머지 영웅 이상 (rollAugs)
  skEvery: 5,         // 진화한 무기가 스킬 포인트를 받는 간격 (진화할 때 1점 + 간격마다 1점, skEnd 까지)
  skEnd: 95,          // 스킬 포인트를 받는 마지막 단계 = 모두 10점 (사용자 2026-12-22. 100강에 줄 것은 T53 이 다 끝난 뒤 사용자가 정함)
  extraShotMul: 0.32,
  meltPts: [20, 50, 120, 300],   // 용해로: 등급별로 파츠를 녹여 얻는 게이지
  craftCost: 100,            // 제조 기본 게이지 (BAL.craftCost(k)의 기준)
  craftW: [0, 62, 30, 8],    // 제조한 파츠의 등급 비율 (희귀 이상만)
  baseSlots: 4,              // 기지 파츠 칸 수
  baseHpPerLv: 4,            // 기지 강화 1단계마다 최대 체력
  basePartShare: 0.25,       // 파츠가 나올 때 기지 파츠일 확률
  // 강화는 재화로 바로 (T53b2, 사용자 2026-12-22: 강화 조각 삭제). 값은 처음 안이고 세기는 T53d 에서 맞춘다
  upCost: 25,                // 강화 한 번 (무기·기지, 단계와 상관없이)
  evoCost: 200,              // 진화 비용 (처음 안: 비싸면 웨이브 11~13 에 성장이 멈춘다. 200 이면 기준 플레이어가 웨이브 12 에 진화, 20 에 73강)
};

// 난수는 세 갈래다. rndS는 '어떤 적이 어디에 나오는가'만, rndG는 '전리품과 성장'(상점, 파츠 굴림, 제조, 보스 보상, 증강 선택지, 강화 성공/절약)만 정하고,
// rnd는 그 밖의 모든 것(치명타, 효과 등 전투)에 쓴다. rndG는 한 번 굴릴 때마다 정확히 한 번만 뽑고(subG), 그 값으로 하위 난수열을 만들어 쓴다.
// 그래서 시드가 같으면 전투와 상관없이 k번째 굴림 결과가 같다. 시드가 없으면 Math.random 그대로다.
let rnd = Math.random;
let rndS = Math.random;
let rndG = Math.random;
let rndH = Math.random;   // 수리 장치의 회복 확률 전용: 체력에 따라 뽑는 횟수가 달라져도 전투 난수열(rnd)이 밀리지 않게 따로 둔다
function mulberry32(a) {
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// n이 null이면 Math.random으로 되돌린다. 세 갈래는 서로 다른 파생 시드를 쓴다.
function seed(n) {
  if (n == null) { rnd = Math.random; rndS = Math.random; rndG = Math.random; rndH = Math.random; return; }
  rnd = mulberry32((n * 2654435761 + 0x1234567) | 0);
  rndS = mulberry32((n * 2246822519 + 0x7654321) ^ 0x5bd1e995);
  rndG = mulberry32((n * 3266489917 + 0x2545F491) ^ 0x3c6ef372);
  rndH = mulberry32((n * 2891336453 + 0x1b873593) ^ 0x85ebca6b);
}
// 전리품/성장 굴림 한 번당 rndG에서 값 하나만 뽑아, 그 굴림 안에서 쓸 하위 난수열을 만든다
function subG() { return mulberry32((rndG() * 4294967296) | 0); }
function pick(a, r) { return a[Math.floor((r || rnd)() * a.length)]; }
function wpick(ws, rr) {
  let t = 0; for (const w of ws) t += w;
  let r = (rr || rnd)() * t;
  for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r < 0) return i; }
  return ws.length - 1;
}

/* ---------- 밸런스 수치 ---------- */
const BAL = {
  // L강에 도전할 때의 성공률 (1강 100% → 100강 10%, 초반에 더 빨리 감소)
  success(L) {
    if (L <= 1) return 1;
    const x = Math.min(1, (L - 1) / 99);   // 100강 뒤는 10% 그대로
    return 0.10 + 0.90 * Math.pow(1 - x, 1.1);
  },
  lvMul(L) { return Math.pow(1.05, Math.min(L, CFG.maxLv)) * Math.pow(1.03, Math.max(0, L - CFG.maxLv)); },   // 100강까지 5%씩, 그 뒤(진화한 무기만)는 3%씩
  // 적 체력 배수: 끊김 없는 식 하나. 초반에는 거의 오르지 않고, 이후 꾸준히 오르며 끝없이 계속된다
  // 지수 안의 (t/2400)^2 항은 후반 긴장감용: 10분 +6%, 20분 +28%, 30분 +75%, 40분 x2.7
  hpK: 321,         // hpMul 의 시간 상수(초). 전체 난이도는 이 값 하나로 맞춘다 (tools/surv.js 의 K 인자가 이 값을 바꾼다)
  hpMul(t) { return 1.2 * Math.pow(1 + Math.pow(t / BAL.hpK, 3.1), 0.9) * Math.exp(0.0013 * t + Math.pow(t / 3000, 2)); },   // 2026-11-24 사용자 요청: 기본 x1.2, 뒤로 갈수록 늘어나는 속도 살짝 더 (0.0012->0.0013, 3400->3000)
  bossHp: 2.431,    // 모든 보스의 체력 배수 (일반 적과 같은 hpMul 곡선에 곱한다). 2.86 -> 2.431 (x0.85, 사용자 2026-12-05)
  enemySpd: 0.95,   // 모든 적의 이동 속도 배수 (사용자 2026-12-05, -5%)
  bossSpd: 0.85,    // 모든 보스의 이동 속도 배수
  // 기지가 받는 피해 배수: 적이 기지에 닿는 순간의 시간으로 곱한다 (5분 x1.27, 10분 x1.76, 20분 x3.15, 30분 x4.95)
  leakK: 720,       // leakMul 의 시간 상수(초)
  leakMul(t) { return 1 + Math.pow(t / BAL.leakK, 1.5); },
  bossY: 0.14,      // 보스가 나타나는 높이 (전장 높이의 비율). 예고 동안 이 자리에 고정된다
  spawnRate(t) { return 0.5 + 5.5 * (1 - Math.exp(-t / 340)); },
  // 적 종류별 등장 가중치 [basic, runner, swarm, heavy]. 해금 뒤 서서히 늘어난다
  spawnWeights(t) {
    const ramp = (t0, W, tau) => t > t0 ? W * (1 - Math.exp(-(t - t0) / (tau || 120))) : 0;
    return [5, ramp(60, 4, BAL.runnerTau), ramp(150, 1.4), ramp(300, 4)];
  },
  runnerTau: 300,   // 달리는 적(runner) 비중이 늘어나는 시간 상수(초)
  // 재화 고정 (T53b2, 사용자 2026-12-22): 웨이브마다 처치 재화의 합이 waveG 로 같다 (예전에는 시간이 갈수록 늘고 가격도 올랐다)
  waveG: 1000,
  bossG: 0.5,       // 보스 처치 재화 배수 (ENEMIES 의 gold 60 -> 30)
  // 2026-11-28 사용자 결정: 모든 무기의 기본 공격 속도 -10%
  baseRate: 0.9,
  goldMul(t) { return BAL.waveG / (BAL.spawnRate(t) * PREP.span * evHp(BAL.spawnWeights(t), SWARM_GRP, 'gold')); },   // 처치 재화 배수: 난이도 시간 t 의 웨이브 하나 합이 waveG
  // 제조 비용: 이번 판에서 제조한 횟수 k(0부터)가 늘수록 오른다. 비용/100 = m 은 등급 굴림의 '뽑는 횟수'(craftOdds)
  craftCost(k) { return Math.round(CFG.craftCost * Math.pow(1 + 0.1 * k, 1.25)); },
};

/* ---------- 무기 ---------- */
const WEAPONS = {
  blaster: { name: '블래스터', dmg: 13, cd: 0.45, range: 0.75, lanes: 0, color: '#6ee7ff',
    desc: '정면 1레인의 가장 가까운 적에게 탄환 발사' },
  shotgun: { name: '산탄포', dmg: 11, cd: 0.8, range: 0.5, lanes: 1, cap: 6, capSk: 1, color: '#ffc857',
    desc: '정면과 양옆 3레인에 산탄 발사. 사거리가 짧음' },
  laser: { name: '레이저', dmg: 13, cd: 1.25, range: 0.9, lanes: 0, cap: 6, color: '#ff7ad9',
    desc: '정면 1레인의 적을 기지에 가까운 순서로 한 번에 관통' },
  pulse: { name: '펄스', dmg: 7, cd: 0.9, range: 0, lanes: 0, radius: 140, cap: 8, color: '#7af0c1',
    desc: '무기 주변 원형 범위의 적을 한 번에 타격. 맞은 적이 8명보다 적으면 한 명에게 피해가 더 몰림' },
  mortar: { name: '박격포', dmg: 41, cd: 2.0, range: 1, lanes: 5, zone: { r: 2.5 }, blast: 62, cap: 8, color: '#ff9f5a',
    desc: '무기를 둘러싼 넓은 원 안에서 기지에 가장 가까운 적에게 폭발탄' },
  tesla: { name: '전격기', dmg: 10.5, cd: 0.7, range: 0.55, lanes: 1, chain: 2, cap: 6, capSk: 1, color: '#b9a2ff',
    desc: '3레인 안의 가까운 적을 공격하고 주변 2마리에게 연쇄' },
  rail: { name: '저격포', dmg: 108, cd: 1.9, range: 1, lanes: 5, zone: { hw: 2 }, color: '#f2f2ff',
    desc: '정면과 양옆 1.5레인에서 체력이 가장 많은 적을 저격' },
  acid: { name: '산성 분사기', dmg: 2.1, cd: 1.6, range: 1, lanes: 5, zone: { hw: 2.5, h: 5 }, cap: 6, color: '#a6e84a',
    desc: '무기 앞 넓은 정사각형 안에 산성 웅덩이를 뿌립니다. 웅덩이 안의 적은 지속 피해를 받고, 오래 있을수록 부식이 쌓여 받는 피해가 늘어납니다' },
};
const WEAPON_IDS = Object.keys(WEAPONS);
const CAP_NONE = 1e9;   // 최대 타격 수 제한 없음 (능력치를 유한한 수로 두려고 Infinity 대신)
// cap: 범위 공격(빔, 파동, 폭발, 웅덩이, 바닥 효과)이 한 번에 피해를 주는 최대 적 수. 기지에 가까운 적부터 고른다.
//   연쇄, 관통처럼 개수가 정해진 공격과 폭발탄, 처치 폭발, 지뢰는 제한하지 않는다. capSk: 스킬의 바닥 효과(산탄포 불바다, 전격기 전기장·전기 줄·구전)에만 쓴다
// 펄스 집중 (2026-12-08 사용자 결정): 파동 한 번에 맞은 적이 n 명이면 한 명당 피해 x (n0/n)^k, n0 명 이상이면 그대로.
//   적이 드문 초반에 약하던 것을 메운다. n0 은 기본 최대 타격 수 8 로 고정(다중 타격기로 늘어난 cap 을 쓰면 배율이 끝없이 커진다).
//   기본 파동·이중 파동·초신성(쌍성의 둘째 포함)에 쓴다. 잔광·위성 구체·역장 같은 지속 피해와 공명·유성·붕괴·반중력·물결(T33h)에는 쓰지 않는다
const PULSE_FOC = { n0: 8, k: 0.5 };
const pulseFoc = (n) => n > 0 && n < PULSE_FOC.n0 ? Math.pow(PULSE_FOC.n0 / n, PULSE_FOC.k) : 1;

/* ---------- 파츠 (어느 무기에나 장착, 수치 보정) ---------- */
const pct = (k) => (s, v) => { s[k] += v / 100; };
const add = (k) => (s, v) => { s[k] += v; };
const mx = (k) => (s, v) => { s[k] = Math.max(s[k], v / 100); };
const PARTS = {
  // T33c (설계서 docs/evolution2.md 1절): 파츠 = 특징이 있는 기능. 어느 무기에나 뜻이 같은 단순 수치는 증강으로 옮겼다.
  // ws: 이 파츠가 듣는 무기 (없으면 모든 무기). 다른 무기에는 달 수 없다 (partOn). 한 무기 전용 파츠는 만들지 않는다 (묶음 단위까지)
  core:  { name: '코어 증폭기', abbr: '코어', one: 1, min: 3, v: [0,0,0,38], w: [0, 0, 0, 14], ap: (s, v, w) => { s.dmgPct += w / 100; },   // 공명형 (T33b): 양옆 무기 칸은 coreNb 가 더한다
    d: (v, w) => `양옆 무기 칸의 공격력 +${v}% · 이 무기 공격력 +${w}% (무기마다 하나)` },
  // 여러 수치를 함께 바꾸거나 독특한 효과가 있는 파츠
  heavy:  { name: '중화기 개조',     min: 2, v: [48, 48, 48, 106], ap: (s, v) => { s.dmgPct += v / 100; s.rateM *= 0.85; }, d: v => `공격력 +${v}%, 공격 속도 -15%` },
  light:  { name: '경량 프레임',     min: 1, v: [22, 22, 38, 66],  ap: (s, v) => { s.ratePct += v / 100; s.bossM *= 0.7; }, d: v => `공격 속도 +${v}%, 보스와 대형 적(육각형)에게 주는 피해 -30%` },
  glass:  { name: '유리 대포',       min: 1, v: [0, 14.7, 28, 65],  ap: (s, v) => { s.dmgPct += v / 100; s.rangeM *= 0.85; }, d: v => `공격력 +${v}%, 사거리와 피해 범위 -15%` },
  big:    { name: '대구경 포신',     min: 1, v: [0, 12, 20, 34],   ap: (s, v) => { s.rangePct += v / 100; s.dmgPct += v / 200; }, d: v => `사거리와 피해 범위 +${v}%, 공격력 +${v / 2}%` },
  ember:  { name: '발화 장치',       min: 0, v: [2.1,4.1,6.6,16], w: [15, 25, 40, 60], ap: (s, v, w) => { s.ign += v / 100; s.burnAmp += w / 100; }, d: (v, w) => `맞은 적에게 3초 화상 (초당 공격력의 ${v}%), 이 무기의 화상 피해·시간 +${w}%` },   // T39: 약하게 걸고 키우기 (냉각수 탱크는 지움)
  gamble: { name: '도박사의 주사위', one: 1, min: 1, v: [0,150,215,300], ap: mx('gamble'), d: v => `공격할 때마다 피해가 50%~${v}% 사이에서 무작위로 결정 (무기마다 하나)` },
  ramp:   { name: '과열 엔진',       min: 2, v: [0,0,22,66],    ap: pct('ramp'),    d: v => `쉬지 않고 공격하면 공격 속도가 점점 올라 최대 +${v}%` },
  spread:  { name: '다중 타격기', abbr: '타격', min: 1, area: 1, v: [2, 2, 3, 6], x: [0, 0, 1, 6], ap: (s, v, w, x) => { s.spread += v; s.grp += (x || 0) / 100; }, d: (v, w, x) => `범위 공격이 한 번에 때리는 적 +${v}마리` + (x ? `, 한 번에 맞힌 적 하나마다 피해 +${x}% (최대 ${GRP.n}명)` : '') + ' (범위 무기 전용)' },   // T47k (사용자 2026-12-18): 희귀 개수만, 영웅·전설은 개수 + 한 번에 맞힌 적 수 옵션 (grpM)
  // 무기 묶음의 기능 (T33c, 예전 무기 전용 증강에서)
  multi:  { name: '다연장 총열', abbr: '다연', ws: ['blaster', 'shotgun'], min: 2, v: [0, 0, 1, 2], w: [0, 0, 27, 34], ap: (s, v, w) => { s.shots += v; s.shotMul = Math.max(s.shotMul, w / 100); }, d: (v, w) => `탄 ${v}발 추가 발사 (추가 탄 피해 ${w}%)` },
  pierce: { name: '관통 탄심', abbr: '관통', ws: ['blaster', 'shotgun', 'rail'], min: 1, v: [0, 1, 1, 2], w: [0,83,66,45], ap: (s, v, w) => { s.pierce += v; s.pkP = Math.max(s.pkP || 0, 1 - w / 100); s.pk = s.pkP; }, d: (v, w) => `탄이 적 ${v}마리를 더 관통 (관통할 때마다 피해 -${w}%. 저격포는 표적 뒤 일직선)` },
  boom:   { name: '폭발탄', abbr: '폭발', ws: ['blaster', 'shotgun', 'tesla', 'rail'], min: 2, v: [0, 0, 21.5, 56], ap: pct('splash'), d: v => `적중 시 주변 적에게 피해의 ${v}% 폭발` },
  lanes:  { name: '측면 포신', abbr: '측면', ws: ['blaster', 'shotgun', 'laser', 'tesla'], min: 3, v: [0, 0, 0, 1], w: [0, 0, 0, 32], ap: (s, v, w) => { s.lanes += v; s.dmgPct += w / 100; }, d: (v, w) => `공격 사거리가 양옆 ${v}레인씩 넓어짐` + (w ? `, 공격력 +${w}%` : '') },
  area:   { name: '범위 증폭기', abbr: '증폭', ws: ['pulse', 'mortar', 'acid'], min: 0, v: [5.2, 10.3, 19, 43], ap: pct('areaPct'), d: v => `파동·폭발·웅덩이의 피해 범위 +${v}%` },
  knock:  { name: '충격탄', abbr: '밀침', ws: ['shotgun', 'pulse'], min: 0, v: [2.35, 5.1, 12.4, 18.5], w: [0,0,0,33], ap: (s, v, w) => { s.knock += v; s.dmgPct += (w || 0) / 100; }, d: (v, w) => `맞은 적을 뒤로 밀어냄 (세기 ${v}, 보스는 절반)` + (w ? `, 공격력 +${w}%` : '') },   // T33c2: 누적 제어 내성으로 꺾여 전설은 둘째 옵션
  frost:  { name: '냉각탄', abbr: '냉각', min: 0, v: [5.2,9.7,19.5,33], w: [70, 95, 130, 180], x: [0, 0, 0, 40], ap: (s, v, w, x) => { s.freeze = 1 - (1 - s.freeze) * (1 - v / 100); s.frzAmp += w / 100; s.onIce += (x || 0) / 100; }, d: (v, w, x) => `맞힐 때 ${v}% 확률로 ${FRZ_T}초 얼림 (보스는 절반. 산성 분사기는 웅덩이 안의 적), 이 무기의 얼림 시간 +${w}%` + (x ? `, 얼린 적에게 주는 피해 +${x}%` : '') },   // T39: 둔화 대신 얼림을 약하게 걸고 키우기. 내성으로 꺾여 전설은 셋째 옵션 얼린 적 추가 피해(onIce, 사용자: 공격력 대신)
  stun:   { name: '충격 장치', abbr: '기절', ws: ['blaster', 'shotgun', 'laser', 'pulse', 'mortar', 'tesla', 'rail'], min: 0, v: [9.5, 21, 49, 82], w: [0,0,0,25], ap: (s, v, w) => { s.stun = 1 - (1 - s.stun) * (1 - v / 100); s.dmgPct += (w || 0) / 100; }, d: (v, w) => `맞힐 때 ${v}% 확률로 0.8초 기절 (보스는 절반)` + (w ? `, 공격력 +${w}%` : '') },   // T33c2: 확률 상한이라 전설은 둘째 옵션   // 상한 무기는 펄스(한 번에 여럿)
  kboom:  { name: '연쇄 폭발', abbr: '연폭', min: 2, v: [0, 0, 25.6, 68], ap: pct('deathBoom'), d: v => `이 무기로 처치한 적이 폭발해 주변에 공격력의 ${v}% 피해` },
  // 새 파츠 (T33b): 무엇에 반응하는 기능
  hunt:   { name: '사냥 본능', abbr: '사냥', min: 0, v: [2.4, 4.8, 8.9, 21], ap: pct('hunt'), d: v => `처치하면 ${HUNT.t}초 동안 공격 속도 +${v}% (최대 ${HUNT.n}번 겹침)` },
  link:   { name: '연결 증폭', abbr: '연결', board: 1, min: 0, v: [1.5, 3, 6, 15], ap: pct('linkD'), d: v => `이 무기에 이은 블록 하나마다 공격력 +${v}%` },
  heat:   { name: '전투 열기', abbr: '열기', min: 0, v: [10.2, 21, 45, 111], ap: pct('heat'), d: v => `웨이브가 시작되고 시간이 갈수록 공격력이 올라 ${HEAT.t}초에 +${v}%` },
  crowd:  { name: '난전', abbr: '난전', min: 0, v: [0.72, 1.55, 2.9, 6.7], ap: pct('crowd'), d: v => `사거리 안의 적 하나마다 공격력 +${v}% (최대 ${CROWD.n}명)` },
  lone:   { name: '각개 격파', abbr: '각개', min: 0, v: [1.7, 3.5, 6.8, 18.4], ap: pct('lone'), d: v => `사거리 안의 적이 ${CROWD.n}명보다 하나 적을 때마다 공격력 +${v}%` },
  // 기지 파츠 (기지 파츠 칸에만 장착, 효과는 전체에 적용). T33m (사용자 2026-12-13): 기지 파츠 = 특징 있는 기능, 범용 수치는 기지 증강
  // 두 가지 능력을 가진 항목: v = 첫째 수치, w = 둘째 수치 (등급별 배열). ap(s, v, w), d(v, w)
  heal:    { base: true, name: '수리 장치',   min: 0, v: [1.6, 3.2, 6.3, 16], w: [2.4, 4.7, 9.3, 24], ap: (s, v, w) => { s.heal += v / 100; s.bossHeal += w / 100; }, d: (v, w) => `적을 처치할 때 ${v}% 확률로 최대 체력의 1% 회복 · 보스를 처치하면 체력 ${w}% 회복` },
  wire:    { base: true, name: '감속 철조망', min: 0, v: [8, 15.5, 28, 48],    ap: (s, v) => { s.nearSlow = 1 - (1 - s.nearSlow) * (1 - v / 100); },  d: v => `기지 가까이 온 적(전장 아래 4분의 1)을 ${v}% 둔화` },
  barrier: { base: true, name: '비상 방벽',   min: 2, v: [0, 0, 40, 100],      ap: mx('revive'),    d: v => `기지가 파괴될 피해를 한 번 막고 체력을 ${v}% 회복. 발동하면 이 파츠는 사라짐` },
  // T33m: 기지 증강에서 옮긴 기능 (수치는 파츠 예산으로)
  bturret: { base: true, name: '방어 포탑',   min: 2, v: [0, 0, 9.3, 23.5],  ap: pct('turret'),   d: v => `기지 중앙의 포탑이 가장 가까운 적을 자동 공격 (가장 강한 무기 화력의 ${v}%)` },
  bshock:  { base: true, name: '충격 방벽',   min: 2, v: [0, 0, 9.7, 24],  ap: add('shock'),   d: v => `적이 기지에 닿으면 충격파가 퍼져 근처 적을 밀어내고 가장 강한 무기 화력의 ${v}% 피해` },
  bfence:  { base: true, name: '전기 울타리', min: 2, v: [0, 0, 3.9, 13],   ap: pct('fence'),    d: v => `기지 바로 앞의 적에게 지속 피해 (가장 강한 무기 화력의 ${v}%)` },
  bfreeze: { base: true, name: '빙결 파동',   min: 2, v: [0, 0, 8.5, 5.2], ap: (s, v) => { s.wave = s.wave ? 1 / (1 / s.wave + 1 / v) : v; }, d: v => `${v}초마다 전장의 모든 적을 1.5초간 얼림 (보스는 절반)` },
  bbomb:   { base: true, name: '비상 폭격',   min: 3, v: [0, 0, 0, 30], w: [0, 0, 0, 42], ap: (s, v, w) => { s.bomb = Math.max(s.bomb, v); s.bombCd = s.bombCd ? 1 / (1 / s.bombCd + 1 / w) : w; }, d: (v, w) => `기지 체력이 ${v}% 아래로 떨어지면 전장 전체를 폭격 (${w}초마다 1회)` },
  // T33m 새 기능
  alarm:   { base: true, name: '반격 경보',   min: 0, v: [12.5, 24, 48, 120],     ap: pct('alarm'),    d: v => `기지가 피해를 받으면 ${ALARM.t}초 동안 모든 무기의 공격 속도 +${v}%` },
  loot:    { base: true, name: '보물 탐지기', min: 2, v: [0, 0, 3.8, 16], w: [0, 0, 3.9, 7.5], ap: (s, v, w) => { s.lure += v / 100; s.loot += w; },   // 상자 유도등 + 전리품 감정기 (사용자 2026-12-13). 영웅·전설만. w: 보스 보상의 전설(보스 파츠) +%p, 희귀 몫에서 (2026-12-16 더 뽑기 1·2번과 같은 가치)
    d: (v, w) => `보급 상자가 나올 확률 +${v}%p · 보스 처치 보상이 보스 파츠일 확률 +${w}%p` },   // 보스 보상의 전설 = 그 보스의 보스 파츠
  jam:     { base: true, name: '교란 전파',   min: 0, v: [5.7, 11.8, 25, 100],    ap: pct('jam'), d: v => `보스가 능력을 쓰는 간격 +${v}%` },
  // 판 기지 파츠 (T17l, 연결 모드에서만 나온다 board: 1. 예전 방식(도구)에는 효과가 없다)
  ext:     { base: true, board: 1, name: '연장관',    min: 0, v: [1, 1.9, 3.8, 9.3], ap: pct('pipeStep'), d: v => `블록을 하나 더 이을 때마다 공격 속도 +${v}%p 더` },
  mold:    { base: true, board: 1, name: '만능 주형', min: 2, v: [0, 0, 1, 2], w: [0, 0, 22, 24], ap: (s, v, w) => { s.mold += v; s.moldD += w / 100; }, d: (v, w) => `웨이브마다 블록판에 어느 무기와도 이어지는 황금 블록 ${v}개` + (w ? ` · 이어진 황금 블록 하나마다 그 무기 공격력 +${w}%` : '') },
  filter:  { base: true, board: 1, one: 1, name: '정화 필터', min: 0, max: 1, v: [1, 2, 2, 2], w: [50, 100, 100, 100], x: [2, 8, 8, 8], ap: (s, v, w, x) => { s.pipeFree += v; s.blkCut = 1 - (1 - s.blkCut) * (1 - w / 100); s.pipeHold += x || 0; },   // 사용자 2026-12-20: 초보자용, 일반·희귀만(시험장 filter_arena.js 로 영웅 예산에 못 미쳐 영웅·전설 없음), 기지에 하나만. v = 블록 3−v 개부터 2개까지 이음의 공격 속도 감소 없음(안 A), w = 부식·봉쇄·망령 블록 지속 감소(100% 면 안 생김), x = 물길 잔류(이음이 줄거나 끊겨도 x 초 동안 이전 공격 속도, linkRate)
    d: (v, w, x) => [x ? `블록 이음이 줄거나 끊겨도 ${x}초 동안 공격 속도 유지` : '', v ? `블록 ${3 - v}개 이음부터 공격 속도 감소 없음` : '', w >= 100 ? '부식·봉쇄·망령 블록이 생기지 않음' : w ? `부식·봉쇄·망령 블록 지속 -${w}%` : ''].filter(Boolean).join(' · ') },
  bvein:   { base: true, board: 1, name: '수맥',     min: 0, v: [0.13, 0.24, 0.48, 1.2], ap: pct('vein'), d: v => `무기에 이은 블록 하나마다 모든 무기 공격력 +${v}%` },   // T17l: 연결 수 합 S.veinN (T33m 증강 → 파츠)
  // 특별 파츠 (T18, 사용자 기획 2026-12-03): 전설만. sp 'boss' = 보스 전리품(그 보스를 처치한 보상에서만, boss = 보스 종류), 'chal' = 도전 훈장(도전 웨이브 보상에서만).
  // 생성·용해로·상자·보상의 보통 뽑기에는 나오지 않는다(아래 PART_IDS 목록에서 빠짐). 하나만 달 수 있다(one). 예산은 전설 예산 x1.2 x 운용 난이도 (T47j, 예전 '1~2배 판단'을 대신함)
  soul:   { sp: 'boss', boss: 'ghost', one: 1, name: '흡혼 장치', min: 3, v: [0.4, 0.4, 0.4, 0.4], ap: (s, v) => { s.soul = Math.max(s.soul || 0, v / 100); s.noGhost = 1; },
    d: v => `이 무기로 처치할 때마다 기지 체력을 최대 체력의 ${v}% 회복 · 망령 블록과 이어져도 적을 회복시키지 않음` },
  slab:   { sp: 'boss', boss: 'stone', one: 1, board: 1, name: '석판 각인기', min: 3, v: [3, 3, 3, 3], ap: (s, v) => { s.slab = Math.max(s.slab || 0, v); },
    d: v => `웨이브마다 블록 ${v}개가 이 무기 종류의 석판이 됨(망치로 깨면 옮길 수 있음). 석판은 이 무기 종류에만 이어지고 하나를 ${SLAB_N}개로 셈` },
  reso:   { sp: 'chal', one: 1, name: '강화 공명기', min: 3, v: [1, 1, 1, 1], ap: (s) => { s.reso = 1; },   // T32a: 부식체 보스 파츠 → 도전 파츠 (부식 무시는 뺌). 같은 단계면 처치 재화 (T53b2: 조각 대신)
    d: () => `이 무기의 강화 단계를 무기 칸 중 가장 높은 단계로 침(진화 전에는 50강까지). 이 무기가 가장 높은 단계와 같으면(혼자 가장 높을 때는 빼고) 이 무기로 처치 시 재화 +${Math.round(RESO.gold * 100)}%` },
  // T32a (사용자 2026-12-07): 부식체·분열체·소환체 보스 파츠
  cryst:  { sp: 'boss', boss: 'corrode', one: 1, board: 1, name: '결정 배양기', min: 3, v: [20, 20, 20, 20], ap: (s) => { s.cryst = 1; },
    d: v => `웨이브 중 이 무기 바로 아래 블록에서 결정이 돋아 ${RUST.spread}초마다 닿은 같은 종류 블록으로 번짐. 결정 블록 하나마다 이어진 같은 종류 무기 공격력 +${v}%` },
  smag:   { sp: 'boss', boss: 'split', one: 1, name: '분열 탄창', min: 3, v: [22, 22, 22, 22], w: [11, 11, 11, 11], ap: (s, v, w) => { s.smag = Math.max(s.smag || 0, v / 100); s.smag2 = Math.max(s.smag2 || 0, w / 100); },
    d: (v, w) => `공격마다 처음 맞은 적에게서 탄 2발이 가장 가까운 적 둘에게 날아감(피해 ${v}%). 그 탄이 맞으면 또 2발씩(피해 ${w}%)` },
  bugle:  { sp: 'boss', boss: 'summon', one: 1, name: '사령 나팔', min: 3, v: [44, 44, 44, 44], ap: (s, v) => { s.bugle = Math.max(s.bugle || 0, v / 100); },
    d: v => `이 무기로 쓰러뜨린 적이 ${v}% 확률로 (보스는 ${r1(v * BOSS_PCT)}%) 아군이 되어 위로 날아가며 부딪친 적에게 피해 (그 적의 최대 체력만큼). ${BUGLE.bigN}번째 아군마다 체력 ${BUGLE.bigHp}배인 강한 아군. 강한 아군이 쓰러뜨린 적도 아군이 될 수 있음` },
  coil:   { sp: 'boss', boss: 'jammer', one: 1, board: 1, name: '충전 코일', min: 3, v: [120, 120, 120, 120], w: [35, 35, 35, 35], ap: (s, v, w) => { s.coil = Math.max(s.coil || 0, v / 100); s.dmgPct += w / 100; },
    d: (v, w) => `공격하지 않은 시간 동안 충전합니다. 충전한 뒤 공격하면 공격 속도 +${v}%. 공격력 +${w}%` },   // T46: 값에 부호 (설명 강조가 칩으로 잡게). 공격력은 늘 (ap 의 dmgPct), 예전 글은 충전 뒤에만인 것처럼 읽혔음
  quick:  { sp: 'boss', boss: 'jumble', one: 1, board: 1, name: '순발 회로', min: 3, v: [80, 80, 80, 80], ap: (s, v) => { s.quick = Math.max(s.quick || 0, v / 100); },
    d: v => `이 무기에 이어진 블록이 바뀔 때마다 ${QUICK.t}초 동안 공격 속도 +${v}%` },
  clutch: { sp: 'chal', one: 1, name: '사신의 서약', min: 3, v: [-44, -44, -44, -44], ap: (s, v) => { s.clutchOn = 1; s.clutch = v / 100; },
    d: v => `웨이브마다 한 번, 웨이브 중 이 무기 칸을 두 번 누르면 ${CLUTCH.t}초 동안 공격력·공격 속도 +${Math.round((CLUTCH.m - 1) * 100)}%. 나머지 시간은 공격력 ${v}%` },
  roam:   { sp: 'boss', boss: 'charge', one: 1, board: 1, name: '유격 동력기', min: 3, v: [140, 140, 140, 140], ap: (s, v) => { s.roam = v / 100; },
    d: v => `블록판과 상관없이 늘 공격(공격 속도 보통). 무기 칸을 옮기면 ${ROAM.t}초 동안 공격 속도 +${v}%` },
  mimic:  { sp: 'chal', one: 1, name: '모방 칩', min: 3, v: [30, 30, 30, 30], ap: (s, v) => { s.mim = 1; s.dmgPct += v / 100; },
    d: v => `왼쪽 무기 칸의 첫째 파츠 효과를 똑같이 얻음 · 공격력 +${v}%` },
  wall:   { sp: 'boss', boss: 'shield', one: 1, base: true, name: '철벽 문장', min: 3, v: [20, 20, 20, 20], w: [10, 10, 10, 10], ap: (s, v, w) => { s.wall += v; s.shield = 1 - (1 - s.shield) * (1 - w / 100); },
    d: (v, w) => `웨이브마다 기지에 처음 닿는 적 ${v}마리의 피해를 막음 (보스는 ${pc(BOSS_PCT)}% 확률) · 기지가 받는 피해 -${w}% (곱으로 겹침)` },
  heart:  { sp: 'boss', boss: 'giant', one: 1, base: true, name: '거인의 심장', min: 3, v: [40, 40, 40, 40], w: [30, 30, 30, 30], ap: (s, v, w) => { s.hpPct += v / 100; s.fullDmg += w / 100; },
    d: (v, w) => `기지 최대 체력 +${v}% · 기지 체력이 ${Math.round(HEART_FULL * 100)}% 이상이면 모든 무기의 공격력 +${w}%` },
  medal:  { sp: 'chal', one: 1, base: true, name: '무결점 훈장', min: 3, v: [8, 8, 8, 8], w: [80, 80, 80, 80], ap: (s, v, w) => { s.clean += v / 100; s.cleanCap = Math.max(s.cleanCap, w / 100); },
    d: (v, w) => `피해 없이 막은 웨이브가 이어질 때마다 모든 무기의 공격력 +${v}% (최대 +${w}%). 기지가 피해를 받으면 처음부터` },
  sigil:  { sp: 'chal', one: 1, base: true, board: 1, name: '도전자의 인장', min: 3, v: [100, 100, 100, 100], ap: (s, v) => { s.chalP = Math.max(s.chalP, v / 100); s.chalPick = 1; },
    d: v => `도전 웨이브 제안 확률 ${Math.round(CHAL.p * 100)}% → ${v}% · 도전 보상 카드 1장 더` },
  rally:  { sp: 'chal', one: 1, base: true, name: '결전의 북', min: 3, v: [250, 250, 250, 250], w: [15, 15, 15, 15], ap: (s, v, w) => { s.rally = Math.max(s.rally, v / 100); s.rallyT = Math.max(s.rallyT, w); },   // T33m (사용자 2026-12-13, 처음 이름 총동원. 20초 +100% → 10초 +200%). 보스가 나타날 때마다(사냥철 둘째도) 시간이 처음부터, 겹쳐 세지지는 않음
    d: (v, w) => `보스가 나타나면 ${w}초 동안 모든 무기의 공격력 +${v}%` },
};
// 특별 파츠 수치 (T18)
const COIL = { k: 2, cap: 12 };       // 충전 코일: 못 쏜 시간 x k 만큼 충전 (최대 cap 초)
const QUICK = { t: 4 };               // 순발 회로: 물길 모양이 바뀐 뒤 빨라지는 시간
const CLUTCH = { t: 4.4, m: 5.44 };     // 사신의 서약(예전 이름 사형 선고, 결전 스위치, 임계 폭주기): 켜는 시간, 그동안 공격력·공속 배수 (+444%). 나머지 시간 v = -44% (사용자 2026-12-03).
                                      // 쏘는 시간 90초 중 4초 x5.44^2 + 86초 x0.56^2 = 145.3 = 90 x 1.615 -> +61.5%, 다 맞힐 때 전설 예산 52.5 의 1.17배 (30% 헛쓰면 0.42배)
const ROAM = { t: 3 };                // 유격 동력기(돌격체): 무기 칸을 옮긴 뒤 빨라지는 시간. 판과는 이어지지 않고 공속 배수는 늘 1 (사용자 2026-12-03)
const SLAB_N = 2;                     // 석판 각인기: 석판(깨기 전 돌도, 깬 블록도) 하나를 이음 몇 개로 세나 (3 -> 2, 망치로 깰 수 있게 하며. 사용자 2026-12-15. 2 -> 3, 5개 이음 기준 예산 사용자 2026-12-18. 3 -> 2, 시험장 측정 T47k 4: 3 은 예산 3.06배, 2 는 1.14배)
const CRYST = { d: 0.20 };            // 결정 배양기 (T32a): 결정 블록 하나마다 이어진 같은 종류 무기 공격력 +20% (T47k 4 시험장: +23% 1.31배, +18% 0.87배) (더함, 상한 없음). 번지는 간격·지속은 부식(RUST.spread·dur)을 따른다
const SMAG = { n: 2, sp: 800 };       // 분열 탄창 (T32a): 한 번에 갈라지는 탄 수, 탄 속도. 피해 배수는 파츠 수치(1차 v, 2차 w)
const BUGLE = { sp: 102, bigN: 4, bigHp: 4, bigR: 1.4, y0: 40, soul: 0.8, soulD: 260, fade: 1.5 };   // 사령 나팔 (T32a): 아군이 위로 날아가는 속도(2026-12-11 170 → 102, 사용자), 넋이 내려오는 시간 soul(soulD 보다 멀 때)·소환 연출이 남는 시간 fade(사용자 2026-12-11 느리게), 나오는 높이 y0(전장 아래 끝에서 위로, T32e), 강한 아군(사용자 2026-12-07, T47k 2026-12-18): 그 무기의 bigN 번째 소환마다, 체력 x bigHp, 크기 x bigR, 강한 아군이 쓰러뜨린 적은 다시 소환될 수 있음
const ALARM = { t: 5 };               // 반격 경보 (T33m): 기지가 맞은 뒤 빨라지는 시간(초)
const HEART_FULL = 0.9;               // 거인의 심장: 이 비율 이상이면 '체력이 가득'
const SP_LEGEND = { boss: 1, chal: 1 };   // 보스·도전 보상의 전설 파츠가 특별 파츠로 바뀔 확률 (연결 모드만). 보스 보상의 전설은 늘 그 보스의 전리품, 도전 카드의 파츠는 늘 도전 훈장 1개 (사용자 2026-12-03)
const SP_TAG = { boss: '보스 파츠', chal: '도전 파츠' };   // 화면에 쓰는 이름 (사용자 2026-12-04. 주석의 보스 전리품·도전 훈장은 예전 이름)
// T33c 새 파츠·증강 수치
const HUNT = { t: 3, n: 5 };          // 사냥 본능: 처치 뒤 빨라지는 시간(초), 최대 겹침
const HEAT = { t: 40 };               // 전투 열기: 웨이브 시작 뒤 이 시간(초)에 가장 큼 (그때까지 고르게 오름). 60 -> 40 (T53b1: 웨이브 90 -> 60초와 같은 비율)
const GRP = { n: 10 };                // 다중 타격기 (T47k): 한 번에 맞힌 적 수를 GRP.n 명까지 센다
const CROWD = { n: 10 };              // 난전·각개 격파 (짝 파츠, T42): 사거리 안의 적 n 명을 기준으로 난전은 n 명까지 하나마다, 각개 격파는 n 명보다 하나 적을 때마다
const BALK = { rate: 0.7, crit: 0.45, range: 0.3 };   // 균형 조율: 공격력 v% 에 대한 다른 수치의 비
// 파츠가 듣는 무기 (ws 가 없으면 모든 무기). 듣지 않는 무기에는 달 수 없다
const partOn = (id, type) => { const D = PARTS[id]; return !D || !D.ws || D.ws.includes(type); };
// 등급 범위: min 부터 max 까지만 나온다(max 가 없으면 전설까지). 범위 밖 등급의 수치는 가까운 등급 값으로 채워 둔다(예전 저장용)
const gradeOk = (D, g) => g >= D.min && g <= (D.max != null ? D.max : 3);
const BASE_PART_IDS = Object.keys(PARTS).filter(id => PARTS[id].base && !PARTS[id].sp);   // 특별 파츠(sp)는 보통 뽑기 목록에서 뺀다 (T18)
const boardOk = (D) => !D.board || !!(S && S.m3);   // 판 항목(board)은 연결 모드에서만 나온다 (T17l)
const WEAPON_PART_IDS = Object.keys(PARTS).filter(id => !PARTS[id].base && !PARTS[id].sp);
const PART_IDS = Object.keys(PARTS).filter(id => !PARTS[id].sp);
const SP_IDS = Object.keys(PARTS).filter(id => PARTS[id].sp);   // 특별 파츠 (T18)
// 파츠 추천 (T13g): 무기 파츠마다 잘 맞는 무기. tools/part_fit.js 가 tools/value.js 의 무기별 종합 가치로 뽑아 아래 표를 쓴다
// (수치를 바꾸면 node tools/part_fit.js --write). 표에 없는 파츠는 어디에 달아도 비슷하다
// PART_FIT 시작 (tools/part_fit.js 가 쓴다. 손으로 고치지 않는다)
const PART_FIT = {
  light: ['pulse', 'mortar', 'tesla', 'acid'],
  glass: ['blaster', 'tesla', 'rail', 'acid'],
  big: ['pulse', 'mortar'],
  ember: ['rail'],
  spread: ['laser'],
  boom: ['blaster', 'shotgun'],
  lanes: ['shotgun'],
  area: ['acid'],
  frost: ['pulse'],
  stun: ['pulse'],
  kboom: ['mortar'],
  hunt: ['shotgun', 'mortar'],
  crowd: ['shotgun', 'mortar', 'tesla', 'rail', 'acid'],
  lone: ['blaster', 'pulse'],
};
// PART_FIT 끝
// AUG_FIT 시작 (tools/part_fit.js 가 쓴다. 손으로 고치지 않는다)
const AUG_FIT = {
  a_mob: ['pulse', 'tesla', 'acid'],
  a_boss: ['rail'],
  a_close: ['blaster', 'shotgun', 'pulse', 'mortar', 'tesla'],
  a_exec: ['shotgun', 'laser', 'pulse', 'mortar', 'tesla'],
  a_far: ['rail', 'acid'],
  a_range: ['mortar'],
};
// AUG_FIT 끝
const augFits = (id, type) => !!AUG_FIT[id] && AUG_FIT[id].includes(type);   // 증강 추천 (2026-12-13)
const partFits = (id, type) => !!PART_FIT[id] && PART_FIT[id].includes(type);
function partFitW(id, w) { return partFits(id, w.type); }

/* ---------- 증강 (공용 수치, 10강마다 3택) ---------- */
const AUGS = {
  // T33c (설계서 docs/evolution2.md 1절): 증강 = 어느 무기에 달아도 뜻이 같은 범용 수치, 모두 공용. 상태이상은 넣지 않는다.
  // 무기 전용 증강은 지웠다(파츠·진화로). 예전 단순 수치 파츠(강화 탄두·가속 장치·조준경·예리한 날·소탕 모듈·약점 분석기·처형 모듈·선제 타격기·저격 조준기·채굴 칩·확장 모듈·이중 장전기)는 여기로 합쳤다
  a_dmg:  { name: '고출력',   abbr: '출력', min: 0, for: 'all', v: [10, 20, 40, 100], ap: pct('dmgPct'),  d: v => `공격력 +${v}%` },
  a_rate: { name: '속사',     abbr: '속사', min: 0, for: 'all', v: [5.5,14.5,27,57],  ap: pct('ratePct'), d: v => `공격 속도 +${v}%` },
  a_crit: { name: '정밀 타격', abbr: '정밀', min: 0, max: 2, for: 'all', v: [10.5, 21, 31, 31], w: [0, 0, 30, 30], ap: (s, v, w) => { s.crit += v / 100; s.critDmg += (w || 0) / 100; }, d: (v, w) => `치명타 확률 +${v}%` + (w ? `, 치명타 피해 +${w}%` : '') },   // T17q: 영웅 55 → 40 + 치명타 피해
  a_critd: { name: '예리한 날', abbr: '치피', min: 0, for: 'all', v: [37, 67, 105, 192], w: [6, 10.5, 18, 34], ap: (s, v, w) => { s.critDmg += v / 100; s.crit += w / 100; }, d: (v, w) => `치명타 피해 +${v}%, 치명타 확률 +${w}%` },   // 치명타는 정밀 타격과 서로를 둘째 옵션으로 (T33b)
  a_mob:  { name: '제압 사격', abbr: '제압', min: 0, for: 'all', v: [13, 27, 55, 150], ap: pct('mobPct'),  d: v => `일반 적(보스·대형 제외)에게 주는 피해 +${v}%` },
  a_boss:  { name: '대물 사격', abbr: '대물', min: 0, for: 'all', v: [10, 20, 36, 103], ap: pct('bossPct'), d: v => `보스와 대형 적(육각형)에게 주는 피해 +${v}%` },
  a_close: { name: '근접 사격', abbr: '근접', min: 0, for: 'all', v: [9, 18, 40, 102], ap: pct('closePct'), d: v => `기지 가까이 온 적에게 피해 +${v}%` },
  a_exec:  { name: '처형', abbr: '처형', min: 0, max: 2, for: 'all', v: [26, 58, 161, 161], ap: pct('execPct'), d: v => `체력 50% 이하인 적에게 피해 +${v}%` },
  a_first: { name: '선제 타격', abbr: '선제', min: 0, for: 'all', v: [20, 43, 85, 210], ap: pct('firstPct'), d: v => `체력 70% 이상인 적에게 피해 +${v}%` },
  a_far:   { name: '저격 조준', abbr: '저격', min: 0, for: 'all', v: [11, 21.5, 41, 107], ap: pct('farPct'), d: v => `전장 위쪽 70%에 있는 적에게 피해 +${v}%` },
  a_gold:  { name: '채굴', abbr: '채굴', min: 0, for: 'all', v: [34, 66, 134, 342], ap: pct('goldPct'), d: v => `이 무기로 처치 시 재화 +${v}%` },
  a_range: { name: '사거리 확장', abbr: '사거', min: 0, for: 'all', v: [14, 23, 37, 52], ap: pct('rangePct'), d: v => `사거리와 피해 범위 +${v}%` },
  a_third: { name: '과충전', abbr: '충전', min: 0, for: 'all', v: [30, 60, 123, 312], ap: pct('third'), d: v => `3번째 공격마다 피해 +${v}%` },
  a_dbl:   { name: '이중 장전', abbr: '연사', min: 0, max: 2, for: 'all', v: [7.5, 15, 28, 28], ap: pct('dbl'), d: v => `공격 시 ${v}% 확률로 즉시 한 번 더 공격` },
  a_bal:   { name: '균형 조율', abbr: '균형', min: 0, for: 'all', v: [3.8, 7.7, 14, 25.5], ap: (s, v) => { s.dmgPct += v / 100; s.ratePct += v * BALK.rate / 100; s.crit += v * BALK.crit / 100; s.rangePct += v * BALK.range / 100; },
    d: v => `공격력 +${v}%, 공격 속도 +${r1(v * BALK.rate)}%, 치명타 확률 +${r1(v * BALK.crit)}%, 사거리와 피해 범위 +${r1(v * BALK.range)}%` },
  // 기지 증강 (기지 강화 10단계마다). T33m (사용자 2026-12-13): 범용 수치 하나에 항목 하나. 기능은 기지 파츠로
  h_armor:  { name: '강화 장갑',   min: 0, for: 'base', v: [7.5, 15, 30, 76], ap: pct('hpPct'), d: v => `기지 최대 체력 +${v}%` },
  h_shield: { name: '방패 발생기', min: 0, for: 'base', v: [7, 12.8, 22, 28], w: [0, 0, 0, 25], ap: (s, v, w) => { s.shield = 1 - (1 - s.shield) * (1 - v / 100); s.hpPct += (w || 0) / 100; },   // 곱으로 겹침 (T17q), 전설은 상한 때문에 최대 체력을 둘째로
    d: (v, w) => `기지가 받는 피해 -${v}% (곱으로 겹침, 최대 60%)` + (w ? ` · 기지 최대 체력 +${w}%` : '') },
  h_repair: { name: '정비반',     min: 0, for: 'base', v: [0.04, 0.08, 0.15, 0.38], ap: pct('regenPct'), d: v => `1초마다 최대 체력의 ${v}% 회복` },
  h_supply: { name: '보급선',     min: 0, for: 'base', v: [1.3, 2.6, 5.1, 13],   ap: pct('goldAll'), d: v => `재화 획득 +${v}%` },
  h_drill:  { name: '숙련 공병',   min: 0, for: 'base', v: [0.63, 1.27, 2.5, 6.3],      ap: pct('luck'),    d: v => `모든 강화의 성공률 +${v}%p` },
  h_save:   { name: '절약 회로',   min: 0, for: 'base', v: [1.8, 3.4, 6.6, 14.6],  ap: pct('save'),     d: v => `강화할 때 ${v}% 확률로 재화를 소모하지 않음` },
  h_command: { name: '지휘 통신기', min: 0, for: 'base', v: [2, 4, 8, 20], ap: pct('dmgAll'),  d: v => `모든 무기의 공격력 +${v}%` },
  h_radar:  { name: '레이더',     min: 0, for: 'base', v: [3.5, 7.2, 15, 45],   ap: pct('rangeAll'), d: v => `모든 무기의 사거리와 피해 범위 +${v}%` },
  h_rate:   { name: '급탄 장치',   min: 0, for: 'base', v: [1.7, 3.35, 6.7, 16.7], ap: pct('rateAll'),  d: v => `모든 무기의 공격 속도 +${v}%` },
  h_gen:    { name: '설계 도면',   min: 0, for: 'base', v: [3.7, 7.3, 13, 27], ap: (s, v) => { s.genCut = 1 - (1 - s.genCut) * (1 - v / 100); }, d: v => `상점 가격 -${v}%` },
  h_melt:   { name: '재련 숙련',   min: 1, for: 'base', v: [8.6, 8.6, 17, 17], w: [8.6, 8.6, 17, 17], x: [0, 0, 0, 19.5],   // 전설은 앞 둘을 영웅 값 그대로 두고 셋째 옵션 (사용자)
    ap: (s, v, w, x) => { s.meltUp += v / 100; s.craftX += w / 100; s.craftLg += (x || 0) / 100; },
    d: (v, w, x) => `분해할 때 용해로 게이지 +${v}% · 제조할 때 ${w}% 확률로 같은 등급의 다른 파츠 하나 더` + (x ? ` · 제조할 때 전설 파츠 확률 +${x}%p` : '') },
  h_align:  { name: '정렬 장치',   min: 2, for: 'base', board: 1, v: [1, 1, 1, 1], w: [0, 0, 0, 4], ap: (s, v, w) => { s.align = 1; s.pipeStep += (w || 0) / 100; },   // 영웅·전설만 (사용자)
    d: (v, w) => '웨이브마다 새 블록판이 가장 잘 이어진 배치로 나옴' + (w ? ` · 블록을 하나 더 이을 때마다 공격 속도 +${w}%p 더` : '') },
};
const AUG_POOL = {};
// pool: false 는 증강으로는 나오지 않는 항목 (지금은 없음)
for (const wid of WEAPON_IDS) AUG_POOL[wid] = Object.keys(AUGS).filter(id => AUGS[id].pool !== false && (AUGS[id].for === 'all' || AUGS[id].for === wid));
AUG_POOL.base = Object.keys(AUGS).filter(id => AUGS[id].for === 'base');

// 항목의 g등급 수치: 둘째 수치(w)·셋째 수치(x, T33m 재련 숙련)가 있는 항목은 모두 넘긴다
const val = (D, g) => [D.v[g], D.w ? D.w[g] : undefined, D.x ? D.x[g] : undefined];
function partDesc(p) { const D = PARTS[p.id], x = val(D, p.g); return D.d(x[0], x[1], x[2]); }
function partTag(id) { const D = PARTS[id]; return !D || !D.sp ? '' : D.sp === 'boss' ? ENEMIES[D.boss].name + ' ' + SP_TAG.boss : SP_TAG.chal; }   // 특별 파츠 출처 (화면용)
function augDesc(a) { const D = AUGS[a.id], x = val(D, a.g); return D.d(x[0], x[1], x[2]); }

/* ---------- 진화와 스킬 ---------- */
// 진화한 무기는 진화할 때 1개, 그 뒤 5강마다 스킬 포인트 1개를 받는다(모두 10개, T53c). T33a 부터 나무(가지 1~5, 노드마다 부모·최대 랭크·점수·택일 묶음, TREE).
// T33k 부터 모든 무기가 무기별 나무다(예전 줄 모양 뿌리 5·윗단 5·궁극 3점과 SK_MAX·SK_COST·mkNode 는 지움).
// 노드마다 고유한 효과(NEWSK)를 쓴다. 증강 효과를 나눠 담던 예전 방식(SR/SU/SC, skVals)은 T5d 에서 지웠다.
// 예전 궁극의 핵심 수치 배수 (지금 노드는 쓰지 않음, 도구 value.js 의 예전 모델만)
const CAP_M = 2;
const r1 = (n) => +(Math.round(n * 100) / 100);
// 새 노드: 이름, 설명 d(랭크, 배율), 효과 ap(s, 랭크, 배율). 배율(sc)은 줄마다 하나, 피해 같은 세기 수치에만 곱한다(메커니즘은 그대로)
const pc = (x) => r1(x * 100);   // 0.12 -> 12
// 난사 (T33e 다시, 사용자 2026-12-10 안 B): 탄띠 SPRAY_ON 초어치를 공격 속도 x BL.spray 로 쏟아붓고 SPRAY_RL 초 동안 쉬며 재장전. 탄띠는 실제로 쏜 시간만큼 준다
const SPRAY_ON = 1.25, SPRAY_RL = 3.6;
// 블래스터 나무 (T33e) 수치 한곳. 점당 가치 기준은 docs/evolution2.md 3절 (tools/skill_eq.js 로 노드마다 맞춤)
//   gat: 개틀링 랭크당 공격 속도. spray: 난사 배수. hw·hwB: 열파 초당 피해·초당 화상 (공격력 배수, 재장전 내내 hwTk 초마다), hwR: 열파 길이 (사거리 비), hwA: 반각.
//   endT·endB·endR: 끝없는 탄띠 처치당 탄띠(초)·탄띠 길이 배수·재장전 시간 배수
//   turD: 보조 포탑 랭크당 피해. droneM: 추적 드론 포탑 피해 배수. dr: 드론 둘 [날쌘, 무거운] 의 최고 속도·가속·공격 속도 배수·피해 배수 (화력은 비슷하게)
//   volCd·volD: 일제 포화 간격·한 발 피해, volN: 불러오는 지원 포탑 수, volIn·volCh·volOut: 내려옴·모음·떠남 (초)
//   pfD: 점착탄 랭크당 터지는 피해 (공격력 배수). pfSp: 파편 확산 랭크당 명. ubM: 유폭 랭크별 피해 배수. mvM: 파편 이동의 터지는 피해 배수
//   PF_N: 터지는 개수, PF_SR: 확산 반경, PF_CR: 유폭 반경, PF_MR: 이동 반경
//   T53c1b: sprK: 난사 랭크당 배수 (3랭크가 spray). trN: 예광탄 랭크마다 몇 발에 한 번 (피해는 보통 탄과 같음). lbN·lb: 마지막 탄띠 랭크당 발수·한 발 피해, lbT: 쏟아 내는 시간(초). dpC: 깊이 박힘 랭크당 치명타 확률
const BL = { sprK: 0.4, trN: [24, 17, 12], lbN: 5, lb: 0.55, lbT: 0.3, dpC: 0.08, gat: 0.07, spray: 5, hw: 0.45, hwB: 0.25, hwTk: 0.15, hwR: 0.5, hwA: 0.55, endT: 0.3, endB: 1.2, endR: 1, turD: 0.09, droneM: 2.2,
  dr: [{ v: 430, a: 1500, r: 1.7, d: 0.6 }, { v: 190, a: 420, r: 0.6, d: 1.7 }],
  volCd: 12, volD: 6.5, volN: 4, volIn: 0.5, volCh: 1.2, volOut: 0.6,
  pfD: 0.92, pfSp: 2, ubM: [0.035, 0.06, 0.09], mvM: 1.7 };
const PF_N = 5, PF_SR = 90, PF_CR = 75, PF_MR = 140;
// 산탄포 나무 (T33f, 사용자와 정함 2026-12-09) 수치 한곳. 점당 가치 기준은 docs/evolution2.md 3절 (tools/skill_eq.js 로 노드마다 맞춤)
//   slug: 슬러그탄 랭크당 피해 (공격력 배수). ag: 2연발 두 번째 발사 피해 배수 (슬러그탄·용 머리도 다시 나감). hr: 홈런 확률 (슬러그에 맞은 보스 아닌 적)
//   flame: 화염 산탄 랭크당 초당 화상. sea: 불바다 랭크당 초당 피해. drg: 용 머리 피해
//   mine: 산탄 지뢰 랭크당 피해. mcd·mmx: 빠른 매설 랭크당 설치 간격 단축(초)·최대 개수. chain: 연쇄 지뢰 랭크당 작은 지뢰 피해 (지뢰 피해 배수)
//   clay: 크레모아 피해 배수 (지뢰 피해에 곱함), clR·clA: 쇠구슬이 닿는 길이·반각, clT: 알아채는 길이, clArm: 깔리고 작동하기까지(초). slugSp: 슬러그탄 속도(보통 탄 900)
//   T53c1b: ag: 2연발 랭크당. cs·csN: 연쇄 충돌 랭크당 피해·밀려난 적 하나가 부딪히는 적 수. pb: 영거리 사격 랭크당 (기지 바로 앞에서의 피해 +, 사거리 끝에서 0). bt·btR·btP: 미끼 끌어 모으는 시간(초)·반경·랭크당 끄는 몫
const SG = { cs: 0.13, csN: 2, pb: 0.125, bt: 0.35, btR: 110, btP: 0.25, slug: 0.34, ag: 0.11, hr: 0.035, flame: 0.16, sea: 0.07, drg: 2.8, mine: 0.56, mcd: 0.9, mmx: 1, chain: 0.2, clay: 1.7, clR: 170, clA: 0.5, clT: 120, clArm: 0.5, slugSp: 640 };
// 레이저 나무 (T33g, 사용자와 정함 2026-12-09) 수치 한곳. 점당 가치 기준은 docs/evolution2.md 3절 (tools/skill_eq.js 로 노드마다 맞춤)
//   holdT·holdD: 지속 빔 랭크당 유지 시간(초)·0.1초마다 피해. lens·lensN·lensW: 집광 랭크당 한 번 맞을 때마다 쌓이는 피해·최대 횟수·이어지는 시간(초)
//   alw: 상시 빔 피해 (공격력 x alw / 공격 간격 의 초당). odCd·odT·odM: 과부하 간격·지속·피해 배수
//   pr: 굴절 랭크당, 뚫은 적이 낸 갈래 하나 (T53c: 첫 적만 갈라지던 0.065 와 세기가 같게). mir: 궤도 거울 랭크당. rbM: 무지개 (갈라진 빔·거울 빔 배수)
//   melt: 용융선 랭크당 초당. emb: 잔열 랭크당 초당 화상. vap: 소멸 문턱
//   chN·chT·chW: 냉기 빔 얼어붙는 겹 수·랭크당 얼림(초)·겹이 남는 시간(초). spR: 서리 번짐 반경 (랭크 = 번지는 횟수). shD·shA·shR: 얼음 파편 언 적 추가 피해·둘레 피해, 반경
//   T53c1b: tk: 굵어지는 빔 랭크당, 앞에서 뚫은 적 하나마다. dz·dzT: 눈부심 랭크당 둔화·시간(초). sc·scN·scR: 산란 랭크당 피해·조각 수·반경. gaN·ga·gaR: 모인 빛 몇 번째 발사마다·랭크당 갈래 피해 배수·모인 자리에서 터지는 반경
const LS = { tk: 0.05, dz: 0.15, dzT: 1, sc: 0.043, scN: 3, scR: 80, gaN: 4, ga: 1.5, gaR: 95, holdT: 0.25, holdD: 0.037, lens: 0.007, lensN: 20, lensW: 1.5, alw: 0.74, odCd: 8, odT: 2.5, odM: 3.5,
  pr: 0.022, mir: 0.15, rbM: 1.5, melt: 0.09, emb: 0.12, vap: 0.3, chN: 3, chT: 1.2, chW: 3, spR: 100, shD: 0.25, shA: 0.1, shR: 70 };
// 펄스 나무 (T33h, 사용자와 정함 2026-12-09) 수치 한곳. 점당 가치 기준은 docs/evolution2.md 3절 (tools/skill_eq.js 로 노드마다 맞춤)
//   nv·nvR: 초신성 랭크당 피해 배수·범위 배수 (범위 x(1.4 + nvR r), NOVA_N 번째 파동). echo: 이중 파동 랭크당 확률. twM: 쌍성 둘째 폭발 배수 (TWIN_N 번째마다). halo·haloT: 잔광 초당 피해·시간
//   orb: 위성 구체 하나의 초당 피해 (랭크 = 구체 수). rs·rsR: 공명 랭크당 작은 파동 피해·반경. mtCd·mt·mtR·mtV·mtB: 유성 간격·피해·폭발 반경·나는 빠르기(px/초)·돌아오는 시간(초)
//   fldP·fldD: 역장 랭크당 끌어당김(px/초)·초당 압착 피해. wlX·wlN·wlV: 중력 우물 '가운데에 모인 적'(무기와 가로 거리 wlX 안)·랭크당 최대 타격 수에 더 드는 수·그 적이 받는 펄스 피해 + (사용자 2026-12-11)
//   clCd·clG·clR·cl: 붕괴 간격·모으는 시간·터지는 반경·피해 (사용자 2026-12-10: 드물고 크게, 보스는 위로 안 끎)
//   agCd·ag·agV·agFall·agJit·agFr·agStop·agE·agWall·agBot·agHitV·agHN·bk·bkMax: 반중력(액티브) 쿨타임·튀어 나갈 때 피해·처음 빠르기(px/초)·범위 끝에서 줄어드는 몫·흐트러짐(rad)·마찰(px/초², 처음 빠르기면 agV²/2agFr 만큼 감)·멈추는 빠르기·부딪힘 반발·벽 반발·바닥 쿠션(기지 위 px)·피해를 주는 부딪힘 빠르기·한 번에 부딪혀 주는 피해 수·부딪힘 피해(빠르기 agV 일 때)·그 상한 배 (당구, 사용자 2026-12-12)
//   보루 (사용자 2026-12-11): bfR·bfS·bfI·bfT: 완충막 랭크당 기지 피해 감소·막을 뚫고 들어올 때 둔화·안에서의 둔화·들어온 둔화가 안쪽 값으로 풀리는 시간(초)
//   gdN·gdT·gdD: 방호막 랭크당 막는 양 (보통 적 gdN 마리가 기지에 닿는 피해)·다 깨진 막이 다시 차는 시간(초)·깨질 때 파편 피해. twN·twD·twT·twA·twC·twS·twB: 시간 왜곡 n번째 파동마다·퍼지는 시간·효과 시간·무기 공속 +·액티브 쿨타임 빠르기 +·적 둔화·보스 능력 시계 느려짐
//   rwN·rwV·rw·rwEnd·rwGap·rwM: 물결 n번째 파동마다·퍼지는 빠르기(px/초)·랭크당 피해·전장 끝에서의 피해 비·겹물결 사이 시간·뒤 고리 피해 배수. rtM: 되울림 (내려오는 고리 피해 배수)
const PL = { nv: 0.32, nvR: 0.27, echo: 0.16, twM: 0.75, halo: 0.9, haloT: 5,
  orb: 1.6, rs: 0.25, rsR: 50, mtCd: 3, mt: 16, mtR: 70, mtV: 650, mtB: 0.45,
  fldP: 5, fldD: 0.095, wlX: 30, wlN: 3, wlV: 0.2, clCd: 12, clG: 1, clR: 140, cl: 5, agCd: 12, ag: 3, agV: 800, agFall: 0.45, agJit: 0.8, agFr: 650, agStop: 20, agE: 0.9, agWall: 0.8, agBot: 40, agHitV: 80, agHN: 60, bk: 1.5, bkMax: 1.5,
  bfR: 0.06, bfS: 0.12, bfI: 0.04, bfT: 1.5, gdN: 1, gdT: 12, gdD: 2, twN: 4, twD: 0.7, twT: 5, twA: 0.2, twC: 0.5, twS: 0.15, twB: 0.5,
  rwN: 4, rwV: 380, rw: 0.13, rwEnd: 0.4, rwGap: 0.15, rwM: 0.45, rtM: 1.9 };
// 박격포 나무 (T33i, 사용자와 정함 2026-12-09) 수치 한곳. 점당 가치 기준은 docs/evolution2.md 3절 (tools/mortar_eff.js 로 노드마다 맞춤)
//   nk·nkR: 핵탄두 랭크당 피해 배수·범위 (범위 x(NUKE_R0 + nkR r)). 핵탄두는 액티브 (사용자 2026-12-10): 웨이브 중 무기 칸을 두 번 누르면 (도구는 바로) 쏨, 쿨타임 nkCd 초.
//     맞은 적은 화상 (랭크당 초당 공격력의 nkB, 3초)과 nkSt 초 기절 (보스 제외). sw·swKn: 충격파 랭크당 피해·밀어냄. rx: 원자로 쿨타임 배수
//   fo·foT·foR·foV: 낙진 초당 피해·시간·반경 (핵 범위 비)·위로 흐르는 빠르기(px/초)
//   cp·cpK: 융단 폭격 한 발 피해 cp + cpK r (폭발 범위 80%). bay: 폭탄창 랭크당 발수. air: 공습 한 발 피해
//   ms: 추적탄 랭크당 공격 속도. mv·mvD: 분리 탄두 랭크당 탄두 수·피해. tw: 쌍발 둘째 피해
//   ck·ckL·ckV·ckW: 균열탄 랭크당 피해 (그 포탄 피해 배수)·길이·뻗는 빠르기(px/초)·폭(반). as·asT: 여진 랭크당 피해 (균열 피해 배수)·균열이 다 뻗은 뒤 기다림(초)
//   eqCd·eq·eqSt: 대지진 간격·피해·기절 (보스 제외, 전장의 모든 적). dlT·dlR·dlM: 지연 신관 늦음(초)·폭발 범위 배수·피해 배수
//   T53c1b: tnN·tn·tnR: 전술핵 몇 발마다·랭크당 피해 +·폭발 범위 배수 (최대 타격 수 2배). duN·duMx·duT·du: 불발탄 몇 발마다·무기마다 최대 개수·박혀 있는 시간(초)·랭크당 피해
//   ckS·ckST: 갈라진 땅 랭크당 둔화·금이 남는 시간(초). pl·plN·plR·plKn: 돌기둥 랭크당 피해·개수·반경·밀어 올림
const MT = { tnN: 5, tn: 0.3, tnR: 1.4, duN: 3, duMx: 6, duT: 30, du: 0.68, ckS: 0.15, ckST: 2.5, pl: 0.06, plN: 3, plR: 38, plKn: 40, nk: 0.15, nkR: 0.1, nkCd: 23, nkB: 0.06, nkSt: 1, sw: 0.3, swKn: 16, rx: 0.48, fo: 0.85, foT: 6, foR: 0.8, foV: 14,
  cp: 0.27, cpK: 0.02, bay: 1, air: 1.0, ms: 0.1, mv: 1, mvD: 0.13, tw: 0.38,
  ck: 0.08, ckL: 240, ckV: 520, ckW: 16, as: 0.55, asT: 0.7, eqCd: 15, eq: 0.4, eqSt: 1, dlT: 0.6, dlR: 1.35, dlM: 1.35 };
// 전격기 나무 (T33j, 사용자와 정함 2026-12-09) 수치 한곳. 점당 가치 기준은 docs/evolution2.md 3절 (tools/skill_eq.js 로 노드마다 맞춤)
//   th: 낙뢰 한 줄기 피해 (랭크 = 줄기 수, 3번째 공격마다). ef: 전기장 랭크당 초당 피해. cl: 먹구름 낙뢰 피해 (1초마다)
//   ch·cd: 연쇄 증폭 랭크당 연쇄 +·넘어갈 때마다 피해 배수 (원래 x0.8). md: 다중 방전 (랭크 = 처음 노리는 적 +, 더한 적의 연쇄 피해 배수). up: 승압 (넘어갈 때마다 피해 배수)
//   arc: 전류 사슬 랭크당 줄 초당 피해. laT·laW·la: 긴 방전 랭크당 줄 유지(초)·닿는 폭·피해 +. hv: 고압 방전 (줄 피해 x(1 + hv), 사라질 때 1초어치)
//   ball: 구전 랭크당 초당 피해. spCd·spR·sp: 스파크 간격·닿는 거리 (구체 반경 밖으로)·랭크당 피해. tw: 쌍구전 터짐 피해 (BALL_N2 번째마다 둘, 하나의 피해 x BALL_TW)
//   dvR·dvMx·dvT·dvTx: 탐식 구체 처치당 반경 +·최대 반경 배수·처치당 시간 +(초)·더해지는 시간 최대(초)
//   T53c1b: st·stT: 정전기 랭크당 번개 피해 +·남는 시간(초). rb·rbR·rbCd: 번개 되받기 랭크당 피해·방전 반경 (구체 반경 밖으로)·구체마다 간격(초)
const TS = { st: 0.2, stT: 3, rb: 0.155, rbR: 70, rbCd: 0.5, th: 0.8, ef: 0.085, cl: 2.6, ch: 1, cd: 0.72, md: 0.2, up: 0.92, arc: 0.13, laT: 0.5, laW: 0.35, la: 0.25, hv: 0.45,
  ball: 0.2, spCd: 0.5, spR: 60, sp: 0.25, tw: 0.9, dvR: 0.35, dvMx: 2.5, dvT: 1, dvTx: 6 };
// 연속 사냥 (T9d, T10b): 한 발에 잡을 수 있는 적부터 노리고, 저격으로 처치하면 다음 대기 시간 -RL.stk x RL.stkF^(연속 처치 수). 처치하지 못하면 처음부터.
//   다른 무기가 깎아 주는 팀이나 물량에서는 처치가 끝없이 이어져 줄어드는 폭을 이어질수록 작게 했다
// 점사 (T9d): BURST_GAP 초 간격으로 같은 표적에게 더 쏜다
const BURST_GAP = 0.18;
// 이중 저격 (사용자 2026-12-11): 주 저격 TWIN_GAP 초 뒤에 따로 나간다 (점사가 있으면 주 저격 -> 이중 저격 -> 점사)
const TWIN_GAP = 0.09;
// 조준 레이저 (T9e): 표적을 고정해 죽을 때까지 노리고, 저격할 때마다 겹 +1 (최대 MARK_MAX). 고정한 적이 죽으면 다음 표적으로 옮겨 가며 겹 일부를 이어받는다 (T33k 에서 표식 이전을 합침)
// 균열: 겹이 다 찬 고정 표적은 저격이 맞을 때마다 최대 체력의 RL.ckP (보스는 x BOSS_PCT)를 더 깎는다. 한 발에 공격력의 RL.ckY 배까지
const MARK_MAX = 5;
// 저격포 나무 (T33k, 사용자와 정함 2026-12-10): 연쇄 처치 / 표적 / 겹쳐 쏘기 / 탐지. 수치는 여기 한곳 (측정은 tools/balance_log.md T33k)
//   ok·okM: 과잉 살상 랭크당 넘어가는 횟수 1, 넘어가는 피해의 최소 (공격력 x okM x 랭크). ry: 증폭 전달 랭크당. stk·stkF: 연속 사냥 대기 감소와 이어질 때 배수
//   mk: 조준 레이저 랭크당 겹당 저격 피해, mx: 고정한 적이 죽으면 다음 표적이 이어받는 겹 비율. mv·mvT: 표식 랭크당 겹당 받는 피해 +, 유지 시간. ckP·ckY: 균열
//   bs0·bs: 점사 뒤 발 피해 (bs0 + bs x 랭크). tw: 이중 저격 랭크당 둘째 적 피해. maN·maK·ma·maG: 다중 조준 (maN 번째 저격마다 체력이 많은 적 maK 명 더, 한 발 피해 ma, 앞 저격 뒤 꺾쇠가 maG 초 간격으로 하나씩 붙음)
//   bcCd·bcT·bcR·bcF·bcC·bcD: 표지기 간격·유지·반경·표적보다 기지 쪽으로 박는 거리·랭크당 치명타 확률 +·랭크당 치명타 피해 +
//     bcAll: 이 랭크부터는 확률을 더하지 않고 확정 치명타 (사용자 2026-12-10: 기본 치명타 확률이 깎이는 기구가 생겨도 100%). 그것만으로 몫이 차서 치명타 피해 + 는 0
//   bwCd·bw: 감시 사격 간격·랭크당 피해. bbR·bb·bbK·bbN: 임계 폭발 반경 배수·피해·치명타 하나마다 피해 +·셀 치명타 최대
//   tr: 탄흔 랭크당 피해 (T53c1b)
const RL = { tr: 0.03, okM: 0.2, ry: 0.6, stk: 0.4, stkF: 0.8, mk: 0.022, mx: 0.6, mv: 0.027, mvT: 3, ckP: 0.01, ckY: 0.06,
  bs0: 0.1, bs: 0.05, tw: 0.095, maN: 4, maK: 4, ma: 1.2, maG: 0.22,
  bcCd: 7, bcT: 6, bcR: 100, bcF: 60, bcC: 0.3, bcAll: 3, bcD: 0, bwCd: 0.5, bw: 0.035, bbR: 1.3, bb: 0.15, bbK: 0.1, bbN: 20 };
// 간격 스킬 "드물고 크게" (T10c, 사용자 결정 B): 간격을 2~3배로 넓히고 한 방 피해를 올린다. 같은 화력을 자주 나눠 때리면 적이 안 죽는다.
//   큰 한 방의 최대 타격 수는 무기 최대 타격 수의 BIG_CAP 배 (st.capBig). 슬러그, 용 머리는 원래 제한이 없다
//   초신성: NOVA_N 번째 파동마다 피해 x(1 + NOVA_K r), 쌍성 TWIN_N 번째. 잔광 HALO_T 초
//   핵탄두 (액티브, MT.nkCd 초마다): 범위 x(NUKE_R0 + MT.nkR r), 피해 x(1 + MT.nk r)
//   슬러그: SLUG_N 번째 발사마다 (피해 SG.slug), 밀어냄 SLUG_KN. 용 머리: DRAGON_N 번째 발사마다 (피해 SG.drg)
//   쌍구전: BALL_N2 번째 공격마다 구체 둘 (하나의 피해 x BALL_TW), 사라질 때 반경 BALL_BOOM_R 에 공격력 x BALL_BOOM, BALL_STUN 초 기절
//   산성비: RAIN_CD 초마다 (피해·부식은 AC, T33l)
const BIG_CAP = 3;
const NOVA_N = 15, NOVA_K = 0.36, TWIN_N = 9, HALO_T = PL.haloT;   // 잔광 시간은 PL 에서 (T33h)
const NUKE_R0 = 2.0;
const SLUG_N = 9, SLUG_KN = 36;
const DRAGON_N = 15;
const BALL_N2 = 12, BALL_TW = 1.5, BALL_BOOM_R = 140, BALL_BOOM = 2.2, BALL_STUN = 1.2;
const RAIN_CD = 16;
//   폭우 (T10d): 비가 오는 동안 레인의 PUD_SITE 곳에 웅덩이가 고여 커지고 (한 곳에 PUD_LOBE 덩이가 번져 이어짐), 그친 뒤 PUD_DRY 초 동안 말라 줄어든다.
//   덩이 하나의 가장 큰 반경은 75 x PUD_R (범위 증강 포함, 덩이마다 흐트러짐). 피해 범위는 그림의 반경을 따른다
const PUD_SITE = 3, PUD_LOBE = 3, PUD_R = 0.45, PUD_DRY = 2;
// 부식 겹 (T10e, 사용자 결정): 산성 웅덩이(산성비, 고이는 웅덩이, 작은 웅덩이 포함) 안에 있으면 처음 닿을 때 1겹, 그 뒤 CORR_DT 초마다 1겹 (최대 CORR_MAX).
//   겹당 받는 모든 피해 +(CORR_K + 증강 부식액). 나간 뒤 CORR_HOLD 초 유지하고, 그 뒤 CORR_DROP 초마다 1겹씩 빠진다.
//   산성 무기가 여럿이어도 겹은 하나로 센다 (두 자루는 손해). 다른 취약(표식, 약화)과는 따로 곱한다
const CORR_K = 0.13, CORR_MAX = 5, CORR_DT = 0.5, CORR_HOLD = 3, CORR_DROP = 0.5;
// 산성 분사기 나무 (T33l, 사용자와 정함 2026-12-09): 녹아내림 / 궂은 날씨 / 침식 / 살아 있는 산. 서포트(부식·둔화·치명타) 중심
//   강한 산: 부식 겹당 +sa r. 용해: 체력 dsv r 이하 일반 적을 녹이고 둘레 dsR 안의 적에게 부식 dsN 겹
//   왕수 (액티브): 웨이브 중 무기 칸을 두 번 누르면 (도구는 바로) 부채꼴(반각 wsA, 길이 = 겨눈 적까지 + wsL)로 흩뿌려 wsT 초 뒤
//     체력 50% 이상인 적 최대 wsN 명에게 최대 체력의 wsP (보스는 x wsB, 사용자 2026-12-09). 쿨타임 wsCd 초 (게임 시간)
//   산성비: 초당 공격력의 rain r, 비 안에서는 부식이 rcf 배 빨리 쌓임. 폭우: 비 피해 x dp
//   끈적한 산: 웅덩이 위 둔화 sl r (보스 절반). 약점 노출: 부식된 적은 모든 무기의 치명타 확률 +겹 x xp r. 급소: 5겹 적 치명타 피해 +vt r
// 최대 체력 비례 피해의 보스 배수 (사용자 2026-12-10: 1/5 -> 1/10). 균열(저격포)·왕수(산성)가 같이 쓴다. 황금체·보급 상자·천칭도 보스
const BOSS_PCT = 0.1;   // 보스 규칙 ① 체력 비율로 정한 수치(최대 체력 비례 피해, 즉사 문턱, 남은 체력만큼의 즉사)와 드문 일(사령 나팔, 철벽 문장)의 확률은 보스에게 1/10 (사용자 2026-12-12)
const BOSS_CC = 0.5;    // 보스 규칙 ② 이동 방해(기절·얼림 시간, 둔화율, 밀치기·끌기 거리)는 보스에게 절반. 피해를 늘리는 상태이상(화상·취약·부식·표식·치명타)은 그대로
const bcc = (e) => e.cr ? 0 : e.boss ? BOSS_CC : 1;   // 보급 상자는 움직이지 않는다
//   pp·ppR·ppP·ppT: 터지는 점액 랭크당 피해·반경·남기는 웅덩이 크기(보통의)·시간(초) (T53c1b)
const AC = { pp: 0.6, ppR: 60, ppP: 0.6, ppT: 3, sa: 0.018, dsv: 0.09, dsR: 70, dsN: 3, wsCd: 21, wsP: 0.5, wsB: BOSS_PCT, wsN: 10, wsA: 0.32, wsL: 110, wsT: 0.8,
  rain: 0.33, rcf: 2, dp: 1.25, sl: 0.155, xp: 0.015, vt: 0.45, col: '#eaffb8',
//   점액 덩이: 산성 웅덩이 bN 개마다 덩이 (bT 초, 무기마다 bMax 개, 기어가는 빠르기 bSpd px/초, 크기 bR). 붙은 적은 부식 5겹 유지·둔화 bSl·초당 공격력의 bD r.
//     붙은 적이 쓰러지면 bJ 안의 가까운 적에게 bHop 초 동안 뜀. 번식: 그때 brP r 확률로 하나 더. 대왕 점액: 덩이 kN 개가 모이면 합쳐져 체력이 가장 많은 적을 덮침 (kT 초),
//     덮친 적은 받는 피해 +kV, 붙은 피해 x kM, 1초마다 둘레 kR 안의 적에게 공격력의 kD (최대 타격 수 x BIG_CAP)
  bN: 2, bT: 9, bMax: 6, bSpd: 120, bR: 9, bSl: 0.2, bD: 0.2, bJ: 180, bHop: 0.3, brP: 0.4, kN: 3, kT: 8, kV: 0.4, kM: 4, kR: 90, kD: 2 };
const NEWSK = {
  // 블래스터 (T33e, 사용자와 정함 2026-12-09): 탄막 / 지원 사격 / 기폭. 수치는 BL 한곳
  gatling:  { name: '개틀링 포신', d: (k) => `공격 속도 +${pc(BL.gat * k)}%. 탄이 가늘고 빨라짐`, ap: (s, k) => { s.gat = k; s.ratePct += BL.gat * k; } },
  spray:    { name: '난사', d: (k) => `탄띠가 차면 ${SPRAY_ON}초 동안 공격 속도 x${r1(BL.spray - BL.sprK * (3 - k))}로 쏟아붓고, ${SPRAY_RL}초 동안 쉬며 재장전 (쏘는 동안만 탄띠가 줄어듦)`, ap: (s, k) => { s.spray = BL.spray - BL.sprK * (3 - k); } },
  tracer:   { name: '예광탄', d: (k) => `${BL.trN[k - 1]}발마다 밝은 예광탄이 나가 레인의 적을 모두 꿰뚫음 (뚫어도 약해지지 않음)`, ap: (s, k) => { s.trc = BL.trN[k - 1]; } },
  lastbelt: { name: '마지막 탄띠', d: (k) => `재장전 직전에 남은 탄 ${BL.lbN * k}발을 옆 레인까지 흩뿌림 (한 발 피해 공격력의 ${pc(BL.lb)}%)`, ap: (s, k) => { s.lbN = BL.lbN * k; } },
  heatw:    { name: '열파', d: () => `재장전하는 동안 달아오른 포신이 앞쪽 부채꼴로 계속 열을 뿜음: 초당 공격력의 ${pc(BL.hw)}% 피해와 3초 화상 (초당 공격력의 ${pc(BL.hwB)}%)`, ap: (s) => { s.hw = BL.hw; s.hwB = BL.hwB; } },
  endless:  { name: '끝없는 탄띠', d: () => `탄띠 길이 x${r1(BL.endB)}` + (BL.endR < 1 ? `, 재장전 시간 -${pc(1 - BL.endR)}%` : '') + `. 난사 중 처치하면 탄띠가 ${r1(BL.endT)}초어치 참 (이어서 잡으면 계속 쏨)`, ap: (s) => { s.endT = BL.endT; s.beltM = BL.endB; s.rlM = BL.endR; } },
  turret:   { name: '보조 포탑', d: (k) => `옆에 작은 포탑이 떠서 옆 레인을 공격 (피해 공격력의 ${pc(BL.turD * k)}%)`, ap: (s, k) => { s.tur = k; s.turD = BL.turD * k; } },
  twinturr: { name: '쌍포탑', d: () => `반대쪽에 포탑 하나 더`, ap: (s) => { s.turTwin = 1; } },
  drone:    { name: '추적 드론', d: () => `포탑이 드론이 되어 레인과 상관없이 기지에 가까운 적을 쫓아 쏨. 날쌘 드론은 빠르게 날며 약한 탄을 빠르게, 무거운 드론은 느리게 날며 강한 탄을 느리게. 포탑 피해 x${r1(BL.droneM)}`, ap: (s) => { s.drone = 1; s.turD *= BL.droneM; } },
  volley:   { name: '일제 포화', d: () => `${BL.volCd}초마다 지원 포탑 ${BL.volN}대가 내려와 힘을 모은 뒤, 본체·포탑과 함께 체력이 많은 적부터 큰 한 방씩 (한 발에 공격력의 ${pc(BL.volD)}%). 쏘고 나면 지원 포탑은 떠남`, ap: (s) => { s.vol = BL.volD; } },
  stick:    { name: '점착탄', d: (k) => `탄이 맞은 적에 빛 파편이 박힘. ${PF_N}개가 되면 터져 공격력의 ${pc(BL.pfD * k)}% 피해`, ap: (s, k) => { s.pf = BL.pfD * k; } },
  pfspread: { name: '파편 확산', d: (k) => `파편이 터질 때 주변 적 ${BL.pfSp * k}명에게 파편이 하나씩 박힘`, ap: (s, k) => { s.pfSp = BL.pfSp * k; } },
  uboom:    { name: '유폭', d: (k) => `파편이 터질 때 근처에서 파편이 박힌 적도 같이 터지고 파편을 퍼뜨림 (피해는 박힌 개수에 비례, 다 찼을 때 터지는 피해의 ${pc(BL.ubM[k - 1])}%까지)`, ap: (s, k) => { s.pfCh = BL.ubM[k - 1]; } },
  pfmove:   { name: '파편 이동', d: () => `파편이 박힌 적이 죽으면 그 파편이 가까운 적으로 옮겨 박힘. 터지는 피해 x${r1(BL.mvM)}`, ap: (s) => { s.pfMv = 1; s.pf *= BL.mvM; } },
  deepst:   { name: '깊이 박힘', d: (k) => `치명타 확률 +${pc(BL.dpC * k)}%p. 치명타로 맞히면 파편이 하나 더 박힘`, ap: (s, k) => { s.deep = 1; s.crit += BL.dpC * k; } },
  // 산탄포 (T33f, 사용자와 정함 2026-12-09): 강타 / 용의 숨결 / 함정. 수치는 SG 한곳
  slugb:    { name: '슬러그탄', d: (k) => `${SLUG_N}번째 발사마다 정면에 대형 탄: 피해 공격력의 ${pc(SG.slug * k)}%, 모든 적 관통, 밀어냄 ${SLUG_KN}`, ap: (s, k) => { s.slug = SG.slug * k; s.slugKn += SLUG_KN; s.slugEvery = SLUG_N; } },
  twoshot:  { name: '2연발', d: (k) => `발사 직후 한 번 더 발사 (피해 ${pc(SG.ag * k)}%, 슬러그탄도 다시 나감)`, ap: (s, k) => { s.again = SG.ag * k; } },
  clash:    { name: '연쇄 충돌', d: (k) => `밀려난 적이 다른 적과 부딪히면 둘 다 공격력의 ${pc(SG.cs * k)}% 피해`, ap: (s, k) => { s.clash = SG.cs * k; } },
  pointbl:  { name: '영거리 사격', d: (k) => `기지에 가까운 적일수록 산탄이 아픔 (기지 바로 앞에서 피해 +${pc(SG.pb * k)}%)`, ap: (s, k) => { s.pb = SG.pb * k; } },
  homer:    { name: '홈런', d: () => `슬러그탄에 맞은 적이 ${pc(SG.hr)}% 확률로 전장 밖으로 날아감 (보스는 남은 체력의 ${pc(BOSS_PCT)}% 피해)`, ap: (s) => { s.hr = SG.hr; } },
  flameb:   { name: '화염 산탄', d: (k) => `산탄이 부채꼴 불꽃으로 바뀜. 맞은 적은 3초간 초당 공격력의 ${pc(SG.flame * k)}% 화상`, ap: (s, k) => { s.flame = SG.flame * k; } },
  sea:      { name: '불바다', d: (k) => `탄이 지나간 자리에 2초간 불길이 남음. 불길 위의 적은 초당 공격력의 ${pc(SG.sea * k)}% 피해`, ap: (s, k) => { s.sea = SG.sea * k; } },
  dragon:   { name: '용 머리', d: () => `${DRAGON_N}번째 발사마다 용 머리 불길이 정면 레인 끝까지 뻗음. 닿는 모든 적에게 공격력의 ${pc(SG.drg)}% 피해`, ap: (s) => { s.dragon = SG.drg; } },
  mineb:    { name: '산탄 지뢰', d: (k) => `4초마다 사거리 안에 지뢰를 깜. 밟으면 폭발 (반경 60, 공격력의 ${pc(SG.mine * k)}%). 최대 3개, 12초 유지`, ap: (s, k) => { s.mine = SG.mine * k; s.mineMax += 3; s.mineCd += 4; } },
  quickm:   { name: '빠른 매설', d: (k) => `설치 간격 -${r1(SG.mcd * k)}초 (${r1(4 - SG.mcd * k)}초), 최대 ${3 + SG.mmx * k}개`, ap: (s, k) => { s.mineCd -= SG.mcd * k; s.mineMax += SG.mmx * k; } },
  chainm:   { name: '연쇄 지뢰', d: (k) => `지뢰가 터지면 적을 밀어내고 (세기 20) 작은 지뢰 2개가 흩어짐 (피해 ${pc(SG.chain * k)}%)`, ap: (s, k) => { s.mineChain = SG.chain * k; } },
  clay:     { name: '크레모아', d: () => `지뢰가 크레모아로 바뀜: 앞쪽에 적이 다가오면 위로 쇠구슬을 부채꼴로 퍼부음 (공격력의 ${pc(SG.mine * 3 * SG.clay)}%, 최대 ${BIG_CAP}배 많은 적)`, ap: (s) => { s.clay = SG.clay; } },
  bait:     { name: '미끼', d: (k) => `지뢰가 터지기 직전 ${r1(SG.bt)}초 동안 둘레 ${SG.btR} 안의 적을 끌어 모음 (남은 거리의 ${pc(SG.btP * k)}%, 보스는 절반)`, ap: (s, k) => { s.bait = SG.btP * k; } },
  // 레이저 (T33g, 사용자와 정함 2026-12-09): 끈질긴 빛 / 프리즘 / 달군 바닥 / 냉동 광선. 수치는 LS 한곳
  holdb:    { name: '지속 빔', d: (k) => `빔이 ${r1(LS.holdT * k)}초 남아 0.1초마다 공격력의 ${pc(LS.holdD)}% 피해`, ap: (s, k) => { s.holdT = LS.holdT * k; s.holdD = LS.holdD; } },
  lens:     { name: '집광', d: (k) => `같은 적을 지질수록 그 적이 받는 이 무기의 빔 피해가 쌓임 (한 번 맞을 때마다 +${r1(LS.lens * k * 100)}%, 최대 ${LS.lensN}번, ${r1(LS.lensW)}초 안 맞으면 처음부터)`, ap: (s, k) => { s.focus = LS.lens * k; } },
  always:   { name: '상시 빔', d: () => `빔이 꺼지지 않음. 0.1초마다 공격력 x${r1(LS.alw)} ÷ 공격 간격의 10% 피해. 적중 효과는 0.5초에 한 번`, ap: (s) => { s.always = 1; s.alwaysM = LS.alw; } },
  overload: { name: '과부하', d: () => `${LS.odCd}초마다 ${r1(LS.odT)}초 동안 빔이 굵고 강해짐: 피해 x${r1(LS.odM)}, 최대 ${BIG_CAP}배 많은 적`, ap: (s) => { s.od = LS.odM; } },
  thickb:   { name: '굵어지는 빔', d: (k) => `빔이 적을 뚫을 때마다 굵어져 뒤의 적이 더 아픔 (뚫은 적 하나마다 피해 +${r1(LS.tk * k * 100)}%)`, ap: (s, k) => { s.thk = LS.tk * k; } },
  dazzle:   { name: '눈부심', d: (k) => `빔에 맞은 적이 ${LS.dzT}초 동안 ${r1(LS.dz * k * 100)}% 느려짐 (보스는 절반)`, ap: (s, k) => { s.daz = LS.dz * k; } },
  prismb:   { name: '굴절', d: (k) => `빔이 뚫은 적마다 양옆으로 갈라져 옆 레인의 위쪽 적을 타격 (갈래마다 공격력의 ${pc(LS.pr * k)}%)`, ap: (s, k) => { s.prism = LS.pr * k; } },
  mirror:   { name: '궤도 거울', d: (k) => `쏠 때마다 하늘의 거울이 빔을 받아 적이 가장 많은 다른 레인에 위에서 내리꽂음 (공격력의 ${pc(LS.mir * k)}%, 먼 적부터)`, ap: (s, k) => { s.mir = LS.mir * k; } },
  rainbow:  { name: '무지개', d: () => `갈라진 빔이 한 번 더 갈라져 모든 레인을 덮음 (바깥 레인은 60%). 빔이 무지개색. 갈라진 빔과 거울 빔 피해 x${r1(LS.rbM)}`, ap: (s) => { s.rainbow = 1; s.prism *= LS.rbM; s.mir *= LS.rbM; } },
  scatter:  { name: '산란', d: (k) => `갈라진 빔에 맞은 적에게서 빛 조각이 튀어 둘레의 적 ${LS.scN}명에게 공격력의 ${r1(LS.sc * k * 100)}% 피해`, ap: (s, k) => { s.sct = LS.sc * k; } },
  gather:   { name: '모인 빛', d: (k) => `${LS.gaN}번째 발사마다 갈래가 모두 체력이 가장 많은 적에게 모여 터짐 (갈래마다 피해 x${r1(1 + LS.ga * k)}, 둘레 ${LS.gaR} 안의 적도 맞음)`, ap: (s, k) => { s.gth = 1 + LS.ga * k; } },
  meltb:    { name: '용융선', d: (k) => `빔이 지나간 레인 바닥에 2초간 달궈진 선이 남음. 선 위의 적은 초당 공격력의 ${pc(LS.melt * k)}% 피해`, ap: (s, k) => { s.melt = LS.melt * k; s.meltT += 2; } },
  ember:    { name: '잔열', d: (k) => `선 위를 지난 적에게 3초 화상 (초당 공격력의 ${pc(LS.emb * k)}%, 선을 벗어나도 남음)`, ap: (s, k) => { s.emb = LS.emb * k; } },
  vanish:   { name: '소멸', d: () => `이 무기의 빔·용융선·잔열로 체력 ${pc(LS.vap)}% 이하가 된 적은 즉시 증발 (보스는 ${pc(LS.vap * BOSS_PCT)}%)`, ap: (s) => { s.vap = LS.vap; } },
  frostb:   { name: '냉기 빔', d: (k) => `빔에 맞을 때마다 냉기 1겹. ${LS.chN}겹이면 ${r1(LS.chT * k)}초 얼어붙음 (보스는 절반)`, ap: (s, k) => { s.chl = LS.chT * k; } },
  frostsp:  { name: '서리 번짐', d: (k) => `냉기 겹이 있거나 언 적이 빔에 맞으면 둘레 ${LS.spR} 안의 적에게 냉기 1겹. 겹이 있던 적을 거쳐 ${k}번까지 번짐`, ap: (s, k) => { s.chSp = k; } },
  shatter:  { name: '얼음 파편', d: () => `얼어붙은 적이 빔에 맞으면 피해 +${pc(LS.shD)}%, 둘레 ${LS.shR} 안의 적에게 얼음 파편 (공격력의 ${pc(LS.shA)}%). 얼림은 그대로`, ap: (s) => { s.shat = 1; } },
  // 펄스 (T33h, 사용자와 정함 2026-12-09): 대폭발 / 공전 / 중력 / 물결. 수치는 PL 한곳
  novab:    { name: '초신성', d: (k) => `${NOVA_N}번째 파동마다 거대 파동: 파동 범위 x${r1(1.4 + PL.nvR * k)}, 피해 x${r1(1 + PL.nv * k)}, 최대 ${BIG_CAP}배 많은 적을 때림`, ap: (s, k) => { s.nova = 1 + PL.nv * k; s.novaR = 1.4 + PL.nvR * k; s.novaEvery = NOVA_N; } },
  echo:     { name: '이중 파동', d: (k) => `파동이 ${pc(PL.echo * k)}% 확률로 한 번 더 나감`, ap: (s, k) => { s.echo = PL.echo * k; } },
  twinstar: { name: '쌍성', d: () => `${TWIN_N}번째 파동마다 초신성이 터지고, 곧바로 한 번 더 터짐 (두 번째 피해 ${pc(PL.twM)}%)`, ap: (s) => { s.twinStar = PL.twM; s.novaEvery = TWIN_N; } },
  afterg:   { name: '잔광', d: () => `초신성의 파동 범위에 ${PL.haloT}초간 빛의 고리가 남아 초당 공격력의 ${pc(PL.halo)}% 피해 (최대 ${BIG_CAP}배 많은 적)`, ap: (s) => { s.halo = PL.halo; } },
  orbb:     { name: '위성 구체', d: (k) => `구체 ${k}개가 파동 범위 가장자리를 돌며 닿는 적에게 초당 공격력의 ${pc(PL.orb)}% 피해`, ap: (s, k) => { s.orbs = k; s.orbDps = PL.orb; } },
  reson:    { name: '공명', d: (k) => `파동이 나갈 때 구체마다 작은 파동 (반경 ${PL.rsR}, 공격력의 ${pc(PL.rs * k)}%)`, ap: (s, k) => { s.orbRs = PL.rs * k; } },
  meteor:   { name: '유성', d: () => `${PL.mtCd}초마다 구체 하나가 궤도를 벗어나 체력이 가장 많은 적에게 부딪혀 터진 뒤 돌아옴 (반경 ${PL.mtR}, 공격력의 ${pc(PL.mt)}%, 최대 ${BIG_CAP}배 많은 적)`, ap: (s) => { s.mt = PL.mt; } },
  fieldb:   { name: '역장', d: (k) => `무기 주변에 항상 켜진 넓은 역장 (파동 범위의 150%). 안의 적을 무기 앞으로 천천히 끌어 모으며 (초당 레인 폭의 ${PL.fldP * k}%, 보스는 절반) 초당 공격력의 ${pc(PL.fldD * k)}% 압착 피해`, ap: (s, k) => { s.fld = PL.fldP * k; s.fldDps = PL.fldD * k; } },
  well:     { name: '중력 우물', d: (k) => `역장 가운데에 모인 적은 파동·압착의 최대 타격 수와 따로 ${PL.wlN * k}명 더 맞음${PL.wlV ? ` (그 적이 받는 펄스 피해 +${pc(PL.wlV * k)}%)` : ''}`, ap: (s, k) => { s.wlN = PL.wlN * k; s.wlV = PL.wlV * k; } },
  collapse: { name: '붕괴', d: () => `${PL.clCd}초마다 역장이 한 점으로 오그라들어 안의 적을 모았다가 터뜨림 (반경 ${PL.clR}, 공격력의 ${pc(PL.cl)}%, 최대 ${BIG_CAP}배 많은 적. 보스는 절반 빠르기로 끌림)`, ap: (s) => { s.cl = PL.cl; } },
  antigrav: { name: '반중력', d: () => `웨이브 중 무기 칸을 두 번 누르면 (${PL.agCd}초마다) 파동 범위가 튀어 나감: 그 안의 적에게 공격력의 ${pc(PL.ag)}% 피해, 당구공처럼 날려 보냄 (보스는 무거움, 최대 ${BIG_CAP}배 많은 적). 서로 부딪힐 때마다 둘 다 최대 ${pc(PL.bk * PL.bkMax)}% 피해`, ap: (s) => { s.agCd = PL.agCd; } },
  buffer:   { name: '완충막', d: (k) => `파동 범위에 막. 막 안의 적이 기지에 닿으면 피해 -${pc(PL.bfR * k)}% (막이 겹쳐도 하나). 막을 뚫고 들어온 적은 ${pc(PL.bfS * k)}% 느려졌다가 ${PL.bfT}초에 걸쳐 ${pc(PL.bfI * k)}%로 풀림 (보스는 절반)`, ap: (s, k) => { s.bf = PL.bfR * k; s.bfS = PL.bfS * k; s.bfI = PL.bfI * k; } },
  guard:    { name: '방호막', d: (k) => `막 안의 적이 기지에 주는 피해를 보통 적 ${PL.gdN * k}마리만큼 막아 줌. 다 막으면 깨지며 막 안의 적에게 공격력의 ${pc(PL.gdD)}% 피해, ${PL.gdT}초 동안 다시 참`, ap: (s, k) => { s.gd = PL.gdN * k; } },
  timewarp: { name: '시간 왜곡', d: () => `${PL.twN}번째 파동마다 시간 물결 (역장 크기). 닿은 무기는 ${PL.twT}초 동안 공속 +${pc(PL.twA)}%, 액티브 쿨타임 ${pc(PL.twC)}% 빨리. 닿은 적은 ${pc(PL.twS)}% 느려지고 (보스는 절반) 보스는 능력 시계가 ${pc(PL.twB)}% 느리게`, ap: (s) => { s.tw = 1; } },
  ripple:   { name: '물결', d: (k) => `${PL.rwN}번째 파동마다 고리가 멈추지 않고 전장 위로 퍼져 나가며 지나가는 적에게 공격력의 ${pc(PL.rw * k)}% 피해 (멀어질수록 약해져 끝에서 ${pc(PL.rwEnd)}%, 최대 ${BIG_CAP}배 많은 적)`, ap: (s, k) => { s.rw = PL.rw * k; s.rwK = 1; } },
  rwmulti:  { name: '겹물결', d: (k) => `물결이 ${1 + k}겹으로 퍼짐 (뒤 고리 피해 ${pc(PL.rwM)}%)`, ap: (s, k) => { s.rwK = 1 + k; } },
  rwback:   { name: '되울림', d: () => `전장 끝에 닿은 물결이 튕겨 무기 쪽으로 내려오며 한 번 더 때림${PL.rtM !== 1 ? ` (피해 x${r1(PL.rtM)})` : ''}`, ap: (s) => { s.rwRet = PL.rtM; } },
  // 박격포 (T33i): 초토화 / 항공 지원 / 미사일 / 땅울림
  nukeb:    { name: '핵탄두', d: (k) => `웨이브 중 무기 칸을 두 번 누르면 가장 앞의 적에게 핵탄두를 쏨 (${MT.nkCd}초마다). 폭발 범위 x${r1(NUKE_R0 + MT.nkR * k)}, 피해 x${r1(1 + MT.nk * k)}, 최대 ${BIG_CAP}배 많은 적. 맞은 적은 3초 동안 초당 공격력의 ${pc(MT.nkB * k)}% 화상, ${MT.nkSt}초 기절 (보스는 절반)`, ap: (s, k) => { s.nuke = 1 + MT.nk * k; s.nukeR = NUKE_R0 + MT.nkR * k; s.nkCd = MT.nkCd; s.nkB = MT.nkB * k; } },
  shockw:   { name: '충격파', d: (k) => `핵탄두가 터지면 폭발 범위의 2배까지 충격파: 바깥의 적을 밀어내고 (보스는 절반) 공격력의 ${pc(MT.sw * k)}% 피해`, ap: (s, k) => { s.nShock = MT.sw * k; s.nShockKn = MT.swKn; } },
  reactor:  { name: '원자로', d: () => `핵탄두를 ${r1(MT.nkCd * MT.rx)}초마다 쏠 수 있음 (원래 ${MT.nkCd}초)`, ap: (s) => { s.nkCd *= MT.rx; } },
  fallout:  { name: '낙진', d: () => `핵탄두가 터진 자리에 낙진 구름이 ${MT.foT}초 동안 남아 위로 천천히 흘러가며 안의 적에게 초당 공격력의 ${pc(MT.fo)}% 피해 (최대 ${BIG_CAP}배 많은 적)`, ap: (s) => { s.fo = MT.fo; } },
  tacnuke:  { name: '전술핵', d: (k) => `${MT.tnN}번째 포탄마다 작은 핵 포탄: 폭발 범위 x${r1(MT.tnR)}, 피해 x${r1(1 + MT.tn * k)}, 최대 2배 많은 적`, ap: (s, k) => { s.tn = 1 + MT.tn * k; } },
  dud:      { name: '불발탄', d: (k) => `${MT.duN}번째 포탄마다 불발탄이 함께 떨어져 박힘 (${MT.duT}초, 최대 ${MT.duMx}개). 핵탄두가 터지면 모두 함께 폭발 (공격력의 ${pc(MT.du * k)}%)`, ap: (s, k) => { s.dud = MT.du * k; } },
  carpet:   { name: '융단 폭격', d: (k) => `포탄이 표적 레인을 따라 세로 한 줄로 떨어지는 3발로 나뉨. 한 발 피해 공격력의 ${pc(MT.cp + MT.cpK * k)}%, 폭발 범위 80% (핵탄두는 나뉘지 않음)`, ap: (s, k) => { s.carpet = 3; s.carpetD = MT.cp + MT.cpK * k; } },
  bombbay:  { name: '폭탄창', d: (k) => `융단 폭격 발수 +${MT.bay * k} (${3 + MT.bay * k}발)`, ap: (s, k) => { s.carpet += MT.bay * k; } },
  airstrike: { name: '공습', d: () => `${AIR_CD}초마다 폭격기가 레인마다 가장 앞의 적에게 1발 (빈 레인 몫은 다른 적에게). 폭발 범위 x${AIR_R}, 한 발 피해 공격력의 ${pc(MT.air)}%, 최대 ${BIG_CAP}배 많은 적을 때림`, ap: (s) => { s.air = MT.air; } },
  missile:  { name: '추적탄', d: (k) => `포탄이 표적을 따라가는 미사일로 바뀜 (빗나가지 않음). 공격 속도 +${pc(MT.ms * k)}%`, ap: (s, k) => { s.msl = 1; s.ratePct += MT.ms * k; } },
  mirv:     { name: '분리 탄두', d: (k) => `착탄 직전에 소형 탄두 ${MT.mv * k}개가 갈라져 주변의 다른 적에게 날아감 (피해 공격력의 ${pc(MT.mvD)}%, 폭발 범위 50%)`, ap: (s, k) => { s.mirv = MT.mv * k; s.mirvD = MT.mvD; } },
  twinm:    { name: '쌍발', d: () => `미사일 2발 동시 발사. 둘째는 다른 적을 노림 (피해 ${pc(MT.tw)}%)`, ap: (s) => { s.mslTwin = MT.tw; } },
  crackb:   { name: '균열탄', d: (k) => `포탄이 터진 자리에서 땅이 여러 갈래로 갈라지며 (길이 합 약 ${MT.ckL}) 닿는 적에게 그 포탄 피해의 ${pc(MT.ck * k)}%`, ap: (s, k) => { s.ck = MT.ck * k; } },
  aftersh:  { name: '여진', d: (k) => `균열이 다 뻗고 ${MT.asT}초 뒤 균열 전체가 한 번 더 솟구쳐 위의 적에게 균열 피해의 ${pc(MT.as * k)}%`, ap: (s, k) => { s.as = MT.as * k; } },
  softgr:   { name: '갈라진 땅', d: (k) => `균열이 ${r1(MT.ckST)}초 더 남고, 균열 위의 적이 ${pc(MT.ckS * k)}% 느려짐 (보스는 절반)`, ap: (s, k) => { s.ckS = MT.ckS * k; } },
  pillar:   { name: '돌기둥', d: (k) => `균열이 다 뻗으면 끝마다 (최대 ${MT.plN}곳) 바위가 솟아 적을 밀어 올림 (그 포탄 피해의 ${pc(MT.pl * k)}%)`, ap: (s, k) => { s.pil = MT.pl * k; } },
  bigquake: { name: '대지진', d: () => `${MT.eqCd}초마다 전장 전체가 흔들려 모든 적이 ${MT.eqSt}초 기절 (보스는 절반)하고, 기지에 가까운 적부터 최대 ${BIG_CAP}배 많은 적에게 공격력의 ${pc(MT.eq)}% 피해`, ap: (s) => { s.eq = MT.eq; } },
  delayf:   { name: '지연 신관', d: () => `포탄이 땅에 박혔다가 ${MT.dlT}초 뒤 터짐: 폭발 범위 x${r1(MT.dlR)}, 피해 x${r1(MT.dlM)} (균열도 그만큼 셈. 공습·분리 탄두는 그대로)`, ap: (s) => { s.dl = 1; } },
  // 전격기 (T33j): 폭풍 / 갈래 번개 / 전깃줄 / 떠돌이 번개. 수치는 TS 한곳
  thunderb: { name: '낙뢰', d: (k) => `3번째 공격마다 무작위 적 ${k}마리에게 낙뢰 (피해 공격력의 ${pc(TS.th)}%)`, ap: (s, k) => { s.th = k; s.thD = TS.th; } },
  efield:   { name: '전기장', d: (k) => `낙뢰 자리에 ${EF_T}초간 전기장 (반경 ${EF_R}). 안의 적은 초당 공격력의 ${pc(TS.ef * k)}% 피해`, ap: (s, k) => { s.efD = TS.ef * k; } },
  cloud:    { name: '먹구름', d: () => `전장 위의 먹구름이 1초마다 무작위 적 1마리에게 낙뢰 (피해 공격력의 ${pc(TS.cl)}%, 전기장도 남김)`, ap: (s) => { s.cloud = TS.cl; } },
  chainb:   { name: '연쇄 증폭', d: (k) => `연쇄 +${TS.ch * k}, 넘어갈 때마다 피해 x${TS.cd} (원래 x0.8). 연쇄가 길수록 번개의 뿌리 쪽이 굵어짐`, ap: (s, k) => { s.chain += TS.ch * k; s.chainF = TS.cd; } },
  multid:   { name: '다중 방전', d: (k) => `처음 노리는 적 +${k} (각각 연쇄, 더한 번개의 피해 ${pc(TS.md)}%)`, ap: (s, k) => { s.multi += k; s.multiD = Math.max(s.multiD, TS.md); } },
  stepup:   { name: '승압', d: () => `연쇄로 넘어갈 때 피해가 x${TS.up}로만 줄어듦 (연쇄 증폭 x${TS.cd})`, ap: (s) => { s.chainF = TS.up; } },
  arcb:     { name: '전류 사슬', d: (k) => `연쇄된 적 사이에 전기 줄이 1초 남음 (적을 따라 움직임). 줄에 닿는 적은 초당 공격력의 ${pc(TS.arc * k)}% 피해`, ap: (s, k) => { s.arc = TS.arc * k; s.arcT = 1; } },
  longarc:  { name: '긴 방전', d: (k) => `줄 유지 +${r1(TS.laT * k)}초, 줄이 닿는 폭 +${pc(TS.laW * k)}%, 줄 피해 +${pc(TS.la * k)}%`, ap: (s, k) => { s.arcT += TS.laT * k; s.arcW = 1 + TS.laW * k; s.arc *= 1 + TS.la * k; } },
  hvarc:    { name: '고압 방전', d: () => `줄 피해 ${r1(1 + TS.hv)}배. 줄이 사라질 때 줄을 따라 방전해 닿아 있던 적에게 줄 피해 1초어치`, ap: (s) => { s.arcHv = TS.hv; } },
  ballb:    { name: '구전', d: (k) => `4번째 공격마다 천천히 떠가는 번개 구체를 표적 쪽으로 띄움 (4초). 닿는 적은 초당 공격력의 ${pc(TS.ball * k)}% 피해`, ap: (s, k) => { s.ball = TS.ball * k; s.ballR = 46; s.ballT = 4; } },
  spark:    { name: '스파크', d: (k) => `구체가 ${TS.spCd}초마다 가까운 적 하나에게 작은 번개를 튀김 (피해 공격력의 ${pc(TS.sp * k)}%)`, ap: (s, k) => { s.spark = TS.sp * k; } },
  static:   { name: '정전기', d: (k) => `구체에 닿은 적은 ${TS.stT}초 동안 번개를 ${pc(TS.st * k)}% 더 아프게 맞음`, ap: (s, k) => { s.stc = TS.st * k; } },
  rebound:  { name: '번개 되받기', d: (k) => `전격기의 번개가 구체에 닿으면 구체가 사방으로 방전 (둘레 ${TS.rbR}, 공격력의 ${pc(TS.rb * k)}%, 구체마다 ${TS.rbCd}초에 한 번)`, ap: (s, k) => { s.reb = TS.rb * k; } },
  twinball: { name: '쌍구전', d: () => `${BALL_N2}번째 공격마다 구체 2개 (하나의 피해 ${pc(BALL_TW)}%)가 좌우로 갈라져 나가고, 사라질 때 크게 터짐 (반경 ${BALL_BOOM_R}, 공격력의 ${pc(TS.tw)}%, ${BALL_STUN}초 기절 (보스는 절반), 최대 ${BIG_CAP}배 많은 적)`, ap: (s) => { s.ballTwin = 1; s.ball *= BALL_TW; s.ballBoom = TS.tw; } },
  devour:   { name: '탐식 구체', d: () => `구체에 닿은 채 쓰러진 적 하나마다 구체 크기 +${pc(TS.dvR)}% (최대 ${TS.dvMx}배), 남는 시간 +${TS.dvT}초 (최대 +${TS.dvTx}초)`, ap: (s) => { s.devour = 1; } },
  // 저격포 (T33k): 연쇄 처치 / 표적 / 겹쳐 쏘기 / 탐지. 수치는 RL 한곳
  overkill: { name: '과잉 살상', d: (k) => `적을 처치하면 남은 피해가 다음으로 체력이 많은 적에게 넘어감 (최대 ${k}회, 적어도 공격력의 ${pc(RL.okM * k)}%)`, ap: (s, k) => { s.carry = k; s.carryMin = RL.okM * k; } },
  relay:    { name: '증폭 전달', d: (k) => `넘어갈 때마다 넘어가는 피해 +${pc(RL.ry * k)}%`, ap: (s, k) => { s.carryAmp = RL.ry * k; } },
  streak:   { name: '연속 사냥', d: () => `한 발에 잡을 수 있는 적부터 노림. 저격으로 처치하면 다음 저격 대기 -${pc(RL.stk)}%, 이어서 처치할수록 -${Math.round(RL.stk * RL.stkF * 100)}%, -${Math.round(RL.stk * RL.stkF * RL.stkF * 100)}%…로 줄어듦 (못 잡으면 처음부터)`, ap: (s) => { s.stk = RL.stk; s.stkF = RL.stkF; } },
  trail:    { name: '탄흔', d: (k) => `저격탄이 지나간 길의 적도 그 저격 피해의 ${pc(RL.tr * k)}%를 받음`, ap: (s, k) => { s.trl = RL.tr * k; } },
  laserm:   { name: '조준 레이저', d: (k) => `붉은 레이저로 표적을 고정해 죽을 때까지 노림. 저격할 때마다 겹 1 (최대 ${MARK_MAX}겹), 저격 피해 +겹수 x ${pc(RL.mk * k)}%. 고정한 적이 죽으면 체력이 가장 많은 적으로 옮겨 가며 겹의 ${pc(RL.mx)}%를 이어받음`, ap: (s, k) => { s.mkD = RL.mk * k; s.mkXfer = RL.mx; } },
  markv:    { name: '표식', d: (k) => `고정한 적은 모든 무기에게 받는 피해 +겹수 x ${pc(RL.mv * k)}%`, ap: (s, k) => { s.mkV = RL.mv * k; } },
  crack:    { name: '균열', d: () => `${MARK_MAX}겹이 된 적에 금이 가 저격이 맞을 때마다 최대 체력의 ${pc(RL.ckP)}%를 더 깎음 (보스는 ${pc(RL.ckP * BOSS_PCT)}%, 한 발에 공격력의 ${pc(RL.ckY)}%까지). 고정한 적이 쓰러지면 금이 번져 다음 표적이 겹을 모두 이어받음`, ap: (s) => { s.crk = RL.ckP; s.crkY = RL.ckY; s.mkXfer = 1; } },
  burst:    { name: '점사', d: (k) => `저격이 같은 적에게 ${BURST_GAP}초 뒤 1발 더 (피해 ${pc(RL.bs0 + RL.bs * k)}%). 표적이 죽었으면 체력이 가장 많은 적에게`, ap: (s, k) => { s.bst = 1; s.bstD = RL.bs0 + RL.bs * k; } },
  twinsn:   { name: '이중 저격', d: (k) => `저격 직후 체력이 두 번째로 많은 적도 저격 (피해 ${pc(RL.tw * k)}%)`, ap: (s, k) => { s.twin = RL.tw * k; } },
  multiaim: { name: '다중 조준', d: () => `${RL.maN}번째 저격마다 체력이 많은 적 ${RL.maK}명에게 조준 표시가 하나씩 붙었다가 저격과 함께 한꺼번에 쏨 (한 발 피해 ${pc(RL.ma)}%)`, ap: (s) => { s.ma = RL.ma; } },
  beacon:   { name: '표지기', d: (k) => `${RL.bcCd}초마다 저격 표적의 조금 앞 바닥에 표지기를 박음 (${RL.bcT}초, 반경 ${RL.bcR}). 원 안의 적은 모든 무기에게 ${k >= RL.bcAll ? '받는 공격이 모두 치명타' : `받는 치명타 확률 +${pc(RL.bcC * k)}%p`}${RL.bcD ? `, 치명타 피해 +${pc(RL.bcD * k)}%p` : ''}`, ap: (s, k) => { s.bcC = RL.bcC * k; s.bcD = RL.bcD * k; s.bcA = k >= RL.bcAll ? 1 : 0; } },
  bwatch:   { name: '감시 사격', d: (k) => `표지기가 ${RL.bwCd}초마다 원 안에서 체력이 가장 많은 적을 쏨 (피해 공격력의 ${pc(RL.bw * k)}%)`, ap: (s, k) => { s.bw = RL.bw * k; } },
  bboom:    { name: '임계 폭발', d: () => `표지기가 사라질 때 터짐 (반경 x${r1(RL.bbR)}, 공격력의 ${pc(RL.bb)}%, 최대 ${BIG_CAP}배 많은 적). 그동안 원 안에서 난 치명타 하나마다 폭발 피해 +${pc(RL.bbK)}% (최대 ${RL.bbN}개)`, ap: (s) => { s.bb = RL.bb; } },
  // 산성 분사기 (T33l): 녹아내림 / 궂은 날씨 / 침식 / 살아 있는 산. 수치는 AC 한곳
  strongac: { name: '강한 산', d: (k) => `부식 겹당 받는 피해 +${pc(AC.sa * k)}%p (원래 ${pc(CORR_K)}%)`, ap: (s, k) => { s.aVuln += AC.sa * k; } },
  dsvb:     { name: '용해', d: (k) => `웅덩이 안에서 체력이 ${pc(AC.dsv * k)}% 이하가 된 적을 바로 녹임 (보스는 ${pc(AC.dsv * k * BOSS_PCT)}%). 녹을 때 튄 산이 둘레의 적에게 부식 ${AC.dsN}겹`, ap: (s, k) => { s.dsv = AC.dsv * k; } },
  wangsu:   { name: '왕수', d: () => `웨이브 중 무기 칸을 두 번 누르면 왕수를 부채꼴로 흩뿌림 (${AC.wsCd}초마다). 체력이 50% 이상인 적 최대 ${AC.wsN}명에게 최대 체력의 ${pc(AC.wsP)}% 피해 (보스는 ${pc(AC.wsP * AC.wsB)}%)`, ap: (s) => { s.ws = 1; } },
  rainb:    { name: '산성비', d: (k) => `${RAIN_CD}초마다 적이 가장 많은 레인 전체에 3초간 산성비. 비 맞는 적은 초당 공격력의 ${pc(AC.rain * k)}% 피해를 받고 부식이 ${AC.rcf}배 빨리 쌓임 (최대 ${BIG_CAP}배 많은 적)`, ap: (s, k) => { s.rain = AC.rain * k; s.rainT = 3; } },
  downpour: { name: '폭우', d: () => `산성비가 2레인에 동시에 내리고, 비가 오는 동안 웅덩이가 고여 커짐 (그친 뒤 ${PUD_DRY}초 동안 말라 줄어듦). 비 피해 x${r1(AC.dp)}`, ap: (s) => { s.rain2 = 1; s.rain *= AC.dp; } },
  stickac:  { name: '끈적한 산', d: (k) => `웅덩이 위의 적이 ${pc(AC.sl * k)}% 느려짐 (보스는 절반)`, ap: (s, k) => { s.aSlow = Math.max(s.aSlow, AC.sl * k); } },
  expose:   { name: '약점 노출', d: (k) => `부식된 적은 모든 무기의 치명타 확률이 겹마다 +${pc(AC.xp * k)}%p`, ap: (s, k) => { s.xp = AC.xp * k; } },
  blob:     { name: '점액 덩이', d: (k) => `산성 웅덩이 ${AC.bN}개마다 점액 덩이가 기어 나와 가까운 적에게 달라붙음 (${AC.bT}초, 무기마다 ${AC.bMax}개까지). 붙은 적은 부식 ${CORR_MAX}겹이 유지되고 ${pc(AC.bSl)}% 느려지며 초당 공격력의 ${pc(AC.bD * k)}% 피해. 붙은 적이 쓰러지면 가까운 적에게 뜀`, ap: (s, k) => { s.blob = AC.bD * k; } },
  breed:    { name: '번식', d: (k) => `덩이가 붙은 적이 쓰러지면 ${pc(AC.brP * k)}% 확률로 덩이가 하나 더 생김`, ap: (s, k) => { s.breed = AC.brP * k; } },
  blobpop:  { name: '터지는 점액', d: (k) => `시간이 다 된 덩이가 터져 둘레 ${AC.ppR} 안의 적에게 공격력의 ${pc(AC.pp * k)}% 피해를 주고 작은 웅덩이를 남김 (${AC.ppT}초)`, ap: (s, k) => { s.pop = AC.pp * k; } },
  kingb:    { name: '대왕 점액', d: () => `덩이 ${AC.kN}개가 모이면 대왕 점액으로 합쳐져 체력이 가장 많은 적(보스 포함)을 덮침 (${AC.kT}초). 덮친 적은 받는 모든 피해 +${pc(AC.kV)}%, 붙은 피해 x${AC.kM}, 1초마다 둘레 ${AC.kR} 안의 적에게 공격력의 ${pc(AC.kD)}% 피해 (최대 ${BIG_CAP}배 많은 적)`, ap: (s) => { s.king = 1; } },
  vital:    { name: '급소', d: (k) => `부식이 ${CORR_MAX}겹인 적은 모든 무기의 치명타 피해 +${pc(AC.vt * k)}%p`, ap: (s, k) => { s.vt = AC.vt * k; } },
};
// 노드 (T33a): id, 최대 랭크 max, 한 랭크 점수 cost, 부모 par (없으면 가지의 앞 노드, 가지 첫 노드는 null = 진화 문장에서 바로),
//   택일 묶음 alt (같은 alt 끼리 하나에 1점이라도 찍으면 나머지는 그 판 내내 잠김). 설계서 docs/evolution2.md 2절
const SN = (id, max, cost, o) => Object.assign({ id, nw: NEWSK[id], max, cost: cost || 1 }, o);
// 가지: 이름, 노드 목록(부모가 앞에 오게), 세기 배율(sc, 노드에 따로 주지 않았으면). 배율은 tools/balance_log.md 에 기록한다
const LINE = (name, nodes, sc) => { nodes.forEach((n) => { if (n.sc == null) n.sc = sc == null ? 1 : sc; }); return { name, nodes }; };
// 나무: 가지(= 형태) 목록 -> { br: [{name, root, ids, nodes}], nodes, by: {id: 노드}, all (적용 순서) }. 노드에 가지 br, 깊이 dp(1 = 문장 바로 위), 자식 kids 를 단다
// 형태 하나에 뿌리가 둘일 수 있다: 본 가지 + 곁가지 (곁가지의 첫 노드는 par: null)
// hold: 지금 게임에서 찍을 수 없는 가지 (br·nodes 에는 없고 by·all 에만 있음. SK_HOLD)
function TREE(lines, hold) {
  const nodes = [], by = {}, all = [];
  lines.concat(hold || []).forEach((L, bi) => {
    let prev = null;
    for (const n of L.nodes) {
      if (n.par === undefined) n.par = prev;
      if (n.par != null && !by[n.par]) throw new Error('스킬 노드 부모가 앞에 없음: ' + n.id);
      if (by[n.id]) throw new Error('스킬 노드 id 중복: ' + n.id);
      n.br = bi < lines.length ? bi : -1; n.dp = n.par == null ? 1 : by[n.par].dp + 1; n.kids = [];
      if (n.par != null && n.br >= 0) by[n.par].kids.push(n.id);
      if (n.br >= 0) nodes.push(n);
      all.push(n); by[n.id] = n; prev = n.id;
    }
  });
  return { br: lines.map((L) => ({ name: L.name, root: L.nodes[0].id, ids: L.nodes.map((n) => n.id), nodes: L.nodes })), nodes, by, all };
}
// 무기별 형태 둘 (T53c, 사용자와 정함 2026-12-22. 설계서 docs/overhaul.md 1절). 노드의 효과는 docs/evolution2.md 5절
// 50강에서 둘 중 하나로 진화하고(w.form = 0·1), 그 형태의 노드만 찍을 수 있다
// 점수 (사용자 2026-12-22): 받는 포인트는 10, 형태마다 약 14점이라 다 못 찍고 고른다. 남는 포인트가 없게 1점짜리 랭크의 합(큰 노드 뒤에 있는 것과 택일은 빼고)이
//   10 이상이어야 한다: 큰 노드(2~3점)를 안 찍어도 늘 1점씩 쓸 데가 있다 (검사 evo_test.js 1b)
const SIDE = { par: null };   // 곁가지의 첫 노드
const SKILLS0 = {
  blaster: [LINE('탄막', [SN('gatling', 3), SN('spray', 3), SN('heatw', 1, 3, { alt: 'bA' }), SN('endless', 1, 3, { par: 'spray', alt: 'bA' }), SN('lastbelt', 2, 1, { par: 'spray' }), SN('tracer', 3, 1, SIDE)]),
            LINE('기폭', [SN('stick', 3), SN('pfspread', 2), SN('uboom', 3), SN('pfmove', 1, 3, { par: 'pfspread' }), SN('deepst', 3, 1, { par: 'stick' })])],
  shotgun: [LINE('강타', [SN('slugb', 3), SN('twoshot', 2), SN('homer', 1, 3), SN('clash', 3, 1, { par: 'slugb' }), SN('pointbl', 3, 1, SIDE)]),
            LINE('함정', [SN('mineb', 3), SN('quickm', 2), SN('chainm', 3), SN('clay', 1, 3, { par: 'quickm' }), SN('bait', 3, 1, { par: 'mineb' })])],
  laser:   [LINE('끈질긴 빛', [SN('holdb', 3), SN('always', 1, 3), SN('overload', 1, 3), SN('lens', 2, 1, { par: 'holdb' }), SN('thickb', 3, 1, SIDE), SN('dazzle', 2)]),
            LINE('프리즘', [SN('prismb', 3), SN('mirror', 2), SN('rainbow', 1, 3), SN('scatter', 3, 1, { par: 'prismb' }), SN('gather', 3, 1, { par: 'prismb' })])],
  pulse:   [LINE('특이점', [SN('fieldb', 3), SN('well', 2), SN('collapse', 1, 3, { alt: 'pG' }), SN('antigrav', 1, 3, { par: 'well', alt: 'pG' }), SN('novab', 3, 1, SIDE), SN('echo', 2)]),
            LINE('보루', [SN('buffer', 3), SN('guard', 2), SN('timewarp', 1, 3), SN('ripple', 3, 1, SIDE), SN('rwmulti', 2)])],
  mortar:  [LINE('초토화', [SN('nukeb', 3), SN('shockw', 2), SN('reactor', 1, 3, { alt: 'mA' }), SN('fallout', 1, 3, { par: 'shockw', alt: 'mA' }), SN('dud', 3, 1, { par: 'nukeb' }), SN('tacnuke', 3, 1, SIDE)]),
            LINE('땅울림', [SN('crackb', 3), SN('aftersh', 2), SN('bigquake', 1, 3, { alt: 'mB' }), SN('delayf', 1, 3, { par: 'aftersh', alt: 'mB' }), SN('softgr', 3, 1, { par: 'crackb' }), SN('pillar', 3, 1, { par: 'crackb' })])],
  tesla:   [LINE('갈래 번개', [SN('chainb', 3), SN('multid', 2), SN('stepup', 1, 3), SN('arcb', 3, 1, SIDE), SN('longarc', 2)]),
            LINE('떠돌이 번개', [SN('ballb', 3), SN('spark', 2), SN('twinball', 1, 3, { alt: 'tA' }), SN('devour', 1, 3, { par: 'spark', alt: 'tA' }), SN('static', 3, 1, { par: 'ballb' }), SN('rebound', 3, 1, { par: 'ballb' })])],
  rail:    [LINE('표적', [SN('laserm', 3), SN('markv', 2), SN('crack', 1, 3), SN('burst', 3, 1, SIDE), SN('beacon', 3, 1, SIDE)]),
            LINE('연쇄 처치', [SN('overkill', 3), SN('relay', 2), SN('streak', 1, 3), SN('twinsn', 3, 1, SIDE), SN('trail', 3, 1, SIDE)])],
  acid:    [LINE('녹아내림', [SN('strongac', 3), SN('dsvb', 2), SN('wangsu', 1, 3), SN('expose', 3, 1, SIDE), SN('vital', 2)]),
            LINE('살아 있는 산', [SN('blob', 3), SN('breed', 2), SN('kingb', 1, 3), SN('blobpop', 3, 1, { par: 'blob' }), SN('stickac', 3, 1, SIDE)])],
};
// 형태에 들지 않은 예전 가지. 게임에서는 찍을 수 없고 기구와 검사만 남아 있다
//   지원 사격은 새 무기 드론(T53c4), 폭풍·궂은 날씨는 새 무기 구름(T53c5)의 재료. 나머지는 T53c2 에서 코드째 지운다 (태그 before-overhaul 에 남음)
const SK_HOLD = {
  blaster: [LINE('지원 사격', [SN('turret', 3), SN('twinturr', 1, 2), SN('drone', 1, 3, { alt: 'bB' }), SN('volley', 1, 3, { par: 'twinturr', alt: 'bB' })])],
  shotgun: [LINE('용의 숨결', [SN('flameb', 3), SN('sea', 2), SN('dragon', 1, 3)])],
  laser:   [LINE('달군 바닥', [SN('meltb', 3), SN('ember', 2), SN('vanish', 1, 3)]),
            LINE('냉동 광선', [SN('frostb', 3), SN('frostsp', 2), SN('shatter', 1, 3)])],
  pulse:   [LINE('대폭발', [SN('twinstar', 1, 3, { par: 'echo', alt: 'pA' }), SN('afterg', 1, 3, { par: 'echo', alt: 'pA' })]),
            LINE('공전', [SN('orbb', 3), SN('reson', 2), SN('meteor', 1, 3)]),
            LINE('파문', [SN('rwback', 1, 3, { par: 'rwmulti' })])],
  mortar:  [LINE('항공 지원', [SN('carpet', 3), SN('bombbay', 1, 3), SN('airstrike', 1, 3)]),
            LINE('미사일', [SN('missile', 3), SN('mirv', 2), SN('twinm', 1, 3)])],
  tesla:   [LINE('폭풍', [SN('thunderb', 3), SN('efield', 2), SN('cloud', 1, 3)]),
            LINE('전깃줄', [SN('hvarc', 1, 3, { par: 'longarc' })])],
  rail:    [LINE('겹쳐 쏘기', [SN('multiaim', 1, 3, { par: 'burst' })]),
            LINE('탐지', [SN('bwatch', 2, 1, { par: 'beacon' }), SN('bboom', 1, 3)])],
  acid:    [LINE('궂은 날씨', [SN('rainb', 3), SN('downpour', 1, 3)])],
};
const SKILLS = {};
for (const t in SKILLS0) SKILLS[t] = TREE(SKILLS0[t], SK_HOLD[t]);
function skName(n) { return n.nw.name; }
function skDesc(n, k) { return n.nw.d(k, n.sc); }
function skApply(s, n, k) { if (k > 0) n.nw.ap(s, k, n.sc); }
// 찍은 랭크는 노드 id 로 w.sk = {id: 랭크} (T33a). 적용은 나무의 노드 순서(부모 먼저)
function applySkills(w, s) {
  const tree = SKILLS[w.type], rk = w.sk;
  if (!tree || !rk) return;
  for (const n of tree.all) skApply(s, n, rk[n.id] || 0);
}
const SK_TOTAL = 1 + (CFG.skEnd - CFG.evoLv) / CFG.skEvery;   // 받을 수 있는 스킬 포인트 모두 (10)
function skEarn(lv) { return 1 + Math.floor(Math.max(0, Math.min(lv, CFG.skEnd) - CFG.evoLv) / CFG.skEvery); }   // lv 강에 이른 진화 무기가 받은 포인트
function formOf(w) { return w && w.evo && w.form != null && SKILLS[w.type] ? SKILLS[w.type].br[w.form] : null; }   // 진화한 형태 (도구가 형태 없이 진화시킨 무기는 null)
function skillPoints(w) {
  let spent = 0; const tree = SKILLS[w.type];
  if (w.sk && tree) for (const n of tree.all) spent += (w.sk[n.id] || 0) * n.cost;
  const total = w.evo ? (w.skp || 0) : 0;
  return { total, spent, left: total - spent };
}
function skillRank(w, id) { return w.evo && w.sk ? w.sk[id] || 0 : 0; }
// 아직 쓸 데가 있는 남은 포인트 (형태를 다 찍었으면 0: 버튼 빛·포인트 연출에 쓴다)
function skLeft(w) {
  const l = skillPoints(w).left, f = formOf(w); if (!(l > 0) || !f) return Math.max(0, l);
  return f.ids.some((id) => { const i = skillInfo(w, id); return i.rank < i.max && i.reason !== 'alt'; }) ? l : 0;
}
// 택일 묶음에서 다른 노드에 이미 찍었는가 (그 노드 id, 없으면 null)
function skAltTaken(w, n) {
  if (!n.alt) return null;
  for (const m of SKILLS[w.type].all) if (m !== n && m.alt === n.alt && skillRank(w, m.id) > 0) return m.id;
  return null;
}
// 노드 상태: {node, id, name, rank, max, cost, locked, can, reason ('form' 다른 형태의 노드 | 'lock' 앞 노드 덜 찍음 | 'alt' 택일로 잠김 | 'max' | 'points'), alt (잠그게 한 노드 id)}
function skillInfo(w, id) {
  const n = SKILLS[w.type].by[id], rank = skillRank(w, id);
  const o = { node: n, id, name: skName(n), rank, max: n.max, cost: n.cost, locked: false, can: false, reason: '', alt: null };
  const p = n.par != null ? SKILLS[w.type].by[n.par] : null, a = skAltTaken(w, n);
  if (w.form != null && n.br !== w.form) { o.locked = true; o.reason = 'form'; }
  else if (a) { o.locked = true; o.reason = 'alt'; o.alt = a; }
  else if (p && skillRank(w, p.id) < p.max) { o.locked = true; o.reason = 'lock'; }
  else if (rank >= n.max) o.reason = 'max';
  else if (skillPoints(w).left < n.cost) o.reason = 'points';
  else o.can = true;
  return o;
}
function skillText(w, id, rank) { return rank <= 0 ? '' : skDesc(SKILLS[w.type].by[id], rank); }
function skillUp(slot, id) {
  const w = S.slots[slot];
  if (!w || !w.evo || S.over) return { ok: false, reason: 'none' };
  if (!SKILLS[w.type].by[id]) return { ok: false, reason: 'none' };
  const i = skillInfo(w, id);
  if (!i.can) return { ok: false, reason: i.reason };
  if (!w.sk) w.sk = {};
  w.sk[id] = (w.sk[id] || 0) + 1; dirty(w);
  return { ok: true, rank: w.sk[id] };
}
// 측정·검사 도구용: 가지 l 의 노드들(목록 순서)에 랭크를 차례로 넣는다 (예전 w.sk[l] = [뿌리, 윗단, 궁극])
function skLine(w, l, ranks) {
  if (!w.sk || Array.isArray(w.sk)) w.sk = {};
  SKILLS[w.type].br[l].ids.forEach((id, t) => { const r = ranks[t] || 0; if (r) w.sk[id] = r; else delete w.sk[id]; });
  dirty(w); return w.sk;
}
function skLines(w, lines) { w.sk = {}; lines.forEach((r, l) => { if (r && SKILLS[w.type].br[l]) skLine(w, l, r); }); return w.sk; }   // 없는 가지는 건너뜀 (가지 수가 무기마다 다름, T33g)
// T53c 앞의 저장(진화하면 0강부터 다시 세던 무기): 단계를 이어 세는 값으로 (공격력은 같다), 형태는 가장 많이 찍은 가지로 정하고 스킬은 다시 찍는다
function formFix(w) {
  if (!w || w.kind !== 'w' || !w.evo || w.form != null) return;
  const T = SKILLS[w.type], pt = T.br.map((b) => b.ids.reduce((a, id) => a + ((w.sk && w.sk[id]) || 0) * T.by[id].cost, 0));
  w.form = pt[1] > pt[0] ? 1 : 0; w.lv += CFG.maxLv; w.hi = w.lv; w.skp = SK_TOTAL; w.sk = {}; dirty(w);
}
// 못 읽는 스킬 저장(예전 줄 배열, 없는 노드 id, 다른 형태의 노드)은 버린다
function skClean(w) {
  if (!w || w.kind !== 'w' || !w.sk) return;
  const by = SKILLS[w.type] && SKILLS[w.type].by;
  if (Array.isArray(w.sk) || !by) { w.sk = {}; dirty(w); return; }
  for (const id in w.sk) if (!by[id] || (w.form != null && by[id].br !== w.form) || !(w.sk[id] > 0)) { delete w.sk[id]; dirty(w); }
}
function canEvolve(slot) {
  const w = S && S.slots[slot], cost = CFG.evoCost, have = goldCount();
  const o = { ok: false, reason: '', cost, have };
  if (!w) o.reason = 'none';
  else if (w.evo) o.reason = 'evo';
  else if (w.lv < CFG.evoLv) o.reason = 'lv';
  else if (S.over || S.pendingAug || S.pendingPact || S.fcP) o.reason = 'busy';
  else if (have < cost) o.reason = 'gold';
  else o.ok = true;
  return o;
}
// form: 0·1 (SKILLS[종류].br 의 번호). 단계·파츠·증강은 그대로 이어지고, 그 단계까지의 스킬 포인트를 받는다
function evolve(slot, form) {
  const c = canEvolve(slot); if (!c.ok) return c;
  const w = S.slots[slot];
  if (!SKILLS[w.type].br[form]) return Object.assign(c, { ok: false, reason: 'form' });
  payGold(CFG.evoCost);
  w.evo = true; w.form = form; w.hi = Math.max(w.hi || 0, w.lv); w.skp = skEarn(w.lv); w.sk = {};
  dirty(w); S.slotDirty = true;
  return { ok: true, cost: CFG.evoCost, have: goldCount(), form };
}
// 바깥 요인(도박사, 예전 방식의 부식)으로 진화한 무기가 n단계를 잃는다. 진화한 단계 아래로는 내려가지 않는다. 반환: 잃은 단계
function evoLose(w, n) {
  const to = Math.max(Math.min(w.lv, CFG.evoLv), w.lv - n), d = w.lv - to;
  w.hi = Math.max(w.hi || 0, w.lv); w.lv = to; dirty(w);
  return d;
}

/* ---------- 적 ---------- */
const ENEMIES = {
  basic:  { hp: 20,  speed: 0.068, r: 19, leak: 3,  gold: 2 },
  runner: { hp: 11,  speed: 0.128, r: 15, leak: 2,  gold: 2 },
  swarm:  { hp: 6,   speed: 0.088, r: 10, leak: 1,  gold: 1 },
  heavy:  { hp: 75,  speed: 0.04,  r: 27, leak: 6,  gold: 7 },
  giant:  { hp: 450, speed: 0.024, r: 60, leak: 25, gold: 60, boss: true, name: '거대체', hint: '크고 단단합니다', tip: ['크고 단단함', '화력 집중'] },
  split:  { hp: 300, speed: 0.029, r: 52, leak: 15, gold: 45, boss: true, name: '분열체', hint: '죽으면 셋으로 갈라집니다', tip: ['죽으면 셋 분열', '대형 적 셋 대비'] },
  summon: { hp: 320, speed: 0.026, r: 50, leak: 20, gold: 50, boss: true, name: '소환체', hint: '졸개를 계속 불러냅니다', tip: ['졸개를 계속 소환', '범위 공격 추천'] },
  jammer: { hp: 340, speed: 0.027, r: 52, leak: 22, gold: 55, boss: true, name: '봉쇄체', hint: '무기 칸을 잠급니다', tip: ['무기 칸을 잠금', '무기를 옮기세요'] },
  shield: { hp: 300, speed: 0.027, r: 52, leak: 22, gold: 55, boss: true, name: '방패체', hint: '정면 공격을 막습니다', tip: ['정면 공격 막음', '옆 레인 무기로'] },
  corrode: { hp: 340, speed: 0.026, r: 52, leak: 22, gold: 60, boss: true, name: '부식체', hint: '예고한 칸의 무기 강화 단계를 5 낮춥니다. 0 아래로 내려가면 무기가 사라집니다', tip: ['강화 단계 -5', '예고 칸 무기 이동'] },
};
// T11 에 더한 보스. 열거되지 않는 속성으로 둔다 (벤치의 보정 캐시가 ENEMIES 전체를 해시하므로, 넣어도 예전 캐시가 그대로 맞게. 도움말은 BOSS_IDS 를 쓴다)
Object.defineProperty(ENEMIES, 'charge', { enumerable: false, value: { hp: 280, speed: 0.022, r: 50, leak: 22, gold: 55, boss: true, name: '돌격체',
  hint: '멈췄다가 예고한 레인으로 돌진합니다', tip: ['예고한 레인으로 돌진', '그 레인에 무기 모으기'] } });
// T12 O2: 약탈체 -> 교란체, 시계체 -> 석화체. 둘 다 연결 판에 거는 능력이라 판이 없는 예전 방식(도구)에서는 능력이 없는 보스다
Object.defineProperty(ENEMIES, 'jumble', { enumerable: false, value: { hp: 320, speed: 0.030, r: 48, leak: 15, gold: 55, boss: true, name: '교란체',
  hint: '블록판의 한 줄을 새 블록으로 바꿉니다', tip: ['블록 한 줄을 바꿈', '예고된 줄 피하기'] } });
Object.defineProperty(ENEMIES, 'stone', { enumerable: false, value: { hp: 320, speed: 0.026, r: 50, leak: 20, gold: 55, boss: true, name: '석화체',
  hint: '블록 하나를 돌로 굳힙니다', tip: ['블록을 돌로', '빨리 쓰러뜨리기'] } });
// T13a: 망령체. 연결 판에 거는 능력이라 판이 없는 예전 방식(도구)에서는 능력이 없는 보스다
Object.defineProperty(ENEMIES, 'ghost', { enumerable: false, value: { hp: 340, speed: 0.026, r: 50, leak: 22, gold: 55, boss: true, name: '망령체',
  hint: '망령 블록을 만듭니다. 이어진 무기는 적을 회복시킵니다', tip: ['이은 무기가 적을 회복', '망령 블록 떼기'] } });
// 연결 판에서 능력이 바뀌는 보스의 안내 (열거되지 않게 둔다: 벤치 캐시의 해시가 그대로)
Object.defineProperty(ENEMIES.jammer, 'pipeHint', { enumerable: false, value: '봉쇄 블록을 만듭니다. 이어진 무기는 쏘지 못합니다' });
for (const [k, t] of [['corrode', '부식 블록을 만듭니다. 이어진 무기는 약해지고 부식이 번집니다'], ['shield', '많이 때린 무기를 방패로 막습니다'], ['split', '죽으면 둘로, 또 둘로 갈라집니다'], ['giant', '아주 크고 단단합니다'], ['charge', '가장 적게 때린 무기 쪽으로 옮겨 갑니다']])
  Object.defineProperty(ENEMIES[k], 'pipeHint', { enumerable: false, value: t });
// 보스는 처음부터 무작위 (같은 보스가 연달아 나오지 않음). 7번째마다는 천칭
const BOSS_IDS = ['giant', 'split', 'summon', 'jammer', 'shield', 'jumble', 'corrode', 'charge', 'stone', 'ghost', 'gold'];
let AB_FIRST = 1.5;   // 보스 능력을 처음 쓰기까지(초). 나타나자마자 곧 쓴다
let CHG_WAIT = 10, CHG_FIRST = AB_FIRST, CHG_WARN = 4, CHG_DASH = 0.9, CHG_SPD = 9, CHG_SIDE = 600;   // 돌격체: 걷는 시간, 첫 돌진까지, 예고(멈춤), 돌진 시간, 돌진 속도 배수, 옆으로 옮기는 속도(px/초)
// 교란체: 화면에 들어온 뒤 first 초, 그 뒤 every 초마다 판의 줄 rows 개를 골라 예고(AB_WARN) 뒤 그 줄 블록을 모두 새 블록으로 바꾼다 (굳은 칸은 그대로)
const JUMBLE = { first: AB_FIRST, every: 14, rows: 1 };   // T30: 가로줄(0행은 빼고)과 세로줄(0행도) 중 하나를 반반으로. rows: 줄 수.   // every 10 -> 13 (사용자 2026-12-01, T17d) -> 14 (2026-12-05)
// 석화체: 화면에 들어온 뒤 first 초, 그 뒤 every 초마다 판의 칸 n 개를 골라 예고(AB_WARN) 뒤 그 칸에 있는 블록을 돌로 굳힌다.
// 예고는 칸에 건다 (예고 중에 블록을 빼면 그 자리에 들어온 블록이 굳는다). 굳은 칸은 옮길 수 없고 연결에 들지 않는다.
// 돌(o.st, 석화체 돌 표시 o.pt)이 생길 때 망치 블록(o.hm)도 하나 생긴다: 돌과 그 둘레 8칸을 뺀 아무 블록(0행 포함, 황금·잡석·돌·망치는 빼고).
// 굳을 칸은 보통 블록부터 고른다(없으면 망치 블록도. 예고 칸으로 옮겨 온 망치는 굳는다). 망치 블록은 원래 무기 블록 그대로 이어지고, 돌 쪽으로 밀면 돌이 깨져 원래 블록이 되고 망치도 원래 블록이 된다 (사용자 2026-12-10).
// 석화체가 쓰러져도, 교란으로 한쪽이 없어져도 남은 돌·망치는 그대로 둔다. 거래(병주고 약주고)의 돌은 깨지지 않는다.
// 석판 각인기의 돌(o.sv)도 망치로 깨진다: 깨면 옮길 수 있는 그 종류 블록이 되고 o.sv 는 남아 여전히 SLAB_N 개로 센다 (사용자 2026-12-15)
const STONE = { first: AB_FIRST, every: 11, n: 1 };   // every 8 -> 11 (사용자 2026-12-01, T17d)
function hammerPut(b, si, rng) {   // 돌(si) 하나에 망치 하나 (rndS: 보스 능력, 석판 각인기는 rndG)
  const N = b.C, sr = Math.floor(si / N), sc = si % N, c = [];
  for (let i = 0; i < b.g.length; i++) {
    const o = b.g[i]; if (!o || o.st || o.rb || o.hm || o.s === 'gold') continue;
    if (Math.abs(Math.floor(i / N) - sr) <= 1 && Math.abs(i % N - sc) <= 1) continue;
    c.push(i);
  }
  if (!c.length) return;
  const i = pick(c, rng || rndS); b.g[i].hm = 1; b.ev.push({ k: 'hammer', i, from: si });
}
// 부식체(연결 판, T30): every 초마다 무기와 이어진 블록 하나(0행, 굳은 칸, 황금 블록은 빼고. 지금 부식된 종류와 다른 종류부터)에 예고(warn 초) 뒤 부식을 묻힌다.
// 부식 블록과 이어진 무기는 이어져 있는 동안 공격력 -cut (부식 블록이 여럿이어도 같다). 부식은 spread 초마다 상하좌우로 닿은 같은 종류 블록으로 번지고
// (황금·돌·잡석·다른 능력이 걸린 블록은 빼고), 블록마다 dur 초 뒤 사라진다. 떼어 놓으면 사라지고, 붙여 두면 서로 다시 번져 계속 남는다.
// 부식은 블록과 함께 옮겨진다. 판이 없는 예전 방식(도구)에서는 예전 능력(예고 칸 무기 강화 -5)
const RUST = { first: AB_FIRST, every: 8, warn: 3, dur: 6, spread: 3, cut: 0.5 };
// 봉쇄체(연결 판): 부식체와 같은 방식으로 블록 하나를 봉쇄 블록으로 만든다. 봉쇄 블록과 이어진 무기는 이어져 있는 동안 쏘지 못한다 (w.sz).
// 판이 없는 예전 방식(도구)에서는 예전 능력(예고 칸 잠금)
const SEAL = { first: AB_FIRST, dur: 8, gap: 4 };
// 망령체(연결 판, T13a): 같은 방식으로 블록 하나를 망령 블록으로 만든다. 망령 블록과 이어진 무기(w.gz)의 공격은 이어져 있는 동안 피해 대신 같은 양만큼
// 적의 체력을 채운다(최대 체력까지). 회복은 피해 기록, 처치, 재화에 들지 않고 적중 부가 효과(둔화, 화상, 기절, 밀치기, 취약, 부식 겹, 폭발 등)도 없다.
// warn: 예고 시간(초, T17c). 고른 블록에 예고(o.ghw)를 걸고, 예고는 블록과 함께 옮겨지며 그동안은 효과가 없다. 다 되면 그 블록이 망령 블록이 된다
// (옮길 범위가 블록 하나라 다른 판 능력의 예고 AB_WARN 보다 짧게, 사용자 2026-12-01)
// col: 그 무기의 탄·빔 색 (화면이 테마에 맞춰 바꾼다. 무기 색처럼 능력치 사본에 들어간다)
const GHOST = { first: AB_FIRST, dur: 6, gap: 3.5, warn: 3, col: '#c4f7fb' };
const BOSS_AB = { sumEvery: 4, sumN: 3, shield: 0.2, split: 3 };   // 판이 없는 예전 방식(도구)의 능력: 소환체 간격·졸개 수, 방패체 정면 공격 피해 배수, 분열체가 갈라지는 수
// 연결 모드의 초창기 보스 (T30). 거대체: 체력 배수와 반지름(세 레인에 걸쳐 옆 레인 무기도 맞힌다)
const GIANT = { hp: 1.3, r: 126 };   // hp 2.6 -> 1.3 (T47b: 시험장에서 보스 평균의 1.38배)
// 연결 모드 보스 체력 배수 (T47b, 사용자 2026-12-17: 보스 세기는 tools/btab.js 의 기준(황금체를 뺀 10종 평균) ±10%. 거대체는 GIANT.hp, 황금체는 쉬운 보스로 둠). 없는 보스는 1
const BOSS_HPP = { shield: 0.8, jumble: 1.4, scale: 0.33 };   // 처음 잰 세기(바꾸기 전): 방패체 1.12, 교란체 0.86, 천칭 1.72 (천칭은 일식 동안 무적이라 웨이브 3 에서 2.5배)
// 분열체: 죽으면 옆 레인 둘로(중간), 중간이 죽으면 또 둘로(작은 것). 체력은 대형 적의 배수
const SPLIT = { hp: [1.7, 0.7], r: [1.15, 0.72], leak: [1, 0.5], gold: [0.7, 0.4] };
// 소환체: every 초마다 소환 대형 셋(화살촉, 뱀, 회전) 중 하나(같은 것이 이어지지 않게). n: 졸개 수, hp: 졸개 체력 배수, orb: 회전 시간(초), dash: 흩어질 때 속도 배수
const SUMN = { every: 7, n: 10, hp: 1, orb: 2.6, dash: 1.7 };
// 방패체: open 초 동안 무방비, 그동안 가장 많이 피해를 준 무기를 up 초 동안 방패로 완전히 막는다. 되풀이
const SHLD = { open: 4, up: 5 };
// 돌격체: every 초마다 그동안 자기를 가장 적게 때린 무기의 레인으로 옮겨 간다 (지금 레인의 무기면 그대로). spd: 다른 보스(소환체 등 대부분 0.026) 대비 걷는 속도, side: 옆으로 옮기는 속도(px/초)
const CHASE = { every: 5, spd: 1.2, side: 420 };
const BOARD_EV = { ru: 'rust', sl: 'seal', gh: 'ghost' };   // 판 블록 능력의 키 -> 화면 사건 이름

/* ---------- 웨이브 (T11) ---------- */
// 웨이브마다 세기(적 체력의 합)는 예전 연속 등장으로 같은 시간 동안 나왔을 양과 같다. 종류는 구성과 자리만 바꾼다.
// w: 등장 가중치 [basic, runner, swarm, heavy] (없으면 그 시각의 기본 가중치), grp: 무리 하나의 크기, k: 속도 보정(waveK) 뒤에 남는 세기 배수, p: 뽑힐 가중치
const EV_T = ['basic', 'runner', 'swarm', 'heavy'];
const WAVES = {
  mix:   { name: '',     p: 2, desc: '여러 적이 섞여 나옵니다' },                                // 평소
  heavy: { name: '대형', w: [1, 0, 0, 4], k: 0.8, p: 1, desc: '크고 단단한 적이 많이 나옵니다' },
  fast:  { name: '질주', w: [1, 6, 0, 0], k: 1.19, p: 1, desc: '빠른 적이 많이 나옵니다' },      // 빠른 적이 많은 웨이브의 세기는 waveK 의 속도 보정이 맞춘다 (T40. 예전 k 0.8 -> 0.6)
  swarm: { name: '무리', w: [0.6, 0, 5, 0], grp: 6, p: 1, desc: '작은 적이 떼 지어 나옵니다' },   // (T40. 예전 k 0.65)
  focus: { name: '몰림', k: 0.72, p: 1, desc: '한두 레인으로만 몰려옵니다' },                       // 한두 레인에만 (T40: 예전 k 0.7. wave_eq.js 에서 같은 세기면 평소보다 쉬워 1로)
  line:  { name: '일렬', p: 1, desc: '다섯 레인에 가로 한 줄씩 나옵니다' },                               // 다섯 레인에 같은 적이 가로 한 줄로
  elite: { name: '정예', k: 0.79, p: 1, desc: '수는 적지만 단단한 적이 나옵니다' },                       // 수는 적고 단단하다 (T40: 예전 k 0.9 -> 1)
};   // desc: 연결 모드의 준비 시간(PREP.ready)에 뜨는 한 줄 (T17e). 그림은 ui WVIC
// k (T47b): 시험장(tools/btab.js)에서 평소 웨이브 ±10% 가 되게 맞춘 배수. 처음 잰 세기(k 1): 대형 1.08(거대체를 약하게 한 뒤 1.18), 질주 0.84, 몰림 1.39, 정예 1.13(뒤 1.12)
const WAVE_IDS = Object.keys(WAVES);
const ELITE_HP = 3, ELITE_R = 1.15, ELITE_LEAK = 2;            // 정예: 체력(과 재화) x3, 크기, 기지 피해 배수
const SWARM_GRP = 4;                                           // 보통 무리 크기
// 천칭: 7번째 보스마다 일반 선택 대신 나온다 (사용자 2026-12-16: 10 -> 7. 사냥철의 둘째 보스는 세지 않는다: 웨이브마다 기본 보스 하나만 센다). 체력은 같은 시점 거대체의 2.2배, 속도는 거대체와 같다.
// 열거되지 않는 속성으로 둔다 (벤치가 ENEMIES 전체를 해시해 보정 캐시를 만들기 때문, 그리고 도움말의 일반 보스 목록에서 빼기 위해)
// 황금체 (T11②, 사용자 수정 2026-11-19): 보스 중 하나. 보스 웨이브에 다른 보스처럼 나오고 (일반 적도 함께), 황금 티켓을 쓰면 다음 보스가 황금체가 된다.
// 나타난 뒤 T초 동안 한 레인에서 꾸준히 내려와 기지에 닿는다 (거대체만큼 기지 피해).
// 연결 모드 (T12 O2): 나타난 뒤 blk0 초, 그 뒤 blk 초마다 판의 블록 하나가 황금 블록이 된다. 황금 블록은 어느 무기 줄에나 이어지는 만능 블록이고 (웨이브 끝까지 남는다),
// 이어진 황금 블록 하나마다 그 무기가 황금체에게 주는 피해(= 받는 재화)가 +blkDmg 씩 늘어난다.
// 체력은 그 시점 거대체의 hp배. 맞힐 때마다 깎은 체력만큼 재화 (다 깎으면 보통 웨이브 waves개치), 처치하면 보스 보상 대신 전설 파츠.
// coin: 다 깎았을 때 튀는 동전 수 (동전 하나 = 받는 재화의 1/coin. 화면은 받은 양만큼 동전을 터뜨린다). ticket: 보스 보상이 파츠 대신 황금 티켓이 될 확률
// waves: 연결 모드(보통 웨이브 재화의 몇 개치). old: 예전 방식(도구, 20초 웨이브)의 값
const GOLD = { hp: 1.5, waves: 2, old: 5, coin: 150, ticket: 0.04, blk0: 1, blk: 2.5, blkDmg: 0.5 };
// 체력 배수 GOLD.hp 와 속도는 나타날 때 정한다 (appearBoss)
Object.defineProperty(ENEMIES, 'gold', { enumerable: false, value: { hp: ENEMIES.giant.hp, speed: ENEMIES.giant.speed, r: 44, leak: ENEMIES.giant.leak, gold: 0, boss: true, name: '황금체',
  hint: '맞힐 때마다 재화가 나옵니다. 황금 블록을 무기에 이으면 피해가 커집니다', tip: ['맞힐 때마다 재화', '황금 블록 잇기'] } });
// 보급 상자 (T11③): 1분 뒤부터 보스 아닌 웨이브의 등장 시간 안에 p 확률로 날아온다 (2분에 그런 웨이브가 4개라 기대값 2분에 하나. 황금체가 보스로 바뀌어 0.28 -> 0.25).
// fly 초 동안 전장을 가로질러 날다가 누르면 그 자리에 fall 초 동안 떨어져 stay 초 머문다. 날 때는 맞지 않고, 떨어진 뒤에는 적처럼 맞는다 (움직이지 않음).
// 체력은 그 시점 거대체의 hp 배. 깨면 셋 중 하나: 재화(보통 웨이브 waves 개치) / 보급형 파츠 금고 ITEM.pbox 개 / 파츠(같은 값의 보급형 금고 수만큼 굴려 가장 좋은 것, 최소 희귀. T53b2)
// 높이: 가운데 yc0~yc1 (화면 높이 비율)에서 위아래 ay 만큼 물결친다 (주기 per0~per1 초). r: 몸 반지름
const CRATE = { from: 60, p: 0.25, fly: 7, fall: 0.35, stay: 10, hp: 0.3, r: 24, waves: 0.5, old: 3,
  yc0: 0.3, yc1: 0.62, ay: 0.16, per0: 2.6, per1: 3.6 };
Object.defineProperty(ENEMIES, 'crate', { enumerable: false, value: { hp: ENEMIES.giant.hp, speed: 0, r: CRATE.r, leak: 0, gold: 0, boss: true, name: '보급 상자' } });
const SCALE_EVERY = 7;
let SCALE_HP = 2.2, SCALE_T = 8;   // 교대 간격 8초 (사용자 2026-12-06, 4 -> 8)
const SCALE_HV = [0, 0.5], SCALE_LT = [2, 2];   // [받는 피해 배수, 이동 속도 배수]: 단단함 = 일식(무적, 느림) / 연약함 = 해(2배 피해, 2배 빠름. 3배는 거대체보다 화력이 약 1.37배 더 들어 2로 되돌림, 사용자 2026-12-06)
Object.defineProperty(ENEMIES, 'scale', { enumerable: false, value: { hp: ENEMIES.giant.hp * SCALE_HP, speed: ENEMIES.giant.speed, r: 56, leak: 25, gold: 60, boss: true, name: '천칭',
  hint: '천칭 등장 · 처치하면 거래를 제안합니다', tip: ['해와 일식이 번갈아 바뀜', '해일 때 집중 공격'] } });

/* ---------- 천칭의 거래 (한 판 동안 영구, 한 번씩만) ---------- */
const PACTS = {
  glass:    { name: '배수진',        up: '모든 무기 피해 +30%',               dn: '기지 최대 체력 -30%' },
  overheat: { name: '과열',          up: '모든 무기 공격 속도 +40%',           dn: '공격의 15%가 헛방 (나가지 않음)' },
  greed:    { name: '탐욕',          up: '재화 획득 +60%',                   dn: '적 체력 +15%' },
  rush:     { name: '속전속결',       up: '적 체력 -20%',                    dn: '적 이동 속도 +18%' },
  hunt:     { name: '사냥철',        up: '웨이브의 마지막 보스를 잡으면 그 웨이브 보스 중 하나의 보스 파츠', dn: '보스가 웨이브마다 2마리 더 나옴 · 앞의 두 보스는 보상 없음' },
  forge:    { name: '용광로의 축복',   up: '용해로 제작 비용 −70%',          dn: '상점에 파츠와 파츠 금고가 나오지 않음' },
  focus:    { name: '집중',          up: '남은 무기 피해 +35%',               dn: '무기 칸 하나 영구 폐쇄, 고른 무기가 사라짐 (파츠와 강화에 쓴 재화는 돌려받음)' },
  gamble:   { name: '도박사',        up: '모든 강화 성공률 +15%p',            dn: '강화 실패 시 10% 확률로 1단계 하락' },
  relic:    { name: '유물 거래',      up: '전설 무기 파츠 2개 즉시 획득',        dn: '다음 웨이브까지 상점을 쓸 수 없음', instant: true },
  blood:    { name: '피의 계약',      up: '적 20마리 처치마다 기지 체력 최대치의 2% 회복', dn: '기지가 받는 피해 +50%' },
  sage:     { name: '현자의 눈',      up: '증강 선택지 등급 +1단계 (최대 전설)',   dn: '증강 선택지 2개, 건너뛸 수 없음' },
  smuggle:  { name: '밀수',          up: '상점 가격 -25%',                   dn: '산 물건이 8% 확률로 사라짐' },
  // T15c 전투 거래 8개
  long:     { name: '장기전',        up: '웨이브를 막을 때마다 모든 무기 피해 +7%씩 쌓임', dn: '모든 무기 피해 -15%' },
  giant:    { name: '거인 사냥꾼',    up: '보스와 대형 적에게 주는 피해 +50%',    dn: '일반 적에게 주는 피해 -15%' },
  sweep:    { name: '소탕전',        up: '웨이브에 나오는 적 수 -30% (재화는 그대로)', dn: '보스 체력 +30%' },
  brink:    { name: '벼랑 끝',       up: '기지 체력이 30% 아래면 모든 무기 피해 +55%', dn: '기지 회복 효과 절반' },
  path:     { name: '외길',          up: '강화가 가장 높은 무기 피해 +100%',      dn: '나머지 무기 피해 -10%' },
  fat:      { name: '비만화',        up: '적 이동 속도 -50%',                  dn: '적 체력 +25%' },
  grit:     { name: '불굴',          up: '강화에 실패할 때마다 성공률 +15%p 쌓임 (성공하면 처음부터)', dn: '강화 비용 +10%' },
  warm:     { name: '예열',          up: '모든 무기 공격 속도 +30%',            dn: '웨이브 시작 10초 동안 무기가 쏘지 않음' },
  // T15d 재화·보상 거래 4개
  interest: { name: '이자',          up: '웨이브가 끝날 때마다 30%의 이자를 받는 통장이 생김 (한 번에 최대 ◆ 1200)', dn: '적을 쓰러뜨려 받는 재화 -10%' },
  loan:     { name: '대출',          up: '재화 ◆ 4500을 바로 받음',   dn: '적을 쓰러뜨려 받는 재화 -15%' },
  supply:   { name: '보급 독점',      up: '보급 상자가 웨이브마다 2개 나옴',       dn: '상점 가격 +17%' },
  coin:     { name: '행운의 동전',    up: '보스 보상의 황금 티켓 확률 4% → 20%',   dn: '보스 보상 파츠 등급이 낮아짐 (보스 파츠 4.4% → 1.5%, 영웅 20.2% → 7.5%)' },
  // T15e 판 거래 2개 (연결 모드의 판에만 닿는다. 예전 방식(도구)에는 효과가 없다)
  thick:    { name: '굵은 물길',      board: 1, up: '3개 넘게 이은 블록 하나마다 공격 속도 +60%', dn: '블록을 3개 이상 이어야 공격함' },
  mixed:    { name: '병주고 약주고',   board: 1, up: '웨이브마다 블록판에 어느 무기와도 이어지는 황금 블록 4개', dn: '웨이브마다 블록판에 옮길 수 없는 돌 1개' },
  // T17l 판 거래 2개 (연결 모드만)
  rapid:    { name: '급류',          board: 1, up: '모든 무기 피해 +150%',               dn: '웨이브 중 8초마다 블록판의 한 줄이 새 블록으로 바뀜' },
  gate:     { name: '고집 불통',      board: 1, up: '준비 시간 +30초 · 블록을 하나 더 이을 때마다 오르는 공격 속도 2배', dn: '준비 시간이 끝나면 블록을 옮길 수 없음' },
};
const PACT_IDS = Object.keys(PACTS);
const PACT = {   // 수치는 한곳에
  glassDmg: 1.3, glassHp: 0.7, heatRate: 1.4, heatMiss: 0.15, minSucc: 0.03, greedGold: 0.6, greedHp: 1.15, rushHp: 0.8, rushSpd: 1.18,
  huntEvery: 45, huntWaves: 2, huntAt: [10, 30, 50], huntHp: 1,   // T47g 사냥철: 웨이브의 보스 시각 셋 (60초를 셋으로 나눈 가운데, T53b1), 보스 체력 배수 (맞추는 손잡이)
  forgeMul: 0.3, focusDmg: 1.35, focusSlot: 4, gambleSucc: 0.15, gambleDrop: 0.1, relicN: 2, relicBan: 1,   // 유물 거래 (T47g): 전설 파츠 relicN 개, 웨이브 번호가 relicBan 오를 때까지 상점 못 씀 (도전 웨이브는 넘어간 웨이브만큼)
 
  bloodEvery: 20, bloodHeal: 0.02, bloodDmg: 1.5, smuggleCost: 0.75, smuggleMiss: 0.08,
  // T15c (처음 안에서 surv.js --pact 로 맞춤: giantMob 0.8→0.85, brinkDmg 1.6→1.35, pathRest 0.85→0.9, gritCost 1.25→1.1. balance_log 의 T15c)
  // long: x(longBase + longStep·k), k = 받은 뒤 막은 웨이브 수 (예전 방식은 받은 뒤 PREP.span 초마다 1). brink: 기지 체력 brinkHp 아래
  longBase: 0.85, longStep: 0.07, giantBoss: 1.5, giantMob: 0.85, sweepMob: 1, sweepHp: 1.3, sweepMobHp: 1, sweepN: 0.7,   // 소탕전 (T47g): 웨이브 적 수 x sweepN (시험장 1.03, 사용자: 정수로 딱 떨어지는 값). 일반 적 피해 sweepMob·체력 sweepMobHp 는 안 씀 (체력 -50% 도 0.91)
  brinkHp: 0.3, brinkDmg: 1.55, brinkHeal: 0.5,
  pathTop: 2, pathRest: 0.9, fatSpd: 0.5, fatHp: 1.25, gritSucc: 0.15, gritCost: 1.1, warmRate: 1.3, warmT: 10, warmOld: 1 / 6,
  // T15d: interest 이자 (정비 시작에 재화 x intrRate, 한 번에 waveGold() x intrCap 까지), loan 대출 (재화 loanG. T53b2: 예전 생성 50번 값 ≈ 웨이브 재화 4.5개치), 처치 재화 배수 intrKill·loanKill, coin 황금 티켓 확률
  intrRate: 0.3, intrCap: 1.2, intrKill: 0.9, loanG: 4500, loanKill: 0.85, coinTicket: 0.2, supplyN: 2, supplyCost: 1.17,   // 보급 독점 (T47g): 상자 수, 상점 가격 배수
  // T15e: mixed 병주고 약주고 (웨이브 시작 때 판에 만능(황금) 블록 mixGold 개, 돌 mixStone 개). thick 굵은 물길의 연결 수치는 PIPE_THICK
  mixGold: 4, mixStone: 1,
  // rapidEvery 10 -> 8 (T53b1: 60초 웨이브에서 기준값 1.40~1.48 이라 목표 1.3 보다 셌음, 8초 1.34. 흔들림이 커서 T53d 에서 다시)
  // T17l: rapid 급류 (피해 x rapidDmg, 웨이브 중 rapidEvery 초마다 판의 한 줄을 예고(AB_WARN 초) 뒤 새 블록으로. 교란체의 b.jw 를 같이 쓴다),
  //   gate 고집 불통 (준비 시간 + gateReady 초, 이을 때마다 더하는 공격 속도 x gateStep, 준비 시간 뒤 블록을 못 옮김)
  rapidDmg: 2.5, rapidEvery: 8, gateReady: 30, gateStep: 2,
};

/* ---------- 상태 ---------- */
let S = null;

function newBase() { return { lv: 0, parts: new Array(CFG.baseSlots).fill(null), augs: [null, null, null], kills: 0, dealt: 0, tt: 0, wv: 0, bc: 0, rg: 0 }; }
function newWeapon(type) {
  return { kind: 'w', type, lv: 0, parts: [null, null, null], augs: [null, null, null], cd: 0.3, n: 0, kills: 0, dealt: 0 };
}

// mode 'pipe': 정식 게임(연결 모드). 정비 시간 구조, 겹치지 않는 무작위 무기 5개(0강), 웨이브 중 연결 판.
// mode 없이 부르면 예전 방식(웨이브가 시간으로 넘어가고 무기는 늘 쏜다). 봇과 측정 도구는 이쪽을 쓴다.
// picks: 연결 모드에서 시작 무기 5종을 고른 순서대로 (겹치지 않는 5개가 아니면 무작위)
function newGame(h, mode, picks) {
  if (h) H = h;
  tuneReset();   // 테스트 수치 조절은 그 판에만 (테스트 게임은 시작한 뒤 다시 넣는다)
  S = {
    v: 1, t: 0, hp: CFG.baseHp, maxHp: CFG.baseHp, gold: CFG.startGold, kills: 0, dealt: 0, bossKills: 0, buyN: 0, eco: 2, ev: 1, shop: null,   // buyN: 상점에서 산 횟수, eco: 재화 방식 (2 = 재화 고정·조각 없음, T53b2), shop: 상점 (shopRoll)
    slots: [null, null, null, null, null],
    inv: new Array(CFG.invSize).fill(null),
    enemies: [], bullets: [], shells: [], pools: [], beams: [], mines: [], blobs: [], fx: [], snd: [], abfx: [], drops: [], rewq: [], crafts: 0, melt: 0,
    spawnAcc: 0, nextBoss: CFG.waves ? CFG.bossWaves * CFG.waveT : CFG.bossEvery, bossN: 0, pendingBoss: null,
    wt: 0, wn: 0, wEnd: 0, wave: null, wLast: null, wTick: 0,   // 웨이브: 웨이브 시계, 번호, 이번 웨이브가 끝나는 웨이브 시각, 이번 웨이브, 지난 종류, 남은 초읽기
    gT: 0,                                        // 황금 티켓을 쓴 수: 다음 보스부터 차례로 황금체
    crate: null, crQ: 0, crN: 0,                  // 보급 상자: 날거나 떨어지는 중인 상자 (떨어진 뒤에는 적 목록의 e.cr), 날아오기까지 남은 초, 깬 수
    pendingAug: null, over: false, hitFlash: 0, maxLv: 0,
    locks: {}, corr: null, notes: [], lastBoss: null,   // 보스 능력: 잠긴 칸, 부식 예고 (판에 거는 능력은 판 S.m3 에: jw 교란 예고, sw 석화 예고)
    pacts: [], pendingPact: null, bloodN: 0,     // 천칭의 거래: 받은 것, 제안 중인 것, 피의 계약의 처치 수
  };
  S.base = newBase();
  S.slots[2] = newWeapon('blaster');
  syncMaxHp(); S.hp = S.maxHp;
  if (mode === 'pipe') pipeSetup(picks);
  return S;
}
function pipeOk(p) { return Array.isArray(p) && p.length === LANES && p.every((t, i) => WEAPON_IDS.indexOf(t) >= 0 && p.indexOf(t) === i); }   // 고른 시작 무기: 겹치지 않는 5종
function pipeSetup(picks) {   // 연결 모드: 정비 시간 구조, 겹치지 않는 무기 5개(0강, 고른 것이 없으면 무작위), 웨이브 중 연결 판
  S.prep = { phase: 'wave', rest: 0 };
  if (pipeOk(picks)) for (let k = 0; k < LANES; k++) S.slots[k] = newWeapon(picks[k]);
  else { const ids = WEAPON_IDS.slice(), r = subG(); for (let k = 0; k < LANES; k++) S.slots[k] = newWeapon(ids.splice(Math.floor(r() * ids.length), 1)[0]); }
  S.pipe = true;
  S.m3 = m3New();
  S.chS = 0; S.chLast = false;   // 도전 웨이브: 피해 없이 막은 웨이브가 이어진 수, 지난 정비에 제안이 떴나 (S.chOff 제안, S.ch 지금 도전, S.chRw 보상 카드는 있을 때만)
}
function setState(s) { S = s; if (!S.cheat) tuneReset(); while (S.inv.length < CFG.invSize) S.inv.push(null); if (!S.snd) S.snd = []; if (!S.abfx) S.abfx = []; if (!S.beams) S.beams = []; if (!S.mines) S.mines = []; if (!S.blobs) S.blobs = []; if (!S.melt) S.melt = 0; if (!S.rewq) S.rewq = []; if (!S.crafts) S.crafts = 0; if (!S.base) S.base = newBase();
  if (S.eco !== 2) {   // T53b2 앞의 저장: 재화 값의 크기가 달라 웨이브 재화 2개치까지만 남기고, 강화 조각은 없앤다
    S.eco = 2; S.gold = Math.min(S.gold || 0, 2 * BAL.waveG); S.bank = Math.min(S.bank || 0, 4 * BAL.waveG); delete S.shards; delete S.gen; S.buyN = 0; S.shop = null;
    for (const a of [S.inv, S.drops || []]) for (let i = a.length - 1; i >= 0; i--) if (a[i] && a[i].kind === 's') { if (a === S.inv) a[i] = null; else a.splice(i, 1); }
    if (S.chRw) S.chRw = null;
  }
  // 예전 저장: 증강에서 빠진 항목(진화 스킬과 겹쳐 2026-11 정리)은 조용히 지운다
  const gone = (a) => a && (!AUGS[a.id] || AUGS[a.id].pool === false);
  for (const w of S.slots.concat(S.inv)) if (w && w.kind === 'w' && w.augs.some(gone)) { w.augs = w.augs.map(a => gone(a) ? null : a); dirty(w); }
  if (!S.ev) { S.ev = 1; for (const w of S.slots.concat(S.inv)) formFix(w); }   // T53c 앞의 저장
  for (const w of S.slots.concat(S.inv)) skClean(w);   // T33a: 스킬 저장이 노드 id 로 바뀜
  { const pg = (p) => p && !PARTS[p.id];   // T33c: 없어진 파츠(증강으로 옮긴 단순 수치 파츠)는 버린다
    for (const w of S.slots.concat(S.inv, [S.base])) if (w && w.parts && w.parts.some(pg)) { w.parts = w.parts.map(p => pg(p) ? null : p); if (w === S.base) w._s = null; else dirty(w); }
    for (let i = 0; i < S.inv.length; i++) if (S.inv[i] && S.inv[i].kind === 'p' && pg(S.inv[i])) S.inv[i] = null; }
  { const hi = (p) => p && p.id === 'filter' && p.g > PARTS.filter.max;   // 2026-12-20: 정화 필터는 일반·희귀. 예전 영웅·전설은 희귀로, 기지에 둘 이상이면 하나만 남김(나머지는 버림)
    for (const o of S.inv.concat(S.drops || [], S.base.parts)) if (hi(o)) o.g = PARTS.filter.max;
    let f = 0; S.base.parts = S.base.parts.map(p => p && p.id === 'filter' && f++ ? null : p); S.base._s = null; }
  if (S.pendingAug && S.pendingAug.options.some(gone)) { S.pendingAug.options = S.pendingAug.options.filter(a => !gone(a)); if (!S.pendingAug.options.length) S.pendingAug = null; }
  { const bg = (a) => a && (!AUGS[a.id] || AUGS[a.id].for !== 'base');   // T33m: 없어진 기지 증강(파츠로 옮긴 기능)은 비우고 그 수만큼 다시 고른다
    const n = S.base.augs.filter(bg).length; if (n) { S.base.augs = S.base.augs.map(a => bg(a) ? null : a); S.base._s = null; S.bAugN = (S.bAugN || 0) + n; } }
  if ((S.augQ || S.bAugN) && !S.pendingAug) augNext();   // 무기 교체 뒤 증강 다시 고르기가 남아 있으면 이어서
  if (S.pipe) for (let i = 0; i < S.inv.length; i++) {   // 예전 저장(연결 모드)의 인벤토리 무기: 빈 칸에 장착하고, 남는 것은 그 값만큼 게이지로 (한 번만 일어나는 정리)
    const it = S.inv[i]; if (!it || it.kind !== 'w') continue;
    const k = S.slots.findIndex((w, j) => !w && !isClosed(j));
    if (k >= 0) S.slots[k] = it; else S.melt = (S.melt || 0) + meltValue(it);
    S.inv[i] = null;
  }
  if (!S.pacts) S.pacts = []; if (S.pendingPact === undefined) S.pendingPact = null; if (!S.bloodN) S.bloodN = 0;
  if (!S.locks) S.locks = {}; if (!S.corr) S.corr = null; if (!S.notes) S.notes = []; if (S.lastBoss === undefined) S.lastBoss = null; if (S.pendingBoss === undefined) S.pendingBoss = null;
  if (S.wt == null) { S.wt = 0; S.wn = 0; S.wEnd = 0; S.wave = null; S.wLast = null; S.wTick = 0; }
  if (S.gT == null) S.gT = 0;
  { let pk = -1;   // 예전 저장의 황금 블록 주머니(칸마다 3개·5개짜리)는 한 칸에 황금 블록 개수로 합친다
    for (let i = 0; i < S.inv.length; i++) { const it = S.inv[i]; if (!it || it.kind !== 'i' || it.id !== 'pouch') continue;
      if (!it.blk) { it.n = [0, 3, 5][Math.max(1, Math.min(2, it.g))] * (it.n || 1); it.blk = 1; }   // blk: 개수가 황금 블록 수인 새 방식 표시
      it.g = 1; if (pk < 0) pk = i; else { S.inv[pk].n += it.n; S.inv[i] = null; } } }
  if (S.pipe && S.prep && S.prep.phase === 'rest' && !S.shop) shopRoll(true);   // 상점이 없는 정비 때의 저장
  syncMaxHp(); }
function setH(h) {
  if (!h || h === H) return;
  if (S) { const k = h / H; for (const e of S.enemies) e.y *= k; }
  H = h;
}

/* ---------- 거래 도우미 ---------- */
function hasPact(id) { return !!S && !!S.pacts && S.pacts.indexOf(id) >= 0; }
function isClosed(k) { return k === PACT.focusSlot && hasPact('focus'); }   // 집중: 5번 무기 칸 폐쇄
// T15c 전투 거래. 상태가 바뀌는 것(벼랑 끝의 기지 체력, 외길의 대상, 장기전의 쌓인 수, 예열)은 pactTick 이 매 걸음 보고 바뀔 때만 능력치 사본을 버린다
function killGoldMul() { return (hasPact('interest') ? PACT.intrKill : 1) * (hasPact('loan') ? PACT.loanKill : 1); }   // 이자·대출: 처치 재화
function loanGold() { return PACT.loanG; }   // 대출: 받는 재화
function healMul() { return hasPact('brink') ? PACT.brinkHeal : 1; }   // 벼랑 끝: 기지 회복 효과 절반 (비상 방벽은 그대로)
function longMul() { return PACT.longBase + PACT.longStep * (S.longK || 0); }
let pathW = null;   // 외길의 대상 무기 (저장하지 않는다. pactTick 이 매 걸음 다시 정한다)
function pathTop() {   // 외길의 대상: 강화가 가장 높은 무기 칸 (같으면 왼쪽), 무기가 없으면 -1
  let k = -1; for (let i = 0; i < S.slots.length; i++) { const w = S.slots[i]; if (w && (k < 0 || w.lv > S.slots[k].lv)) k = i; }
  return k;
}
function warmT() { return S.prep ? PACT.warmT : CFG.waveT * PACT.warmOld; }   // 예열 시간: 연결 모드 10초 (T53b1: 15 -> 10), 예전 방식은 웨이브 길이의 1/6
function pactStats(w, s) {
  if (hasPact('long')) s.dmg *= longMul();
  if (hasPact('giant')) { s.bossM *= PACT.giantBoss; s.mobM *= PACT.giantMob; }
  if (hasPact('sweep')) s.mobM *= PACT.sweepMob;
  if (hasPact('brink') && S.brk) s.dmg *= PACT.brinkDmg;
  if (hasPact('path') && pathW) s.dmg *= pathW === w ? PACT.pathTop : PACT.pathRest;
  if (hasPact('warm')) s.cd /= PACT.warmRate;
  if (hasPact('rapid')) s.dmg *= PACT.rapidDmg;
}
// 비전투 중인가 (연결 모드의 정비 시간·웨이브 앞 준비 시간): 웨이브 시계가 멈춘 동안에는 시간이 흐르며 전장에 영향을 주는 것
// (기지 회복·기지 포탑 등 자동 효과, 무기 쿨타임·스킬 시계·지속 시간, 지뢰 수명, 보급 상자 시계)도 함께 멈춘다 (사용자 2026-12-10)
function offDuty() { const P = S && S.prep; return !!P && (P.phase !== 'wave' || P.rdy > 0); }
function pactTick() {
  let ch = false;
  if (hasPact('brink')) { const b = S.hp < S.maxHp * PACT.brinkHp; if (b !== !!S.brk) { S.brk = b; ch = true; } }
  if (hasPact('path')) { const k = pathTop(), w = k >= 0 ? S.slots[k] : null; if (w !== pathW) { pathW = w; ch = true; S.slotDirty = true; } }
  if (hasPact('long') && !S.prep) { const k = Math.max(0, Math.floor((S.t - (S.longT || 0)) / PREP.span)); if (k !== (S.longK || 0)) { S.longK = k; ch = true; } }
  if (hasPact('warm')) {
    const wv = S.wave, on = !!wv && (!S.prep || S.prep.phase === 'wave') && S.wt - wv.t0 < warmT();
    if (on !== !!S.warmOn) { S.warmOn = on; S.slotDirty = true; }
  } else if (S.warmOn) S.warmOn = false;
  if (ch) for (const w of S.slots) dirty(w);
}
function craftBase() { return BAL.craftCost((S && S.crafts) || 0); }   // 거래 할인 전 비용 (등급 굴림의 m은 이 값으로 정한다)
function craftCost() { const c = craftBase(); return hasPact('forge') ? Math.round(c * PACT.forgeMul) : c; }
// 제조 등급 확률(%): 기본 가중치의 누적분포 F에 대해 P(등급 <= g) = F(g)^m, m = 할인 전 비용 / 100 (m번 뽑아 가장 좋은 것)
function craftCum() { let t = 0; for (const w of CFG.craftW) t += w; let a = 0; return CFG.craftW.map(w => (a += w / t)); }
function craftOdds() {
  const m = craftBase() / CFG.craftCost, F = craftCum(); let prev = 0;
  return F.map(f => { const c = Math.pow(f, m), p = c - prev; prev = c; return p * 100; });
}
// 보스 간격: 웨이브 방식이면 웨이브 시계로 (보스 웨이브 수 x 웨이브 길이), 아니면 초
function bossInterval() { return CFG.waves ? bossWavesN() * CFG.waveT : hasPact('hunt') ? PACT.huntEvery : CFG.bossEvery; }
function bossWavesN() { return hasPact('hunt') ? PACT.huntWaves : CFG.bossWaves; }   // 보스 웨이브 간격(웨이브 수)

/* ---------- 능력치 계산 ---------- */
function blankStats(lanes, chain) {
  return {
    dmgPct: 0, ratePct: 0, crit: 0.10, critDmg: 0, rangePct: 0, areaPct: 0, bossPct: 0, mobPct: 0, bossM: 1, mobM: 1, goldPct: 0,   // bossM·mobM: 거래(거인 사냥꾼·소탕전)·경량 프레임의 곱
    dmgM: 1, rateM: 1, rangeM: 1,   // 깎는 % 는 + 와 섞지 않고 따로 곱한다 (거래형 파츠, 2026-12-13 겹침 규칙)
    execPct: 0, firstPct: 0, heal: 0, luck: 0, save: 0, dbl: 0, frzAmp: 0, burnAmp: 0, ign: 0,   // T39: 냉각탄 얼림 시간 · 발화 장치 화상 피해·시간 (burnOn) · 발화 장치 화상
    pierce: 0, shots: 0, shotMul: 0, splash: 0, slow: 0, burn: 0, knock: 0, stun: 0, lanes,
    onSlow: 0, onStun: 0, onIce: 0,   // T17o: 그 상태이상에 걸린 적에게 추가 피해 (어느 무기가 건 것이든 종류만 같으면)
    chain, chainF: 0.8, closePct: 0, third: 0, lens: 0, cluster: 0, clusterD: 0, pool: 0, echo: 0,
    farPct: 0, gamble: 0, shield: 0, ramp: 0, deathBoom: 0,
    rico: 0, split: 0, splitD: 0, again: 0, slug: 0, freeze: 0, orbit: 0, orbs: 0, nova: 0,
    shrap: 0, multi: 0, multiD: 0,
    vuln: 0, vulnT: 0, through: 0, twin: 0, carry: 0, poolAcid: 0,
    aVuln: 0, aRange: 0, aSlow: 0, aMulti: 0,   // 산성 웅덩이
    spread: 0,                         // 범위 공격의 최대 타격 수 (다중 타격기)
    hunt: 0, linkD: 0, heat: 0, crowd: 0, lone: 0, grp: 0,   // T33c 새 파츠: 사냥 본능, 연결 증폭, 전투 열기, 난전, 각개 격파
    // 블래스터 스킬 (T33e): 개틀링, 난사, 열파, 끝없는 탄띠 / 보조 포탑, 쌍포탑, 추적 드론, 일제 포화 / 점착탄, 파편 확산, 유폭, 파편 이동
    gat: 0, spray: 0, beltM: 0, rlM: 0, hw: 0, hwB: 0, endT: 0, pk: 0.55, tur: 0, turD: 0, turTwin: 0, drone: 0, vol: 0, pf: 0, pfSp: 0, pfCh: 0, pfMv: 0,
    trc: 0, lbN: 0, deep: 0, clash: 0, pb: 0, bait: 0, thk: 0, daz: 0, sct: 0, gth: 0, tn: 0, dud: 0, ckS: 0, pil: 0, stc: 0, reb: 0, trl: 0, pop: 0,   // T53c1b 의 곁가지
    // 산탄포 스킬: 슬러그 / 용의 숨결 / 지뢰
    slugKn: 0, slugEvery: 0, hr: 0, clay: 0, flame: 0, sea: 0, dragon: 0, mine: 0, mineMax: 0, mineCd: 0, mineChain: 0,
    // 레이저 스킬: 지속 빔 / 프리즘 / 용융
    holdT: 0, holdD: 0, focus: 0, always: 0, alwaysM: 0, od: 0, prism: 0, prismUp: 0, mir: 0, rainbow: 0, melt: 0, meltT: 0, meltSlow: 0, emb: 0, vap: 0, chl: 0, chSp: 0, shat: 0,
    // 펄스 스킬: 초신성 / 위성 구체 / 역장
    novaR: 0, novaEvery: 0, halo: 0, twinStar: 0, orbDps: 0, orbRad: 1, orbSize: 1, orbRs: 0, mt: 0, fld: 0, fldDps: 0, well: 0, cl: 0, ag: 0, rw: 0, rwK: 0, rwRet: 0,
    // 박격포 스킬 (T33i): 핵탄두 (액티브), 충격파, 원자로, 낙진 / 융단 폭격, 폭탄창, 공습 / 추적탄, 분리 탄두, 쌍발 / 균열탄, 여진, 대지진, 지연 신관
    nuke: 0, nukeR: 0, nkCd: 0, nkB: 0, nShock: 0, nShockKn: 0, fo: 0, carpet: 0, carpetD: 0, air: 0, msl: 0, mirv: 0, mirvD: 0, mslTwin: 0, ck: 0, as: 0, eq: 0, dl: 0,
    // 전격기 스킬: 낙뢰, 전기장, 먹구름 / 전류 사슬, 긴 방전, 고압 방전 / 구전, 대형 구전, 쌍구전
    th: 0, thD: 0, efD: 0, cloud: 0, arc: 0, arcT: 0, arcW: 1, arcHv: 0, ball: 0, ballR: 0, ballT: 0, ballTwin: 0, ballBoom: 0, spark: 0, devour: 0, stkF: 0,
    // 저격포 스킬 (T33k): 과잉 살상(carry), 증폭 전달, 연속 사냥(stk) / 조준 레이저(mkD, 이어받기 mkXfer), 표식(mkV), 균열(crk, crkY) / 점사(bst 더 쏘는 발 수, bstD 뒤 발 피해), 이중 저격(twin), 다중 조준(ma) / 표지기(bcC, bcD), 감시 사격(bw), 임계 폭발(bb)
    carryMin: 0, carryAmp: 0, stk: 0, mkD: 0, mkXfer: 0, mkV: 0, crk: 0, crkY: 0, bst: 0, bstD: 0, ma: 0, bcC: 0, bcD: 0, bcA: 0, bw: 0, bb: 0,
    // 산성 분사기 스킬 (T33l): 용해, 왕수 / 산성비, 폭우 / 약점 노출, 급소
    dsv: 0, ws: 0, rain: 0, rainT: 0, rain2: 0, xp: 0, vt: 0, blob: 0, breed: 0, king: 0,
    };
}
// 특별 파츠(T18) 중 다른 무기에 기대는 것: 모방 칩(왼쪽 칸의 첫째 파츠), 강화 공명기(무기 칸의 가장 높은 강화). 그쪽이 바뀌면 능력치 사본을 다시 만든다
function mimSrc(w) { const k = S.slots.indexOf(w), L = k > 0 ? S.slots[k - 1] : null, p = L && L.parts[0]; return p && p.id !== 'mimic' && !(PARTS[p.id].one && w.parts.some(q => q && q.id === p.id)) ? p : null; }
// 강화 공명기: 자기 단계가 무기 칸의 가장 높은 단계보다 낮으면 그 단계를 따라가고(resoMul), 같으면(자기 혼자 가장 높을 때는 빼고) 이 무기로 처치한 재화 +gold (사용자 2026-12-07, T53b2: 조각 대신 재화.
// 예전 값 = 처치 하나에 웨이브 재화의 0.0059개치 ≈ 처치 재화의 1.2배)
const RESO = { gold: 1.2 };
const othMul = (w, o) => BAL.lvMul(w.evo ? o.lv : Math.min(o.lv, CFG.evoLv));   // 진화 전 무기는 자기가 오를 수 있는 단계까지만 따라간다
function resoTie(w) {
  if (!w || S.slots.indexOf(w) < 0) return false;
  const m = BAL.lvMul(w.lv); let tie = false;
  for (const o of S.slots) { if (!o || o === w) continue; const v = othMul(w, o); if (v > m * (1 + 1e-9)) return false; if (Math.abs(v - m) <= m * 1e-9) tie = true; }
  return tie;
}
function resoMul(w) {   // 무기 칸 중 가장 높은 강화 배수 (이 무기가 진화 전이면 50강까지)
  let m = 0;
  for (const o of S.slots) if (o) m = Math.max(m, othMul(w, o));
  return m;
}
// 코어 증폭기 (공명형, T33c): 양옆 무기 칸에 달린 코어 증폭기의 v 합 (비율). 옆 칸이 바뀌면 능력치 사본을 다시 만든다 (statKey)
function coreNb(w) {
  const k = S && S.slots ? S.slots.indexOf(w) : -1; if (k < 0) return 0;
  let n = 0;
  for (const o of [S.slots[k - 1], S.slots[k + 1]]) if (o) for (const p of o.parts) if (p && p.id === 'core') n += PARTS.core.v[p.g] / 100;
  return n;
}
function statKey(w, s) { let k = ''; if (s.mim) { const p = mimSrc(w); k += p ? p.id + p.g : '-'; } if (s.reso) k += '|' + resoMul(w); const c = coreNb(w); if (c) k += '|c' + c; return k; }
function stats(w) {
  if (w._s && w._s.key === statKey(w, w._s)) return w._s;
  const d = WEAPONS[w.type];
  const s = blankStats(d.lanes, d.chain || 0);
  for (const p of w.parts) if (p) PARTS[p.id].ap(s, ...val(PARTS[p.id], p.g));
  if (s.mim) { const p = mimSrc(w); if (p) PARTS[p.id].ap(s, ...val(PARTS[p.id], p.g)); }   // 모방 칩: 왼쪽 무기 칸의 첫째 파츠
  for (const a of w.augs) if (a) AUGS[a.id].ap(s, ...val(AUGS[a.id], a.g));
  if (w.evo) applySkills(w, s);           // 진화한 무기: 스킬 노드 (증강 뒤에 더한다)
  s.dmgPct += coreNb(w) + s.linkD * (w.lkN || 0);   // 코어 증폭기(옆 칸), 연결 증폭: 이은 블록 하나마다 (w.lkN, 웨이브 중 무기 줄에서 고침)
  const bs = bstats();                    // 기지 파츠의 전체 효과
  s.dmgPct += bs.dmgAll + bs.vein * (S.veinN || 0); s.rangePct += bs.rangeAll; s.ratePct += bs.rateAll;   // 수맥: 무기들이 이은 블록 합 S.veinN (웨이브 중만)
  const rg = Math.max(0.4, 1 + s.rangePct) * s.rangeM;
  let lm = BAL.lvMul(w.lv);
  if (s.reso) lm = Math.max(lm, resoMul(w));   // 강화 공명기
  s.dmg = d.dmg * lm * Math.max(0.2, 1 + s.dmgPct) * s.dmgM;
  s.cd = d.cd / BAL.baseRate / (Math.max(0.4, 1 + s.ratePct) * s.rateM);
  if (w.cz) s.dmg *= 1 + CRYST.d * w.cz;   // 결정 블록과 이어진 무기 (T32a): 결정 하나마다 (더함)
  if (w.rz) s.dmg *= 1 - RUST.cut;   // 부식 블록과 이어진 무기
  if (hasPact('glass')) s.dmg *= PACT.glassDmg;
  if (hasPact('focus')) s.dmg *= PACT.focusDmg;
  if (hasPact('overheat')) s.cd /= PACT.heatRate;
  if (s.clutchOn) { if (w.cbT > 0) { s.dmg *= CLUTCH.m; s.cd /= CLUTCH.m; } else s.dmg *= Math.max(0.05, 1 + s.clutch); }   // 사신의 서약 (T18): 켜진 동안 공격력·공속 x5.44, 나머지는 공격력만 x(1+v) (곱. 2026-12-18 사용자: 공속은 그대로)
  if (S.pacts.length) pactStats(w, s);
  s.evo = !!w.evo;
  s.range = Math.min(1, d.range * rg);
  s.zone = d.zone ? { hw: (d.zone.hw || 0) * LW * rg, h: (d.zone.h || 0) * LW * rg, r: (d.zone.r || 0) * LW * rg } : null;   // 사거리 모양 (T42, inZone)
  s.lanes = Math.min(5, s.lanes);
  s.radius = (d.radius || 0) * (rg + s.areaPct);
  s.blast = (d.blast || 0) * (rg + s.areaPct);
  s.capOn = !!d.cap && (!d.capSk || s.sea > 0 || s.efD > 0 || s.arc > 0 || s.ball > 0);   // 화면용: 이 무기에 제한이 걸리는 범위 공격이 있다
  s.cap = d.cap ? d.cap + s.spread : CAP_NONE;
  s.capBig = s.cap < CAP_NONE ? s.cap * BIG_CAP : CAP_NONE;   // 간격 스킬의 큰 한 방 (T10c)
  s.jump = 140 * rg;
  s.crit = Math.min(1, s.crit);
  s.color = w.gz ? GHOST.col : d.fc || d.color;   // 망령 블록과 이어진 무기: 창백한 빛. fc: 도전 웨이브의 어두운 전장에서 쓰는 색 (ui arStep)
  s.type = w.type;
  s.w = w;
  s.key = statKey(w, s);
  Object.defineProperty(w, '_s', { value: s, writable: true, configurable: true, enumerable: false });
  return s;
}
function dirty(w) { if (w) w._s = null; }
// 기지 능력치: 강화 단계, 기지 파츠, 기지 증강의 합
function bstats() {
  const b = S.base; if (b._s) return b._s;
  const s = { hpPct: 0, regenPct: 0, bossHeal: 0, dmgRed: 0, shield: 0, heal: 0, nearSlow: 0, luck: 0, save: 0, goldAll: 0, dmgAll: 0, rangeAll: 0, revive: 0,
    turret: 0, shock: 0, fence: 0, wave: 0, bomb: 0, bombCd: 0, rateAll: 0, genCut: 0, meltUp: 0, craftX: 0, craftLg: 0, align: 0, alarm: 0, lure: 0, loot: 0, jam: 0, rally: 0, rallyT: 0, pipeStep: 0, pipeFree: 0, pipeHold: 0, blkCut: 0, mold: 0, moldD: 0, vein: 0,   // 판 (T17l): 연장관, 정화 필터 둘, 만능 주형, 수맥
    wall: 0, fullDmg: 0, clean: 0, cleanCap: 0, chalP: 0, chalPick: 0 };   // 특별 파츠 (T18): 철벽 문장, 거인의 심장, 무결점 훈장, 도전자의 인장
  for (const p of b.parts) if (p) PARTS[p.id].ap(s, ...val(PARTS[p.id], p.g));
  for (const a of b.augs) if (a) AUGS[a.id].ap(s, ...val(AUGS[a.id], a.g));
  if (s.rally && S.rlOn) s.dmgAll += s.rally;                                        // 결전의 북 (T33m): 보스가 나타난 뒤 (S.rlOn 은 step 이 바꾼다)
  if (s.fullDmg && S.hFull) s.dmgAll += s.fullDmg;                                   // 거인의 심장: 체력이 가득할 때 (S.hFull 은 step 이 바꾼다)
  if (s.clean) s.dmgAll += Math.min(s.cleanCap, s.clean * (S.wr && S.wr.d > 0 ? 0 : S.chS || 0));   // 무결점 훈장: 피해 없이 막은 웨이브가 이어진 수 (이번 웨이브에 맞으면 0)
  s.shield = Math.min(0.6, s.shield);
  s.maxHp = Math.round((CFG.baseHp + b.lv * CFG.baseHpPerLv) * (1 + s.hpPct));
  if (hasPact('glass')) s.maxHp = Math.max(1, Math.round(s.maxHp * PACT.glassHp));
  if (hasPact('greed')) s.goldAll += PACT.greedGold;
  s.st = Object.assign(blankStats(0, 0), { color: '#7af0c1', type: 'base', w: b, dmg: 0, crit: 0 });   // 기지가 주는 피해의 기록용
  Object.defineProperty(b, '_s', { value: s, writable: true, configurable: true, enumerable: false });
  return s;
}
function syncMaxHp() {
  const m = bstats().maxHp, old = S.maxHp || m;
  if (m > old) S.hp += m - old;
  S.maxHp = m; if (S.hp > m) S.hp = m;
}
function bdirty() {
  S.base._s = null;
  for (const w of S.slots) dirty(w);
  for (const it of S.inv) if (it && it.kind === 'w') dirty(it);
  syncMaxHp();
}
function bestDps() { // 가장 강한 무기의 초당 화력 (기지 포탑 등의 기준)
  let d = 0;
  for (const w of S.slots) if (w) { const st = stats(w); d = Math.max(d, st.dmg / st.cd); }
  return d || 10;
}

/* ---------- 인벤토리 ---------- */
function freeSlot() { return S.inv.indexOf(null); }
function goldCount() { return S.cheat && S.cheat.gold ? Infinity : S.gold; }            // 테스트: 재화 무한 (줄지 않는다)
function payGold(n) { if (!(S.cheat && S.cheat.gold)) S.gold -= n; }
function meltCount() { return S.cheat && S.cheat.melt ? Infinity : S.melt || 0; }       // 테스트: 용해로 무한 (게이지가 줄지 않는다)
function addItem(item) {
  const i = freeSlot(); if (i < 0) return -1;
  S.inv[i] = item; return i;
}
function weaponCount() {
  let n = 0;
  for (const w of S.slots) if (w) n++;
  for (const it of S.inv) if (it && it.kind === 'w') n++;
  return n;
}
function ownedTypes() {
  const o = {};
  for (const w of S.slots) if (w) o[w.type] = 1;
  for (const it of S.inv) if (it && it.kind === 'w') o[it.type] = 1;
  return o;
}

/* ---------- 상점 (T53b2, 사용자 2026-12-22. 생성 버튼을 대신한다) ---------- */
// 웨이브를 막을 때마다 새 상품 cells 칸: 앞의 parts 칸은 등급이 정해진 파츠, 나머지는 파츠 금고나 아이템. 정비 때만 산다
// 새로고침 비용 rr x 2^(이번 정비에 새로고침한 수), 웨이브마다 처음부터, 횟수 제한 없음. 찜(hold)한 상품 하나는 새로고침과 다음 웨이브에도 그 칸에 남는다
// 높은 것의 비중: 웨이브 n 에서 hi = n / (n + hiN). 파츠 칸의 등급은 hi 확률로 특제형 금고의 표(BOX_W.sbox), 아니면 보급형의 표. 금고 칸은 hi 확률로 특제형
// price: 파츠 등급별 값. item: 상품 값 (하나), stock: 한 칸에 몇 개까지 파나 (없으면 1), w: 아이템끼리의 뽑힐 가중치. pouch 는 황금 블록 ITEM.pouch[0] 개가 한 묶음
// 값은 모두 처음 안이고 세기는 T53d 에서 맞춘다 (아이템 값은 T43 의 '웨이브 재화 몇 개치'에서 약 0.8배: 전설 파츠 1.9개치 -> 1500)
const SHOP = { cells: 5, parts: 3, price: [150, 300, 600, 1500], rr: 20, hiN: 15, box: 0.6,
  item: { pbox: 150, sbox: 450, stone: 150, pouch: 300, safe: 700, flare: 800, reaug: 1500, deal: 1400, wanted: 1800 },
  stock: { pbox: 3, sbox: 3, stone: 3 }, w: { stone: 3, pouch: 3, safe: 2, flare: 1.5, reaug: 1, deal: 1, wanted: 1 } };
function shopHi() { const n = Math.max(1, S.wn); return n / (n + SHOP.hiN); }
function shopCell(i, rg, used) {   // i 번 칸의 새 상품. used: 이미 있는 것의 id (같은 것이 두 번 나오지 않게)
  const hi = rg() < shopHi();
  if (i < SHOP.parts) {
    if (hasPact('forge')) return null;                               // 용광로의 축복: 파츠와 파츠 금고가 나오지 않는다
    const g = wpick(BOX_W[hi ? 'sbox' : 'pbox'], rg); let p = newPart(false, rg, g);
    for (let k = 0; k < 9 && used[p.id]; k++) p = newPart(false, rg, g);
    used[p.id] = 1; return { k: 'p', id: p.id, g, price: SHOP.price[g], n: 1 };
  }
  let id = !hasPact('forge') && rg() < SHOP.box ? (hi ? 'sbox' : 'pbox') : '';
  if (!id || used[id]) { const ids = Object.keys(SHOP.w).filter((x) => !used[x]); id = ids[wpick(ids.map((x) => SHOP.w[x]), rg)]; }
  used[id] = 1; return { k: 'i', id, price: SHOP.item[id], n: SHOP.stock[id] || 1 };
}
function shopRoll(fresh) {   // 새 상품. fresh: 웨이브를 막은 뒤 (새로고침 비용이 처음으로)
  const o = S.shop, rg = subG(), used = {}, hold = o && o.hold >= 0 && o.it[o.hold] && o.it[o.hold].n > 0 ? o.hold : -1, it = [];
  if (hold >= 0) used[o.it[hold].id] = 1;
  if (S.tut) used[TUT.part] = 1;
  for (let i = 0; i < SHOP.cells; i++) it.push(i === hold ? o.it[i] : shopCell(i, rg, used));
  S.shop = { it, hold, rr: fresh || !o ? 0 : o.rr };
  if (S.tut) it[0] = { k: 'p', id: TUT.part, g: 0, price: SHOP.price[0], n: 1 };   // 튜토리얼 (T50): 첫 칸은 정해 둔 파츠
}
function shopBan() { return hasPact('relic') && S.rlB != null && S.wn < S.rlB; }   // 유물 거래: 상점을 못 쓰는 동안
// 지금 상점을 쓸 수 있나. 반환: '' 또는 이유 (판이 없는 예전 방식(도구)은 정비가 없어 늘 됨)
function shopNo() {
  if (!S || !S.shop || S.over || S.pendingAug || S.augQ || S.pendingPact || S.fcP) return 'busy';
  if (S.prep && (S.prep.phase !== 'rest' || chalOpen() || (S.chRw && !S.chRw.done))) return 'busy';
  return shopBan() ? 'ban' : '';
}
function shopMul() { return (hasPact('smuggle') ? PACT.smuggleCost : 1) * (hasPact('supply') ? PACT.supplyCost : 1) * (1 - (S.base ? bstats().genCut : 0)); }   // 밀수·보급 독점·설계 도면 (새로고침 비용에는 안 듦)
function shopPrice(i) { const o = S.shop && S.shop.it[i]; return o ? Math.max(1, Math.round(o.price * shopMul())) : 0; }
function shopRrCost() { return SHOP.rr * Math.pow(2, S.shop ? S.shop.rr : 0); }
function shopItem(o) { return o.k === 'p' ? { kind: 'p', id: o.id, g: o.g } : Object.assign(mkItem(o.id, 0), o.id === 'pouch' ? {} : { n: 1 }); }   // 사면 받는 물건
// 살 수 있나: '' 또는 이유 (busy·ban·sold·gold·full)
function shopBlock(i) {
  const why = shopNo(), o = S && S.shop && S.shop.it[i]; if (why) return why;
  if (!o || o.n < 1) return 'sold';
  if (goldCount() < shopPrice(i)) return 'gold';
  return freeSlot() < 0 && !stackOf(shopItem(o)) ? 'full' : '';
}
function shopBuy(i) {
  const why = shopBlock(i); if (why) return { ok: false, reason: why, n: why === 'ban' ? S.rlB - S.wn : 0 };
  const o = S.shop.it[i], cost = shopPrice(i), item = shopItem(o);
  payGold(cost); S.buyN = (S.buyN || 0) + 1; S.invDirty = true;
  if (--o.n < 1 && S.shop.hold === i) S.shop.hold = -1;
  if (hasPact('smuggle') && subG()() < PACT.smuggleMiss) return { ok: true, miss: true, item, cost };   // 밀수: 값만 나가고 사라짐
  return { ok: true, item, cost, at: putItem(item) };
}
function shopReroll() {
  const why = shopNo(); if (why) return { ok: false, reason: why, n: why === 'ban' ? S.rlB - S.wn : 0 };
  const c = shopRrCost(); if (goldCount() < c) return { ok: false, reason: 'gold' };
  payGold(c); S.shop.rr++; shopRoll(false);
  return { ok: true, cost: c };
}
function shopHold(i) { const o = S && S.shop && S.shop.it[i]; if (!o || o.n < 1 || shopNo()) return false; S.shop.hold = S.shop.hold === i ? -1 : i; return true; }
// 물건을 인벤토리에 넣는다: 쌓이는 것은 있는 무더기에, 아니면 at(주면) 또는 빈 칸에. 반환: 칸 번호 (-1 자리 없음)
function putItem(it, at) {
  const st = stackOf(it); if (st) { st.n += it.n; return S.inv.indexOf(st); }
  const i = at >= 0 && !S.inv[at] ? at : freeSlot(); if (i >= 0) S.inv[i] = it; return i;
}
// 파츠 금고의 등급 확률 (일반, 희귀, 영웅, 전설 %)
const BOX_W = { pbox: [66, 25, 7.5, 1.5], sbox: [0, 54, 37, 9] };
const PART_W = [66, 25, 7.5, 1.5];   // 파츠 등급 가중치 (일반, 희귀, 영웅, 전설)
// 등급 굴림. boost 숫자 n(보급 상자 = 보급형 파츠 금고 n개 값, true = 3)이면 확률 식 P(등급 <= g) = F(g)^n 으로 한 번만 굴리고 일반은 희귀로
// (2026-12-16 사용자: 여러 번 뽑기 대신 식. 용해로와 같은 식이고 값은 예전 n번 뽑아 최고·최소 희귀와 같음)
function rollPartGrade(boost, r) {
  if (!boost) return wpick(PART_W, r);   // 시간과 무관한 고정 확률
  const n = boost === true ? 3 : boost, tot = PART_W.reduce((a, b) => a + b, 0), u = r();
  const F1 = (PART_W[0] + PART_W[1]) / tot, F2 = (tot - PART_W[3]) / tot;   // 희귀 이하, 영웅 이하
  return u < Math.pow(F1, n) ? 1 : u < Math.pow(F2, n) ? 2 : 3;
}
// 보스 보상 파츠 등급 확률 % (일반, 희귀, 영웅, 전설). 2026-12-16 사용자: 여러 번 뽑아 최고 대신 정해 둔 확률로 (값은 예전 세 번 뽑아 최고·최소 희귀와 같음).
// coin: 행운의 동전 (예전 한 번 뽑기 + 최소 희귀). 보물 탐지기(loot)는 전설 +%p 를 희귀 몫에서 (합, 희귀 몫이 상한)
const BOSS_PG = { base: [0, 75.4, 20.2, 4.4], coin: [0, 91, 7.5, 1.5] };
function bossGrade(r) {
  const t = BOSS_PG[hasPact('coin') ? 'coin' : 'base'].slice(), up = Math.min(t[1], S.base ? bstats().loot : 0);
  t[1] -= up; t[3] += up;
  return wpick(t, r);
}
function newPart(boost, r, g0) {   // g0: 등급을 정해 둔다 (황금 적을 다 깎은 전설 파츠)
  r = r || subG();
  const g = g0 != null ? g0 : rollPartGrade(boost, r);
  const ids = (r() < CFG.basePartShare ? BASE_PART_IDS : WEAPON_PART_IDS).filter(id => gradeOk(PARTS[id], g) && boardOk(PARTS[id]));
  return { kind: 'p', id: pick(ids, r), g };
}
function randomWeapon(preferNew, r) {
  let ids = WEAPON_IDS;
  if (preferNew) { const o = ownedTypes(); const f = ids.filter(id => !o[id]); if (f.length) ids = f; }
  return newWeapon(pick(ids, r || subG()));
}
// 이자 미리 보기 (T47g, 화면용): 지금 다음 웨이브를 시작하면 받을 이자와 상한 (원금은 통장 재화 S.bank, T48). full: 이자가 상한에 닿는 통장 재화
function intrNext() {
  if (!S || !hasPact('interest')) return null;
  const k = S.wn; S.wn = k + 1; const g = waveGold(); S.wn = k;
  const cap = Math.floor(g * PACT.intrCap);
  return { v: Math.min(Math.floor((S.bank || 0) * PACT.intrRate), cap), cap, full: Math.ceil(cap / PACT.intrRate), bank: Math.floor(S.bank || 0) };
}
// 통장 (T48, 이자 거래): 정비 때만 재화를 넣고(v > 0) 뺀다(v < 0). 통장 재화는 상점·강화에 못 쓰고, 웨이브를 막으면 이자가 통장에 붙는다
function bankOk() { return !!(S && S.pipe && hasPact('interest') && S.prep && S.prep.phase === 'rest' && !S.over); }
function bankMove(v) {
  if (!bankOk()) return { ok: false, reason: 'busy' };
  const b = S.bank || 0;
  v = Math.floor(v > 0 ? Math.min(v, Math.max(0, Math.floor(S.gold))) : Math.max(v, -Math.floor(b)));
  if (!v) return { ok: false, reason: v === 0 && S.gold < 1 ? 'gold' : 'zero' };
  S.gold -= v; S.bank = b + v; S.invDirty = true;
  return { ok: true, v, bank: S.bank };
}
function bossDrop(type) {   // type: 처치한 보스 종류 (전설 파츠가 나오면 SP_LEGEND 확률로 그 보스의 전리품, 연결 모드만. T18)
  const nW = weaponCount();
  const rg = subG();
  if (!S.pipe && rg() < (nW < 5 ? 0.6 : 0.12)) return randomWeapon(true, rg);   // 연결 모드는 무기 없음 (교체로만): 황금 티켓 4% · 파츠 96%
  if (CFG.waves && rg() < (hasPact('coin') ? PACT.coinTicket : GOLD.ticket)) return { kind: 't' };   // 파츠 대신 황금 티켓 (웨이브가 없는 측정 도구에서는 나오지 않는다). 행운의 동전: 15%
  const p = newPart(false, rg, bossGrade(rg));   // 등급은 BOSS_PG 표 (행운의 동전·보물 탐지기 포함)
  return spSwap(p, rg, (id) => PARTS[id].sp === 'boss' && PARTS[id].boss === type, SP_LEGEND.boss);
}
// 특별 파츠 (T18): 전설 파츠를 SP_LEGEND 확률로 고른 특별 파츠(f 에 맞는 것 중 하나)로 바꾼다. 연결 모드만 (도구의 예전 방식과 난수는 그대로)
function spSwap(p, rg, f, q) {
  if (!S.pipe || !p || p.kind !== 'p' || p.g !== 3) return p;
  const ids = SP_IDS.filter(f); if (!ids.length || (q < 1 && rg() >= q)) return p;
  return { kind: 'p', id: pick(ids, rg), g: 3 };
}
// 다음 보스를 정하는 것(거래 티켓 S.dT · 보스 수배서 S.wd · 황금 티켓 S.gT)은 연속으로 쓰지 못하고(같은 것끼리도), 다음 보스가 천칭이면 쓰지 못한다 (사용자 2026-12-15·16: 겹치면 하나만 적용됨). 이유: 'set' 이미 정해짐, 'scale' 천칭 차례
const bossSetBy = () => (S.dT || S.wd || S.gT > 0 ? 'set' : chalScaleNext() ? 'scale' : '');
// 황금 티켓 사용: 다음 보스가 황금체가 된다 (여러 장이면 차례로. 천칭 차례는 건너뛴다)
function useTicket(i) {
  const it = S.inv[i];
  if (!it || it.kind !== 't' || S.over) return { ok: false };
  { const why = bossSetBy(); if (why) return { ok: false, reason: why }; }
  S.inv[i] = null; S.gT = (S.gT || 0) + 1; S.invDirty = true;
  return { ok: true, n: S.gT };
}

/* ---------- 아이템 (T25, 사용자 결정 2026-12-04, 연결 모드만) ---------- */
// 인벤토리 물건 { kind: 'i', id, g, n }. 황금 티켓은 예전부터 있던 { kind: 't' } 그대로. 도전 보상 카드와 보급형 꾸러미 금고에서 나온다. 정비 때만 쓴다
// to: 쓸 때 고르는 것 ('slot' 무기 칸, 'boss' 보스 종류). stack: 한 칸에 쌓인다
const ITEMS = {
  deal:   { name: '거래 티켓',         g: 3, d: () => '쓰면 다음 웨이브의 보스가 천칭이 됩니다.' },
  wanted: { name: '보스 수배서',       g: 3, to: 'boss', d: () => '다음 보스를 고릅니다. 쓰러뜨리면 그 보스 파츠를 받습니다.' },
  vault:  { name: '보스의 파츠 금고',   g: 3, d: () => '열면 보스 파츠 하나가 나옵니다.' },
  flare:  { name: '보급 신호탄',       g: 2, d: () => `쓰면 다음 웨이브에 보급 상자가 ${ITEM.flare}번 날아옵니다.` },
  reaug:  { name: '증강 재선택권',      g: 2, to: 'slot', d: () => '무기의 지금 단계로 증강을 다시 고릅니다.' },
  pouch:  { name: '황금 블록 주머니',   g: 1, stack: 1, d: () => '쓰면 다음 웨이브 블록판에 황금 블록이 놓입니다. 쓸 개수를 고릅니다.' },
  safe:   { name: '보급형 꾸러미 금고',  g: 1, stack: 1, d: () => '열면 아이템 하나가 나옵니다.' },
  pbox:   { name: '보급형 파츠 금고',   g: 0, stack: 1, d: () => `열면 파츠 하나가 나옵니다. ${boxOdds('pbox')}` },
  sbox:   { name: '특제형 파츠 금고',   g: 1, stack: 1, d: () => `열면 파츠 하나가 나옵니다. ${boxOdds('sbox')}` },
  stone:  { name: '승급석',           g: 0, stack: 1, d: () => `파츠를 다음 등급으로 올립니다. 일반 ${ITEM.need[0]}개 · 희귀 ${ITEM.need[1]}개 · 영웅 ${ITEM.need[2]}개` },
};
const boxOdds = (id) => BOX_W[id].map((v, g) => (v ? `${GRADES[g]} ${v}%` : '')).filter(Boolean).join(' / ');
const ITEM = {
  need: [1, 2, 6],            // 승급석: 파츠 등급마다 필요한 수 (오르는 가치의 비. 등급 배수 0.25/0.5/1/2.5 의 차이, 용해로 게이지 차이도 거의 같다)
  stone: [2, 4, 8, 16],       // 보상 등급(일반~전설)마다 주는 승급석. 하나 ≈ 웨이브 재화 0.19개치 (등급 값 0.4/0.8/1.6/3.2, 2026-12-16 도전 보상 다시 맞춤, docs/tasks.md T43)
  pouch: [4, 8, 16, 32],      // 황금 블록 주머니: 보상 등급마다 받는 황금 블록 수 (한 칸에 쌓이고 n = 황금 블록 개수). 하나 ≈ 0.1개치
  board: 25,                  // 블록판 칸 수 (5x5)
  flare: 2,                   // 보급 신호탄: 그 웨이브의 보급 상자 수 (보통 확률은 굴리지 않는다)
  pbox: 3, sbox: 2,           // 도전 보상 카드(일반·희귀)와 보급 상자가 주는 파츠 금고 수
  safeW: [92, 6, 2],          // 보급형 꾸러미 금고: 희귀·영웅·전설 확률 (기대값 약 0.9개치 = 희귀 카드쯤)
};
// 보급형 꾸러미 금고에서 나오는 것 (등급마다). 새 아이템은 뽑기로 나와도 어색하지 않으면 여기에 더한다. 'gold' = 황금 티켓
const SAFE_POOL = { 1: ['pouch', 'stone'], 2: ['stone', 'reaug', 'deal', 'wanted'], 3: ['gold', 'vault', 'stone'] };
const bossPart = (t) => SP_IDS.find((id) => PARTS[id].sp === 'boss' && PARTS[id].boss === t);
const WANTED = SP_IDS.filter((id) => PARTS[id].sp === 'boss').map((id) => PARTS[id].boss);   // 보스 파츠가 있는 보스
function mkItem(id, q) {   // q: 보상 등급 (1 희귀, 2 영웅, 3 전설). 수나 세기가 등급을 따라가는 것만 쓴다
  if (id === 'gold') return { kind: 't' };
  const D = ITEMS[id]; if (!D) return null;
  if (id === 'stone') return { kind: 'i', id, g: 0, n: ITEM.stone[Math.min(3, q || 0)] };
  if (id === 'pouch') return { kind: 'i', id, g: 1, blk: 1, n: ITEM.pouch[Math.min(3, q || 0)] };
  return { kind: 'i', id, g: D.g, n: id === 'pbox' || id === 'sbox' ? ITEM[id] : 1 };
}
const stackOf = (it) => (it && it.kind === 'i' && ITEMS[it.id] && ITEMS[it.id].stack ? S.inv.find((o) => o && o !== it && o.kind === 'i' && o.id === it.id) : null);   // 이미 있는 같은 물건 무더기
// 주머니로 지금 더 놓을 수 있는 황금 블록 수: 새 판의 25칸에서 이미 정해진 황금 블록(만능 주형·병주고 약주고·이미 쓴 주머니)과 돌 자리를 뺀다
function pouchRoom() { return Math.max(0, ITEM.board - (S.pch || 0) - (S && bstats().mold || 0) - (hasPact('mixed') ? PACT.mixGold + PACT.mixStone : 0)); }
function pouchMax(i) { const it = S && S.inv[i]; return it && it.id === 'pouch' ? Math.min(it.n, pouchRoom()) : 0; }
// 여는 금고 (T53b2: 한 칸에 쌓이고 여러 개를 한 번에 연다). 한 번에 여는 수는 나온 것이 들어갈 빈 칸까지 (다 열면 금고가 있던 칸도 빈다)
const BOXES = { safe: 1, vault: 1, pbox: 1, sbox: 1 };
function boxMax(i) { const it = S && S.inv[i]; if (!it || !BOXES[it.id]) return 0; let f = 0; for (const o of S.inv) if (!o) f++; return it.n <= f + 1 ? it.n : f; }
const stoneN = () => S.inv.reduce((a, o) => a + (o && o.kind === 'i' && o.id === 'stone' ? o.n : 0), 0);
// 지금 쓸 수 있나. 반환: '' 또는 이유
function itemBlock(i, arg) {
  const it = S && S.inv[i], P = S && S.prep;
  if (!it || it.kind !== 'i' || !ITEMS[it.id]) return 'none';
  if (P ? P.phase !== 'rest' : !BOXES[it.id]) return 'busy';                          // 정비 때만. 예전 방식(도구)은 정비가 없어 금고만 연다
  if (S.over || S.pendingAug || S.augQ || S.pendingPact || S.fcP || chalOpen() || (S.chRw && !S.chRw.done)) return 'busy';
  if (it.id === 'stone') return 'part';                                            // 파츠 쪽에서 쓴다 (promote)
  if (it.id === 'deal') return bossSetBy() || (PACT_IDS.some((id) => S.pacts.indexOf(id) < 0 && boardOk(PACTS[id])) ? '' : 'none');
  if (it.id === 'flare') return S.flr ? 'dup' : '';
  if (it.id === 'pouch') return pouchMax(i) < 1 ? 'full' : '';
  if (BOXES[it.id]) return boxMax(i) < 1 ? 'full' : '';
  if (it.id === 'wanted') return bossSetBy() || (arg == null || WANTED.indexOf(arg) >= 0 ? '' : 'none');
  if (it.id === 'reaug') {
    if (arg == null) return '';
    const w = S.slots[arg]; if (!w) return 'none';
    return reaugLv(w) < CFG.augEvery ? 'lv' : '';
  }
  return '';
}
// 증강 재선택: 지금 강화에서 가장 가까운(낮은 쪽) 선택 단계. 50강과 진화 무기는 50강 선택과 똑같다 (사용자 결정: 모아 두었다 쓰는 것도 전략)
function reaugLv(w) { return Math.min(CFG.augTop, Math.floor(w.lv / CFG.augEvery) * CFG.augEvery); }
function useItem(i, arg) {
  const why = itemBlock(i, arg), it = S && S.inv[i];
  if (why) return { ok: false, reason: why };
  if (ITEMS[it.id].to && arg == null) return { ok: false, reason: 'target' };
  let pn = 0;
  if (it.id === 'pouch') { pn = Math.max(1, Math.min(arg == null ? 1 : Math.floor(arg), pouchMax(i))); arg = null; }
  if (BOXES[it.id]) { pn = Math.max(1, Math.min(arg == null ? 1 : Math.floor(arg), boxMax(i))); arg = null; }
  const out = { ok: true, id: it.id, n: pn };
  if (it.id === 'reaug') {
    const w = S.slots[arg], lv = reaugLv(w), options = rollAugs(w.augs, AUG_POOL[w.type], lv);
    if (!options.length) return { ok: false, reason: 'none' };
    S.pendingAug = { slot: arg, lv, re: 1, options };
  }
  if (pn && it.n > pn) it.n -= pn; else S.inv[i] = null;
  S.invDirty = true;
  if (it.id === 'deal') S.dT = 1;
  else if (it.id === 'flare') S.flr = 1;
  else if (it.id === 'pouch') S.pch = (S.pch || 0) + pn;
  else if (it.id === 'wanted') S.wd = arg;
  else if (BOXES[it.id]) {                                    // 나온 것들 out.got: [{ item, q 등급, at 들어간 칸 }]. item·q·at 은 그중 가장 높은 것 (연출용)
    out.got = [];
    for (let k = 0; k < pn; k++) {
      const r = subG(); let item, q = 3;
      if (it.id === 'vault') {                                  // 아직 없는 보스 파츠부터
        const own = {}; for (const o of S.inv.concat(S.drops, S.base.parts, ...S.slots.map((w) => (w ? w.parts : [])))) if (o && PARTS[o.id]) own[o.id] = 1;
        const all = WANTED.map(bossPart), fresh = all.filter((id) => !own[id]);
        out.can = fresh.length ? fresh : all; item = { kind: 'p', id: pick(out.can, r), g: 3 };
      } else if (it.id === 'safe') { q = 1 + wpick(ITEM.safeW, r); item = mkItem(pick(SAFE_POOL[q], r), q); }
      else { q = wpick(BOX_W[it.id], r); item = newPart(false, r, q); }
      out.got.push({ item, q, n: item.n || 1, at: putItem(item, i) });   // n: 이번에 나온 수 (쌓이면 item.n 은 무더기가 된다)
    }
    const b = out.got.reduce((a, o) => (o.q > a.q ? o : a)); out.item = b.item.kind === 'i' ? Object.assign({}, b.item, { n: b.n }) : b.item; out.q = b.q; out.at = b.at;
  }
  return out;
}
// 승급석: 파츠를 다음 등급으로. 특별 파츠와 다음 등급이 없는 파츠는 안 된다
// at: 인벤토리 칸 번호, 또는 장착한 파츠 { k: 무기 칸 번호나 'base', p: 파츠 칸 번호 }
const promHold = (at) => (at.k === 'base' ? S.base : S.slots[at.k]);
function promPart(at) {
  if (!S || at == null) return null;
  if (typeof at === 'number') { const it = S.inv[at]; return it && it.kind === 'p' ? it : null; }
  const h = promHold(at); return (h && h.parts[at.p]) || null;
}
function promoteInfo(at) {
  const it = promPart(at); if (!it || it.g > 2) return null;
  const D = PARTS[it.id]; if (!D || D.sp || !gradeOk(D, it.g + 1)) return null;
  return { need: ITEM.need[it.g], have: stoneN() };
}
function promote(at) {
  const f = promoteInfo(at), P = S && S.prep;
  if (!f || f.have < f.need || S.over || (P && P.phase !== 'rest')) return { ok: false };
  let n = f.need;
  for (let k = 0; k < S.inv.length && n > 0; k++) {
    const o = S.inv[k]; if (!o || o.kind !== 'i' || o.id !== 'stone') continue;
    const u = Math.min(n, o.n); o.n -= u; n -= u; if (!o.n) S.inv[k] = null;
  }
  const it = promPart(at), up = Object.assign({}, it, { g: it.g + 1 });
  if (typeof at === 'number') S.inv[at] = up;
  else { const h = promHold(at); h.parts[at.p] = up; if (at.k === 'base') bdirty(); else dirty(h); S.slotDirty = true; }
  S.invDirty = true;
  return { ok: true, g: up.g };
}

/* ---------- 장착과 해제 ---------- */
function discard(i) { if (S.inv[i]) { S.inv[i] = null; return true; } return false; }
function moveInv(a, b) { // 인벤토리 안에서 자리 바꾸기
  if (a === b) return false;
  const x = S.inv[a], y = S.inv[b]; if (!x) return false;
  S.inv[a] = y; S.inv[b] = x; return true;
}
// 봉쇄체가 잠근 칸(잠금이 실제로 걸린 때만. 예고 중에는 아직 옮길 수 있다)
function isLocked(k) { const lk = S.locks && S.locks[k]; return !!lk && lk.l > 0; }
function unrust(w) { if (!w) return; if (w.rz || w.gz || w.cz) { w.rz = 0; w.gz = 0; w.cz = 0; dirty(w); } w.sz = 0; }   // 칸을 떠난 무기는 부식·봉쇄·망령·결정 블록과 이어져 있지 않다
// 연결 모드: 무기는 인벤토리에 들어가지 않는다 (사용자 결정 2026-11-28. 무기는 교체로만 바꾸고, 장착 해제·분해 없음).
// 그래서 인벤토리 무기를 장착하는 길은 빈 칸에만 (예전 저장에 남은 무기가 있어도 setState 가 정리한다)
function equipWeapon(invIdx, slot) {
  const it = S.inv[invIdx];
  if (!it || it.kind !== 'w' || isLocked(slot) || isClosed(slot) || (S.pipe && S.slots[slot])) return false;
  const old = S.slots[slot]; unrust(old);
  S.slots[slot] = it; it.cd = 0.2;
  S.inv[invIdx] = old || null;
  return true;
}
function unequipWeapon(slot, idx) {
  const w = S.slots[slot]; if (!w || isLocked(slot) || S.pipe) return false;   // 연결 모드는 장착 해제 없음
  const i = idx != null && S.inv[idx] === null ? idx : freeSlot(); if (i < 0) return false;
  unrust(w);
  S.inv[i] = w; S.slots[slot] = null; return true;
}
function swapSlots(a, b) {
  if (isLocked(a) || isLocked(b) || isClosed(a) || isClosed(b)) return false;
  const t = S.slots[a]; S.slots[a] = S.slots[b]; S.slots[b] = t;
  for (const w of [S.slots[a], S.slots[b]]) if (w) { w.cd = Math.max(w.cd, 0.2); if (a !== b && stats(w).roam) w.mvT = ROAM.t; }   // 유격 동력기 (T18)
  return true;
}
// 한 무기에 하나만 다는 파츠(one: 도박사의 주사위. 여럿 달아도 겹치지 않아서, T17q): k 칸 말고 다른 칸에 같은 파츠가 있나
function partDup(w, id, k) { return !!PARTS[id].one && w.parts.some((p, i) => p && p.id === id && i !== k); }
function attachPart(invIdx, slot) {
  const it = S.inv[invIdx], w = S.slots[slot];
  if (!it || it.kind !== 'p' || !w) return { ok: false, reason: 'none' };
  if (PARTS[it.id].base) return { ok: false, reason: 'base' };
  if (!partOn(it.id, w.type)) return { ok: false, reason: 'type' };   // 이 무기에는 듣지 않는 파츠 (T33c)
  const k = w.parts.indexOf(null);
  if (k < 0) return { ok: false, reason: 'full' };
  if (partDup(w, it.id, k)) return { ok: false, reason: 'one' };
  w.parts[k] = { id: it.id, g: it.g }; S.inv[invIdx] = null; dirty(w);
  return { ok: true };
}
function replacePart(invIdx, slot, k) { // 가득 찬 무기의 파츠 하나와 맞바꾼다. 빠진 파츠는 인벤토리의 그 칸으로 간다
  const it = S.inv[invIdx], w = S.slots[slot];
  if (!it || it.kind !== 'p' || PARTS[it.id].base || !w || !w.parts[k] || partDup(w, it.id, k) || !partOn(it.id, w.type)) return false;
  const old = w.parts[k];
  w.parts[k] = { id: it.id, g: it.g }; S.inv[invIdx] = { kind: 'p', id: old.id, g: old.g }; dirty(w);
  return true;
}
function putPart(invIdx, slot, k) { // 무기의 k번 파츠 칸에 넣는다. 차 있으면 맞바꾼다
  const it = S.inv[invIdx], w = S.slots[slot];
  if (!it || it.kind !== 'p' || PARTS[it.id].base || !w || partDup(w, it.id, k) || !partOn(it.id, w.type)) return false;
  if (w.parts[k]) return replacePart(invIdx, slot, k);
  w.parts[k] = { id: it.id, g: it.g }; S.inv[invIdx] = null; dirty(w);
  return true;
}
// 기지 파츠: k를 주면 그 칸에(차 있으면 맞바꿈), 안 주면 빈 칸에 넣는다
function basePut(invIdx, k) {
  const it = S.inv[invIdx], b = S.base;
  if (!it || it.kind !== 'p' || !PARTS[it.id].base) return { ok: false, reason: 'none' };
  if (k == null) { k = b.parts.indexOf(null); if (k < 0) return { ok: false, reason: 'full' }; }
  if (partDup(b, it.id, k)) return { ok: false, reason: 'one' };   // 특별 파츠(T18)는 기지에도 하나만
  const old = b.parts[k];
  b.parts[k] = { id: it.id, g: it.g };
  S.inv[invIdx] = old ? { kind: 'p', id: old.id, g: old.g } : null;
  bdirty();
  return { ok: true };
}
function baseDetach(k) {
  const b = S.base; if (!b.parts[k]) return false;
  const i = freeSlot(); if (i < 0) return false;
  S.inv[i] = { kind: 'p', id: b.parts[k].id, g: b.parts[k].g }; b.parts[k] = null; bdirty();
  return true;
}
function meltable(it) { return !!it && (it.kind === 'p' || (it.kind === 'w' && !S.pipe)); }   // 녹일 수 있는 것: 파츠, 무기 (연결 모드는 무기를 녹이지 않는다)
function meltSafe(it) { // 모두 분해에서 제외: 영웅 이상 파츠, 강화된 무기, 영웅 이상 파츠가 달린 무기
  if (it.kind === 'p') return it.g >= 2;
  if (it.kind === 'w') return !!it.evo || (it.lv || 0) >= 1 || (it.parts || []).some(p => p && p.g >= 2);   // 진화한 무기는 늘 제외
  return true;
}
function meltAll() { // 인벤토리의 파츠와 무기를 전부 녹인다 (meltSafe 제외)
  let pts = 0, n = 0;
  for (let i = 0; i < S.inv.length; i++) { const it = S.inv[i]; if (meltable(it) && !meltSafe(it)) { pts += meltPart(i); n++; } }
  return { pts, n };
}
function meltValue(it) { const v = meltRaw(it), k = S && S.base ? bstats().meltUp : 0; return k ? Math.round(v * (1 + k)) : v; }   // 재련 숙련(기지 증강, T33m): 게이지 +%
function meltRaw(it) { // 녹였을 때 얻는 게이지: 파츠는 등급별, 무기는 강화 단계 + 달린 파츠
  if (!it) return 0;
  if (it.kind === 'p') return CFG.meltPts[it.g];
  if (it.kind !== 'w') return 0;
  const lv = it.lv;
  let v = Math.round(30 + 4 * lv + 0.04 * lv * lv);
  for (const p of it.parts || []) if (p) v += CFG.meltPts[p.g];
  return v;
}
function meltPart(i) { // 용해로: 인벤토리의 파츠 또는 무기를 녹여 게이지를 얻는다
  const it = S.inv[i]; if (!meltable(it)) return 0;
  const pts = meltValue(it);
  S.melt = (S.melt || 0) + pts; S.inv[i] = null;
  return pts;
}
function meltList(list) { // 고른 칸들을 녹인다 (영웅 이상도 포함: 직접 고른 것이므로). 반환: 얻은 게이지와 개수
  let pts = 0, n = 0;
  for (const i of list) { if (meltable(S.inv[i])) { pts += meltPart(i); n++; } }
  return { pts, n };
}
function meltAllValue() { // 모두 분해가 얻을 게이지와 개수 (미리 보기)
  let pts = 0, n = 0;
  for (const it of S.inv) if (meltable(it) && !meltSafe(it)) { pts += meltValue(it); n++; }
  return { pts, n };
}
function craftPart() { // 용해로: 게이지를 써서 희귀 이상 파츠를 만든다
  const cc = craftCost();
  if (meltCount() < cc) return { ok: false, reason: 'gauge' };
  const i = freeSlot(); if (i < 0) return { ok: false, reason: 'full' };
  if (!(S.cheat && S.cheat.melt)) S.melt -= cc;
  const m = craftBase() / CFG.craftCost, F = craftCum();
  const rg = subG();
  const c = Math.pow(rg(), 1 / m);          // 연속 최고값: u^(1/m)을 누적 값으로 쓴다. 굴림은 한 번
  let g = F.findIndex(f => c < f); if (g < 0) g = F.length - 1;
  const bs = bstats();
  if (bs.craftLg && g < 3 && rg() < bs.craftLg / Math.pow(F[2], m)) g = 3;   // 재련 숙련 전설 (T33m): 전설 확률 +x%p (전설이 아닐 때 x / P(전설 아님) 로 전설)
  S.crafts = (S.crafts || 0) + 1;
  const item = { kind: 'p', id: pick(PART_IDS.filter(id => gradeOk(PARTS[id], g) && boardOk(PARTS[id])), rg), g };
  S.inv[i] = item;
  let item2 = null, i2 = -1;
  if (bs.craftX && rg() < bs.craftX && (i2 = freeSlot()) >= 0) {   // 재련 숙련 (T33m): 같은 등급의 다른 파츠 하나 더 (빈 칸이 없으면 없음)
    const ids = PART_IDS.filter(id => id !== item.id && gradeOk(PARTS[id], g) && boardOk(PARTS[id]));
    if (ids.length) S.inv[i2] = item2 = { kind: 'p', id: pick(ids, rg), g }; else i2 = -1;
  } else i2 = -1;
  return { ok: true, item, i, item2, i2 };
}
function detachPart(slot, k) {
  const w = S.slots[slot]; if (!w || !w.parts[k]) return false;
  const i = freeSlot(); if (i < 0) return false;
  S.inv[i] = { kind: 'p', id: w.parts[k].id, g: w.parts[k].g }; w.parts[k] = null; dirty(w);
  return true;
}

/* ---------- 강화와 증강 ---------- */
function pactSucc() { return hasPact('gamble') ? PACT.gambleSucc : 0; }
function upgradeInfo(t) { // t: 무기 또는 기지
  const next = t.lv + 1;
  let rate = Math.max(PACT.minSucc, Math.min(1, BAL.success(next) + bstats().luck + pactSucc()));   // 하한 3% (기존 곡선은 10% 이상이라 거래 없이는 그대로)
  if (hasPact('grit')) rate = Math.min(1, rate + PACT.gritSucc * (S.grit || 0));   // 불굴: 실패할 때마다 쌓인 성공률
  if (S.cheat && S.cheat.succ) rate = 1;   // 테스트: 강화 100% 성공
  let cost = CFG.upCost;
  if (hasPact('grit')) cost = Math.round(cost * PACT.gritCost);   // 불굴: 강화 비용 +10%
  return { cost, rate, have: goldCount(), max: !t.evo && t.lv >= (t === S.base ? CFG.maxLv : CFG.evoLv), grit: hasPact('grit') ? S.grit || 0 : 0 };   // 비용은 재화 고정 (T53b2), 느려지는 역할은 성공률이 한다
}
// 목표 단계 (T53b3): 다음에 고르는 것이 생기는 단계 (증강 10강마다, 진화한 무기는 스킬 포인트 5강마다). cost = 거기까지 드는 재화의 기대값 (지금 성공률로)
function goalInfo(t) {
  const st = t.evo ? CFG.skEvery : CFG.augEvery, nx = (Math.floor(t.lv / st) + 1) * st, to = t.evo ? nx : Math.min(CFG.maxLv, nx), u = upgradeInfo(t), up = u.rate - BAL.success(t.lv + 1);
  let n = 0; for (let L = t.lv + 1; L <= to; L++) n += 1 / Math.max(PACT.minSucc, Math.min(1, BAL.success(L) + up));
  return { to, cost: n * u.cost * (1 - bstats().save) };
}
function tryUpgrade(t) {
  const info = upgradeInfo(t);
  if (info.max) return { ok: false, reason: 'max' };
  if (info.have < info.cost) return { ok: false, reason: 'gold' };
  const bs = bstats();
  const u1 = rndG(), u2 = rndG();      // 절약 파츠가 있든 없든 항상 두 번 뽑아, 성공 굴림이 같은 순서에 놓이게 한다
  const saved = bs.save > 0 && u1 < bs.save;
  if (!saved) payGold(info.cost);
  const success = (S.cheat && S.cheat.succ) || u2 < info.rate;   // 테스트: 뽑는 횟수는 그대로 두고 판정만 덮어쓴다
  if (hasPact('grit')) S.grit = success ? 0 : (S.grit || 0) + 1;   // 불굴: 무기·기지 강화가 함께 쓰는 하나
  let drop = false;
  if (!success && hasPact('gamble') && t.lv > 0 && rndG() < PACT.gambleDrop) {   // 도박사: 실패하면 10%로 1단계 하락 (진화한 무기는 50강 아래로는 안 내려감)
    if (t.evo) drop = evoLose(t, 1) > 0;
    else {
      t.hi = Math.max(t.hi || 0, t.lv);   // 이미 받은 증강은 다시 받지 못하게 기록
      t.lv--; drop = true;
      if (t === S.base) bdirty(); else dirty(t);
    }
  }
  return { ok: true, success, saved, drop };
}
function upgrade(slot) {
  const w = S.slots[slot];
  if (!w || S.over || S.pendingAug || S.pendingPact || S.fcP) return { ok: false, reason: 'busy' };
  const r = tryUpgrade(w); if (!r.ok) return r;
  if (S.prep) S.prep.up = (S.prep.up || 0) + 1;   // 이번 정비에서 강화를 해 봤다 (다음 웨이브 확인용, ui)
  if (r.success) {
    w.lv++; dirty(w);
    if (w.lv > S.maxLv) S.maxLv = w.lv;
    if (w.lv % (w.evo ? CFG.skEvery : CFG.augEvery) === 0 && w.lv > (w.hi || 0)) {
      if (w.evo) { if (w.lv <= CFG.skEnd) { w.skp = (w.skp || 0) + 1; r.point = skLeft(w) > 0; } }   // 진화한 무기: 증강 대신 스킬 포인트 (skEnd 까지). point: 쓸 데가 있으면 화면이 스킬 창을 띄운다
      else S.pendingAug = { slot, lv: w.lv, options: rollAugs(w.augs, AUG_POOL[w.type], w.lv) };
    }
  }
  r.lv = w.lv; r.evo = !!w.evo; return r;
}
function upgradeBase() {
  const b = S.base;
  if (S.over || S.pendingAug || S.pendingPact || S.fcP) return { ok: false, reason: 'busy' };
  const r = tryUpgrade(b); if (!r.ok) return r;
  if (S.prep) S.prep.up = (S.prep.up || 0) + 1;
  if (r.success) {
    b.lv++; bdirty();
    if (b.lv % CFG.augEvery === 0 && b.lv > (b.hi || 0)) S.pendingAug = { base: true, slot: -1, lv: b.lv, options: rollAugs(b.augs, AUG_POOL.base, b.lv) };
  }
  r.lv = b.lv; return r;
}
function rollAugs(have, pool, lv) {
  pool = pool.filter(id => boardOk(AUGS[id]));
  // 등급 확률 (T53b1, 사용자 2026-12-22: 10강마다로 줄인 대신 가파르게): f = 단계 / augTop (1 까지). 일반 75(1-f), 영웅 45f, 전설 20f², 나머지 희귀
  //   10강 60/30/9/1, 20강 45/34/18/3, 30강 30/36/27/7, 40강 15/36/36/13 (%). augTop 부터는 첫째가 전설, 나머지는 영웅 이상 (45 : 20)
  const f = Math.min(1, lv / CFG.augTop), top = lv >= CFG.augTop;
  const ws = [75 * (1 - f), 25 + 30 * f - 20 * f * f, 45 * f, 20 * f * f];
  const out = [], r = subG(), sage = hasPact('sage'), nOpt = sage ? 2 : 3;
  for (let k = 0; k < nOpt; k++) {
    let g = wpick(ws, r), cand = [];
    if (sage) g = Math.min(3, g + 1);   // 현자의 눈: 등급 +1단계
    if (top) g = k === 0 ? 3 : 2 + wpick([ws[2], ws[3]], r);
    for (let tries = 0; tries < 4 && !cand.length; tries++) {
      cand = pool.filter(id => gradeOk(AUGS[id], g) && !out.some(o => o.id === id) &&
        !have.some(a => a && a.id === id && a.g >= g));
      if (!cand.length) g = Math.min(3, g + 1);
    }
    if (!cand.length) cand = pool.filter(id => !out.some(o => o.id === id));
    const id = cand[Math.floor(r() * cand.length)];   // T33c: 무기 증강은 모두 공용이라 같은 무게
    out.push({ id, g: Math.min(AUGS[id].max != null ? AUGS[id].max : 3, Math.max(g, AUGS[id].min)) });
  }
  return out;
}
function augTarget(pa) { return pa.base ? S.base : S.slots[pa.slot]; }
// 반환: {ok} 또는 {ok:false, need:'replace'} (칸이 가득 차서 교체할 칸을 골라야 함)
function chooseAug(i, replaceIdx) {
  const pa = S.pendingAug; if (!pa) return { ok: false };
  const t = augTarget(pa), opt = pa.options[i];
  if (!t || !opt) { S.pendingAug = null; return { ok: false }; }
  let k = t.augs.findIndex(a => a && a.id === opt.id);
  if (k < 0) k = t.augs.indexOf(null);
  if (k < 0) {
    if (replaceIdx == null || replaceIdx < 0 || replaceIdx > 2) return { ok: false, need: 'replace' };
    k = replaceIdx;
  }
  t.augs[k] = { id: opt.id, g: opt.g };
  if (pa.base) bdirty(); else dirty(t);
  S.pendingAug = null; augNext();
  return { ok: true };
}
function skipAug(force) { if (!force && hasPact('sage')) return false; S.pendingAug = null; augNext(); return true; }   // 현자의 눈: 건너뛸 수 없다 (force는 대상이 사라진 경우 정리용)

/* ---------- 무기 교체 (T13f, 연결 모드) ---------- */
// 정비 때 진화하지 않은 lv 강 이상 무기를 재화를 내고 다른 종류로 바꾼다 (지금과 다른 7종, 이미 장착한 종류도 된다).
// 새 무기(newWeapon)에 강화 단계 −loss 와 파츠를 옮긴다 (맞지 않는 파츠는 플레이어가 옮긴다). 처치·피해 기록은 새 무기라 0부터.
// 증강은 비우고, 새 단계까지 augEvery 강마다(10, 20, …) 그 단계 기준의 rollAugs 로 차례로 다시 고른다 (보통으로 그 단계까지 올린 무기와 기대값이 같다).
// hi = 새 단계라 다시 올리면 그 위에서 증강을 받는다. 비용은 재화 고정 cost (사용자 결정 2026-11-28)
const SWAP = { lv: 30, loss: 10, cost: 500 };   // cost 3000 -> 500 (T53b2: 재화 고정. 예전 30강 즈음(웨이브 7)의 웨이브 재화 0.5개치 그대로)
function swapCost() { return SWAP.cost; }
function canSwap(slot, type) {
  const w = S && S.slots[slot];
  const o = { ok: false, reason: '', cost: S ? swapCost() : 0, have: S ? goldCount() : 0 };
  if (!w) o.reason = 'none';
  else if (w.evo) o.reason = 'evo';
  else if (w.lv < SWAP.lv) o.reason = 'lv';
  else if (!S.prep || S.prep.phase !== 'rest' || S.over || S.pendingAug || S.augQ || S.pendingPact || S.fcP) o.reason = 'busy';   // 정비 때만
  else if (type != null && (type === w.type || WEAPON_IDS.indexOf(type) < 0)) o.reason = 'type';
  else if (o.have < o.cost) o.reason = 'gold';
  else o.ok = true;
  return o;
}
function swapWeapon(slot, type) {
  if (type == null) return { ok: false, reason: 'type' };
  const c = canSwap(slot, type); if (!c.ok) return c;
  const old = S.slots[slot], lv = old.lv - SWAP.loss, w = newWeapon(type);
  payGold(c.cost);
  w.lv = lv; w.hi = lv; w.parts = old.parts;
  S.slots[slot] = w; S.slotDirty = true; S.invDirty = true;
  const n = Math.floor(lv / CFG.augEvery);
  if (n > 0) { S.augQ = { slot, type, n, k: 0 }; augNext(); }
  return { ok: true, cost: c.cost, from: old.type, type, lv, n };
}
// 교체 뒤 증강 다시 고르기: 하나를 고르거나 건너뛸 때마다 다음 차례를 띄운다 (pendingAug.q = [몇 번째, 모두]). 차례는 S 에 있어 저장·불러오기에도 이어진다
function augNext() {
  if (S.pendingAug) return;
  const q = S.augQ;
  if (!q) {   // 예전 저장에서 비운 기지 증강 (T33m): 지금 기지 단계까지의 augEvery 단계 기준으로 다시 고른다
    if (S.bAugN > 0) { S.bAugN--; const lv = Math.max(CFG.augEvery, Math.floor(S.base.lv / CFG.augEvery) * CFG.augEvery); S.pendingAug = { base: true, slot: -1, lv, options: rollAugs(S.base.augs, AUG_POOL.base, lv) }; }
    return;
  }
  const w = S.slots[q.slot];
  if (!w || w.evo || w.type !== q.type || q.k >= q.n) { S.augQ = null; return; }
  q.k++;
  const lv = q.k * CFG.augEvery;
  S.pendingAug = { slot: q.slot, lv, q: [q.k, q.n], options: rollAugs(w.augs, AUG_POOL[w.type], lv) };
  if (q.k >= q.n) S.augQ = null;
}

/* ---------- 천칭의 거래 ---------- */
// 천칭이 죽으면 아직 받지 않은 거래 중 둘을 rndG로 뽑아 제안한다 (남은 것이 하나면 하나, 없으면 제안 없음)
function offerPact() {
  const pool = PACT_IDS.filter(id => S.pacts.indexOf(id) < 0 && boardOk(PACTS[id])), r = subG(), out = [];   // 판 거래는 연결 모드만
  while (out.length < 2 && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  S.pendingPact = out.length ? out : null;
}
function pactDirty() { bdirty(); }   // 거래는 무기와 기지 능력치 모두에 닿는다
function choosePact(i) {
  const pp = S.pendingPact; if (!pp) return { ok: false };
  const id = pp[i]; if (!id || S.pacts.indexOf(id) >= 0) return { ok: false };
  const res = { ok: true, id };
  S.pacts.push(id); S.pendingPact = null;
  if (id === 'long') { S.longK = 0; S.longT = S.t; }
  if (id === 'loan') { const v = Math.round(loanGold()); S.gold += v; S.loanG = v; res.gold = v; }   // 대출: 받는 순간
  if (id === 'focus' && S.pipe) {             // 연결 모드 (T47g, 사용자): 거래 뒤 사라질 무기를 고른다 (focusPick). 5번 칸이 비어 있으면 고를 것 없음
    if (S.slots[PACT.focusSlot]) { S.fcP = 1; res.pick = true; }
  } else if (id === 'focus') {                // 예전 방식(도구): 5번 칸의 무기는 인벤토리로, 가득 차면 녹인다
    const k = PACT.focusSlot, w = S.slots[k];
    if (w) {
      const f = freeSlot(); unrust(w);
      if (S.pipe) {                           // 연결 모드: 무기는 사라지고(인벤토리에 넣지도 녹이지도 않는다) 달린 파츠만 인벤토리로, 자리가 없는 파츠는 녹인다
        let pts = 0;
        for (const p of w.parts) if (p) { const i = freeSlot(); if (i >= 0) S.inv[i] = { kind: 'p', id: p.id, g: p.g }; else pts += CFG.meltPts[p.g]; }
        S.melt = (S.melt || 0) + pts; S.slots[k] = null; res.moved = 'gone'; res.pts = pts;
      }
      else if (f >= 0) { S.inv[f] = w; S.slots[k] = null; res.moved = 'inv'; }
      else { const pts = meltValue(w); S.melt = (S.melt || 0) + pts; S.slots[k] = null; res.moved = 'melt'; res.pts = pts; }
      if (S.locks) delete S.locks[k];
      if (S.corr && S.corr.k === k) S.corr = null;
      S.slotDirty = true; S.invDirty = true;
    }
  }
  if (id === 'relic') {                        // 전설 무기 파츠 relicN 개 (가득 차면 게이지로), 다음 relicBan 웨이브 동안 상점 못 씀 (T47g, 사용자: 강화 단계를 깎던 것 대신)
    const r = subG(), ids = WEAPON_PART_IDS.filter(pid => gradeOk(PARTS[pid], 3));
    res.items = [];
    for (let n = 0; n < PACT.relicN; n++) {
      const item = { kind: 'p', id: pick(ids, r), g: 3 }, f = freeSlot(), o = { item };
      if (f >= 0) { S.inv[f] = item; o.got = 'inv'; } else { const pts = CFG.meltPts[3]; S.melt = (S.melt || 0) + pts; o.got = 'melt'; o.pts = pts; }
      res.items.push(o);
    }
    S.rlB = S.wn + PACT.relicBan;               // 웨이브 번호가 여기 닿을 때까지 상점 못 씀 (정비 때 S.wn = 막은 웨이브)
    S.invDirty = true;
  }
  pactDirty();
  return res;
}
function skipPact() { S.pendingPact = null; }
// 집중 (T47g): 그 무기에 든 강화 재화의 기대값 (단계마다 비용 / 성공률, 진화했으면 진화 비용도)
function upSpent(w) {
  let v = w.evo ? CFG.evoCost : 0;
  for (let L = 1; L <= w.lv; L++) v += CFG.upCost / BAL.success(L);
  return Math.round(v);
}
// 집중: 고른 무기 칸 k 의 무기가 사라진다. 파츠는 인벤토리로(자리가 없으면 게이지), 강화에 쓴 재화는 돌려받고, 오른쪽 무기들이 한 칸씩 당겨져 5번 칸이 빈다
function focusPick(k) {
  if (!S.fcP) return { ok: false };
  const w = S.slots[k]; if (!w) return { ok: false };
  unrust(w);
  let pts = 0, np = 0;
  for (const p of w.parts) if (p) { const i = freeSlot(); if (i >= 0) { S.inv[i] = { kind: 'p', id: p.id, g: p.g }; np++; } else pts += CFG.meltPts[p.g]; }
  S.melt = (S.melt || 0) + pts;
  const back = upSpent(w); S.gold += back;
  for (let j = k; j < S.slots.length - 1; j++) S.slots[j] = S.slots[j + 1];
  S.slots[S.slots.length - 1] = null;
  S.locks = {}; S.corr = null; S.fcP = 0;
  for (const x of S.slots) if (x) dirty(x);
  S.slotDirty = true; S.invDirty = true;
  return { ok: true, type: w.type, lv: w.lv, np, pts, back };
}

/* ---------- 효과 표시용 ---------- */
let WARN_T = 3;   // 보스 등장 예고(소환진) 시간(초)
let AB_WARN = 4;  // 보스 능력 예고 시간(초): 봉쇄체 칸 잠금, 교란체 판 줄, 석화체 판 칸, 부식체
function snd(name) { if (S.snd && S.snd.length < 24) S.snd.push(name); }
// 보스 능력이 발동한 순간을 화면에 알린다 (번쩍임용)
function abfx(kind, i) { if (S.abfx && S.abfx.length < 8) S.abfx.push({ kind, i }); }
function fx(o) { if (S.fx.length < 200) { o.t = o.d; S.fx.push(o); return o; } return null; }
// 피해 숫자. c: 0 일반, 1 치명타, 2 지속 피해, 4 망령 회복, 5 천칭 무적(IMMUNE)
function fxNum(x, y, v, c) { if (S.fx.length < 270) S.fx.push({ k: 'num', d: 0.6, t: 0.6, x, y, v, c }); }
// 천칭이 단단할 때(피해 0): 숫자 대신 IMMUNE (0.5초에 한 번만)
function immuneFx(e) { if (S.t - (e.imT == null ? -1 : e.imT) < 0.5) return; e.imT = S.t; fxNum(e.x + (rnd() - 0.5) * e.r * 0.6, e.y - e.r * 0.5, 0, 5); }
function flushNum(e) {
  if (e.nAcc > 0) { fxNum(e.x + (rnd() - 0.5) * e.r, e.y - e.r * 0.5, e.nAcc, e.nCrit ? 1 : 0); e.nAcc = 0; e.nCrit = false; e.nT = S.t; }
}
let boomDepth = 0;

/* ---------- 적 생성 ---------- */
function spawn(type, lane, x, y) {
  const d = ENEMIES[type];
  let m = BAL.hpMul(tD()) * (d.boss ? BAL.bossHp : 1);
  if (S.pacts.length) { if (hasPact('greed')) m *= PACT.greedHp; if (hasPact('rush')) m *= PACT.rushHp; if (hasPact('fat')) m *= PACT.fatHp; if (d.boss && type !== 'crate' && hasPact('sweep')) m *= PACT.sweepHp; if (!d.boss && type !== 'heavy' && hasPact('sweep')) m *= PACT.sweepMobHp; if (d.boss && type !== 'crate' && hasPact('hunt')) m *= PACT.huntHp; }   // 이후 등장하는 적부터 (소탕전: 보스, 보급 상자는 빼고)
  const cx = (lane + 0.5) * LW;
  const e = {
    type, lane, x: x != null ? x : cx + (d.boss ? 0 : (rndS() - 0.5) * 30), y: y != null ? y : -d.r,
    r: d.r, hp: d.hp * m, maxHp: d.hp * m, speed: d.speed * BAL.enemySpd * (d.boss ? BAL.bossSpd : 1) * (hasPact('rush') ? PACT.rushSpd : 1) * (hasPact('fat') ? PACT.fatSpd : 1) * (!d.boss && chHas('raid') ? CHAL.rushSpd : 1), leak: d.leak, gold: d.gold * (d.boss ? BAL.bossG : BAL.goldMul(tD())),
    boss: !!d.boss, born: S.t, f0: -1, slowT: 0, slowPct: 0, vulnT: 0, vulnPct: 0, cor: 0, corV: 0, corA: 0, corH: 0, corS: -1, burnT: 0, burnDps: 0, burnSt: null, stunT: 0, dead: false, flash: 0,
    fT: 0, fDps: 0, fSt: null, fcB: null, fcN: 0, fcT: 0, chT: -9,   // 스킬: 화염 화상, 초점 누적, 전기 사슬 기절
  };
  e.x = Math.max(e.r * 0.7, Math.min(W - e.r * 0.7, e.x));
  S.enemies.push(e);
  return e;
}
function spawnWave() {
  const ws = BAL.spawnWeights(S.t);   // 순서: basic, runner, swarm, heavy
  const type = ['basic', 'runner', 'swarm', 'heavy'][wpick(ws, rndS)];
  const lane = Math.floor(rndS() * LANES);
  if (type === 'swarm') {
    for (let k = 0; k < 4; k++) spawn('swarm', lane, (lane + 0.5) * LW + (rndS() - 0.5) * 56, -10 - k * 24);
  } else spawn(type, lane);
}
// 등장 한 번(무리는 한 무리)의 평균 체력 (key 'gold' 면 재화): 가중치 ws, 무리 크기 grp
function evHp(ws, grp, key) {
  let a = 0, b = 0;
  for (let i = 0; i < 4; i++) { a += ws[i] * ENEMIES[EV_T[i]][key || 'hp'] * (i === 2 ? grp : 1); b += ws[i]; }
  return b > 0 ? a / b : ENEMIES.basic[key || 'hp'];
}
const noSwarm = (ws) => [ws[0], ws[1], 0, ws[3]];
// 웨이브 세기 배수 (T40, 사용자 2026-12-15: 웨이브 종류마다 난이도가 비슷하게). 체력의 합이 아니라 '체력 x 이동 속도'의 합(기지 쪽으로 밀려오는 체력의 흐름)을 평소 웨이브와 같게 맞춘다:
// 배수 = (평소 웨이브의 체력 비중 평균 속도 / 이 웨이브의 것)^WAVE_SPD x 종류 배수 k. 빠른 적이 많으면 줄고 느린 적이 많으면 늘며, 시각마다 평소 구성이 바뀌는 것도 따라간다.
// WAVE_SPD 1: tools/wave_eq.js 에서 무기가 가끔 끊기는 조건(판 연결·보스 능력)으로 질주·무리·대형이 평소 웨이브와 같은 기지 피해가 되는 지수 (끊기지 않으면 약 0.6)
const WAVE_SPD = 1;
function evSpd(ws, grp) {   // 등장 한 번의 체력 비중 평균 이동 속도
  let a = 0, b = 0;
  for (let i = 0; i < 4; i++) { const d = ENEMIES[EV_T[i]], h = ws[i] * d.hp * (i === 2 ? grp : 1); a += h * d.speed; b += h; }
  return b > 0 ? a / b : ENEMIES.basic.speed;
}
function waveK(v, tm) {
  const D = WAVES[v], base = BAL.spawnWeights(tm), ws = v === 'line' ? noSwarm(base) : D.w || base;
  return (D.k || 1) * Math.pow(evSpd(base, SWARM_GRP) / evSpd(ws, D.grp || SWARM_GRP), WAVE_SPD);
}
// 새 웨이브: 종류를 고르고, 세기(체력 합)가 예전 연속 등장과 같도록 등장 수를 정한다. 보스 웨이브면 보스를 예고한다
function startWave() {
  const t0 = S.wEnd; S.wn++; S.wEnd = t0 + CFG.waveT; S.wTick = 3;
  // 연결 모드는 웨이브마다 보스가 나온다 (PREP.bossAt 초, 사냥철이면 PACT.huntAt 두 번). 웨이브 종류도 그대로 뽑는다
  const boss = S.prep ? true : S.wn > 1 && t0 >= S.nextBoss - 1e-6;   // 연결 모드는 웨이브마다 보스 (등장 시각은 prepStep 이 정한다)
  let v = 'mix';
  if (boss && !S.prep) { S.nextBoss = t0 + bossInterval(); spawnBoss(); }
  else if (S.wn > 1) { const ids = WAVE_IDS.length > 1 ? WAVE_IDS.filter(id => id !== S.wLast) : WAVE_IDS; v = ids[wpick(ids.map(id => WAVES[id].p), rndS)]; }
  if (!boss || S.prep) S.wLast = v;
  const sT = spawnT(), span = S.prep ? PREP.span : CFG.waveT;   // 등장 시간, 이 웨이브가 맡는 예전 식의 구간 길이
  const t0D = S.prep ? tD() - span / 2 : S.t;                   // 그 구간이 시작하는 난이도 시간
  const sup = hasPact('supply');   // 보급 독점: 웨이브마다 (보스 웨이브도, 굴림 순서는 그대로)
  S.crQ = (S.prep || !boss || sup) && t0D >= CRATE.from && S.spawnAcc > -1e6 && (rndS() < CRATE.p + bstats().lure || sup) ? 0.5 + rndS() * (sT - CRATE.fly - 0.5) : 0;   // 보급 상자: 등장 시간 안에 날아와 사라진다
  S.crF = null;
  if (S.prep && (S.flr || sup)) {                               // 보급 신호탄: 확정으로 ITEM.flare 번 (보통 확률 대신). 보급 독점(T47g): 웨이브마다 PACT.supplyN 번. 앞 상자가 남아 있으면 사라진 뒤에
    const nF = (S.flr ? ITEM.flare : 0) + (sup ? PACT.supplyN : 0);
    S.flr = 0; S.crQ = 0; S.crF = []; const L = sT - CRATE.fly - 0.5;
    for (let k = 0; k < nF; k++) S.crF.push(0.5 + L * (k + 0.7 * rndS()) / nF);
  }
  const D = WAVES[v], tm = S.prep ? tD() : tD() + CFG.waveT / 2, base = BAL.spawnWeights(tm), grp = D.grp || SWARM_GRP;   // tm: 구간 가운데
  const ws = v === 'line' ? noSwarm(base) : D.w || base;
  const hp0 = BAL.spawnRate(tm) * span * evHp(base, SWARM_GRP);   // 예전 방식이면 이 웨이브 동안 나왔을 체력의 합
  const per = v === 'line' ? LANES : v === 'elite' ? ELITE_HP : 1, hpv = per * evHp(ws, grp);
  const n = hp0 * waveK(v, tm) * (S.prep ? PREP.fill : CFG.waveFill) * (boss ? CFG.bossFill : 1) * (hasPact('sweep') ? PACT.sweepN : 1) / hpv;   // 소탕전 (T47g): 적 수 (재화는 아래 gk 가 맞춰 그대로)
  // 재화는 종류와 세기에 상관없이 예전 연속 등장과 같게 맞춘다 (적 수를 줄여도 수입이 줄지 않아, 세기와 성장이 따로 논다)
  const gk = BAL.spawnRate(tm) * span * evHp(base, SWARM_GRP, 'gold') / Math.max(1e-9, n * per * evHp(ws, grp, 'gold'));
  let lanes = null;
  if (v === 'focus') {                       // 한 레인(40%) 또는 붙은 두 레인
    const a = Math.floor(rndS() * LANES);
    lanes = [a];
    if (rndS() < 0.6) lanes.push(a === 0 ? 1 : a === LANES - 1 ? a - 1 : a + (rndS() < 0.5 ? -1 : 1));
  }
  S.wave = { n: S.wn, v, t0, rate: n / sT, boss, ws, grp, lanes, gk, bq: null, bt: null };
  if (S.prep) {
    let bt = (hasPact('hunt') ? PACT.huntAt : [PREP.bossAt]).slice();   // bt: 이 웨이브의 보스 시각 (화면의 웨이브 막대), bq: 아직 예고하지 않은 것
    S.wave.sT = sT;                                                     // 이 웨이브에서 적이 나오는 시간 (급습이면 짧다)
    if (S.ch) {                                                         // 도전 웨이브의 시간 조건 (같은 묶음이라 하나만 걸린다)
      if (chHas('raid')) bt = bt.map((x) => x * sT / PREP.spawnT);      // 급습: 보스 시각도 같은 비율로 당긴다
      else if (chHas('van')) bt = bt.map((x) => Math.max(CHAL.vanMin, x - CHAL.van));   // 선봉 (보스 체력은 appearBoss 의 vanHp)
      else if (chHas('tide')) { const T = Math.min(CHAL.tide, sT - 1), a = sT - T; S.wave.rate = n * (1 - CHAL.tideShare) / a; S.wave.tide = { at: a, rate: n * CHAL.tideShare / T }; }   // 밀물: 마지막 T 초에 몫만큼, 나머지는 앞에
    }
    if (S.tut) { bt = []; S.wave.sT = TUT.spawn; }                    // 튜토리얼: 보스 없이 짧게
    S.wave.bt = bt; S.wave.bq = bt.slice();
  }
  if (!S.prep && !boss && S.spawnAcc > -1e6) { S.fx = S.fx.filter(f => f.k !== 'wave'); fx({ k: 'wave', d: 2, n: S.wn, text: D.name, v }); snd('wave'); }   // 앞 웨이브 이름이 남아 있으면 지운다 (테스트로 건너뛸 때)   // 도구가 등장을 끈 장면에서는 알리지 않는다
}
// 보통 웨이브 하나가 주는 처치 재화 (보스와 재화 보너스는 빼고). 웨이브 번호와 상관없이 같다 (T53b2). 예전 방식(도구)은 웨이브가 짧은 만큼
function waveGold() { return BAL.waveG * (S && S.prep ? 1 : CFG.waveT / PREP.span); }
// 황금체가 나타남: 체력 배수, 받을 재화 (이동 속도는 다른 보스와 같이 ENEMIES.gold.speed 에 보스 배수. 2026-12-05 기지까지 고정 시간에서 바꿈)
function goldInit(e) {
  e.hp *= GOLD.hp; e.maxHp *= GOLD.hp;
  e.gd = { G: waveGold() * (S.prep ? GOLD.waves : GOLD.old), bt: GOLD.blk0, got: 0, acc: 0 };
}
// 황금 블록 (연결 모드): GOLD.blk 초마다 판의 보통 블록 하나(굳은 칸, 이미 황금인 블록 빼고)를 황금 블록으로 바꾼다
function goldBlk(e, dt) {
  const b = S.m3, g = e.gd;
  if (!b || !S.prep || S.prep.phase !== 'wave' || (g.bt -= dt) > 0) return;
  g.bt += GOLD.blk;
  const c = []; for (let i = 0; i < b.g.length; i++) { const o = b.g[i]; if (o && !o.st && !o.rb && !o.hm && !o.sv && o.s !== 'gold' && !o.ru && !o.sl && !o.gh && !o.ghw && !o.ruw) c.push(i); }   // 부식·봉쇄·망령 블록(과 망령 예고)과 잡석, 망치 블록, 깬 석판은 황금이 되지 않는다
  if (!c.length) return;
  const i = pick(c, rndS); b.g[i].s = 'gold'; b.ev.push({ k: 'gold', i }); snd('goldblk');
}
// 황금체가 받은 피해만큼 재화 (다 깎으면 gd.G, 무기의 재화 보너스와 기지의 재화 획득을 곱한다).
// 화면용 동전: 받은 재화가 동전 하나 몫(gd.G / GOLD.coin)만큼 모일 때마다 그 수만큼 한 번에 터뜨린다 (큰 한 방은 한꺼번에 많이, 자주 때리는 무기는 조금씩. 몫이 시간에 따라 커지므로 후반에도 수가 같다). 한 프레임에 하나로 합친다
function goldHit(e, real, st) {
  const g = e.gd, v = real / e.maxHp * g.G * (1 + ((st && st.goldPct) || 0) + bstats().goldAll), unit = g.G / GOLD.coin;
  S.gold += v; g.got += v; g.acc += v;
  const n = Math.floor(g.acc / unit);
  if (n > 0) {
    g.acc -= n * unit;
    if (g.cf && g.cfT === S.t && g.cf.t > 0) g.cf.n += n;
    else { g.cf = fx({ k: 'coin', d: 1.1, x: e.x, y: e.y, r: e.r, n }); g.cfT = S.t; }
  }
}
// 보급 상자가 날아온다: 한쪽 옆에서 들어와 fly 초 동안 반대쪽으로 가로지르며 위아래로 물결친다 (자리는 crateFly 가 정한다)
function spawnCrate() {
  if (S.crate || S.enemies.some(e => e.cr && !e.dead)) return null;   // 한 번에 하나
  const dir = rndS() < 0.5 ? 1 : -1;
  const c = { id: S.crK = (S.crK || 0) + 1, ph: 'fly', t: 0, dir, yc: CRATE.yc0 + rndS() * (CRATE.yc1 - CRATE.yc0), w: 2 * Math.PI / (CRATE.per0 + rndS() * (CRATE.per1 - CRATE.per0)), q: rndS() * 2 * Math.PI, x: 0, y: 0, vx: 0, vy: 0, ft: 0 };
  crateFly(c, 0);
  S.crate = c; snd('crate');
  return c;
}
// 나는 자리 (t 초 뒤). 옆 끝 바깥(몸 하나 반)에서 시작해 반대쪽 끝 바깥에서 끝난다
function crateFly(c, dt) {
  c.t += dt;
  const m = CRATE.r * 1.5, u = Math.min(1, c.t / CRATE.fly), x0 = c.dir > 0 ? -m : W + m;
  const x = x0 + c.dir * (W + 2 * m) * u, y = H * (c.yc + CRATE.ay * Math.sin(c.w * c.t + c.q));
  if (dt > 0) { c.vx = (x - c.x) / dt; c.vy = (y - c.y) / dt; }
  c.x = x; c.y = y;
}
// 누르면 그 자리에 떨어진다 (화면 안에 있을 때만)
function dropCrate() {
  const c = S && S.crate;
  if (!c || c.ph !== 'fly' || S.over || c.x < 0 || c.x > W) return { ok: false };
  c.ph = 'fall'; c.ft = CRATE.fall; c.x = Math.max(CRATE.r, Math.min(W - CRATE.r, c.x));
  snd('cratedrop');
  return { ok: true };
}
function crateStep(dt) {
  if (S.crF && S.crF.length && !(S.prep && S.prep.rdy > 0)) { for (let k = 0; k < S.crF.length; k++) S.crF[k] -= dt; if (S.crF[0] <= 0 && spawnCrate()) S.crF.shift(); }   // 보급 신호탄
  if (S.crQ > 0 && (S.crQ -= dt) <= 0) { S.crQ = 0; spawnCrate(); }   // 등장 시간 안
  const c = S.crate;
  if (c && c.ph === 'fly') {
    crateFly(c, dt);
    if (c.t >= CRATE.fly) { S.crate = null; fx({ k: 'craway', d: 0.6, x: c.x, y: c.y, vx: c.vx, vy: c.vy, dir: c.dir, id: c.id }); }   // 안 누르면 날아가 버린다
  } else if (c && c.ph === 'fall' && (c.ft -= dt) <= 0) {   // 땅에 닿았다: 이제부터 적처럼 맞는다
    S.crate = null;
    const e = spawn('crate', Math.max(0, Math.min(LANES - 1, Math.floor(c.x / LW))), c.x, c.y);
    e.hp *= CRATE.hp; e.maxHp *= CRATE.hp; e.cr = { t: CRATE.stay, id: c.id };
    fx({ k: 'crland', d: 0.5, x: e.x, y: e.y, r: e.r }); snd('crateland');
  }
}
// 깨진 보급 상자: 셋 중 하나 (rndG 한 번). 처치로 치지 않는다 (처치 수, 처치 보상과 효과 없음)
function crateOpen(e) {
  e.dead = true; S.crN = (S.crN || 0) + 1;
  const rg = subG();
  let k = Math.floor(rg() * 3), v = 0, it = null;
  const wg = waveGold() * (S.prep ? CRATE.waves : CRATE.old);
  if (k === 0) { v = wg * (1 + bstats().goldAll); S.gold += v; }
  else { it = k === 1 ? mkItem('pbox') : newPart(wg / SHOP.price[0], rg); S.drops.push(it); S.rewq.push({ item: it, x: e.x, y: e.y, k: 0, n: 1, crate: 1 }); if (k === 1) v = it.n; }   // 보급형 파츠 금고 ITEM.pbox 개 / 희귀 이상 파츠 (같은 값의 보급형 금고 수만큼 굴린 식)
  const o = { k: 'cropen', d: 1.3, t: 1.3, x: e.x, y: e.y, r: e.r, c: k, v, g: it ? it.g : -1 }; S.fx.push(o);   // 보상 표시는 효과 수 제한과 상관없이
  snd('crateopen');
  return o;
}
function makeElite(e) { e.elite = 1; e.hp *= ELITE_HP; e.maxHp *= ELITE_HP; e.gold *= ELITE_HP; e.r *= ELITE_R; e.leak *= ELITE_LEAK; }
// 웨이브 등장 한 번
function waveSpawn(wv) {
  const type = EV_T[wpick(wv.ws, rndS)];
  const one = (lane, x, y) => { const e = spawn(type, lane, x, y); if (wv.v === 'elite') makeElite(e); e.gold *= wv.gk; };
  if (wv.v === 'line') { for (let k = 0; k < LANES; k++) one(k, (k + 0.5) * LW); return; }
  const lane = wv.lanes ? wv.lanes[Math.floor(rndS() * wv.lanes.length)] : Math.floor(rndS() * LANES);
  if (type === 'swarm') for (let k = 0; k < wv.grp; k++) one(lane, (lane + 0.5) * LW + (rndS() - 0.5) * 56, -10 - k * 24);
  else one(lane);
}
// 웨이브 진행. S.spawnAcc 는 등장 몫이다. 도구가 -1e9 로 두면(예전부터의 관례) 웨이브가 와도 적이 나오지 않는다
function waveStep(dt) {
  if (S.prep) { prepStep(dt); return; }
  S.wt += dt;
  if (S.wt >= S.wEnd) startWave();
  const wv = S.wave;
  if (wv && S.wt - wv.t0 < CFG.waveSpawnT) S.spawnAcc += wv.rate * dt;
  while (S.spawnAcc >= 1) { S.spawnAcc -= 1; waveSpawn(wv); }
  if (S.wTick > 0 && S.wEnd - S.wt <= S.wTick) { S.wTick--; if (S.spawnAcc > -1e6) snd('tick'); }   // 다음 웨이브 3초 전부터 초읽기
}
function spawnBoss(force, extra) {
  // 처음부터 무작위 (같은 보스가 연달아 나오지 않음). S.bossOnly 가 있으면 그 보스만 (벤치의 보스 시나리오는 거대체). force: 테스트 모드에서 고른 보스
  const nat = !extra && (S.bossN + 1) % SCALE_EVERY === 0, isScale = !force && !extra && (nat || S.dT > 0);   // 7번째, 14번째... 보스는 천칭. extra: 사냥철의 둘째 보스(세지 않고 천칭도 되지 않음). 거래 티켓(S.dT): 이번 보스도 천칭
  if (isScale && !nat) S.dT = 0;
  const wd = !force && !isScale && !S.bossOnly && S.wd ? S.wd : null;      // 보스 수배서: 고른 보스 (천칭 차례는 건너뛴다)
  const tk = !force && !isScale && !wd && !S.bossOnly && S.gT > 0;         // 황금 티켓: 이번 보스는 황금체
  if (wd) S.wd = null;
  if (tk) S.gT--;
  const type = force || (isScale ? 'scale' : S.bossOnly || wd || (tk ? 'gold' : pick(BOSS_IDS.filter(t => t !== S.lastBoss), rndS)));
  if (type !== 'scale') S.lastBoss = type;
  const lane = 1 + Math.floor(rndS() * 3);
  // 예고(WARN_T초) 동안 등장 자리가 고정된다. 예고가 끝나면 그 자리에 나타난다 (위에서 걸어 들어오지 않는다)
  S.pendingBoss = { type, lane, t: WARN_T, x: (lane + 0.5) * LW, y: BAL.bossY };
  if (wd) S.pendingBoss.wd = 1;
  if (!extra) S.bossN++;
  fx({ k: 'warn', d: 3.2, text: ENEMIES[type].name, hint: (S.m3 && ENEMIES[type].pipeHint) || ENEMIES[type].hint, ty: type });
  snd(type === 'gold' ? 'goldboss' : 'warn');
}
function appearBoss() {
  const p = S.pendingBoss; S.pendingBoss = null;
  const e = spawn(p.type, p.lane, p.x, p.y * H);
  if (p.wb != null) e.wb = p.wb;
  if (p.wd) e.wd = 1;   // 보스 수배서: 처치 보상이 그 보스 파츠
  if (p.hn) { e.hn = p.hn; if (S.wave) (S.wave.hbT = S.wave.hbT || []).push(p.type); }   // 사냥철: 순서와 이 웨이브에 나온 보스 종류
  if (p.type === 'scale') { e.sc = { heavy: true, t: AB_FIRST + 0.5 }; e.dmgMul = SCALE_HV[0]; e.spdMul = SCALE_HV[1]; }
  if (p.type === 'gold') goldInit(e);
  { const bs = bstats(); if (bs.rally) { S.rlT = S.t + bs.rallyT; fx({ k: 'rally', d: bs.rallyT, x: e.x, y: e.y }); snd('rally'); } }   // 결전의 북 (T33m): 보스가 나타나면 몇 초 동안 모든 무기 공격력 + (연출 ui drawRally·spRally, T33n)
  if (p.type === 'charge' && S.pipe) e.speed *= CHASE.spd * ENEMIES.summon.speed / ENEMIES.charge.speed;
  if (p.type === 'giant' && S.pipe) { e.r = GIANT.r; e.hp *= GIANT.hp; e.maxHp *= GIANT.hp; }
  if (S.pipe && BOSS_HPP[p.type]) { e.hp *= BOSS_HPP[p.type]; e.maxHp *= BOSS_HPP[p.type]; }
  if (chHas('van')) { e.hp *= CHAL.vanHp; e.maxHp *= CHAL.vanHp; }   // 선봉: 일찍 나오는 보스의 체력 배수 (T47f)
  fx({ k: 'appear', d: 0.3, x: e.x, y: e.y, r: e.r, type: p.type });
  if (chHas('guard')) chalGuard(p);   // 호위대 (도전 웨이브)
  return e;
}

/* ---------- 피해 처리 ---------- */
// 큰 한 방 (T10c: 초신성, 핵탄두·충격파, 공습, 슬러그, 용 머리, 쌍구전 폭발, 산성비)이 때리는 동안 BIGK 에 그 자리(와 탄의 방향)를 둔다.
// 그동안 죽은 일반 적은 'pop' 대신 'fling' 으로 쓰러진다: 맞은 자리에서 바깥으로 (탄이면 탄이 가는 쪽으로) 날아가며 돌고 흩어진다 (화면용, 난수를 쓰지 않는다)
const BIGO = { x: 0, y: 0, k: '', vx: 0, vy: 0 };
let BIGK = null;
function bigFrom(x, y, k, vx, vy) {
  if (x == null) { BIGK = null; return; }
  BIGO.x = x; BIGO.y = y; BIGO.k = k; BIGO.vx = vx || 0; BIGO.vy = vy || 0; BIGK = BIGO;
}
function flingFx(e) {
  const b = BIGK;
  let ax, ay;
  if (b.vx || b.vy) {                        // 탄: 가는 쪽으로, 탄 길에서 벗어난 만큼 옆으로
    const l = Math.hypot(b.vx, b.vy), fx_ = b.vx / l, fy = b.vy / l, side = (e.x - b.x) * -fy + (e.y - b.y) * fx_;
    ax = fx_ - fy * Math.max(-0.8, Math.min(0.8, side / 40)); ay = fy + fx_ * Math.max(-0.8, Math.min(0.8, side / 40));
  } else { ax = e.x - b.x; ay = e.y - b.y; if (ax * ax + ay * ay < 1) ay = -1; }
  const l = Math.hypot(ax, ay);
  fx({ k: 'fling', d: 0.8, x: e.x, y: e.y, r: e.r, ty: e.type, ax: ax / l, ay: ay / l, b: b.k });
}
// 분열 탄창 (T32a, 분열체 보스 파츠): 공격 한 번(w.smB)에 처음 맞은 적 하나에서 가장 가까운 다른 적 둘에게 탄 (1차 st.smag),
// 그 탄이 맞으면 또 가장 가까운 둘에게 (2차 st.smag2). 거기서 멈춘다. 이 사슬에서 이미 맞았거나 노린 적은 다시 노리지 않는다. 갈라진 탄의 적중(smIn)은 공격으로 세지 않는다
let smIn = false, alIn = false;
function smagHit(e, st) {
  const w = st.w; if (smIn || !w || !(w.smB > 0) || ghW(st)) return;
  w.smB--; smagGo(e, st, 1, new Set([e]));
}
function smagGo(e, st, gen, ch) {
  const m = gen === 1 ? st.smag : st.smag2; if (!(m > 0)) return;
  const pk = [];   // 가장 가까운 SMAG.n 명 (화면 안, 사슬 밖)
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const o = S.enemies[i]; if (o.dead || ch.has(o) || o.y + o.r <= 0) continue;
    const dd = (o.x - e.x) * (o.x - e.x) + (o.y - e.y) * (o.y - e.y);
    if (pk.length < SMAG.n) pk.push([dd, o]); else if (dd < pk[SMAG.n - 1][0]) pk[SMAG.n - 1] = [dd, o]; else continue;
    pk.sort((a, b) => a[0] - b[0]);
  }
  if (pk.length) fx({ k: 'smx', d: gen === 1 ? 0.42 : 0.34, x: e.x, y: e.y, gen, c: st.color, a: pk.map(([, o]) => Math.atan2(o.y - e.y, o.x - e.x)) });   // 갈라지는 순간 (T32b)
  for (const [, o] of pk) {
    ch.add(o);
    bullet(e.x, e.y, Math.atan2(o.x - e.x, e.y - o.y), st.dmg * m, st, 1e4, { split: 0, rico: 0, pierce: 0, r: 3.5, sp: SMAG.sp, smg: gen, smT: o, smC: ch });
  }
}
// 사령 나팔 (T32a, 소환체 보스 파츠): 쓰러진 적과 같은 모양의 아군 (탄으로 흉내). 위로 천천히 날아가며 닿은 적에게 min(남은 체력, 그 적 체력)만큼 피해(치명타 없음, 부식·취약은 듦)를 주고
// 그만큼 줄어든다. 0 이 되거나 화면 위로 나가면 사라짐. 같은 적은 두 번 맞히지 않는다. 피해 기록은 이 무기
// T32e: 쓰러진 자리가 아니라 그 적이 쓰러진 레인의 맨 아래(기지 쪽)에서 나와 레인 전체를 올라간다
function allyGo(e, st) {
  const w = st.w, big = !!w && (w.alN = (w.alN || 0) + 1) % BUGLE.bigN === 0, hp = e.maxHp * (big ? BUGLE.bigHp : 1), r = e.r * (big ? BUGLE.bigR : 1);   // 강한 아군 (T47k): 그 무기의 4번째 소환마다, 체력 x4, 조금 큼
  const k = Math.max(0, Math.min(LANES - 1, Math.floor(e.x / LW)));
  const x = (k + 0.5) * LW, y = H - BUGLE.y0;
  const sw = BUGLE.soul * Math.min(1, Math.hypot(x - e.x, y - e.y) / BUGLE.soulD);   // 넋이 내려오는 시간: 이 동안 아군은 기다린다(멀면 soul 초, 가까우면 짧게)
  bullet(x, y, 0, 0, st, 1e4, { split: 0, rico: 0, pierce: 1e9, r, sp: BUGLE.sp, wt: sw, al: { hp, ty: e.type, r, h0: hp, big: big ? 1 : 0 } });
  fx({ k: 'als', d: sw + BUGLE.fade, w: sw, x, y, ex: e.x, ey: e.y, r, c: st.color, big: big ? 1 : 0, sd: (e.x * 0.137 + e.y * 0.071 + S.t * 3.1) % 1 });   // 소환 연출: 쓰러진 자리에서 넋이 레인 아래로, 바닥에서 소환 (T32e)
}
// 홈런 (T33f): 슬러그에 맞은 적이 전장 밖으로 날아간다 (= 남은 체력을 다 깎는 즉사. 연출 'homer' 는 탄이 가는 쪽 위로 멀리 날아감)
let HRK = null;
function homeRun(e, b) {
  if (e.boss) { hit(e, e.hp * BOSS_PCT, b.st, true, true, true); return; }   // 보스: 남은 체력의 1/10 (천칭이 단단할 때는 hit 이 0 으로)
  HRK = b; credit(b.st, e.hp, e); e.hp = 0; kill(e, b.st); HRK = null;
}
function kill(e, st) {
  if (e.dead) return;
  if (e.cr) { crateOpen(e); return; }        // 보급 상자: 처치가 아니다
  e.dead = true; S.kills++;
  if (S.prep && !e.boss) tipLog(e);
  if (st && st.w) st.w.kills = (st.w.kills || 0) + 1;
  if (st && st.endT && st.w && st.w.bl != null && !st.w.rl) st.w.bl = Math.min(beltOf(st), st.w.bl + st.endT);   // 끝없는 탄띠 (T33e)
  if (e.pf > 0 && e.pfS && e.pfS.pfMv) pfMove(e);   // 파편 이동 (T33e)
  if (S.dvN > 0) devourOn(e);                 // 탐식 구체 (T33j): 탐식 구체가 떠 있을 때만
  if (st && st.hunt && st.w) { const w = st.w; w.hnN = Math.min(HUNT.n, (w.hnT > S.t ? w.hnN || 0 : 0) + 1); w.hnT = S.t + HUNT.t; }   // 사냥 본능 (T33c): 겹마다 시간은 함께 새로
  if (snipeW && st && st.w === snipeW) { snipeN++; if (st.stk) fx({ k: 'hkx', d: 0.9, x: e.x, y: e.y, r: e.r, c: st.color }); }   // 연속 사냥: 이 저격으로 처치 (✕ 자국)
  const bs = bstats();
  S.gold += e.gold * (1 + (st ? st.goldPct + (st.reso && resoTie(st.w) ? RESO.gold : 0) : 0) + bs.goldAll) * killGoldMul();   // 강화 공명기 (T32a·T53b2): 가장 높은 단계와 같으면 재화 더
  if (hasPact('blood') && ++S.bloodN >= PACT.bloodEvery) { S.bloodN = 0; S.hp = Math.min(S.maxHp, S.hp + S.maxHp * PACT.bloodHeal * healMul()); }
  if (bs.heal && rndH() < bs.heal && S.hp < S.maxHp) S.hp = Math.min(S.maxHp, S.hp + S.maxHp * 0.01 * healMul());   // 수리 장치: 최대 체력의 1%
  if (st && st.soul && S.hp < S.maxHp) S.hp = Math.min(S.maxHp, S.hp + S.maxHp * st.soul * healMul());   // 흡혼 장치 (T18)
  if (st && st.bugle && (!alIn || alIn === 2) && rnd() < st.bugle * (e.boss ? BOSS_PCT : 1)) allyGo(e, st);   // 사령 나팔 (T32a): 아군이 쓰러뜨린 적은 다시 소환되지 않는다 (강한 아군이 쓰러뜨린 적은 된다, alIn 2. T47k)
  if (HRK) { fx({ k: 'homer', d: 1.5, x: e.x, y: e.y, r: e.r, ty: e.type, sd: (e.x * 0.137 + e.y * 0.071) % 1, s: e.x < W / 2 ? -1 : 1 }); snd('homer'); }   // 홈런 (T33f)
  else if (BIGK && !e.boss) flingFx(e);      // 큰 한 방으로 쓰러짐 (T10c)
  else fx({ k: 'pop', d: 0.25, x: e.x, y: e.y, r: e.r, boss: e.boss });
  if (e.boss) fx({ k: 'bosskill', d: 1.1, x: e.x, y: e.y, r: e.r, type: e.type });   // 보스 처치 연출 (화면 흔들림 포함)
  snd(e.boss ? 'bossdie' : 'kill');
  for (let i = 0; i < LANES; i++) {           // 조준 레이저: 고정한 적이 죽으면 고정이 풀린다. 표식 이전: 다음 표적 (체력이 가장 많은 적)으로 옮겨 가며 겹 일부를 이어받는다
    const w = S.slots[i]; if (!w || w.mk !== e) continue;
    const ms = stats(w); let nx = null;
    if (ms.mkXfer) for (let j = 0, n = S.enemies.length; j < n; j++) { const o = S.enemies[j]; if (!o.dead && o.y + o.r > 0 && (!nx || o.hp > nx.hp)) nx = o; }
    hide(w, 'mk', nx); w.mkN = nx ? Math.min(MARK_MAX, (w.mkN || 0) * ms.mkXfer) : 0;   // 균열이 있으면 mkXfer 1 (겹을 모두)
    if (nx) { hide(w, 'mkX', { x: e.x, y: e.y, t: S.t }); snd('mkslide'); }   // 화면: 레이저가 죽은 자리에서 새 표적으로 미끄러진다
  }
  if (st && st.deathBoom && boomDepth < 2) {
    boomDepth++;
    const R = 70 * (1 + st.areaPct);
    fx({ k: 'boom', d: 0.3, x: e.x, y: e.y, r: R, c: st.type === 'acid' ? st.color : '#ff8a5a' });
    for (let i = 0, n = S.enemies.length; i < n; i++) {
      const o = S.enemies[i];
      if (!o.dead && Math.hypot(o.x - e.x, o.y - e.y) <= R + o.r * 0.5) hit(o, st.dmg * st.deathBoom, st, true);
    }
    boomDepth--;
  }
  if (e.boss) {
    S.bossKills++;
    if (bs.bossHeal) S.hp = Math.min(S.maxHp, S.hp + S.maxHp * bs.bossHeal * healMul());   // 보스를 처치하면 체력 회복
    // 사냥철 (T47g, 사용자 2026-12-17): 앞의 두 보스는 보상 없음, 마지막 보스는 이 웨이브에 나온 보스 중 하나의 보스 파츠. 황금체·수배·천칭은 원래 보상 그대로
    const hn = e.hn && !e.gd && !e.wd && e.type !== 'scale' ? e.hn : 0, hL = PACT.huntAt.length;
    const hT = hn === hL ? ((S.wave && S.wave.hbT) || [e.type]).filter((t) => WANTED.indexOf(t) >= 0) : null;
    const rn = hn && hn < hL ? 0 : 1;
    for (let k = 0; k < rn; k++) {           // rewq: 화면에 보여 줄 보상 사건. 황금체는 보스 보상 대신 전설 파츠
      const d = e.gd ? newPart(false, subG(), 3) : e.wd && !k ? { kind: 'p', id: bossPart(e.type), g: 3 } : hT && hT.length ? { kind: 'p', id: bossPart(hT[Math.floor(subG()() * hT.length)]), g: 3 } : bossDrop(e.type); S.drops.push(d); S.rewq.push({ item: d, x: e.x, y: e.y, k, n: rn, gold: !!e.gd });
    }
    if (e.type === 'scale') offerPact();
    if (e.type === 'split' && S.pipe) splitOff(e, 1);
    else if (e.type === 'split') for (let k = 0; k < BOSS_AB.split; k++) spawn('heavy', e.lane, e.x + (k - 1) * 46, e.y - k * 14);
    if (e.type === 'corrode') { S.corr = null; S.slotDirty = true; }
  } else if (e.sp === 1) splitOff(e, 2);
}
// 분열체 (연결 모드): 양옆 레인으로 갈라진다. n: 1 중간, 2 작은 것 (e.sp. 1 은 죽으면 또 갈라진다)
function splitOff(e, n) {
  const L = Math.max(0, Math.min(LANES - 1, Math.floor(e.x / LW))), i = n - 1;
  for (const d of [-1, 1]) {
    const q = spawn('heavy', Math.max(0, Math.min(LANES - 1, L + d)), e.x + d * 14, e.y);
    q.hp *= SPLIT.hp[i]; q.maxHp = q.hp; q.r *= SPLIT.r[i]; q.leak *= SPLIT.leak[i]; q.gold *= SPLIT.gold[i];
    q.sp = n; q.by = 'split'; q.tx = (q.lane + 0.5) * LW + d * (n - 1) * 21;
  }
}
function credit(st, amt, e) {
  const real = Math.max(0, Math.min(amt, e.hp));
  if ((e.sh && !e.sh.up || e.ch && e.ch.pw) && st && st.w) { if (!e.shD) hide(e, 'shD', new Map()); e.shD.set(st.w, (e.shD.get(st.w) || 0) + real); }   // 방패체(무방비 동안)·돌격체: 무기마다 준 피해
  S.dealt = (S.dealt || 0) + real;
  if (st && st.w) st.w.dealt = (st.w.dealt || 0) + real;
  if (e.gd && real > 0) {                       // 황금 적: 맞힐 때마다 재화. 지금까지 깎인 가장 낮은 체력(lo) 아래로 깎은 몫만 (망령 블록으로 채운 체력을 다시 깎아도 재화는 한 번)
    const g = e.gd, lo = g.lo == null ? e.hp : g.lo, a = e.hp - real, pay = Math.max(0, Math.min(real, lo - a));
    g.lo = Math.min(lo, a);
    if (pay > 0) goldHit(e, pay, st);
  }
}
// 망령 블록과 이어진 무기의 공격인가 (T13a). 그 공격은 피해 대신 회복이고 부가 효과가 없다
const ghW = (st) => !!(st && st.w && st.w.gz);
// 망령 회복: 체력을 amt 만큼 채운다(최대 체력까지). 화면용으로 회복 빛(hl)과 0.3초마다 모은 +숫자 (전투 난수는 쓰지 않는다)
function ghostHeal(e, amt) {
  const v = Math.max(0, Math.min(amt, e.maxHp - e.hp));
  e.hp += v; e.hl = 0.3;
  e.hAcc = (e.hAcc || 0) + v;
  if (e.hAcc >= 0.5 && S.t - (e.hT == null ? -1 : e.hT) >= 0.3) { e.hT = S.t; fxNum(e.x + ((S.t * 7.3) % 1 - 0.5) * e.r, e.y - e.r * 0.5, e.hAcc, 4); e.hAcc = 0; }
}
// 적 상태이상 (T17q → T39, 사용자 2026-12-13): 출처(무기 칸 x 파츠·스킬 노드, 기지 등은 칸 -1)마다 따로 기록한다.
//   같은 출처가 다시 맞히면 더하지 않고 시간만 새로 (세기는 센 값). 다른 출처끼리는 모두 겹친다: 둔화는 남는 몫끼리 곱함(100% 에 안 닿음),
//   화상·취약은 더함, 기절·얼림은 남은 시간을 더함(앞 기록부터 차례로 흐름). 누적 제어 내성(CC)은 그대로.
//   e.slowPct·slowT·burnT·burnDps·fT·fDps·vulnPct·vulnT·stunT·ice 는 합친 값(화면·검사용)
const SX = { fl: 1, ig: 2, sl: 3, st: 4, fz: 5, vu: 6, nkB: 7, nkS: 8, eq: 9, ball: 10, chl: 11, mk: 12, blob: 13, blobV: 14, pool: 15, buf: 16, tw: 17, melt: 18, emb: 19, hw: 20, wave: 21, daz: 22, ckS: 23 };
const srcK = (st, s) => ((st && st.w ? S.slots.indexOf(st.w) : -1) + 1) * 32 + (s || 0);
function slowOn(e, st, s, p, t, set) {   // set: 더 큰 값을 남기지 않고 바꾼다 (완충막: 풀려 가는 둔화)
  if (S.ch) p *= chRes();   // 저항 (도전 웨이브)
  const a = e.sl || (e.sl = []), k = srcK(st, s);
  let o = a.find((x) => x.k === k);
  if (!o) a.push(o = { k, p: 0, t: 0 });
  o.p = o.t > 0 && !set ? Math.max(o.p, p) : p; o.t = Math.max(o.t, t);
  slowAgg(e);
}
function slowAgg(e) {
  let m = 1, T = 0;
  if (e.sl) for (const o of e.sl) if (o.t > 0) { m *= 1 - o.p; if (o.t > T) T = o.t; }
  e.slowPct = T > 0 ? 1 - m : 0; e.slowT = T;
}
function slowTick(e, dt) {
  if (!e.sl) { e.slowT = 0; e.slowPct = 0; return; }
  for (const o of e.sl) o.t -= dt;
  e.sl = e.sl.filter((o) => o.t > 0);
  slowAgg(e);
}
// 화상 BURN_T 초: f = 1 이면 화염 산탄(소멸 안 받음), 0 이면 잔열 등. 발화 장치(burnAmp)는 이 무기의 모든 화상 피해·시간을 키운다 (T39)
const BURN_T = 3, FRZ_T = 1;   // FRZ_T: 냉각탄 얼림 시간 (T39)
function burnOn(e, st, s, dps, f) {
  const a = e.bn || (e.bn = []), k = srcK(st, s), m = 1 + (st && st.burnAmp || 0);
  let o = a.find((x) => x.k === k);
  if (!o) a.push(o = { k, f, dps: 0, t: 0, st });
  dps *= m;
  o.dps = o.t > 0 ? Math.max(o.dps, dps) : dps; o.t = Math.max(o.t, BURN_T * m); o.st = st;
  burnAgg(e);
}
function burnAgg(e) {
  e.burnT = 0; e.burnDps = 0; e.fT = 0; e.fDps = 0;
  if (e.bn) for (const o of e.bn) if (o.f) { e.fT = Math.max(e.fT, o.t); e.fDps += o.dps; } else { e.burnT = Math.max(e.burnT, o.t); e.burnDps += o.dps; }
}
function vulnOn(e, st, s, p, t, set) {   // set: 더 큰 값을 남기지 않고 바꾼다 (중력 우물: 자리에 따라 오르내림, T33h)
  const a = e.vl || (e.vl = []), k = srcK(st, s);
  let o = a.find((x) => x.k === k);
  if (!o) a.push(o = { k, p: 0, t: 0 });
  o.p = o.t > 0 && !set ? Math.max(o.p, p) : p; o.t = Math.max(o.t, t);
  vulnAgg(e);
}
function vulnAgg(e) {
  let P = 0, T = 0;
  if (e.vl) for (const o of e.vl) if (o.t > 0) { P += o.p; if (o.t > T) T = o.t; }
  e.vulnPct = P; e.vulnT = T;
}
function dot(e, amt, st, vap) {
  if (e.dead || shBlock(e, st)) return;
  if (e.vulnT > 0) amt *= 1 + e.vulnPct;        // 취약: 받는 피해 증가
  if (e.cor > 0) amt *= 1 + e.cor * e.corV;     // 부식 겹 (T10e)
  if (e.dmgMul === 0) { immuneFx(e); return; }   // 천칭 단단함: 피해 없음 (화상 등 지속 피해도)
  if (e.dmgMul != null) amt *= e.dmgMul;        // 천칭: 단단할 때 0배(무적), 연약할 때 2배
  if (e.gd && st && st.w && st.w.au) amt *= 1 + GOLD.blkDmg * st.w.au;   // 황금 블록이 이어진 무기
  if (st && st.w && st.w.au) { const md = bstats().moldD; if (md) amt *= 1 + md * st.w.au; }   // 만능 주형: 이어진 황금 블록마다 공격력
  if (ghW(st)) { ghostHeal(e, amt); return; }   // 망령 블록과 이어진 무기: 피해 대신 회복
  if (vap && st.vap && (e.hp - amt) / e.maxHp <= st.vap * (e.boss ? BOSS_PCT : 1)) { if (amt < e.hp) vaporize(e); amt = Math.max(amt, e.hp); }   // 소멸: 용융선으로 체력 15% 이하
  credit(st, amt, e); e.hp -= amt; if (!(e.f0 >= 0)) e.f0 = S.t;   // f0: 처음 맞은 때 (배속 추천)
  if (S.ch) e.dmT = S.t;                                            // 마지막으로 피해를 받은 때 (도전 웨이브 재생)
  e.dAcc = (e.dAcc || 0) + amt;
  if (S.t - (e.dT || -1) >= 0.4 || e.hp <= 0) { fxNum(e.x + (rnd() - 0.5) * e.r, e.y - e.r * 0.2, e.dAcc, 2); e.dAcc = 0; e.dT = S.t; }
  if (e.hp <= 0) kill(e, st);
}
// 웨이브가 시작되고 흐른 시간 (전투 열기). 연결 모드는 웨이브 시계, 예전 웨이브 방식(도구)도 그 웨이브, 웨이브가 없는 벤치는 PREP.spawnT 초 주기
function fightT() {
  const wv = S.wave;
  if (S.prep) return S.prep.phase === 'wave' && wv ? Math.max(0, S.wt - wv.t0) : 0;
  if (CFG.waves && wv) return Math.max(0, S.wt - wv.t0);
  return S.t % PREP.spawnT;
}
// 난전·각개 격파: 이 무기의 사거리 안 적 수 (공격할 때 센다, CROWD.n 까지)
function crowdN(slot, st) {
  const wx = (slot + 0.5) * LW; let n = 0;
  for (let i = 0, m = S.enemies.length; i < m && n < CROWD.n; i++) {
    const e = S.enemies[i];
    if (st.radius ? !e.dead && e.y + e.r > 0 && within(e.x - wx, e.y - H, st.radius + e.r * 0.5) : inReach(e, wx, st)) n++;
  }
  return n;
}
function vaporize(e) { fx({ k: 'vap', d: 0.4, x: e.x, y: e.y, r: e.r }); }   // 하얀 섬광
let sparkCap = Infinity;   // 한 번에 낼 수 있는 피격 불꽃 수 (산성 분사기처럼 자주 때리는 무기용)
// 누적 제어 내성 (T33c2, 사용자 2026-12-09): 기절·얼림·밀치기로 묶인 시간 c(초. 밀치기는 밀린 거리 / 그 적의 이동 속도)를 적마다 쌓고,
//   새 제어는 exp(-(c/CC.C)^2) 배로 줄인다. c 는 시간 상수 CC.tau(초)로 빠진다. 공속·무기 수를 올려도 묶이는 몫이 거의 늘지 않아 적이 결국 내려온다
const CC = { C: 1.2, tau: 3 };   // 장난감 계산: 아주 세게 묶어도(전설 충격 장치 두 자루, 0.22초 간격) 묶이는 시간 95% → 51%, 약한 제어(영웅 하나)는 21% → 18%
function ccNow(e) { const c = e.cc ? e.cc * Math.exp(-(S.t - e.ccT) / CC.tau) : 0; hide(e, 'cc', c); hide(e, 'ccT', S.t); return c; }
function ccMul(e) { const c = ccNow(e); return Math.exp(-(c / CC.C) * (c / CC.C)); }
// 기절·얼림 t초 (늘어난 만큼만 내성에 쌓임). ice: 얼림. k: 출처 (srcK, T39). 같은 출처는 남은 시간을 새로(긴 쪽), 다른 출처는 시간을 더한다
function stunE(e, t, ice, k) {
  const nt = t * ccMul(e); if (!(nt > 0)) return;
  if (k == null) k = 0;
  const a = e.sn || (e.sn = []);
  let o = a.find((x) => x.k === k);
  if (!o) a.push(o = { k, t: 0, ice: false });
  if (nt > o.t) { hide(e, 'cc', e.cc + (nt - o.t)); o.t = nt; }
  if (ice) o.ice = true;
  stunAgg(e);
}
function stunAgg(e) { let T = 0, ice = false; for (const o of e.sn) { T += o.t; if (o.ice) ice = true; } e.stunT = T; e.ice = ice; }
function stunTick(e, dt) {   // 앞 기록부터 차례로 흐른다 (합 = 남은 시간)
  const a = e.sn;
  if (!a || !a.length) { e.stunT -= dt; if (e.stunT <= 0) e.ice = false; return; }
  let r = dt;
  while (r > 0 && a.length) { const o = a[0]; if (o.t > r) { o.t -= r; r = 0; } else { r -= o.t; a.shift(); } }
  stunAgg(e);
}
// 밀치기 d (화면 좌표). 실제로 밀린 거리를 이동 속도로 나눠 내성에 쌓는다
function knockE(e, d) { const m = ccMul(e), y0 = e.y; e.y = Math.max(-e.r, e.y - d * m); if (y0 > e.y) hide(e, 'cc', e.cc + (y0 - e.y) / Math.max(1, (e.speed || 0) * H)); }
// 맞은 적의 상태·자리에 따른 피해 배수 (저격 조준·처형·선제·근접·전투 열기·난전·각개 격파·상태이상 걸린 적). 적중(hit)과 산성 웅덩이(acidTick)가 같이 쓴다 (T33c2)
function condMul(e, st) {
  let d = 1;
  if (st.farPct && e.y < H * 0.7) d *= 1 + st.farPct;
  const f = e.hp / e.maxHp;
  if (st.execPct && f <= 0.5) d *= 1 + st.execPct;
  if (st.firstPct && f >= 0.7) d *= 1 + st.firstPct;
  if (st.closePct && e.y > H * 0.65) d *= 1 + st.closePct;
  if (st.heat) d *= 1 + st.heat * Math.min(1, fightT() / HEAT.t);           // 전투 열기 (T33c)
  if (st.crowd && st.w) d *= 1 + st.crowd * Math.min(CROWD.n, st.w.crN || 0);   // 난전: 공격할 때 센 적 수 (T33c)
  if (st.lone && st.w) d *= 1 + st.lone * (CROWD.n - Math.min(CROWD.n, st.w.crN || 0));   // 각개 격파: 공격할 때 센 적 수가 적은 만큼 (T42)
  if (st.onSlow && e.slowT > 0) d *= 1 + st.onSlow;                         // T17o: 상태이상에 걸린 적 추가 피해
  if (e.stunT > 0 && (e.ice ? st.onIce : st.onStun)) d *= 1 + (e.ice ? st.onIce : st.onStun);
  return d;
}
// fixed: 치명타와 각종 피해 보정을 건너뛴다 (넘겨받은 잔여 피해용)
function hit(e, amt, st, noSplash, fixed, noFx, noFl) {   // noFl: 화염 산탄 화상을 붙이지 않는다 (용 머리)
  if (e.dead || shBlock(e, st)) return;
  let d = amt, crit = false;
  if (!fixed) {
  if (rnd() < critP(st, e)) { d *= 2.0 + st.critDmg + xpCdmg(e); crit = true; }   // 약점 노출·급소 (T33l)
  if (st.deep) e.lc = crit ? 1 : 0;           // 깊이 박힘: 방금 맞은 것이 치명타였나
  if (st.gamble) d *= 0.5 + rnd() * (st.gamble - 0.5);
  if (e.boss || e.type === 'heavy') d *= (1 + st.bossPct) * (st.bossM || 1); else d *= (1 + st.mobPct) * (st.mobM || 1);   // 일반 적 추가 피해 (T15b), 거래 곱 (T15c)
  d *= condMul(e, st);
  }
  if (e.vulnT > 0) d *= 1 + e.vulnPct;        // 취약: 받는 피해 증가
  if (e.cor > 0) d *= 1 + e.cor * e.corV;     // 부식 겹 (T10e)
  if (e.dmgMul != null) d *= e.dmgMul;        // 천칭 (단단할 때 0)
  if (e.gd && st.w && st.w.au) d *= 1 + GOLD.blkDmg * st.w.au;   // 황금 블록이 이어진 무기
  if (st.w && st.w.au) { const md = bstats().moldD; if (md) d *= 1 + md * st.w.au; }   // 만능 주형: 이어진 황금 블록마다 공격력
  if (!fixed) {
  if (st.vap && !ghW(st) && (e.hp - d) / e.maxHp <= st.vap * (e.boss ? BOSS_PCT : 1)) { if (d < e.hp) vaporize(e); d = Math.max(d, e.hp); }   // 소멸: 빔에 체력 15% 이하가 된 일반 적은 증발
  if (e.type === 'shield' && st.w && !S.pipe) {   // 방패체(예전 방식): 같은 레인의 무기가 쏜 공격은 대부분 막힌다
    const sl = S.slots.indexOf(st.w);
    if (sl >= 0 && Math.abs((sl + 0.5) * LW - e.x) <= 50) d *= BOSS_AB.shield;
  }
  }
  if (ghW(st)) { ghostHeal(e, d); return; }   // 망령 블록과 이어진 무기: 피해 대신 회복 (부가 효과, 폭발탄 없음)
  credit(st, d, e);
  e.hp -= d; e.flash = 0.12; if (!(e.f0 >= 0)) e.f0 = S.t;
  if (e.dmgMul === 0) immuneFx(e);
  if (S.ch) e.dmT = S.t;                                            // 마지막으로 피해를 받은 때 (도전 웨이브 재생)
  if (!noFx) {
  if (st.flame && !noFl) burnOn(e, st, SX.fl, st.dmg * st.flame, 1);   // 화염 산탄: 3초간 화상 (다른 화상과 따로 더해진다)
  if (st.slow) slowOn(e, st, SX.sl, st.slow * bcc(e), 1.5);
  if (st.ign) burnOn(e, st, SX.ig, st.dmg * st.ign, 0);   // 발화 장치 (T39): 3초 화상
  if (st.knock) knockE(e, st.knock * bcc(e) * chRes());                      // chRes: 저항 (도전 웨이브)이면 밀치기·기절·얼림이 절반
  if (st.stun && rnd() < st.stun) stunE(e, 0.8 * bcc(e) * chRes(), false, srcK(st, SX.st));
  if (st.freeze && rnd() < st.freeze) stunE(e, FRZ_T * (1 + st.frzAmp) * bcc(e) * chRes(), true, srcK(st, SX.fz));   // 냉각탄 (T39): 확률로 얼림
  if (st.vuln) vulnOn(e, st, SX.vu, st.vuln, st.vulnT);   // 출처마다 따로 더한다 (T17q, T39)
  if (sparkCap > 0 && S.fx.length < 150) { sparkCap--; S.fx.push({ k: 'spark', d: 0.22, t: 0.22, x: e.x + (rnd() - 0.5) * e.r, y: e.y + (rnd() - 0.5) * e.r, c: st.color }); }
  }
  e.nAcc = (e.nAcc || 0) + d; if (crit) { e.nCrit = true; if (e.bcE > S.t && e.bcP) e.bcP.cn++; }   // 표지기 원 안의 치명타를 센다 (임계 폭발)
  if (e.hp <= 0 || S.t - (e.nT || -1) >= 0.2) flushNum(e);
  const ex = e.x, ey = e.y;
  if (st.smag) smagHit(e, st);
  if (e.hp <= 0) kill(e, st);
  if (st.splash && !noSplash && !noFx) {
    const R = 62 * (1 + st.areaPct);
    fx({ k: 'boom', d: 0.22, x: ex, y: ey, r: R, c: st.color });
    for (let i = 0, n = S.enemies.length; i < n; i++) {
      const o = S.enemies[i];
      if (o !== e && !o.dead && Math.hypot(o.x - ex, o.y - ey) <= R + o.r * 0.5) hit(o, amt * st.splash, st, true);
    }
  }
}
// 범위 공격의 최대 타격 수 (WEAPONS 의 cap): 후보가 n 명보다 많으면 기지에 가까운 적(y 가 큰 적)부터 n 명만 남긴다.
// 남기면 목록이 기지에 가까운 순서로 정렬되고, 마지막 원소가 가장 먼(빔이 멈추는) 적이다. 반환: 잘라 냈는가
const byNear = (a, b) => b.y - a.y;
function capPick(list, n) { if (!(list.length > n)) return false; list.sort(byNear); list.length = n; return true; }   // n 이 없으면(능력치 사본에 cap 이 빠진 경우) 제한하지 않는다
// 다중 타격기 (T47k, 사용자 2026-12-18): 최대 타격 수가 걸리는 범위 공격 한 번(지속 피해는 한 틱)에 맞힌 적 n 명 하나마다 피해 +st.grp (GRP.n 명까지)
function grpM(st, n) { return st && st.grp ? 1 + st.grp * Math.min(n, GRP.n) : 1; }
// 빔이 멈춰 보이는 높이: 잘라 냈으면 마지막(가장 위) 적의 몸 안쪽, 아니면 null
const capTop = (list) => { const e = list[list.length - 1]; return e.y - e.r * 0.3; };
// 레인 k 의 빔(지속 빔, 상시 빔)이 지금 멈추는 높이 (화면용). 제한에 걸리지 않으면 null
function beamStop(k, st, cap) {
  cap = cap || st.cap;
  if (!(cap < CAP_NONE)) return null;
  const wx = (k + 0.5) * LW, list = [], rc = oneLane(st);   // k: 빔이 나가는 레인 (측면 포신이면 노린 레인)
  for (const e of S.enemies) if (inReach(e, wx, rc)) list.push(e);
  return capPick(list, cap) ? capTop(list) : null;
}
// n: 최대 타격 수 (박격포 폭발. 지뢰는 제한 없음)
function explode(x, y, R, dmg, st, n) {
  snd('boom');
  fx({ k: 'boom', d: 0.28, x, y, r: R, c: st.color });
  const list = [];
  for (let i = 0, m = S.enemies.length; i < m; i++) {
    const o = S.enemies[i];
    if (!o.dead && Math.hypot(o.x - x, o.y - y) <= R + o.r * 0.5) list.push(o);
  }
  const g = n != null ? (capPick(list, n), grpM(st, list.length)) : 1;   // 지뢰·처치 폭발(제한 없음)은 다중 타격기 피해 없음
  for (const o of list) hit(o, dmg * g, st, true);
  return list;
}

// 박격포 포탄 하나가 터진다. R: 폭발 반경 (없으면 무기의 폭발 범위)
function shellBlast(s) {
  const st = s.st, R = s.R || st.blast;
  const n0 = S.fx.length;
  if (s.nuke || s.air) bigFrom(s.tx, s.ty, s.nuke ? 'nuke' : 'air');
  const hitL = explode(s.tx, s.ty, R, s.dmg, st, s.nuke || s.air ? st.capBig : s.tn && st.cap < CAP_NONE ? st.cap * 2 : st.cap);   // 핵탄두, 공습: 큰 한 방 (T10c). 전술핵은 2배
  if (s.nuke && !ghW(st)) for (const e of hitL) if (!e.dead) { if (st.nkB) burnOn(e, st, SX.nkB, st.dmg * st.nkB, 0); if (!e.cr) stunE(e, MT.nkSt * bcc(e) * chRes(), false, srcK(st, SX.nkS)); }   // 핵탄두: 화상과 기절 (보스는 BOSS_CC)
  if ((s.cb > 1 || s.mini) && S.fx[n0] && S.fx[n0].k === 'boom') S.fx[n0].lt = 1;   // 화면용: 작은 폭발 (가볍게 그린다)
  if (s.dud) dudDrop(s);
  if (s.nuke) nukeBlast(s, R, n0);
  else if (s.tn) {                           // 전술핵 (T53c1b): 작은 버섯구름
    if (S.fx[n0] && S.fx[n0].k === 'boom') S.fx[n0].nk = 1;
    fx({ k: 'nuke', d: 2.4, x: s.tx, y: s.ty, r: R, s2: 0, c: st.color, tn: 1 }); snd('nuke');
  }
  else if (s.air) {                          // 공습: 하얗게 달아오른 속과 솟는 불기둥 ('airboom' 이 그리고 보통 폭발 그림은 숨긴다), 가로로 번진 그을음
    if (S.fx[n0] && S.fx[n0].k === 'boom') S.fx[n0].nk = 1;
    fx({ k: 'crater', d: 2.6, x: s.tx, y: s.ty, r: R * 0.75, c: st.color, air: 1 });   // 그을음이 폭발 그림 밑에 깔리게 먼저
    fx({ k: 'airboom', d: 0.95, x: s.tx, y: s.ty, r: R, c: st.color });
  }
  else fx({ k: 'crater', d: 1.0, x: s.tx, y: s.ty, r: R * 0.75, c: st.color });   // 잠깐 남는 탄흔
  bigFrom(null);
  if (s.cw) carpetFollow(s);                 // 미사일 + 융단 폭격: 맞은 자리부터 레인을 따라 위로
  if (st.ck && !s.mini && !s.air) crackGo(s);   // 균열탄 (T33i): 공습·분리 탄두는 빼고
  if (s.mini) return;                        // 분리 탄두는 파편, 집속, 화염을 내지 않는다
  for (let k = 0; k < st.shrap; k++) {
    bullet(s.tx, s.ty, k * 2 * Math.PI / st.shrap + rnd() * 0.4, s.dmg * 0.25, st, 170, { sp: 520, pierce: 0, r: 3.5, rico: 0, split: 0 });
  }
  for (let k = 0; k < st.cluster; k++) {
    const a = rnd() * Math.PI * 2, rr = st.blast * (0.6 + rnd() * 0.7);
    explode(s.tx + Math.cos(a) * rr, s.ty + Math.sin(a) * rr, st.blast * 0.6, s.dmg * st.clusterD, st, st.cap);
  }
  if (st.pool) S.pools.push({ x: s.tx, y: s.ty, r: R, dps: s.dmg * st.pool, t: 3, st });
}
// 불발탄 (T53c1b): 터진 자리 둘레에 박혀 있다가 (무기마다 MT.duMx 개, 넘치면 가장 오래된 것을 바꿈) 핵탄두가 터지면 가까운 것부터 차례로 함께 폭발
function dudDrop(s) {
  const st = s.st, a = rnd() * Math.PI * 2, d = st.blast * (0.5 + 0.5 * rnd());
  const L = S.pools.filter((p) => p.kind === 'dud' && p.wk === st.w && !(p.fz > 0)); if (L.length >= MT.duMx) L.sort((p, q) => p.t - q.t)[0].t = 0;
  S.pools.push({ kind: 'dud', wk: st.w, x: Math.max(14, Math.min(W - 14, s.tx + Math.cos(a) * d)), y: Math.max(20, Math.min(H - 24, s.ty + Math.sin(a) * d)), x0: s.tx, y0: s.ty, t: MT.duT, d: MT.duT, fz: 0, st, c: st.color, sd: rnd() });
}
function dudFire(w, x, y) { for (const p of S.pools) if (p.kind === 'dud' && p.wk === w && p.t > 0 && !(p.fz > 0)) { p.fz = 0.12 + Math.hypot(p.x - x, p.y - y) / 700; p.t = Math.max(p.t, p.fz + 0.1); } }
function dudTick(p, dt) {
  if (S.slots.indexOf(p.wk) < 0) { p.t = 0; return; }   // 교체된 무기의 것은 사라진다
  if (offDuty()) p.t += dt;                    // 정비·준비 시간에는 줄지 않는다
  if (!(p.fz > 0) || (p.fz -= dt) > 0) return;
  p.t = 0; const st = p.st;
  const n0 = S.fx.length;
  bigFrom(p.x, p.y, 'nuke'); explode(p.x, p.y, st.blast, st.dmg * st.dud, st, st.cap); bigFrom(null);
  if (S.fx[n0] && S.fx[n0].k === 'boom') S.fx[n0].lt = 1;   // 여럿이 한꺼번에 터지므로 가볍게 그린다 (탄흔도 없음)
}
// 핵탄두: 섬광과 버섯구름 (화면은 'nuke' 가 그리고 보통 폭발 그림은 숨긴다), 충격파, 흔들림
function nukeBlast(s, R, n0) {
  const st = s.st;
  if (S.fx[n0] && S.fx[n0].k === 'boom') S.fx[n0].nk = 1;
  snd('nuke');
  if (st.dud) dudFire(st.w, s.tx, s.ty);
  fx({ k: 'nuke', d: 3.2, x: s.tx, y: s.ty, r: R, s2: st.nShock ? R * 2 : 0, c: st.color });
  fx({ k: 'quake', d: 0.3 });
  if (st.fo) S.pools.push({ kind: 'fall', x: s.tx, y: s.ty, r: R * MT.foR, dps: st.dmg * st.fo, t: MT.foT, T: MT.foT, big: 1, st, c: st.color, sd: rnd() });   // 낙진 (T33i)
  if (!st.nShock) return;
  const list = [];                            // 충격파: 폭발 범위 밖, 2배 안의 적 (최대 타격 수까지)
  for (let i = 0, m = S.enemies.length; i < m; i++) {
    const o = S.enemies[i]; if (o.dead) continue;
    const d = Math.hypot(o.x - s.tx, o.y - s.ty);
    if (d > R + o.r * 0.5 && d <= 2 * R + o.r * 0.5) list.push(o);
  }
  capPick(list, st.capBig); const g = grpM(st, list.length);
  for (const o of list) { hit(o, st.dmg * st.nShock * g, st, true); if (!o.dead && !ghW(st)) knockE(o, st.nShockKn * bcc(o) * chRes()); }
}
// 미사일: 조종점(cx, cy)을 지나 지금 표적 자리(tx, ty)로 가는 2차 곡선. 표적은 저장되지 않게 숨김 속성
function setTarget(o, e) { Object.defineProperty(o, 'tg', { value: e, writable: true, configurable: true, enumerable: false }); }
function shellPos(s, p, out) {
  const u = 1 - p; out = out || [0, 0];
  out[0] = u * u * s.x0 + 2 * u * p * s.cx + p * p * s.tx; out[1] = u * u * s.y0 + 2 * u * p * s.cy + p * p * s.ty;
  return out;
}
// m: 피해 배수 (쌍발 둘째 70%), side: 곡선이 휘는 쪽
function missile(wx, wy, e, st, m, nuke, side) {
  const carpet = !nuke && st.carpet > 0;
  const o = { ms: 1, x0: wx + side * 8, y0: wy - 6, tx: e.x, ty: e.y, p: 0, dur: 0.62, st, side, nuke: nuke ? 1 : 0,
    dmg: st.dmg * m * (nuke ? st.nuke : carpet ? st.carpetD : 1), R: st.blast * (nuke ? st.nukeR : carpet ? 0.8 : 1),
    mirv: st.mirv, mdm: st.dmg * st.mirvD * m, cw: carpet ? st.carpet - 1 : 0, cdm: st.dmg * st.carpetD * m };
  o.cx = o.x0 + side * 60; o.cy = o.ty + (o.y0 - o.ty) * 0.35;
  setTarget(o, e);
  S.shells.push(o);
}
// 분리 탄두: 미사일이 착탄 직전에 소형 탄두를 주변의 다른 적에게 (모자라면 둘레 땅에) 날린다
function mirvSplit(s) {
  s.split = 1;
  const st = s.st, P = shellPos(s, s.p), list = [];
  for (const e of S.enemies) if (!e.dead && e !== s.tg && e.y + e.r > 0 && within(e.x - s.tx, e.y - s.ty, 260)) list.push(e);
  list.sort((a, b) => Math.hypot(a.x - s.tx, a.y - s.ty) - Math.hypot(b.x - s.tx, b.y - s.ty));
  for (let k = 0; k < s.mirv; k++) {
    const e = list[k], a = rnd() * Math.PI * 2, d = st.blast * (0.7 + 0.6 * rnd());
    const o = { ms: 1, mini: 1, x0: P[0], y0: P[1], tx: e ? e.x : Math.max(10, Math.min(W - 10, s.tx + Math.cos(a) * d)), ty: e ? e.y : Math.max(10, Math.min(H - 6, s.ty + Math.sin(a) * d)),
      p: 0, dur: 0.3, st, dmg: s.mdm, R: st.blast * 0.5, side: k % 2 ? 1 : -1 };
    o.cx = (o.x0 + o.tx) / 2 + o.side * 28; o.cy = Math.min(o.y0, o.ty) - 34;
    if (e) setTarget(o, e);
    S.shells.push(o);
  }
}
// 미사일 + 융단 폭격: 맞은 자리 위로 레인을 따라 폭탄이 차례로 떨어진다
function carpetFollow(s) {
  const st = s.st;
  for (let k = 1; k <= s.cw; k++) {
    const ty = s.ty - k * st.blast; if (ty < 10) break;
    S.shells.push({ drop: 1, x0: s.tx, y0: ty - 240, tx: s.tx, ty, p: 0, dur: 0.16, wt: 0.07 * k, st, dmg: s.cdm, R: st.blast * 0.8, cb: k + 1 });
  }
}

// 균열탄 (T33i, 사용자 2026-12-10 고침: 레인과 상관없이 모양이 여러 가지): 터진 자리에서 갈래진 금이 빠르기 MT.ckV 로 뻗어 나가며
//   금에서 MT.ckW 안에 닿는 적을 한 번씩 (최대 타격 수까지). 모양은 넷 중 하나 (rnd): 한 줄기(곁가지), 갈래, 방사, 양옆. 금 길이의 합은 MT.ckL 쯤.
//   p.br: 가지마다 [굵기, x, y, d, x, y, d, ...] (d = 터진 자리부터 금을 따라 잰 거리). p.d 지금 뻗은 거리, p.D 가장 먼 끝.
//   여진: 다 뻗고 MT.asT 초 뒤 금 전체가 한 번 더 솟구친다. p.er 은 솟구친 뒤 남은 그림 시간
const CK_SEG = 13;
function crackWalk(br, x, y, d, ang, len, w, wob) {   // 한 가지: CK_SEG 마다 방향이 조금씩 흔들리며 뻗는다 (전장 밖에서 멈춤)
  const o = [w, x, y, d], n = Math.max(1, Math.round(len / CK_SEG));
  for (let i = 0; i < n; i++) {
    ang += (rnd() - 0.5) * wob; const sx = x + Math.cos(ang) * CK_SEG, sy = y + Math.sin(ang) * CK_SEG;
    if (sx < 2 || sx > W - 2 || sy < 2 || sy > H - 2) break;
    x = sx; y = sy; d += CK_SEG; o.push(x, y, d);
  }
  if (o.length > 4) br.push(o);
  return o;
}
function crackAt(o, f) {                          // 가지 o 의 꼭짓점 비율 f 자리 [x, y, d, 방향]
  if (o.length < 7) return [o[1], o[2], o[3], -Math.PI / 2];
  const m = (o.length - 1) / 3 - 1, i = Math.max(0, Math.min(m - 1, Math.floor(f * m))), k = 1 + 3 * i;
  return [o[k], o[k + 1], o[k + 2], Math.atan2(o[k + 4] - o[k + 1], o[k + 3] - o[k])];
}
function crackShape(x0, y0, L) {
  const br = [], up = -Math.PI / 2, sh = Math.floor(rnd() * 4);
  if (sh === 0) {                                 // 한 줄기: 위쪽 반에서 아무 쪽으로 길게, 곁가지 1~2
    const m = crackWalk(br, x0, y0, 0, up + (rnd() - 0.5) * 2.2, L * (0.7 + 0.2 * rnd()), 1, 0.7);
    for (let j = 0, n = 1 + (rnd() < 0.5 ? 1 : 0); j < n && m.length > 10; j++) {
      const q = crackAt(m, 0.3 + 0.45 * rnd()); crackWalk(br, q[0], q[1], q[2], q[3] + (rnd() < 0.5 ? -1 : 1) * (0.6 + 0.6 * rnd()), L * (0.12 + 0.1 * rnd()), 0.55, 0.8);
    }
  } else if (sh === 1) {                          // 갈래: 줄기가 뻗다가 둘~셋으로 갈라진다
    const m = crackWalk(br, x0, y0, 0, up + (rnd() - 0.5) * 1.4, L * (0.25 + 0.1 * rnd()), 1, 0.5), q = crackAt(m, 1), n = 2 + (rnd() < 0.4 ? 1 : 0);
    for (let j = 0; j < n; j++) crackWalk(br, m[m.length - 3], m[m.length - 2], m[m.length - 1], q[3] + ((j + 0.5) / n - 0.5) * (1.1 + 0.6 * rnd()), L * (0.55 + 0.15 * rnd()) / n * 1.4, 0.7, 0.7);
  } else if (sh === 2) {                          // 방사: 터진 자리에서 사방으로 짧게 여럿
    const n = 4 + Math.floor(rnd() * 3), a0 = rnd() * Math.PI * 2;
    for (let j = 0; j < n; j++) crackWalk(br, x0, y0, 0, a0 + (j + (rnd() - 0.5) * 0.6) / n * Math.PI * 2, L * (0.85 + 0.3 * rnd()) / n, 0.8, 0.9);
  } else {                                        // 양옆: 땅이 가로로 찢어진다
    const tl = (rnd() - 0.5) * 0.7;
    for (const sg of [-1, 1]) {
      const m = crackWalk(br, x0, y0, 0, (sg < 0 ? Math.PI : 0) + tl + (rnd() - 0.5) * 0.4, L * (0.38 + 0.12 * rnd()), 0.9, 0.6);
      if (m.length > 10 && rnd() < 0.6) { const q = crackAt(m, 0.4 + 0.4 * rnd()); crackWalk(br, q[0], q[1], q[2], q[3] - sg * (0.7 + 0.5 * rnd()), L * 0.1, 0.5, 0.8); }
    }
  }
  return br;
}
function crackGo(s) {
  const st = s.st, br = crackShape(s.tx, s.ty, MT.ckL * (s.nuke ? 1.3 : 1));
  let D = 0; for (const o of br) D = Math.max(D, o[o.length - 1]);
  const p = { kind: 'crk', x: s.tx, y0: s.ty, br, d: 0, D, dmg: s.dmg * st.ck, n: 0, t: 99, st, c: st.color, sd: rnd(), aw: st.as ? MT.asT : -1, er: 0, big: s.nuke ? 1 : 0 };
  hide(p, 'hs', new Set());
  S.pools.push(p);
}
function crackIn(p, e, dm) {                       // 적이 지금까지 뻗은 금(거리 dm 까지)에 닿는가
  const r = MT.ckW + e.r * 0.5, r2 = r * r;
  for (const o of p.br) {
    if (o[3] >= dm) continue;
    for (let k = 1; k + 5 < o.length; k += 3) {
      const d0 = o[k + 2]; if (d0 >= dm) break;
      const f = Math.min(1, (dm - d0) / ((o[k + 5] - d0) || 1)), ax = o[k], ay = o[k + 1], bx = ax + (o[k + 3] - ax) * f, by = ay + (o[k + 4] - ay) * f;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, u = l2 ? Math.max(0, Math.min(1, ((e.x - ax) * dx + (e.y - ay) * dy) / l2)) : 0;
      const qx = ax + dx * u - e.x, qy = ay + dy * u - e.y;
      if (qx * qx + qy * qy <= r2) return true;
    }
  }
  return false;
}
function crackTick(p, dt) {
  const st = p.st;
  if (st.ckS && !ghW(st) && (p.sw = (p.sw || 0) - dt) <= 0) {   // 갈라진 땅 (T53c1b): 지금까지 뻗은 금 위의 적이 느려진다 (0.1초마다 봄)
    p.sw = 0.1;
    for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && !e.cr && e.y + e.r > 0 && crackIn(p, e, p.d)) slowOn(e, st, SX.ckS, st.ckS * bcc(e), 0.25); }
  }
  if (p.lg > 0) { p.lg -= dt; p.t = p.lg > 0 ? 99 : 0; return; }   // 갈라진 땅: 더 남아 있는 금
  if (p.er > 0) { p.er -= dt; p.t = 99; if (p.er <= 0) { if (st.ckS) p.lg = p.lgT = MT.ckST; else p.t = 0; } return; }
  if (p.d < p.D) {                             // 뻗는 중
    p.d = Math.min(p.D, p.d + MT.ckV * dt);
    if (p.d >= p.D && st.pil) pillarGo(p);
    for (let i = 0, n = S.enemies.length; i < n && p.n < st.cap; i++) {
      const e = S.enemies[i];
      if (e.dead || e.y + e.r <= 0 || p.hs.has(e) || !crackIn(p, e, p.d)) continue;
      p.hs.add(e); p.n++; hit(e, p.dmg, st, true);
    }
    p.t = 99; return;
  }
  if (p.aw < 0) { p.er = 0.5; p.t = 99; return; }   // 여진 없음: 잠깐 남았다 사라짐
  p.aw -= dt; p.t = 99;
  if (p.aw > 0) return;
  const list = CAND; list.length = 0;            // 여진: 금 위의 적 (기지에 가까운 적부터 최대 타격 수까지)
  for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && e.y + e.r > 0 && crackIn(p, e, p.D + 1)) list.push(e); }
  capPick(list, st.cap); const g = grpM(st, list.length);
  for (const e of list.slice()) hit(e, p.dmg * st.as * g, st, true);
  p.er = 0.55; p.erT = 0.55;
  snd('boom');
}
// 돌기둥 (T53c1b): 금이 다 뻗으면 긴 가지 MT.plN 개의 끝에서 바위가 솟아 둘레의 적을 때리고 밀어 올린다 (한 균열에서 적마다 한 번)
function pillarGo(p) {
  const st = p.st, E = [], R = MT.plR * (1 + st.areaPct), done = new Set();
  for (const q of p.br.map((o) => o.slice(-3)).sort((a, b) => b[2] - a[2])) if (E.length < MT.plN && E.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > R * 1.3)) E.push(q);   // 가까운 끝끼리는 하나만
  for (const [x, y] of E) {
    const list = [];
    for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && e.y + e.r > 0 && !done.has(e) && within(e.x - x, e.y - y, R + e.r * 0.5)) list.push(e); }
    capPick(list, st.cap); const g = grpM(st, list.length);
    fx({ k: 'pil', d: 0.8, x, y, r: R, c: st.color, sd: rnd() });
    for (const e of list) { done.add(e); hit(e, p.dmg / st.ck * st.pil * g, st, true); if (!e.dead && !e.cr && !ghW(st)) knockE(e, MT.plKn * bcc(e) * chRes()); }
  }
  snd('boom');
}
// 대지진 (T33i): 전장 전체가 흔들려 기지에 가까운 적부터 최대 타격 수 x BIG_CAP
function bigQuake(st) {
  const list = CAND; list.length = 0;
  for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && e.y + e.r > 0 && !e.cr) list.push(e); }
  if (!list.length) return false;
  if (!ghW(st)) for (const e of list) stunE(e, MT.eqSt * bcc(e) * chRes(), false, srcK(st, SX.eq));   // 모든 적 기절 (보스는 BOSS_CC)
  capPick(list, st.capBig);
  fx({ k: 'quake', d: 0.5, a: 1.8 }); fx({ k: 'eqk', d: 1.7, c: st.color, sd: rnd(), pts: list.map((e) => [e.x, e.y + e.r * 0.6]) });
  bigFrom(W / 2, H + 300, 'eq');   // 쓰러지는 적은 위로
  const g = grpM(st, list.length);
  for (const e of list.slice()) hit(e, st.dmg * st.eq * g, st, true);
  bigFrom(null);
  snd('nuke');
  return true;
}

/* ---------- 무기 발사 ---------- */
// 사거리 모양 (T42, 사용자 2026-12-16): 저격포·박격포·산성은 전장 전체 대신 WEAPONS.zone (레인 폭 LW 단위, 사거리 % 로 커짐, stats 의 s.zone)
//   hw: 무기 중심에서 가로 반폭 (h 가 있으면 기지에서 세로 h 까지, 없으면 위 끝까지), r: 무기(기지 가운데)를 중심으로 한 원의 반지름
function inZone(e, wx, z) {
  if (e.dead || e.y + e.r <= 0) return false;
  if (z.r) return within(e.x - wx, H - e.y, z.r + e.r * 0.5);
  return Math.abs(e.x - wx) <= z.hw + e.r * 0.4 && (!z.h || H - e.y <= z.h + e.r);
}
function inReach(e, wx, st) {
  if (st.zone) return inZone(e, wx, st.zone);
  return !e.dead && e.y + e.r > 0 &&
    Math.abs(e.x - wx) <= (st.lanes + 0.5) * LW + e.r * 0.4 &&
    (H - e.y) <= st.range * H + e.r;
}
function nearest(wx, st) {
  let best = null;
  for (const e of S.enemies) if (inReach(e, wx, st) && (!best || e.y > best.y)) best = e;
  return best;
}
// 증강으로 조준 범위가 늘어난 무기는 기본 범위 안의 적을 먼저 노리고, 거기에 적이 없을 때만 늘어난 범위를 쓴다
function baseReach(st) { const bl = WEAPONS[st.type].lanes; return st.lanes > bl ? { lanes: bl, range: st.range } : null; }
function nearestPref(wx, st) {
  const b = baseReach(st);
  return (b && nearest(wx, b)) || nearest(wx, st);
}
function bullet(x, y, ang, dmg, st, dist, o) {
  const sp = (o && o.sp) || 900;
  const b = { x, y, vx: Math.sin(ang) * sp, vy: -Math.cos(ang) * sp, dmg, st, pierce: st.pierce, hit: [], left: dist, c: st.color,
    r: 5, rico: st.rico, split: st.split, kn: 0, pk: st.pk || 0.55, d0: dist };
  if (o) Object.assign(b, o);
  S.bullets.push(b);
  return b;
}
// 열파 (T33e): 난사 중 탄띠를 쓴 만큼 포신이 달아오른다 (0~10, 화면용. 재장전 때 열파로 풀림)
const HEAT_MAX = 10;
function heatOf(w, st) { return st.hw && st.spray && !w.rl && w.bl != null ? Math.round((1 - Math.max(0, w.bl) / beltOf(st)) * HEAT_MAX) : 0; }
// 마지막 탄띠 (T53c1b): 재장전이 시작되면 BL.lbT 초 동안 남은 탄을 왼쪽 레인에서 오른쪽 레인으로 훑으며 흩뿌린다 (그 레인의 가장 가까운 적 쪽으로, 조금씩 흐트러짐)
function lastBelt(w, slot, st, dt) {
  const n = st.lbN; w.lbT = (w.lbT || 0) + dt;
  const wx = (slot + 0.5) * LW, wy = H - 2, one = oneLane(st);
  while (w.lb > 0 && w.lbT >= (n - w.lb) * BL.lbT / n) {
    const i = n - w.lb--, u = n > 1 ? i / (n - 1) * 2 - 1 : 0, j = slot + Math.round(u * 1.45), cx = (Math.max(0, Math.min(LANES - 1, j)) + 0.5) * LW;
    const t = nearest(cx, one), tx = t ? t.x : cx, ty = t ? t.y : H - st.range * H * 0.7, a = Math.atan2(tx - wx, wy - ty) + (rnd() - 0.5) * 0.1;
    fx({ k: 'muz', d: 0.08, x: wx, y: wy - 8, a, c: st.color, g: 0, hl: 0, sp: 1 });
    bullet(wx, wy, a, st.dmg * BL.lb, st, st.range * H + 60, { pf: st.pf ? 1 : 0, sp: 1100 + rnd() * 250, r: 4.5, lb: 1 });
  }
}
const beltOf = (st) => SPRAY_ON * (st.beltM || 1);   // 탄띠 길이(초). 끝없는 탄띠는 BL.endB 배
const HC = {};
function heatCol(c, n) {   // 달아오른 탄 색: 무기 색에서 하얀색으로
  const key = c + n; let v = HC[key]; if (v) return v;
  const u = Math.min(1, n / HEAT_MAX) * 0.92, ch = (i) => Math.round(parseInt(c.slice(1 + i * 2, 3 + i * 2), 16) * (1 - u) + 255 * u).toString(16).padStart(2, '0');
  return (HC[key] = '#' + ch(0) + ch(1) + ch(2));
}
function oneLane(st) { return st.one || (st.one = { lanes: 0, range: st.range }); }   // 한 레인만 보는 조준 범위 (캐시)
// 레이저의 측면 포신 (사용자 2026-12-16): 넓어진 레인을 한꺼번에 때리지 않고, 노린 적이 있는 레인 하나만 빔으로 때린다.
// 기본 레인에 적이 있으면 기본 레인, 없을 때만 옆 레인 (가장 기지에 가까운 적의 레인)
function laserLane(slot, st) {
  if (!(st.lanes > 0)) return slot;
  const wx = (slot + 0.5) * LW;
  if (nearest(wx, oneLane(st))) return slot;
  const t = nearest(wx, st); if (!t) return slot;
  return Math.max(slot - st.lanes, Math.min(slot + st.lanes, Math.max(0, Math.min(LANES - 1, Math.floor(t.x / LW)))));
}
// 레이저가 지금 쏠 적이 있는지 (화면용: 적이 없으면 충전 빛을 모으지 않는다)
function laserAim(slot) {
  const w = S.slots[slot]; if (!w) return false;
  const st = stats(w), lx = (laserLane(slot, st) + 0.5) * LW, rc = oneLane(st);
  for (const e of S.enemies) if (inReach(e, lx, rc)) return true;
  return false;
}
// 작은 폭발: 쌍포탑 (맞은 적은 이미 맞았으므로 빼고)
function miniBoom(x, y, R, dmg, st, skip) {
  fx({ k: 'boom', d: 0.18, x, y, r: R, c: st.color });
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const o = S.enemies[i];
    if (o !== skip && !o.dead && Math.hypot(o.x - x, o.y - y) <= R + o.r * 0.5) hit(o, dmg, st, true);
  }
}
// 한 곳에 오래 남는 효과(불길, 용융선, 잔광)는 무기와 키가 같으면 새로 만들지 않고 시간만 갱신한다 (개수가 늘지 않음)
function keepPool(kind, w, key, mk) {
  for (let i = 0, n = S.pools.length; i < n; i++) { const p = S.pools[i]; if (p.kind === kind && p.wk === w && p.key === key) { mk(p); return p; } }
  const p = { kind, wk: w, key, x: 0, y: 0, r: 0, t: 0, dps: 0, st: null, c: '#fff', sd: rnd() };
  mk(p); S.pools.push(p); return p;
}
// 불바다: 총구에서 조준한 쪽으로 사거리 끝까지 가는 탄 길의 먼 쪽 절반에 불길 띠(폭 36)를 남긴다. 레인마다 최대 3개, 넘치면 가장 오래된 것을 바꾼다
const SEA_HW = 18, SEA_MAX = 3;
function seaStrip(w, key, wx, wy, ang, st) {
  const L = st.range * H, sx = Math.sin(ang), cy = -Math.cos(ang);
  const p = { kind: 'fire', wk: w, key, x0: wx + sx * L * 0.5, y0: wy + cy * L * 0.5, x1: wx + sx * L, y1: wy + cy * L, hw: SEA_HW, t: 2, d: 2, dps: st.dmg * st.sea, st, c: '#ff7a2e' };
  let n = 0, old = -1;
  for (let i = 0, m = S.pools.length; i < m; i++) { const q = S.pools[i]; if (q.kind === 'fire' && q.wk === w && q.key === key) { n++; if (old < 0 || q.t < S.pools[old].t) old = i; } }
  if (n >= SEA_MAX) S.pools[old] = p; else S.pools.push(p);
  return p;
}
// 같은 무기의 불길은 겹쳐도 적 하나에게 한 스텝에 한 번만 피해를 준다
function fireTick(p, dt, seen) {
  let got = seen.get(p.wk); if (!got) seen.set(p.wk, got = new Set());
  const m = p.hw + 40;   // 띠를 감싼 상자 (가장 큰 적의 반지름 절반 60 x 0.5 = 30 보다 넉넉히): 먼 적은 거리 계산 전에 거른다
  const x0 = Math.min(p.x0, p.x1) - m, x1 = Math.max(p.x0, p.x1) + m, y0 = Math.min(p.y0, p.y1) - m, y1 = Math.max(p.y0, p.y1) + m;
  const list = CAND; list.length = 0;
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i];
    if (e.x < x0 || e.x > x1 || e.y < y0 || e.y > y1) continue;
    if (e.dead || e.y + e.r <= 0 || got.has(e)) continue;
    if (segDist(e.x, e.y, p.x0, p.y0, p.x1, p.y1) > p.hw + e.r * 0.5) continue;
    list.push(e);
  }
  capPick(list, p.st.cap);   // 띠 하나가 한 틱에 때리는 적 수 (다른 띠가 이미 때린 적은 빼고 센다)
  const g = grpM(p.st, list.length);
  for (let i = 0, n = list.length; i < n; i++) { const e = list[i]; got.add(e); dot(e, p.dps * dt * g, p.st); }
}
function fire(w, slot, st) {
  const wx = (slot + 0.5) * LW, wy = H - 2;
  switch (w.type) {
    case 'blaster': {
      const t = nearestPref(wx, st); if (!t) return false;
      const ang = Math.atan2(t.x - wx, wy - t.y) + (st.spray ? (rnd() - 0.5) * 0.08 : 0);   // 난사: 레인 안에서 살짝 흩뿌려진다 (±0.04 rad)
      const n = 1 + st.shots, dist = st.range * H + 50;
      w.n++;
      const hl = heatOf(w, st);
      const o = { c: hl ? heatCol(st.color, hl) : st.color };
      if (st.gat) { o.sp = 1250; o.th = 1; }      // 개틀링: 가늘고 빠른 탄
      if (st.pf) o.pf = 1;                         // 점착탄: 맞은 적에 파편
      if (hl) o.hl = hl;
      const bo = st.spray ? (w.n % 3 - 1) * 2.6 : 0;   // 난사: 돌아가는 포신 셋의 자리 (화면용)
      fx({ k: 'muz', d: st.gat ? 0.07 : 0.1, x: wx + Math.cos(ang) * bo, y: wy - 8 + Math.sin(ang) * bo, a: ang, c: o.c, g: st.gat ? 1 : 0, hl, sp: st.spray ? 1 : 0 });   // 총구 섬광 (개틀링은 짧게 깜빡임. 난사는 탄피가 튄다)
      for (let i = 0; i < n; i++) {
        const off = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.09;
        if (i === 0 && st.trc && w.n % st.trc === 0) bullet(wx, wy, ang, st.dmg, st, dist, Object.assign({}, o, { trc: 1, pierce: 99, pk: 1, rico: 0, split: 0, r: 7, sp: 1500, th: 0 }));   // 예광탄 (T53c1b): 레인을 꿰뚫음
        else bullet(wx, wy, ang + off, st.dmg * (i === 0 ? 1 : st.shotMul || CFG.extraShotMul), st, dist, o);
      }
      return true;
    }
    case 'shotgun': {
      if (!nearest(wx, st)) return false;
      if (!st.ag2) w.n++;   // 2연발의 두 번째 발사는 발사 수를 세지 않는다 (같은 발사를 한 번 더: 슬러그탄·용 머리도 다시 나감, T33f)
      if (st.flame) fx({ k: 'fcone', d: 0.28, x: wx, y: wy - 8, sp: Math.min(1.05, 0.46 + 0.2 * st.lanes), c: '#ff7a2e' });   // 화염 산탄: 부채꼴 불꽃
      else {
        fx({ k: 'cone', d: 0.18, x: wx, y: wy - 8, sp: Math.min(1.05, 0.42 + 0.2 * st.lanes), c: st.color });   // 부채꼴 폭발과 연기
        fx({ k: 'smoke', d: 0.55, x: wx, y: wy - 12, r: 16 });
      }
      const dist = st.range * H + 30, n = 1 + st.shots;
      const one = oneLane(st), po = st.flame ? { fl: 1, c: '#ff8a3a', r: 6 } : null;
      for (let j = Math.max(0, slot - st.lanes); j <= Math.min(LANES - 1, slot + st.lanes); j++) {
        const cx = (j + 0.5) * LW;
        const t = nearest(cx, one);
        const tx = t ? t.x : cx, ty = t ? t.y : H - st.range * H * 0.8;
        const ang = Math.atan2(tx - wx, wy - ty);
        for (let i = 0; i < n; i++) bullet(wx, wy, ang + (i === 0 ? 0 : (rnd() - 0.5) * 0.16), st.dmg * (i === 0 ? 1 : st.shotMul || CFG.extraShotMul), st, dist, po || (st.pb ? { pb: 1 } : null));
        if (st.sea) seaStrip(w, j, wx, wy, ang, st);   // 불바다: 탄이 지나간 궤적에 불길
      }
      if (st.slug && w.n % st.slugEvery === 0) {      // 슬러그탄
        bullet(wx, wy, 0, st.dmg * st.slug, st, H + 120, { pierce: 99, r: 13, sp: SG.slugSp, kn: st.slugKn, big: 1, slg: 1, bk: 'slug' });
        fx({ k: 'slugf', d: 0.3, x: wx, y: wy - 6, c: st.color });   // 발사 순간의 충격 고리
      }
      if (st.dragon && w.n % DRAGON_N === 0) {   // 용 머리: 정면 레인 끝까지 뻗는 불길. 닿는 모든 적에게 같은 피해 (화염 산탄 화상은 붙이지 않는다, T6)
        bullet(wx, wy, 0, st.dmg * st.dragon, st, H + 120, { pierce: 999, r: 30, rico: 0, split: 0, drg: 1, bk: 'dragon', sp: 400, c: '#ff7a2e' });   // T9a: 천천히 (780 에서), 몸통이 길게 따라온다
        fx({ k: 'roar', d: 0.5, x: wx, y: wy - 8, sp: 0.3 });   // 아가리에서 터져 나오는 불꽃
      }
      return true;
    }
    case 'laser': {
      const lj = laserLane(slot, st), lx = (lj + 0.5) * LW, rc = oneLane(st);   // 측면 포신: 노린 레인 하나만
      const list = [];
      for (const e of S.enemies) if (inReach(e, lx, rc)) list.push(e);
      if (!list.length) return false;
      w.n++;
      const cut = capPick(list, st.cap), g = grpM(st, list.length);       // 최대 타격 수: 빔은 마지막으로 맞힌 적에서 멈춘다
      const ty = st.thk ? thickY(list) : null;
      list.forEach((e, i) => { hit(e, st.dmg * g * lensM(e, st) * (1 + st.thk * i), st); beamOn(e, st); });
      frostSpread(list, st);
      fx({ k: 'beam', tk: ty, d: 0.16, x: lx, y0: cut ? Math.max(H - st.range * H, capTop(list)) : H - st.range * H, y1: H, w: (st.th3 ? 16 : 9) * (st.evo ? 1.2 : 1), c: st.color, g: 1 , h: st.holdT ? 1 : 0, ab: cut ? 1 : 0 });   // h: 빔이 유지된다 (화면용: 잔상을 남기지 않는다), ab: 제한에 걸려 멈춘 빔
      if (st.sct) scSeen.clear();
      if (st.prism && st.gth && w.n % LS.gaN === 0) prismGather(lj, st, list);   // 모인 빛 (T53c1b): 이번 갈래는 모두 한 적에게
      else if (st.prism) for (const e of list) prismSplit(w, lj, st, e, 1);   // 뚫은 적마다 갈라진다 (T53c, 사용자 2026-12-22: 자기 레인에 적이 쌓일수록 옆 레인으로 많이 퍼짐)
      if (st.mir) mirrorBeam(lj, st);
      if (st.melt) keepPool('melt', w, 0, (p) => { p.x = lx; p.y = H - st.range * H; p.r = 0; p.t = st.meltT; p.dps = st.dmg * st.melt; p.st = st; p.c = st.color; p.slow = st.meltSlow; });   // 용융선
      if (st.holdT && !st.always) S.beams.push({ k: lj, t: st.holdT, tick: 0.1, st });   // 지속 빔 (상시 빔이면 따로 켜져 있다)
      return true;
    }
    case 'pulse': {
      const R = st.radius; const list = [];
      for (const e of S.enemies) if (!e.dead && e.y + e.r > 0 && within(e.x - wx, e.y - H, R + e.r * 0.5)) list.push(e);
      if (!list.length) return false;
      w.n++;
      capWell(list, st, wx);                   // 최대 타격 수 (기지에 가까운 적부터. 중력 우물: 가운데에 모인 적은 따로 더)
      if (st.tw && w.n % PL.twN === 0) twGo(w, slot, st);   // 시간 왜곡 (보루)
      if (st.nova && w.n % st.novaEvery === 0) {      // 초신성 (쌍성: TWIN_N 번째 파동마다, 곧바로 한 번 더)
        novaBlast(slot, st, 1, true);
        if (st.twinStar) w.nv = 0.25;
        if (st.orbRs) orbReson(slot, st);
        return true;
      }
      const times = st.echo && rnd() < st.echo ? 2 : 1, d = st.dmg * pulseFoc(list.length) * grpM(st, list.length);   // 집중: 맞은 적이 적으면 한 명당 더 세게. 이중 파동 (T33h)
      for (let k = 0; k < times; k++) {
        for (const e of list) hit(e, st.wlV && Math.abs(e.x - wx) < PL.wlX ? d * (1 + st.wlV) : d, st);
        fx({ k: 'pulse', d: 0.34 + k * 0.16, x: wx, y: H, r: R, c: st.color, ec: k });   // 이중 물결과 번쩍임. ec: 이중 파동의 두 번째 (화면은 늦게 따라가는 물결)
      }
      if (st.orbRs) orbReson(slot, st);        // 공명 (T33h)
      if (st.rw && w.n % PL.rwN === 0) rippleGo(w, slot, st);   // 물결 (T33h)
      return true;
    }
    case 'mortar': {
      const t = nearest(wx, st);   // 사거리(원) 안에서 기지에 가장 가까운 적 (T42)
      if (!t) return false;
      w.n++;
      fx({ k: 'smoke', d: 0.7, x: wx, y: wy - 14, r: 20 });   // 발사 연기. 핵탄두는 액티브라 따로 (nukeCast, 사용자 2026-12-10)
      if (st.msl) {                          // 추적 미사일 (쌍발: 둘째는 기지에 두 번째로 가까운 적)
        const two = st.mslTwin;
        missile(wx, wy, t, st, 1, false, two ? -1 : w.n % 2 ? 1 : -1);
        if (two) {
          let t2 = null;
          for (const e of S.enemies) if (e !== t && inReach(e, wx, st) && (!t2 || e.y > t2.y)) t2 = e;
          missile(wx, wy, t2 || t, st, st.mslTwin, false, 1);
        }
        return true;
      }
      if (st.carpet) {              // 융단 폭격: 표적 레인을 따라 위쪽으로 한 줄 (뒤따라오는 적 쪽)
        const tx = Math.max(10, Math.min(W - 10, t.x)), gap = st.blast, dl = st.dl ? MT.dlT : 0;
        for (let k = 0; k < st.carpet; k++) {
          const dur = 0.55 + k * 0.07, ty = Math.min(H - 6, t.y + t.speed * H * (dur + dl)) - k * gap;
          if (ty < 10) break;
          S.shells.push({ x0: wx, y0: wy, tx, ty, p: 0, dur, st, dmg: st.dmg * st.carpetD, R: st.blast * 0.8, cb: k + 1 });   // cb: 융단 폭격 몇 번째 (화면용)
        }
        return true;
      }
      const dur = 0.55;   // 지연 신관이면 터질 때의 자리를 앞질러 본다
      S.shells.push({ x0: wx, y0: wy, tx: Math.max(10, Math.min(W - 10, t.x)), ty: Math.min(H - 6, t.y + t.speed * H * (dur + (st.dl ? MT.dlT : 0))), p: 0, dur, st,
        dmg: st.dmg * (st.tn && w.n % MT.tnN === 0 ? st.tn : 1), R: st.tn && w.n % MT.tnN === 0 ? st.blast * MT.tnR : 0, tn: st.tn && w.n % MT.tnN === 0 ? 1 : 0, dud: st.dud && w.n % MT.duN === 0 ? 1 : 0 });   // tn: 전술핵, dud: 불발탄도 함께 (T53c1b)
      return true;
    }
    case 'tesla': {
      const first = nearestPref(wx, st); if (!first) return false;
      w.n++;
      const starts = [first];
      if (st.multi) {
        const bq = baseReach(st);
        let rest = bq ? S.enemies.filter(e => e !== first && inReach(e, wx, bq)) : [];
        if (!rest.length) rest = S.enemies.filter(e => e !== first && inReach(e, wx, st));
        rest.sort((a, b) => b.y - a.y);
        for (let k = 0; k < st.multi && k < rest.length; k++) starts.push(rest[k]);
      }
      const done = starts.slice();
      for (const s0 of starts) {
        let cur = s0, dmg = s0 === first ? st.dmg : st.dmg * st.multiD, px = wx, py = wy;
        const pts = [[px, py]], seq = [];
        for (let j = 0; j <= st.chain && cur; j++) {
          pts.push([cur.x, cur.y]); seq.push(cur);
          hit(cur, dmg * stcM(cur), st);
          dmg *= st.chainF;                  // 넘어갈 때마다 (기본 x0.8, 연쇄 증폭·승압 T33j)
          px = cur.x; py = cur.y;
          let nx = null, bd = st.jump;
          for (const e of S.enemies) {
            if (e.dead || e.y + e.r <= 0 || done.indexOf(e) >= 0) continue;
            const dd = Math.hypot(e.x - px, e.y - py) - e.r * 0.5;
            if (dd <= bd) { bd = dd; nx = e; }
          }
          cur = nx; if (cur) done.push(cur);
        }
        fx({ k: 'bolt', d: 0.14, pts, c: st.color });
        if (st.reb) reboundGo(w, pts, st);     // 번개 되받기 (T53c1b)
        if (st.arc) for (let j = 1; j < seq.length; j++) arcLink(w, seq[j - 1], seq[j], st);   // 전류 사슬: 연쇄된 적 사이에 남는 줄
      }
      if (st.th && w.n % 3 === 0) {          // 낙뢰: 3번째 공격마다 무작위 적에게
        const pool = S.enemies.filter(e => !e.dead && e.y + e.r > 0);
        for (let k = 0; k < st.th && pool.length; k++) strike(w, pool.splice(Math.floor(rnd() * pool.length), 1)[0], st.dmg * st.thD, st, null);
      }
      if (st.ball && w.n % (st.ballTwin ? BALL_N2 : 4) === 0) launchBall(w, wx, wy, first, st);   // 구전: 4번째 공격마다 (쌍구전: BALL_N2 번째마다 둘)
      return true;
    }
    case 'rail': {                             // 저격포: 체력이 가장 많은 적을 고르고, 0.25초 조준선을 보인 뒤 발사
      const pool = S.enemies.filter(e => inReach(e, wx, st)).sort((a, b) => b.hp - a.hp);   // 사거리 안 (T42)
      if (!pool.length) return false;
      w.n++;
      setAim(w, railTarget(w, pool, st), wx, wy, st);
      return true;
    }
    case 'acid': {                             // 산성 분사기: 사거리 안 무작위 적 위치에 산성 웅덩이를 던진다
      const live = S.enemies.filter(e => inReach(e, wx, st));   // 사거리(정사각형) 안의 무작위 적 (T42)
      if (!live.length) return false;
      w.n++;
      for (let k = 0, n = 1 + st.aMulti; k < n && live.length; k++) {
        const e = live.splice(Math.floor(rnd() * live.length), 1)[0], dur = 0.5 + k * 0.08;
        S.shells.push({ acid: 1, x0: wx, y0: wy, tx: Math.max(10, Math.min(W - 10, e.x)), ty: Math.max(20, Math.min(H - 30, e.y + e.speed * H * dur)), p: 0, dur, st });
      }
      return true;
    }
  }
  return false;
}

/* ---------- 전격기 스킬: 낙뢰, 전기장, 먹구름, 전기 줄, 구전 ---------- */
// 저장되지 않는 참조 (미사일의 표적과 같은 방식)
function hide(o, k, v) { Object.defineProperty(o, k, { value: v, writable: true, configurable: true, enumerable: false }); }
const EF_R = 45, EF_T = 2;                  // 전기장 반경, 유지 시간
// 먹구름의 자리: 전장 위쪽에서 무기 레인 둘레를 천천히 오간다 (화면 표시와 낙뢰의 출발점이 같은 식을 쓴다)
function cloudPos(slot, t, out) {
  out = out || [0, 0];
  out[0] = Math.max(60, Math.min(W - 60, (slot + 0.5) * LW + Math.sin(t * 0.23 + slot * 1.7) * LW * 1.1));
  out[1] = 46 + 6 * Math.sin(t * 0.41 + slot);
  return out;
}
// 낙뢰 한 줄기: 피해, 연출, 전기장. from: 출발점 [x, y] (없으면 하늘 위)
function strike(w, e, dmg, st, from) {
  const x = e.x, y = e.y;
  hit(e, dmg, st);
  fx({ k: 'thunder', d: 0.36, x, y, x0: from ? from[0] : x + (rnd() - 0.5) * 70, y0: from ? from[1] : -10, c: st.color, cl: from ? 1 : 0 });
  snd('thunder');
  if (st.efD) S.pools.push({ kind: 'efield', wk: w, x, y, r: EF_R * (1 + st.areaPct), t: EF_T, d: EF_T, dps: st.dmg * st.efD, st, c: st.color, sd: rnd() });
}
// 같은 무기의 전기장, 줄, 구체는 (종류마다) 겹쳐도 적 하나에게 한 스텝에 한 번만 피해를 준다. 한 틱에 때리는 적은 최대 타격 수까지
function gotOf(seen, w) { let g = seen.get(w); if (!g) seen.set(w, g = new Set()); return g; }
function fieldTick(p, dt, seen) {
  const got = gotOf(seen, p.wk), list = CAND, m = p.r + 40; list.length = 0;   // m: 가장 큰 적의 반지름 절반보다 넉넉히. 먼 적은 집합 조회 전에 거른다
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i], dx = e.x - p.x, dy = e.y - p.y;
    if (dx > m || dx < -m || dy > m || dy < -m) continue;
    if (!e.dead && e.y + e.r > 0 && within(dx, dy, p.r + e.r * 0.5) && !got.has(e)) list.push(e);
  }
  capPick(list, p.st.cap); const g = grpM(p.st, list.length);
  for (let i = 0, n = list.length; i < n; i++) { const e = list[i]; got.add(e); dot(e, p.dps * dt * g, p.st); }
}
// 전기 줄: 연쇄된 두 적을 잇고 따라 움직인다 (적이 죽으면 그 자리에 남는다). 같은 두 적을 다시 이으면 시간만 새로. 무기마다 최대 ARC_MAX 개
const ARC_MAX = 16, ARC_HW = 7;
function arcLink(w, a, b, st) {
  const T = st.arcT, dps = st.dmg * st.arc * (1 + st.arcHv), hw = ARC_HW * st.arcW;
  let n = 0, old = -1;
  for (let i = 0, m = S.pools.length; i < m; i++) {
    const q = S.pools[i]; if (q.kind !== 'arc' || q.wk !== w) continue;
    if ((q.ea === a && q.eb === b) || (q.ea === b && q.eb === a)) { q.t = q.d = T; q.dps = dps; q.hw = hw; q.st = st; q.hv = st.arcHv; return q; }
    n++; if (old < 0 || q.t < S.pools[old].t) old = i;
  }
  const p = { kind: 'arc', wk: w, x0: a.x, y0: a.y, x1: b.x, y1: b.y, t: T, d: T, dps, hw, st, c: st.color, hv: st.arcHv, sd: rnd() };
  hide(p, 'ea', a); hide(p, 'eb', b);
  if (n >= ARC_MAX) S.pools[old] = p; else S.pools.push(p);
  return p;
}
function arcTouch(p, got) {                 // 줄에 닿은 적 (got 에 있는 적은 뺀다), 최대 타격 수까지
  const m = p.hw + 40, list = CAND; list.length = 0;
  const x0 = Math.min(p.x0, p.x1) - m, x1 = Math.max(p.x0, p.x1) + m, y0 = Math.min(p.y0, p.y1) - m, y1 = Math.max(p.y0, p.y1) + m;
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i];
    if (e.x < x0 || e.x > x1 || e.y < y0 || e.y > y1) continue;
    if (e.dead || e.y + e.r <= 0) continue;
    if (segDist(e.x, e.y, p.x0, p.y0, p.x1, p.y1) <= p.hw + e.r * 0.5 && !(got && got.has(e))) list.push(e);
  }
  capPick(list, p.st.cap);
  return list;
}
function arcTick(p, dt, seen) {
  const a = p.ea, b = p.eb;
  if (a && !a.dead) { p.x0 = a.x; p.y0 = a.y; }
  if (b && !b.dead) { p.x1 = b.x; p.y1 = b.y; }
  const got = gotOf(seen, p.wk), list = arcTouch(p, got), g = grpM(p.st, list.length);
  for (let i = 0, n = list.length; i < n; i++) { const e = list[i]; got.add(e); dot(e, p.dps * dt * g, p.st); }
  if (p.t <= 0 && p.hv) {                   // 고압 방전: 사라질 때 줄을 따라 한 번에 (줄 피해 1초어치)
    const all = arcTouch(p, null).slice();
    const g = grpM(p.st, all.length);
    for (const e of all) hit(e, p.dps * g, p.st, true);
    fx({ k: 'arcz', d: 0.3, x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1, c: p.st.color });
  }
}
// 구전: 천천히 떠가는 번개 구체. 벽에 닿으면 튕긴다. 쌍구전이면 (BALL_N2 번째 공격마다) 둘이 좌우로 갈라지고 사라질 때 크게 터진다 (T10c)
const BALL_SPD = 70, BALL_SPLIT = 0.42;
function launchBall(w, wx, wy, tg, st) {
  const a0 = Math.atan2(tg.x - wx, wy - 10 - tg.y), n = st.ballTwin ? 2 : 1;   // 0 = 위쪽
  for (let k = 0; k < n; k++) {
    const a = a0 + (n > 1 ? (k ? BALL_SPLIT : -BALL_SPLIT) : 0);
    S.pools.push({ kind: 'ball', wk: w, x: wx, y: wy - 10, vx: Math.sin(a) * BALL_SPD, vy: -Math.cos(a) * BALL_SPD, r: st.ballR * (1 + st.areaPct), t: st.ballT, d: st.ballT,
      dps: st.dmg * st.ball, st, c: st.color, boom: st.ballTwin ? st.dmg * st.ballBoom : 0, sd: rnd(), zt: TS.spCd, add: 0 });
  }
  snd('ball');
}
// 탐식 구체 (T33j): 구체에 닿은 채 쓰러진 적 (누가 쓰러뜨렸든) 하나마다 커지고 오래 남는다. kill 에서 부른다
function devourOn(e) {
  for (let i = 0, n = S.pools.length; i < n; i++) {
    const p = S.pools[i];
    if (p.kind !== 'ball' || !p.st.devour || p.t <= 0 || !within(e.x - p.x, e.y - p.y, p.r + e.r * 0.5)) continue;
    if (!p.r0) p.r0 = p.r;
    p.r = Math.min(p.r0 * TS.dvMx, p.r + p.r0 * TS.dvR);
    const a = Math.min(TS.dvT, TS.dvTx - p.add); if (a > 0) { p.add += a; p.t += a; p.d += a; }
    p.gw = 0.35;                              // 화면용: 막 커짐
    fx({ k: 'dvr', d: 0.5, x: e.x, y: e.y, r: e.r, b: p, c: p.c });   // 화면: 쓰러진 적의 빛 부스러기가 구체로 빨려 듦 (T33j-그림, 저장되지 않음)
  }
}
const stcM = (e) => (e.scT > S.t ? 1 + e.scV : 1);   // 정전기 (T53c1b): 구체에 닿았던 적은 전격기의 번개를 더 아프게
// 번개 되받기 (T53c1b): 번개 줄기(pts)가 지나간 그 무기의 구체가 사방으로 방전한다 (구체마다 TS.rbCd 초에 한 번, 최대 타격 수까지)
function reboundGo(w, pts, st) {
  for (let q = 0, m = S.pools.length; q < m; q++) {
    const p = S.pools[q]; if (p.kind !== 'ball' || p.wk !== w || p.t <= 0 || p.rbT > 0) continue;
    let on = false; for (let i = 1; i < pts.length && !on; i++) on = segDist(p.x, p.y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= p.r;
    if (!on) continue;
    p.rbT = TS.rbCd; const R = p.r + TS.rbR * (1 + st.areaPct), list = [];
    for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && e.y + e.r > 0 && within(e.x - p.x, e.y - p.y, R + e.r * 0.5)) list.push(e); }
    capPick(list, st.cap); const g = grpM(st, list.length);
    fx({ k: 'reb', d: 0.32, x: p.x, y: p.y, r: p.r, R, pt: list.map((e) => [e.x, e.y]), c: st.color, sd: rnd() });
    for (const e of list) hit(e, st.dmg * st.reb * g * stcM(e), st, true);
  }
}
function ballTick(p, dt, seen) {
  if (p.gw > 0) p.gw -= dt;
  p.x += p.vx * dt; p.y += p.vy * dt;
  const m = p.r * 0.5;
  if (p.x < m) { p.x = m; p.vx = Math.abs(p.vx); } else if (p.x > W - m) { p.x = W - m; p.vx = -Math.abs(p.vx); }
  if (p.y < m) { p.y = m; p.vy = Math.abs(p.vy); } else if (p.y > H - m) { p.y = H - m; p.vy = -Math.abs(p.vy); }
  const got = gotOf(seen, p.wk), list = CAND, mm = p.r + 40; list.length = 0;
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i], dx = e.x - p.x, dy = e.y - p.y;
    if (dx > mm || dx < -mm || dy > mm || dy < -mm) continue;
    if (!e.dead && e.y + e.r > 0 && within(dx, dy, p.r + e.r * 0.5) && !got.has(e)) list.push(e);
  }
  capPick(list, p.st.cap); const g = grpM(p.st, list.length);
  if (p.rbT > 0) p.rbT -= dt;
  for (let i = 0, n = list.length; i < n; i++) { const e = list[i]; got.add(e); if (p.st.stc && !ghW(p.st)) { e.scT = S.t + TS.stT; e.scV = p.st.stc; } dot(e, p.dps * dt * g, p.st); }   // scT·scV: 정전기 (T53c1b)
  const st = p.st;
  if (st.spark && p.t > 0 && (p.zt -= dt) <= 0) {   // 스파크 (T33j): 구체 밖의 가까운 적 하나에게 작은 번개
    p.zt += TS.spCd;
    let best = null, bd = p.r + TS.spR;
    for (let i = 0, n = S.enemies.length; i < n; i++) {
      const e = S.enemies[i]; if (e.dead || e.y + e.r <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y) - e.r * 0.5; if (d < bd) { bd = d; best = e; }
    }
    if (best) { hit(best, st.dmg * st.spark * stcM(best), st, true); fx({ k: 'zap', d: 0.22, x0: p.x, y0: p.y, x1: best.x, y1: best.y, r: p.r, c: st.color }); }   // 화면: 구체 표면에서 튀는 작은 번개 (T33j-그림)
  }
  if (p.t <= 0 && p.boom) {                 // 쌍구전: 사라질 때 터진다 (최대 타격 수까지, 기절은 보스 제외)
    const R = BALL_BOOM_R * (1 + st.areaPct), all = [];
    for (let i = 0, n = S.enemies.length; i < n; i++) { const o = S.enemies[i]; if (!o.dead && o.y + o.r > 0 && within(o.x - p.x, o.y - p.y, R + o.r * 0.5)) all.push(o); }
    capPick(all, st.capBig);   // 큰 한 방 (T10c)
    bigFrom(p.x, p.y, 'ball');
    const g = grpM(st, all.length);
    for (const o of all) { hit(o, p.boom * g, st, true); if (!o.dead && !ghW(st)) stunE(o, BALL_STUN * bcc(o) * chRes(), false, srcK(st, SX.ball)); }
    bigFrom(null);
    fx({ k: 'ballboom', d: 0.55, x: p.x, y: p.y, r: R, c: st.color });
    snd('zap');
  }
}

// 역장의 반경 (파동 범위의 배수). T9a: 0.7 에서 1.5 로 넓히고 끌어당김은 초당 6·r 에서 3·r 로 약하게 (파동보다 넓어 옆 레인의 적을 파동 안으로 끌어온다)
const FLD_R = 1.5;
// 프리즘 (T9a): 갈라지는 점은 본줄기 위(레인 가운데, 뚫은 적의 높이)다. 가지는 비스듬히 옆 레인 가운데로 뻗은 뒤 그 레인을 따라 위로 꺾인다(나뭇가지).
// 무지개: 옆 레인 가지가 조금 위에서 한 번 더 갈라져 바깥 레인으로 (가운데 무기면 양쪽에 두 갈래씩). 맞는 적은 그 레인에서 꺾이는 점(조금 아래까지)보다 위
const PR_RISE = 50, PR_GAP = 40;
function prismSplit(w, slot, st, first, m) {
  const one = oneLane(st), top = H - st.range * H, base = st.dmg * m * (st.prism + st.prismUp), wx = (slot + 0.5) * LW;
  for (let side = -1; side <= 1; side += 2) {
    const n = Math.max(1, st.rainbow ? (side < 0 ? slot : LANES - 1 - slot) : 1);   // 이 쪽에 덮을 레인 수 (slot: 빔이 나간 레인)
    const step = Math.min(PR_RISE + PR_GAP, Math.max(16, (first.y - top - 16) / (n + 0.2))), rise = step * PR_RISE / (PR_RISE + PR_GAP);
    let px = wx, py = first.y;
    for (let d = 1; d <= n; d++) {
      const j = slot + side * d; if (j < 0 || j >= LANES) break;
      const cx = (j + 0.5) * LW, bend = Math.max(top + 4, py - rise), mul = d === 1 ? 1 : 0.6;
      const pl = [];
      for (const e of S.enemies) if (!e.dead && e.y < first.y && e.y < bend + 20 && inReach(e, cx, one)) pl.push(e);
      const cut = capPick(pl, st.cap), g = grpM(st, pl.length);       // 갈라진 빔 하나도 최대 타격 수까지
      for (const e of pl) { hit(e, base * mul * g, st); beamOn(e, st); if (st.sct) scatterAt(e, st); }
      frostSpread(pl, st);
      fx({ k: 'dbeam', d: 0.2, x0: px, y0: py, xb: cx, yb: bend, x1: cx, y1: cut ? Math.min(bend - 4, Math.max(top, capTop(pl))) : top, ab: cut ? 1 : 0, c: st.color, rb: st.rainbow ? (side < 0 ? d : d + 4) : 0 });
      px = cx; py = bend - (step - rise);    // 다음 가지는 이 레인 줄기에서 조금 위로 올라간 자리에서 갈라진다
    }
  }
}
// 산란 (T53c1b): 갈라진 빔에 맞은 적에게서 빛 조각이 튀어 가까운 적 LS.scN 명을 때린다. 한 번 쏠 때 적 하나에서 한 번만
const scSeen = new Set();
function scatterAt(e, st) {
  if (scSeen.has(e)) return; scSeen.add(e);
  const L = [];
  for (let i = 0, n = S.enemies.length; i < n; i++) { const o = S.enemies[i]; if (o !== e && !o.dead && o.y + o.r > 0 && within(o.x - e.x, o.y - e.y, LS.scR + o.r * 0.5)) L.push([(o.x - e.x) ** 2 + (o.y - e.y) ** 2, o]); }
  if (!L.length) return;
  L.sort((a, b) => a[0] - b[0]); if (L.length > LS.scN) L.length = LS.scN;
  fx({ k: 'scat', d: 0.3, x: e.x, y: e.y, pt: L.map((q) => [q[1].x, q[1].y]), c: st.color, rb: st.rainbow ? 1 : 0, sd: rnd() });
  for (const q of L) hit(q[1], st.dmg * st.sct, st, true);
}
// 모인 빛 (T53c1b): 뚫은 적마다 나올 갈래(옆 레인 하나 1, 무지개의 바깥 레인 0.6)가 모두 체력이 가장 많은 적 하나에게
function prismGather(slot, st, list) {
  let t = null, m = 0;
  for (const e of S.enemies) if (!e.dead && e.y + e.r > 0 && (H - e.y) <= st.range * H + e.r && (!t || e.hp > t.hp)) t = e;
  if (!t) return;
  for (let side = -1; side <= 1; side += 2) for (let d = 1; d <= (st.rainbow ? LANES : 1); d++) { const j = slot + side * d; if (j >= 0 && j < LANES) m += d === 1 ? 1 : 0.6; }
  fx({ k: 'gath', d: 0.34, x: t.x, y: t.y, r: t.r, R: LS.gaR, pt: list.map((e) => [e.x, e.y]), wx: (slot + 0.5) * LW, c: st.color, rb: st.rainbow ? 1 : 0, sd: rnd() });
  const x = t.x, y = t.y, d = st.dmg * (st.prism + st.prismUp) * m * list.length * st.gth, L = [];
  for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (e !== t && !e.dead && e.y + e.r > 0 && within(e.x - x, e.y - y, LS.gaR + e.r * 0.5)) L.push(e); }
  capPick(L, st.capBig - 1); const g = grpM(st, L.length + 1);
  hit(t, d * g, st); beamOn(t, st);
  for (const e of L) { hit(e, d * g, st, true); beamOn(e, st); }
  if (st.sct) scatterAt(t, st);
}
// 굵어지는 빔 (T53c1b): 맞는 적을 기지에 가까운 순서로 놓고 (i 번째 뒤의 적일수록 더 아픔) 굵어지는 높이들을 돌려준다 (화면용)
function thickY(list) { list.sort(byNear); return list.map((e) => e.y); }
// 궤도 거울 (T33g): 하늘의 거울이 빔을 받아 적이 가장 많은 다른 레인(이 무기가 쏘는 레인 밖)에 위에서 내리꽂는다. 먼 적(위쪽)부터 최대 타격 수까지
function mirrorBeam(slot, st) {
  const cnt = [0, 0, 0, 0, 0];
  for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (e.dead || e.y + e.r <= 0) continue; const j = Math.max(0, Math.min(LANES - 1, Math.floor(e.x / LW))); if (j !== slot) cnt[j]++; }
  let best = -1; for (let j = 0; j < LANES; j++) if (cnt[j] && (best < 0 || cnt[j] > cnt[best])) best = j;
  if (best < 0) return;
  const cx = (best + 0.5) * LW, ol = [];
  for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && e.y + e.r > 0 && Math.abs(e.x - cx) <= LW / 2 + e.r * 0.4) ol.push(e); }
  ol.sort((a, b) => a.y - b.y);
  if (ol.length > st.cap) ol.length = st.cap;
  const g = grpM(st, ol.length);
  for (const e of ol) { hit(e, st.dmg * st.mir * g, st); beamOn(e, st); }
  frostSpread(ol, st);
  fx({ k: 'beam', d: 0.24, x: cx, y0: 20, y1: Math.min(H, ol[ol.length - 1].y + 6), w: 12, c: st.color, sky: 1, rb: st.rainbow ? 1 : 0, xs: (slot + 0.5) * LW });   // sky: 위에서 내리꽂는 거울 빔 (화면은 위의 거울판, xs 는 빛이 건너오는 쏜 레인)
}
// 과부하 (T33g): 상시 빔이 굵고 강한 동안 (주기 LS.odCd 초 중 마지막 LS.odT 초. 화면도 이것을 씀)
function odOn(w, st) { return !!(st && st.od && st.always && w.oc != null && w.oc >= LS.odCd - LS.odT); }
// 집광 (T33g): 이 무기의 빔(본 빔, 지속 빔, 상시 빔)에 맞을 때마다 그 적이 받는 빔 피해가 쌓인다 (LS.lensW 초 안 맞으면 처음부터)
function lensM(e, st) { return st.focus ? 1 + st.focus * focusN(e, st.w) : 1; }
// 빔이 맞힌 적: 냉기 빔·얼음 파편 (T33g). 본 빔, 갈라진 빔, 거울 빔, 상시 빔의 적중 효과 때
function beamOn(e, st) {
  if (e.dead || e.cr || ghW(st)) return;
  if (st.daz) { slowOn(e, st, SX.daz, st.daz * bcc(e), LS.dzT); e.dzT = S.t; }   // 눈부심 (T53c1b). dzT: 화면용
  if (st.shat && e.ice && e.stunT > 0) shatter(e, st);
  if (st.chl && !e.dead) { if (st.chSp && !fsNow(e, st)) { hide(e, 'fsW', st.w); hide(e, 'fsT', S.t); hide(e, 'fsS', chilled(e)); } chillAdd(e, st, 1); }
}
// 서리 번짐 (사용자 2026-12-11 리메이크): 냉기 겹이 있거나 언 적이 빔에 맞으면 둘레 적에게 1겹. 받은 적에게도 겹이 있었으면 그 둘레로 또 1겹, 랭크 번까지.
//   한 번 쏠 때(같은 무기·같은 순간) 적마다 한 번만 받고, 이번 빔에 맞은 적은 받지 않는다. 빔을 계속 쏘아야 가운데부터 차례로 언다
function chilled(e) { return (e.ice && e.stunT > 0) || (e.chs > 0 && S.t - (e.frT == null ? -99 : e.frT) <= LS.chW); }
function fsNow(e, st) { return e.fsW === st.w && e.fsT === S.t; }
function frostSpread(src, st) {
  if (!st.chSp || !st.chl) return;
  let fr = [];
  for (const e of src) if (!e.dead && fsNow(e, st) && e.fsS) { fr.push(e); e.fsS = false; }
  for (let h = 0; h < st.chSp && fr.length; h++) {
    const nx = [];
    for (const e of fr) for (let i = 0, m = S.enemies.length; i < m; i++) {
      const o = S.enemies[i];
      if (o.dead || o.cr || o.y + o.r <= 0 || fsNow(o, st) || !within(o.x - e.x, o.y - e.y, LS.spR + o.r * 0.5)) continue;
      const had = chilled(o); hide(o, 'fsW', st.w); hide(o, 'fsT', S.t); hide(o, 'fsS', false);
      chillAdd(o, st, 1);
      if (had) nx.push(o);
    }
    fr = nx;
  }
}
// 냉기 겹: LS.chN 겹이면 얼어붙는다 (보스는 둔화). 얼어 있는 동안은 쌓이지 않음
function chillAdd(e, st, n) {
  if (e.dead || e.cr || (e.ice && e.stunT > 0)) return;
  if (!(S.t - (e.frT == null ? -99 : e.frT) <= LS.chW)) hide(e, 'chs', 0);
  hide(e, 'frT', S.t); hide(e, 'chs', (e.chs || 0) + n);
  if (e.chs < LS.chN) return;
  hide(e, 'chs', 0);
  stunE(e, st.chl * (1 + st.frzAmp) * bcc(e) * chRes(), true, srcK(st, SX.chl));
  fx({ k: 'frz', d: 0.45, x: e.x, y: e.y, r: e.r });
}
// 얼음 파편 (T33g, 사용자 2026-12-09: 얼림은 풀지 않음): 얼어붙은 적이 빔에 맞으면 추가 피해, 둘레에 얼음 파편
function shatter(e, st) {
  fx({ k: 'shat', d: 0.5, x: e.x, y: e.y, r: e.r, R: LS.shR, sd: (e.x * 0.137 + e.y * 0.071 + S.t) % 1 });
  const x = e.x, y = e.y;
  hit(e, st.dmg * LS.shD, st, true, false, true);
  for (let i = 0, m = S.enemies.length; i < m; i++) { const o = S.enemies[i]; if (o !== e && !o.dead && o.y + o.r > 0 && within(o.x - x, o.y - y, LS.shR + o.r * 0.5)) hit(o, st.dmg * LS.shA, st, true, false, true); }
}
// 초신성: 큰 범위에 큰 피해, 잔광(빛의 고리)이 남는다
function novaBlast(slot, st, mult, flash) {
  const wx = (slot + 0.5) * LW, R2 = st.radius * st.novaR, list = [];
  for (const e of S.enemies) if (!e.dead && e.y + e.r > 0 && within(e.x - wx, e.y - H, R2 + e.r * 0.5)) list.push(e);
  capPick(list, st.capBig);   // 큰 한 방: 최대 타격 수 x BIG_CAP (T10c)
  bigFrom(wx, H, 'nova');
  const f = pulseFoc(list.length) * grpM(st, list.length);   // 펄스 집중, 다중 타격기
  for (const e of list) hit(e, st.dmg * st.nova * mult * f, st);
  bigFrom(null);
  fx({ k: 'ring', d: 0.8, x: wx, y: H, r: R2, c: st.color, fat: 1, nova: flash ? 1 : 2 });   // nova: 1 첫 폭발, 2 쌍성의 두 번째 (화면이 따로 그린다)
  if (st.halo) keepPool('halo', st.w, slot, (p) => { p.x = wx; p.y = H; p.r = R2; p.t = HALO_T; p.big = 1; p.dps = st.dmg * st.halo; p.st = st; p.c = st.color; });   // big: 초신성 범위라 최대 타격 수 x BIG_CAP
}
// 공명 (T33h): 파동이 나갈 때 구체마다 작은 파동 (날아간 유성 구체는 빼고)
function orbReson(slot, st) {
  const R = PL.rsR * (1 + st.areaPct), w = st.w;
  for (let k = 0; k < st.orbs; k++) {
    if (w.mt && w.mt.k === k) continue;
    const p = orbPos(slot, st, k, S.t, ORBP[k]), list = [];
    for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && e.y + e.r > 0 && within(e.x - p[0], e.y - p[1], R + e.r * 0.5)) list.push(e); }
    capPick(list, st.cap); const g = grpM(st, list.length);
    for (const e of list) hit(e, st.dmg * st.orbRs * g, st, true);
    fx({ k: 'pulse', d: 0.4, x: p[0], y: p[1], r: R, c: st.color, sm: 1 });   // sm: 구체에서 나는 작은 파동 (화면은 아래 반원이 아니라 온 원)
  }
}
// 물결 (T33h): 고리가 파동 범위에서 시작해 전장 위로 퍼져 나간다 (겹물결은 PL.rwGap 초 간격으로 여러 겹). 되울림이면 전장 끝에서 다시 내려온다
function rippleGo(w, slot, st) {
  const wx = (slot + 0.5) * LW;
  for (let q = 0; q < st.rwK; q++) {
    const p = { kind: 'rip', wk: w, key: 0, x: wx, y: H, r: st.radius, r0: st.radius, R: H, dl: q * PL.rwGap, t: 99, dmg: st.dmg * st.rw * (q ? PL.rwM : 1), ret: st.rwRet, st, c: st.color, n: 0, sd: rnd() };
    hide(p, 'hs', new Set());
    S.pools.push(p);
  }
}
// 물결 고리가 이번 틱에 지난 띠 [r0, r1] 안의 적을 한 번씩 (고리 하나가 한 번 지날 때 최대 타격 수 x BIG_CAP, 기지에 가까운 적부터는 아님: 닿는 차례)
function ripTick(p, dt) {
  if (p.dl > 0) { p.dl -= dt; p.t = 99; return; }
  const st = p.st, a = p.r;
  p.r += PL.rwV * dt;
  const lo = a, hi = p.r, cap = st.capBig, cy = p.back ? -p.y : p.y;   // 되울림: 전장 위 끝(y = 0)에서 튕긴 물결 = 거울에 비친 자리 (x, -y) 에서 퍼지는 고리
  const u = Math.max(0, Math.min(1, (p.back ? 2 * p.R - p.r - p.r0 : p.r - p.r0) / Math.max(1, p.R - p.r0))), m = 1 - (1 - PL.rwEnd) * u;   // 무기에서 멀수록 약함
  for (let i = 0, n = S.enemies.length; i < n && p.n < cap; i++) {
    const e = S.enemies[i];
    if (e.dead || e.y + e.r <= 0 || p.hs.has(e)) continue;
    const d = Math.hypot(e.x - p.x, e.y - cy);
    if (d + e.r * 0.5 < lo || d - e.r * 0.5 > hi) continue;
    p.hs.add(e); p.n++;
    hit(e, p.dmg * m, st, true);
  }
  if (!p.back && p.r >= p.R) {
    if (p.ret) { p.r = p.R; p.dmg *= p.ret; p.ret = 0; p.n = 0; p.hs.clear(); p.back = 1; }
    else p.t = 0;
  } else if (p.back && p.r >= 2 * p.R) p.t = 0;   // 무기 레인에서 기지까지 내려옴
  else p.t = 99;
}
// 유성 (T33h): 구체 하나가 체력이 가장 많은 적에게 날아가 터지고 (반경 PL.mtR) 제자리로 돌아온다. w.mt = {k 구체, t0 떠난 때, x0 y0 떠난 자리, tx ty 표적 자리, ta 닿는 때, hit 터졌는지}
function meteorGo(w, slot, st) {
  let t = null;
  for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && !e.cr && e.y - e.r > 0 && (!t || e.hp > t.hp)) t = e; }
  if (!t) return false;
  const k = (w.mtN = ((w.mtN || 0) + 1) % st.orbs), o = orbPos(slot, st, k, S.t);
  w.mt = { k, t0: S.t, x0: o[0], y0: o[1], tx: t.x, ty: t.y, ta: S.t + Math.max(0.15, Math.hypot(t.x - o[0], t.y - o[1]) / PL.mtV), hit: 0 };
  hide(w.mt, 'e', t);
  return true;
}
function meteorTick(w, slot, st) {
  const m = w.mt; if (!m) return;
  if (!m.hit) {
    if (m.e && !m.e.dead) { m.tx = m.e.x; m.ty = m.e.y; }
    if (S.t < m.ta) return;
    m.hit = 1;
    const R = PL.mtR * (1 + st.areaPct), list = [];
    for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && e.y + e.r > 0 && within(e.x - m.tx, e.y - m.ty, R + e.r * 0.5)) list.push(e); }
    capPick(list, st.capBig);
    bigFrom(m.tx, m.ty, 'meteor');
    const g = grpM(st, list.length);
    for (const e of list) hit(e, st.dmg * st.mt * g, st, true);
    bigFrom(null);
    fx({ k: 'boom', d: 0.55, x: m.tx, y: m.ty, r: R, c: st.color, mt: 1, a: Math.atan2(m.ty - m.y0, m.tx - m.x0) });   // mt: 유성 (화면은 날아온 쪽 앞으로 쏠린 빛 조각), a: 날아온 방향
    snd('boom');
  } else if (S.t >= m.ta + PL.mtB) w.mt = null;   // 돌아옴
}
// 유성 구체가 지금 있는 자리 (화면용, 날아가는 중이 아니면 null). 갈 때는 곧게, 올 때는 궤도 자리로 부드럽게
function meteorPos(w, slot, st, t) {
  const m = w && w.mt; if (!m) return null;
  t = t == null ? S.t : t;
  if (t <= m.ta) { const u = Math.max(0, (t - m.t0) / Math.max(1e-3, m.ta - m.t0)); return [m.x0 + (m.tx - m.x0) * u, m.y0 + (m.ty - m.y0) * u, m.k, 0]; }
  const u = Math.min(1, (t - m.ta) / PL.mtB), e = u * u * (3 - 2 * u), o = orbPos(slot, st, m.k, t);
  return [m.tx + (o[0] - m.tx) * e, m.ty + (o[1] - m.ty) * e, m.k, 1];
}

// 저격포 조준: 표적과 시간은 무기에 저장한다 (표적은 저장 데이터에 들어가지 않게 숨김 속성으로)
const RAIL_AIM = 0.25;
// 저격 하나(조준 + 점사)에 드는 시간의 배수: 발사 간격이 그보다 짧아지면(사신의 서약 등) 간격 안에 다 쏘도록 함께 짧아진다. w.spd = 지금 대기 시간이 줄어드는 속도(이음 등)
const aimK = (w, st) => Math.min(1, 0.9 * st.cd / (w.spd || 1) / (RAIL_AIM + Math.max((st.bst || 0) * BURST_GAP, st.twin ? TWIN_GAP : 0)));
function setAim(w, t, wx, wy, st) {
  const d = w.aimT = RAIL_AIM * aimK(w, st);
  Object.defineProperty(w, 'aim', { value: t, writable: true, configurable: true, enumerable: false });
  const f = fx({ k: 'aim', d, x0: wx, y0: wy, x1: t.x, y1: t.y, c: st.color });
  Object.defineProperty(w, 'aimFx', { value: f, writable: true, configurable: true, enumerable: false });
  if (st.ma && w.n % RL.maN === 0 && !w.maT) { hide(w, 'maT', []); maFill(w, st); }   // 다중 조준: 앞 저격 뒤에 붙이지 못했으면 (막 진화 등) 지금부터
}
// 다중 조준 (T33k, 사용자 2026-12-11 다시): RL.maN 번째 저격의 바로 앞 저격을 쏘면 체력이 많은 적 RL.maK 명에게 꺾쇠가 RL.maG 초 간격으로 하나씩 붙어 따라다니다가
//   (w.maT = [{e, t0 붙는 때}]), RL.maN 번째 저격과 함께 한꺼번에 쏜다. 붙은 적이 죽거나 나가면 다른 적에게 새로 붙는다. 주 표적 (조준 중이면 그 적, 아니면 다음에 노릴 적)과
//   이중 저격이 노릴 적 (그다음으로 체력이 많은 적)은 건너뛴다
function maFill(w, st) {
  const L = w.maT;
  const wx = (S.slots.indexOf(w) + 0.5) * LW;   // 사거리 안의 적만 (T42)
  for (let i = L.length - 1; i >= 0; i--) if (!inReach(L[i].e, wx, st)) L.splice(i, 1);
  if (L.length >= RL.maK) return;
  const pool = S.enemies.filter(e => inReach(e, wx, st) && !L.some(m => m.e === e)).sort((a, b) => b.hp - a.hp);
  const main = w.aimT > 0 && w.aim && !w.aim.dead ? w.aim : pool.length ? railTarget(w, pool, st) : null;
  let skip = st.twin ? 1 : 0, t0 = S.t;
  for (const m of L) t0 = Math.max(t0, m.t0 + RL.maG);
  for (const e of pool) {
    if (L.length >= RL.maK) break;
    if (e === main) continue;
    if (skip > 0) { skip--; continue; }
    L.push({ e, t0 }); t0 += RL.maG;
  }
}
// 저격 한 발 (주 표적, 이중 저격, 점사의 뒤 발): 관통 저격, 저격선, 피해, 과잉 살상. bu: 점사 무기의 발 (화면: 총구 불꽃, 탄피)
function snipe(w, wx, wy, t, mul, main, st, pool, used, bu, ma, tw) {
  const tx = t.x, ty = t.y, dx = tx - wx, dy = ty - wy, len = Math.hypot(dx, dy) || 1;
  let ex = tx, ey = ty;
  if (st.trl) {                          // 탄흔 (T53c1b): 총구에서 표적까지 탄이 지나간 길의 적
    const ux = dx / len, uy = dy / len;
    for (let i = 0, n = S.enemies.length; i < n; i++) {
      const o = S.enemies[i]; if (o === t || o.dead || o.y + o.r <= 0) continue;
      const ox = o.x - wx, oy = o.y - wy, pr = ox * ux + oy * uy;
      if (pr > 0 && pr < len && Math.abs(ox * uy - oy * ux) <= o.r + 5) hit(o, st.dmg * mul * st.trl, st, true);
    }
    fx({ k: 'trl', d: 0.7, x0: wx, y0: wy, x1: tx, y1: ty, c: st.color, sd: rnd() });
  }
  if (st.pierce > 0) {                   // 관통 탄심 (T33c): 표적 뒤 일직선상의 가까운 적부터 pierce 명, 관통할 때마다 x pk
    const ux = dx / len, uy = dy / len, bh = [];
    for (const o of S.enemies) {
      if (o === t || o.dead || o.y + o.r <= 0) continue;
      const ox = o.x - wx, oy = o.y - wy, pr = ox * ux + oy * uy;
      if (pr > len && Math.abs(ox * uy - oy * ux) <= o.r + 4) bh.push([pr, o]);
    }
    bh.sort((a, b) => a[0] - b[0]);
    let pm = st.pk;
    for (let k = 0; k < bh.length && k < st.pierce; k++) { hit(bh[k][1], st.dmg * mul * pm, st); pm *= st.pk; }
    ex = wx + ux * 1200; ey = wy + uy * 1200;
  }
  fx(ma ? { k: 'rail', d: 0.3, x0: wx, y0: wy, x1: ex, y1: ey, ma, ex: tx, ey: ty, r: t.r, c: st.color }   // ma: 다중 조준의 몇 번째 탄 (화면: 붉은 탄, 꺾쇠가 조여 듦)
    : { k: 'rail', d: 0.22, x0: wx, y0: wy, x1: ex, y1: ey, rc: main || tw ? 1 : 0, bu: bu || 0, tw: tw ? 1 : 0, c: st.color });   // tw: 이중 저격 (화면: 조금 가는 저격선)
  hit(t, st.dmg * mul, st);
  if (st.crk && w.mk === t && w.mkN >= MARK_MAX && !t.dead) {   // 균열: 최대 체력의 일부를 더 깎고 조각이 떨어져 나간다 (치명타 등 공격 쪽 배율 없음)
    fx({ k: 'chip', d: 0.8, x: t.x, y: t.y, r: t.r, et: t.type, boss: t.boss ? 1 : 0 }); snd('crack');
    hit(t, Math.min(st.crk * t.maxHp * (t.boss ? BOSS_PCT : 1), st.crkY * st.dmg), st, true, true, true);   // 보스는 BOSS_PCT 배 (최대 체력 비례 피해의 보스 규칙)
  }
  if (main && st.carry && t.dead) carryOver(t, tx, ty, pool, used, st);
}
// 저격 표적: 체력이 가장 많은 적 (pool 은 체력 내림차순). 조준 레이저: 고정한 적. 연속 사냥: 한 발(치명타 빼고)에 잡을 수 있는 적이 있으면 그중 체력이 가장 많은 적
function railTarget(w, pool, st) {
  if (st.mkD) { const m = w.mk; if (m && !m.dead && m.y + m.r > 0 && (!st.zone || inReach(m, (S.slots.indexOf(w) + 0.5) * LW, st))) return m; }   // 조준 레이저: 고정한 적이 살아 있고 사거리 안이면 계속 노린다
  if (st.stk) for (const e of pool) if (e.hp <= st.dmg * markMul(w, e, st)) return e;
  return pool[0];
}
const markMul = (w, t, st) => (st.mkD && w.mk === t ? 1 + w.mkN * st.mkD : 1);   // 조준 레이저: 표식 대상이면 겹수만큼
// 연속 사냥: 지금 저격하는 무기와 그 저격(넘어간 피해, 관통, 그로 인한 폭발 포함)으로 처치한 수. kill() 이 센다
let snipeW = null, snipeN = 0;
// 저격(또는 점사의 한 발)이 끝났을 때: 처치했으면 다음 대기 시간을 줄이고 (저격 하나에 한 번, 연속 처치 수만큼 STREAK_F 배씩 작게) 연속 처치 +1. last: 점사까지 다 쏨 -> 이번 저격에 처치가 없으면 연속이 끊긴다
function snipeEnd(w, st, last) {
  const killed = snipeN > 0; snipeW = null; snipeN = 0;
  if (!st.stk) return;
  if (killed && w.hk !== w.n) { w.hk = w.n; w.cd = Math.max(0, w.cd - st.stk * Math.pow(st.stkF, w.hs || 0) * st.cd); w.hs = (w.hs || 0) + 1; w.hsT = S.t; snd('cycle'); }
  if (last && w.hk !== w.n && w.hs) { w.hsL = w.hs; w.hsE = S.t; w.hs = 0; }
}
function railShoot(w, slot, st) {
  const wx = (slot + 0.5) * LW, wy = H - 2;
  const pool = S.enemies.filter(e => inReach(e, wx, st)).sort((a, b) => b.hp - a.hp);   // 사거리 안 (T42)
  const aim = w.aim;
  const first = aim && !aim.dead && aim.y + aim.r > 0 ? aim : pool.length ? railTarget(w, pool, st) : null;   // 표적이 죽었으면 다시 고른다 (조준한 적은 조준 중에 사거리를 나가도 쏜다)
  if (!first) return;
  w.aim = null; w.aimFx = null;
  if (st.mkD) {                              // 조준 레이저: 고정한 적을 쏠 때마다 겹이 쌓인다 (새로 고정하면 처음부터)
    if (w.mk === first) w.mkN = Math.min(MARK_MAX, (w.mkN || 0) + 1);
    else { hide(w, 'mk', first); hide(w, 'mkX', null); w.mkN = 1; }
  }
  if (st.mkV && w.mk === first) vulnOn(first, st, SX.mk, w.mkN * st.mkV, RL.mvT, true);   // 표식 (T33k): 고정한 적은 모든 무기에게 받는 피해 + 겹수 x mkV
  const shots = [[first, markMul(w, first, st), true]], used = [first];
  let ma = 0;
  if (w.maT && st.ma && w.n % RL.maN === 0) {   // 다중 조준: 붙어 있던 꺾쇠의 적에게 한꺼번에 (화면: 붉은 탄과 조여 드는 꺾쇠)
    for (const m of w.maT) if (!m.e.dead && m.e.y + m.e.r > 0 && used.indexOf(m.e) < 0) { used.push(m.e); shots.push([m.e, st.ma, false, ++ma]); }
    hide(w, 'maT', null);
  }
  snipeW = w; snipeN = 0;
  for (const [t, mul, main, mi] of shots) if (!t.dead) snipe(w, wx, wy, t, mul, main, st, pool, used, st.bst ? 1 : 0, mi);
  if (ma) snd('mavolley');
  const tw = st.twin ? pool.find(e => used.indexOf(e) < 0 && !e.dead) : null;   // 이중 저격: 그다음으로 체력이 많은 적에게 TWIN_GAP 초 뒤 (사용자 2026-12-11: 같은 때에 한 발만 더 나가 어색함)
  if (tw) { w.tq = 1; w.tT = TWIN_GAP * aimK(w, st); hide(w, 'twT', [tw, first]); }
  snipeEnd(w, st, !st.bst && !tw);
  hide(w, 'sT', S.t);                        // 화면용: 마지막으로 쏜 때 (점사의 총구 튐)
  snd('railfire');
  if (st.bst) { w.bq = st.bst; w.bT = BURST_GAP * aimK(w, st); hide(w, 'bTg', first); }   // 점사: 같은 표적에게 더 쏜다
  if (st.ma && (w.n + 1) % RL.maN === 0) { hide(w, 'maT', []); maFill(w, st); }   // 다음이 다중 조준 차례: 지금부터 꺾쇠가 붙는다
}
// 이중 저격의 한 발 (주 저격 TWIN_GAP 초 뒤): 고른 적 (죽었으면 주 표적이 아닌 체력이 가장 많은 적)
function twinShot(w, slot, st) {
  w.tq = 0;
  const pool = S.enemies.filter(e => inReach(e, (slot + 0.5) * LW, st)).sort((a, b) => b.hp - a.hp);   // 사거리 안 (T42)
  const [tt, m0] = w.twT || []; let t = tt; hide(w, 'twT', null);
  if (!st.twin) return;
  if (!t || !pool.includes(t)) t = pool.find(e => e !== m0);
  snipeW = w; snipeN = 0;
  if (t) snipe(w, (slot + 0.5) * LW, H - 2, t, st.twin, false, st, pool, [t], st.bst ? 1 : 0, 0, 1);
  snipeEnd(w, st, !(w.bq > 0));
  if (t) { hide(w, 'sT', S.t); snd('railtw'); }
}
// 점사의 뒤 발: 같은 표적 (죽었으면 고정한 적, 없으면 체력이 가장 많은 적). 피해 bstD, 표식 대상이면 겹수 보너스도 받는다
function burstShot(w, slot, st) {
  if (!st.bst) { w.bq = 0; return; }
  const wx = (slot + 0.5) * LW, pool = S.enemies.filter(e => inReach(e, wx, st)).sort((a, b) => b.hp - a.hp);   // 사거리 안 (T42)
  let t = w.bTg;
  if (!t || t.dead || t.y + t.r <= 0) t = w.mk && inReach(w.mk, wx, st) ? w.mk : pool[0];   // 조준 레이저: 고정한 적 (표식 이전으로 옮겨 간 적)
  snipeW = w; snipeN = 0;
  if (!t) { w.bq = 0; snipeEnd(w, st, true); return; }
  hide(w, 'bTg', t);
  snipe(w, (slot + 0.5) * LW, H - 2, t, st.bstD * markMul(w, t, st), true, st, pool, [t], 1 + st.bst - w.bq);
  snipeEnd(w, st, !(w.bq > 0) && !(w.tq > 0));
  hide(w, 'sT', S.t);
  snd('railfire');
}
// 과잉 살상: 처치하고 남은 피해(적어도 carryMin)가 다음으로 체력이 많은 적에게 넘어간다. 증폭 전달: 넘어갈 때마다 커진다. 처치하지 못하면 멈춘다
function carryOver(t, x, y, pool, used, st) {
  let over = Math.max(-t.hp, st.dmg * st.carryMin);
  for (let i = 0, k = 0; i < pool.length && k < st.carry; i++) {
    const o = pool[i]; if (o.dead || used.indexOf(o) >= 0) continue;
    over *= 1 + st.carryAmp; k++;
    fx({ k: 'rail', d: 0.22, x0: x, y0: y, x1: o.x, y1: o.y, ri: 1, c: st.color });
    hit(o, over, st, true, true);
    if (!o.dead) break;
    over = Math.max(-o.hp, st.dmg * st.carryMin); x = o.x; y = o.y;
  }
}
// 부식 겹 (T10e): 웅덩이·비에 닿은 스텝마다 부른다 (같은 스텝에 여러 번 불려도 시간은 한 번만 센다). cv = 겹당 받는 피해 증가 (큰 쪽)
// st: 건 무기 (약점 노출·급소 값을 적에 남긴다, 큰 쪽. T33l), f: 쌓이는 빠르기 배수 (산성비)
function corrode(e, cv, dt, st, f) {
  if (st && (st.xp || st.vt)) corX(e, st);
  if (e.corS === S.t) { if (cv > e.corV) e.corV = cv; return; }
  e.corS = S.t; e.corH = CORR_HOLD;
  if (!(e.cor > 0)) { e.cor = 1; e.corA = 0; e.corV = cv; return; }
  if (cv > e.corV) e.corV = cv;
  if (e.cor >= CORR_MAX) return;
  e.corA += dt * (f || 1);
  if (e.corA >= CORR_DT - 1e-9) { e.corA -= CORR_DT; e.cor++; }
}
function corX(e, st) { if (!(e.cor > 0)) { e.xpV = 0; e.vtV = 0; } if (st.xp > (e.xpV || 0)) e.xpV = st.xp; if (st.vt > (e.vtV || 0)) e.vtV = st.vt; }
// 겹을 한꺼번에 n 더한다 (용해의 튄 산, T33l)
function corrAdd(e, n, cv, st) {
  if (st && (st.xp || st.vt)) corX(e, st);
  if (!(e.cor > 0)) { e.cor = 0; e.corA = 0; e.corV = cv; }
  e.cor = Math.min(CORR_MAX, e.cor + n); if (cv > e.corV) e.corV = cv; e.corH = CORR_HOLD;
}
// 부식된 적이 받는 치명타 확률·피해 더함 (약점 노출·급소, T33l)
// 적이 받는 치명타 확률·피해 + : 약점 노출·급소 (산성, T33l), 표지기 원 안 (저격포, T33k)
function xpCrit(e) { return (e.cor > 0 && e.xpV ? e.cor * e.xpV : 0) + (e.bcE > S.t ? e.bcC : 0); }
// 치명타 확률: 표지기 확정(bcA) 원 안이면 1, 아니면 무기 확률 + 적이 받는 확률
function critP(st, e) { return e.bcE > S.t && e.bcA ? 1 : st.crit + xpCrit(e); }
function xpCdmg(e) { return (e.cor >= CORR_MAX && e.vtV ? e.vtV : 0) + (e.bcE > S.t ? e.bcD : 0); }
// 표지기 (T33k): 저격 표적의 조금 앞(기지 쪽) 바닥에 박힌다. 원 안의 적은 치명타 디버프, 감시 사격, 사라질 때 임계 폭발 (그동안 원 안에서 난 치명타 수 p.cn)
function beaconGo(w, slot, st, t) {
  const x = Math.max(24, Math.min(W - 24, t.x)), y = Math.max(40, Math.min(H * 0.85, t.y + RL.bcF));
  S.pools.push({ kind: 'bcn', wk: w, x, y, r: RL.bcR * (1 + st.areaPct), t: RL.bcT, d: RL.bcT, st, c: st.color, cn: 0, sw: 0.3, sd: rnd() });
  fx({ k: 'rail', d: 0.22, x0: (slot + 0.5) * LW, y0: H - 2, x1: x, y1: y, bp: 1, c: st.color });   // bp: 표지기를 박는 저격선 (화면)
}
function bcnTick(p, dt) {
  const st = p.st, gh = ghW(st), R = p.r;
  let best = null;
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i];
    if (e.dead || e.y + e.r <= 0 || !within(e.x - p.x, e.y - p.y, R + e.r * 0.5)) continue;
    if (!best || e.hp > best.hp) best = e;
    if (gh) continue;
    if (!(e.bcE > S.t)) { e.bcC = 0; e.bcD = 0; e.bcA = 0; }
    if (st.bcC > e.bcC) e.bcC = st.bcC; if (st.bcD > e.bcD) e.bcD = st.bcD; if (st.bcA) e.bcA = 1;
    e.bcE = S.t + 0.15; hide(e, 'bcP', p);
  }
  if (st.bw && p.t > 0 && (p.sw -= dt) <= 0) {   // 감시 사격: 원 안에서 체력이 가장 많은 적
    if (!best) p.sw = 0.1;
    else { p.sw += RL.bwCd; p.sa = Math.atan2(best.y - p.y + 18, best.x - p.x); p.sT = S.t; fx({ k: 'rail', d: 0.16, x0: p.x + Math.cos(p.sa) * 9, y0: p.y - 18 + Math.sin(p.sa) * 9, x1: best.x, y1: best.y, bw: 1, c: st.color }); hit(best, st.dmg * st.bw, st, true); }   // sa·sT: 접시가 쏜 쪽과 때 (화면)
  }
  if (p.t <= 0 && st.bb && !p.bm) {           // 임계 폭발
    p.bm = 1;
    const RR = R * RL.bbR, list = CAND; list.length = 0;
    for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && e.y + e.r > 0 && within(e.x - p.x, e.y - p.y, RR + e.r * 0.5)) list.push(e); }
    capPick(list, st.capBig);
    const d = st.dmg * st.bb * (1 + Math.min(p.cn, RL.bbN) * RL.bbK);
    for (const e of list.slice()) hit(e, d, st, true);
    fx({ k: 'boom', d: 0.45, x: p.x, y: p.y, r: RR, c: st.color, bb: Math.min(p.cn, RL.bbN) }); snd('crack');   // bb: 모인 치명타 수 (화면)
  }
}
// 산성 웅덩이
// rk: 범위 배수, tt: 지속 시간 (작은 웅덩이). 작은 웅덩이는 무기마다 SMALL_MAX 개까지
const SMALL_MAX = 14;
// fl: 용해 폭발에서 흘러나온 웅덩이 (화면에서 번져 나가게 그린다. 터지는 그림과 소리는 폭발이 낸다)
function acidPool(x, y, st, rk, tt, fl) {
  if (rk) { let n = 0; for (const q of S.pools) if (q.acid && q.sm && q.st.w === st.w) n++; if (n >= SMALL_MAX) return; }
  const r = 75 * (1 + st.aRange + st.areaPct) * (rk || 1);
  S.pools.push({ acid: 1, x, y, r, dps: st.dmg, t: tt || 4, d: tt || 4, st, c: st.color, cv: CORR_K + st.aVuln, slow: st.aSlow, sd: rnd(), sm: rk ? 1 : 0, fl: fl ? 1 : 0, gm: st.gamble ? 0.5 + rnd() * (st.gamble - 0.5) : 1 });
  if (fl) return;
  if (st.blob && !rk && st.w && (st.w.blc = (st.w.blc || 0) + 1) % AC.bN === 0) blobGo(st.w, x, y);   // 점액 덩이 (T33l)
  fx({ k: 'splat', d: 0.35, x, y, r, c: st.color });
  snd('splat');
}
// 용해 (T33l): 녹이고, 튄 산이 둘레 AC.dsR 안의 적에게 부식 AC.dsN 겹 (보스 포함, 최대 타격 수 없음)
function dissolve(e, st) {
  const x = e.x, y = e.y, R = AC.dsR * (1 + st.areaPct), cv = CORR_K + st.aVuln;
  fx({ k: 'dsv', d: 0.7, x, y, r: e.r, c: st.color, et: e.type });
  credit(st, e.hp, e); e.hp = 0; kill(e, st);
  for (let i = 0, n = S.enemies.length; i < n; i++) { const o = S.enemies[i]; if (!o.dead && o.y + o.r > 0 && within(o.x - x, o.y - y, R + o.r * 0.5)) corrAdd(o, AC.dsN, cv, st); }
  fx({ k: 'dsvb', d: 1.7, x, y, r: R, c: st.color, lv: 0 });
}
// 점액 덩이 (T33l): 웅덩이에서 기어 나와 적에게 달라붙는다. 표적 b.e 는 저장하지 않는 참조
function blobN(w, king) { let n = 0; for (const b of S.blobs) if (!b.dead && b.wk === w && !b.k === !king) n++; return n; }
function blobGo(w, x, y) {
  if (blobN(w) >= AC.bMax) return null;
  const b = { wk: w, x, y, t: AC.bT, k: 0, sd: rnd(), ht: 0, hx: x, hy: y };
  S.blobs.push(b); fx({ k: 'blobup', d: 0.4, x, y, c: stats(w).color });
  const st = stats(w);
  if (st.king && blobN(w) >= AC.kN) {          // 대왕 점액: 가장 오래된 덩이 kN 개가 합쳐진다
    const L = S.blobs.filter((o) => !o.dead && o.wk === w && !o.k).sort((p, q) => p.t - q.t).slice(0, AC.kN);
    let cx = 0, cy = 0; for (const o of L) { o.dead = true; cx += o.x / L.length; cy += o.y / L.length; }
    S.blobs.push({ wk: w, x: cx, y: cy, t: AC.kT, k: 1, sd: rnd(), ht: 0, hx: cx, hy: cy, kt: 1 });
    fx({ k: 'blobk', d: 0.6, x: cx, y: cy, c: st.color }); snd('splat');
  }
  return b;
}
const blobOk = (e) => !e.dead && e.y + e.r > 0 && !e.cr;
function blobSeek(b, x, y, R) {                  // 덩이: 가까운 적, 대왕: 체력이 가장 많은 적 (R 안에서만, 없으면 전장 전체)
  let best = null, bv = Infinity;
  for (const e of S.enemies) { if (!blobOk(e)) continue; const d2 = (e.x - x) ** 2 + (e.y - y) ** 2; if (R && d2 > R * R) continue; const v = b.k ? -e.hp : d2; if (v < bv) { bv = v; best = e; } }
  return best;
}
// 터지는 점액 (T53c1b): 시간이 다 된 덩이가 터져 둘레에 피해를 주고 작은 웅덩이를 남긴다 (대왕은 반경 1.5배)
function blobPop(b, st) {
  if (!st.pop) return;
  const R = AC.ppR * (b.k ? 1.5 : 1) * (1 + st.areaPct), list = [];
  for (const o of S.enemies) if (blobOk(o) && within(o.x - b.x, o.y - b.y, R + o.r * 0.5)) list.push(o);
  capPick(list, st.cap); const g = grpM(st, list.length);
  fx({ k: 'bpop', d: 1.1, x: b.x, y: b.y, r: R, c: st.color, sd: b.sd });
  for (const o of list) hit(o, st.dmg * st.pop * g, st, true);
  acidPool(b.x, b.y, st, AC.ppP, AC.ppT, 1); snd('splat');
}
function blobStep(dt) {
  for (const b of S.blobs) {
    const w = b.wk; if (b.dead) continue;
    if (!w || S.slots.indexOf(w) < 0) { b.dead = true; continue; }
    if ((b.t -= dt) <= 0) { b.dead = true; blobPop(b, stats(w)); continue; }
    const st = stats(w), R = AC.bR * (b.k ? 2 : 1), gh = ghW(st);
    let e = b.e && !b.e.dead ? b.e : null;
    if (b.ht > 0) {                              // 뛰는 중
      b.ht -= dt; const u = 1 - Math.max(0, b.ht) / AC.bHop, tx = e ? e.x : b.tx, ty = e ? e.y - e.r * 0.3 : b.ty;
      b.x = b.hx + (tx - b.hx) * u; b.y = b.hy + (ty - b.hy) * u;
      if (b.ht > 0) continue;
      if (e) b.on = 1;
    }
    if (b.on && !e) {                            // 붙은 적이 쓰러짐: 번식, 가까운 적에게 뜀
      b.on = 0; hide(b, 'e', null);
      if (st.breed && !b.k && rnd() < st.breed) { const n = blobGo(w, b.x, b.y); if (n) n.t = AC.bT; }
      const nx = blobSeek(b, b.x, b.y, b.k ? 0 : AC.bJ);
      if (nx) { hide(b, 'e', nx); b.ht = AC.bHop; b.hx = b.x; b.hy = b.y; b.tx = nx.x; b.ty = nx.y; }
      continue;
    }
    if (!b.on) {                                 // 기어감
      if (!e) { e = blobSeek(b, b.x, b.y, 0); hide(b, 'e', e); if (!e) continue; }
      const dx = e.x - b.x, dy = e.y - b.y, d = Math.hypot(dx, dy), v = AC.bSpd * dt;
      if (d <= e.r + R + v) { b.on = 1; b.x = e.x; b.y = e.y - e.r * 0.3; } else { b.x += dx / d * v; b.y += dy / d * v; }
      continue;
    }
    b.x = e.x; b.y = e.y - e.r * 0.3;            // 붙음: 부식 5겹 유지, 둔화, 지속 피해 (대왕: 받는 피해 증가와 둘레 피해)
    if (!gh) {
      corrAdd(e, CORR_MAX, CORR_K + st.aVuln, st);
      slowOn(e, st, SX.blob, AC.bSl * bcc(e), 0.25);
      if (b.k) vulnOn(e, st, SX.blobV, AC.kV, 0.25);
    }
    dot(e, st.dmg * st.blob * (b.k ? AC.kM : 1) * dt, st);
    if (b.k && (b.kt -= dt) <= 0) {
      b.kt += 1; const list = [], RR = AC.kR * (1 + st.areaPct);
      for (const o of S.enemies) if (blobOk(o) && within(o.x - e.x, o.y - e.y, RR + o.r * 0.5)) list.push(o);
      capPick(list, st.capBig); const g = grpM(st, list.length);
      for (const o of list) dot(o, st.dmg * AC.kD * g, st);
      fx({ k: 'blobp', d: 0.5, x: e.x, y: e.y, r: RR, c: st.color });
    }
  }
  if (S.blobs.some((b) => b.dead)) S.blobs = S.blobs.filter((b) => !b.dead);
}
// 왕수 (T33l): 부채꼴 안인가. a: 무기에서 위쪽 기준 각, L: 길이
function wsIn(e, wx, wy, a, L) {
  const dx = e.x - wx, dy = wy - e.y, d = Math.sqrt(dx * dx + dy * dy);
  if (d - e.r * 0.5 > L) return false;
  let da = Math.atan2(dx, dy) - a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
  return Math.abs(da) <= AC.wsA + e.r * 0.5 / Math.max(d, 40);
}
const wsOk = (e) => !e.dead && e.y + e.r > 0 && e.hp >= e.maxHp * 0.5 && !e.cr;
// 겨눌 방향: 대상(체력 50% 이상)이 가장 많이 드는 쪽 (같으면 기지에 가까운 적 쪽). 없으면 null
function wsAim(i) {
  const wx = (i + 0.5) * LW, wy = H - 2, el = S.enemies.filter(wsOk);
  let best = null, bn = 0;
  for (const t of el) {
    const a = Math.atan2(t.x - wx, wy - t.y), L = Math.hypot(t.x - wx, wy - t.y) + AC.wsL;
    let n = 0; for (const e of el) if (wsIn(e, wx, wy, a, L)) n++;
    if (n > bn || (n === bn && best && t.y > best.t.y)) { bn = n; best = { a, L, t, n }; }
  }
  return best;
}
function wsCast(w, i, st) {
  const g = wsAim(i); if (!g) return false;
  const wx = (i + 0.5) * LW, wy = H - 2;
  w.wsT = AC.wsCd;
  S.shells.push({ ws: 1, x0: wx, y0: wy, tx: wx + Math.sin(g.a) * g.L, ty: wy - Math.cos(g.a) * g.L, a: g.a, L: g.L, p: 0, dur: AC.wsT, st });
  fx({ k: 'ws', d: AC.wsT + 1.6, x: wx, y: wy, a: g.a, L: g.L, A: AC.wsA, c: AC.col, sd: rnd() });
  snd('splat');
  return true;
}
// 떨어지는 순간 한 번: 부채꼴 안 대상 최대 AC.wsN 명 (기지에 가까운 적부터), 최대 체력 비례 (보스 x AC.wsB). 피해 보정은 받지 않는다
function wsLand(s) {
  const st = s.st, list = []; if (ghW(st)) return;
  for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (wsOk(e) && wsIn(e, s.x0, s.y0, s.a, s.L)) list.push(e); }
  capPick(list, AC.wsN);
  for (const e of list) {
    if (shBlock(e, st)) continue;
    if (e.dmgMul === 0) { immuneFx(e); continue; }   // 천칭 단단함
    const amt = e.maxHp * AC.wsP * (e.boss ? AC.wsB : 1);
    credit(st, amt, e); e.hp -= amt; e.flash = 0.12; if (!(e.f0 >= 0)) e.f0 = S.t;
    fx({ k: 'wsh', d: 0.9, x: e.x, y: e.y, r: e.r, c: AC.col });
    fxNum(e.x, e.y - e.r * 0.2, amt, 1);
    if (e.hp <= 0) kill(e, st);
  }
}
// 핵탄두 (박격포 액티브, 사용자 2026-12-10): 보통 포탄처럼 기지에 가장 가까운 적에게. 추적탄이면 핵 미사일
//   (적이 가장 많은 곳을 노리면 거의 늘 최대 타격 수를 채워 같은 피해에 세기가 1.5배쯤 됐다. 그래서 예전 핵탄두와 같은 조준)
function nukeAim(st) {
  let t = null;
  for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && e.y + e.r > 0 && !e.cr && (!t || e.y > t.y)) t = e; }
  return t;
}
function nukeCast(w, i, st) {
  const t = nukeAim(st); if (!t) return false;
  const wx = (i + 0.5) * LW, wy = H - 2, dur = 0.55;
  w.nkT = st.nkCd;
  fx({ k: 'smoke', d: 0.7, x: wx, y: wy - 14, r: 26 });
  if (st.msl) missile(wx, wy, t, st, 1, true, 1);
  else S.shells.push({ x0: wx, y0: wy, tx: Math.max(10, Math.min(W - 10, t.x)), ty: Math.min(H - 6, t.y + t.speed * H * (dur + (st.dl ? MT.dlT : 0))), p: 0, dur, st, dmg: st.dmg * st.nuke, R: st.blast * st.nukeR, nuke: 1 });
  return true;
}
function nkReady(k) { const w = S && S.slots[k], P = S && S.prep; return !!w && !w.off && !!P && P.phase === 'wave' && !(P.rdy > 0) && !S.over && !!stats(w).nkCd && !(w.nkT > 0) && !!nukeAim(stats(w)); }
// 액티브 스킬 (사신의 서약, 왕수, 핵탄두, 반중력): 웨이브 중(준비 시간 제외) 무기 칸을 두 번 누르면 켜진다. 꺼진 무기(봉쇄·연결 모자람·예열·잠금, w.off)는 못 켠다 (사용자 2026-12-19). 여럿이면 화면이 고르게 한다 (아래 ACTS)
function wsReady(k) { const w = S && S.slots[k], P = S && S.prep; return !!w && !w.off && !!P && P.phase === 'wave' && !(P.rdy > 0) && !S.over && !!stats(w).ws && !(w.wsT > 0) && !!wsAim(k); }
// 둘 이상 켤 수 있으면 화면이 고르게 한다 (actList, 2026-12-11 사용자). act(k, id) 는 그것 하나만, id 가 없으면 모두 (도구용)
const ACTS = [['clutch', () => PARTS.clutch.name, clutchReady, (k) => clutch(k)], ['ws', () => NEWSK.wangsu.name, wsReady, (k) => wsCast(S.slots[k], k, stats(S.slots[k]))],
  ['nk', () => NEWSK.nukeb.name, nkReady, (k) => nukeCast(S.slots[k], k, stats(S.slots[k]))], ['ag', () => NEWSK.antigrav.name, agReady, (k) => agCast(S.slots[k], k, stats(S.slots[k]))]];
function actReady(k) { return ACTS.some((a) => a[2](k)); }
function actList(k) { return ACTS.filter((a) => a[2](k)).map((a) => a[0]); }
function actName(id) { const a = ACTS.find((x) => x[0] === id); return a ? a[1]() : ''; }
function act(k, id) { let o = false; for (const a of ACTS) if ((id == null || a[0] === id) && a[2](k)) o = !!a[3](k) || o; return o; }
// 산성비: 레인 하나 전체. 비 맞는 적은 지속 피해와 웅덩이의 취약 효과 (최대 타격 수 x BIG_CAP 까지, 같은 무기의 비는 겹쳐도 한 번만). 폭우의 고이는 웅덩이는 puddles
function rainTick(p, dt, seen) {
  const st = p.st, got = gotOf(seen, p.wk), list = CAND, hw = LW / 2; list.length = 0;
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i];
    if (!e.dead && e.y + e.r > 0 && Math.abs(e.x - p.x) <= hw + e.r * 0.4 && !got.has(e)) list.push(e);
  }
  capPick(list, st.capBig);   // 레인 전체라 최대 타격 수 x BIG_CAP (T10c)
  if (list.length) bigFrom(p.x, H, 'rain');   // 비에 쓰러진 적은 녹아 가라앉는다 (화면용)
  const g = grpM(st, list.length);
  for (let i = 0, n = list.length; i < n; i++) {
    const e = list[i]; got.add(e);
    if (!ghW(st)) corrode(e, p.cv, dt, st, AC.rcf);   // 망령 블록과 이어진 무기는 부식 겹을 쌓지 않는다. 비 안에서는 빨리 쌓인다 (T33l)
    dot(e, p.dps * dt * g, st);
  }
  bigFrom(null);
}
// 폭우 (T10d): 비가 오는 동안 레인의 PUD_SITE 곳(높이를 고르게 나눠 흐트러뜨림)에 웅덩이가 고인다. 한 곳에 덩이 PUD_LOBE 개:
// 첫 덩이가 먼저 생기고, 다음 덩이는 옆자리에 늦게 생겨 번져 이어진다. 덩이 하나가 보통 웅덩이 하나다(같은 무기의 웅덩이끼리 겹쳐도 피해는 한 번).
// 반경은 비가 그칠 때까지 커지고 (u^0.6) 그친 뒤 PUD_DRY 초 동안 줄어든다 (넓이가 고르게 줄게 sqrt). rp: 같은 비의 덩이 묶음 (화면에서 하나로 이어 그린다)
function puddles(lane, st) {
  const g = { lane, gr: st.rainT }, d = st.rainT + PUD_DRY, base = 75 * (1 + st.aRange + st.areaPct) * PUD_R, cx = (lane + 0.5) * LW;
  for (let k = 0; k < PUD_SITE; k++) {
    const sx = cx + (rnd() - 0.5) * LW * 0.36, sy = H * (0.22 + 0.62 * (k + rnd()) / PUD_SITE);
    let s0 = 0.1 + 0.5 * rnd();
    for (let j = 0; j < PUD_LOBE; j++) {
      const a = rnd() * Math.PI * 2, dd = j ? base * (0.6 + 0.35 * rnd()) : 0, rm = base * (j ? 0.6 + 0.3 * rnd() : 0.9 + 0.2 * rnd());
      S.pools.push({ acid: 1, rp: g, x: sx + Math.cos(a) * dd, y: sy + Math.sin(a) * dd * 0.8, r: 0, rm, s0: Math.min(s0, g.gr * 0.7), t: d, d, dps: st.dmg, st, c: st.color, cv: CORR_K + st.aVuln, slow: st.aSlow, sd: rnd() });
      s0 += 0.35 + 0.4 * rnd();
    }
  }
}
// 고이는 웅덩이의 지금 반경 (판정과 그림이 같은 값을 쓴다)
function puddleR(p) {
  const age = p.d - p.t, gr = p.rp.gr;
  if (age < p.s0) return 0;
  if (age < gr) return p.rm * Math.pow((age - p.s0) / (gr - p.s0), 0.6);
  return p.rm * Math.sqrt(Math.max(0, 1 - (age - gr) / PUD_DRY));
}
function acidTick(p, dt, seen) {
  if (p.r < 1) return;                       // 고이기 전의 폭우 웅덩이
  const st = p.st, gh = ghW(st);   // gh: 망령 블록과 이어진 무기
  let got = seen.get(st.w); if (!got) seen.set(st.w, got = new Set());
  // 웅덩이 하나가 한 틱에 닿는 적은 최대 타격 수까지 (기지에 가까운 적부터). 같은 무기의 다른 웅덩이가 이번 스텝에 이미 닿은 적은 빼고 센다
  const list = CAND, m = p.r + 40; list.length = 0;
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i], dx = e.x - p.x, dy = e.y - p.y;
    if (dx > m || dx < -m || dy > m || dy < -m) continue;
    if (!e.dead && within(dx, dy, p.r + e.r * 0.5) && !got.has(e)) list.push(e);
  }
  capPick(list, st.cap); const g = grpM(st, list.length);
  for (let i = 0, n = list.length; i < n; i++) {
    const e = list[i]; if (e.dead) continue;
    if (!gh) {                               // 망령 블록과 이어진 무기: 부가 효과 없음
    corrode(e, p.cv, dt, st);                // 부식 겹
    if (p.slow) slowOn(e, st, SX.pool, p.slow * bcc(e), 0.25);
    if (st.freeze && rnd() < 1 - Math.pow(1 - st.freeze, dt / st.cd)) stunE(e, FRZ_T * (1 + st.frzAmp) * bcc(e) * chRes(), true, srcK(st, SX.fz));   // 냉각탄: 웅덩이는 공격 간격마다 한 번 굴린 만큼 (T39)
    if (st.ign) burnOn(e, st, SX.ig, st.dmg * st.ign, 0);   // 발화 장치: 웅덩이 위의 적
    }
    got.add(e);                            // 웅덩이가 겹쳐도 같은 무기의 지속 피해는 한 번만
    const cm = 1 + Math.max(0, Math.min(1, critP(st, e))) * (1 + st.critDmg + xpCdmg(e));   // 지속 피해에는 치명타 기댓값을 반영 (약점 노출·급소 포함)
    const dps = p.dps * g * cm * (p.gm || 1) * condMul(e, st) * (e.boss || e.type === 'heavy' ? (1 + st.bossPct) * (st.bossM || 1) : (1 + st.mobPct) * (st.mobM || 1));   // 웅덩이도 적중 보정을 받는다 (T33c2, 도박사의 주사위는 웅덩이마다 한 번 p.gm)
    dot(e, dps * dt, st);
    if (st.smag && !gh) smagHit(e, st);   // 분열 탄창: 웅덩이도 공격 한 번에 처음 맞은 적에서
    if (!e.dead && !gh && st.dsv && e.hp / e.maxHp <= st.dsv * (e.boss ? BOSS_PCT : 1)) dissolve(e, st);   // 용해
  }
}

// 위성 구체의 위치 (화면 표시와 판정이 같은 식을 쓴다). 궤도 확장: 반경 배율 st.orbRad
function orbPos(slot, st, i, t, out) {
  const a = Math.PI * (0.5 + 0.46 * Math.sin(t * 1.5 + i * 2 * Math.PI / st.orbs));
  const R = st.radius * 0.85 * (st.orbRad || 1);
  out = out || [0, 0];
  out[0] = (slot + 0.5) * LW + R * Math.cos(a); out[1] = H - R * Math.sin(a);
  return out;
}
// 점 (px,py)에서 선분 (ax,ay)-(bx,by)까지의 거리
function within(dx, dy, R) { return dx * dx + dy * dy <= R * R; }
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let u = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
  return Math.hypot(px - (ax + dx * u), py - (ay + dy * u));
}
// 보조 포탑의 자리: [x, y, 겨냥하는 레인]. k = 0 첫째(왼쪽, 왼쪽이 없으면 오른쪽), 1 둘째(반대쪽). 추적 드론이면 지금 떠 있는 자리
function turretPos(slot, k) {
  const w = S.slots[slot], d = w && w.dr && w.dr[k];
  if (d) return [d.x, d.y, slot];
  const side = (slot > 0 ? -1 : 1) * (k ? -1 : 1), j = slot + side >= 0 && slot + side < LANES ? slot + side : slot - side;
  return [(slot + 0.5) * LW + side * 30, H - 22, j];
}
// 블래스터 나무 (T33e) ---------------------------------------------------------------
// 열파: 재장전하는 동안 tk 초마다 무기 앞 부채꼴(길이 사거리 x BL.hwR, 반각 BL.hwA) 안의 적 (기지에 가까운 6명까지)에게 초당 피해 x tk
function heatWave(w, slot, st, tk) {
  const wx = (slot + 0.5) * LW, wy = H - 2, R = st.range * H * BL.hwR, list = [];
  w.hwN = (w.hwN || 0) + 1;
  const f = w.hwN % 2 ? fx({ k: 'hwave', d: 0.6, x: wx, y: wy - 12, r: R, sp: BL.hwA, c: st.color }) : null;   // 화면: 아지랑이 물결이 부채꼴로 밀려 나감 (두 틱에 하나)
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i]; if (e.dead || e.y + e.r <= 0) continue;
    const dx = e.x - wx, dy = wy - e.y;
    if (dx * dx + dy * dy <= (R + e.r) * (R + e.r) && Math.abs(Math.atan2(dx, dy)) <= BL.hwA) list.push(e);
  }
  capPick(list, 6);
  if (f) f.pt = list.map((e) => [e.x, e.y, e.r]);   // 맞은 적마다 불티 (화면)
  for (const e of list) { hit(e, st.dmg * st.hw * tk, st, true, false, true); if (!e.dead && !ghW(st)) burnOn(e, st, SX.hw, st.dmg * st.hwB, 0); }
}
// 연쇄 충돌 (T53c1b): y0 에서 위로 밀려난 적 e 가 길에서 닿은 적 (가까운 순 SG.csN 명)과 부딪혀 둘 다 피해
function clashGo(e, y0, st) {
  if (e.dead || y0 - e.y < 1) return;
  const L = [];
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const o = S.enemies[i]; if (o === e || o.dead || o.cr || o.y + o.r <= 0 || o.y >= y0) continue;
    const rr = e.r + o.r; if (Math.abs(o.x - e.x) <= rr * 0.9 && e.y - o.y <= rr) L.push(o);
  }
  L.sort(byNear); if (L.length > SG.csN) L.length = SG.csN;
  for (const o of L) {
    fx({ k: 'clsh', d: 0.36, x: (e.x * o.r + o.x * e.r) / (e.r + o.r), y: (e.y * o.r + o.y * e.r) / (e.r + o.r), a: Math.atan2(o.y - e.y, o.x - e.x), r: Math.min(e.r, o.r), c: st.color, sd: rnd() });
    hit(o, st.dmg * st.clash, st, true); if (!e.dead) hit(e, st.dmg * st.clash, st, true);
  }
}
// 점착탄: 적에 파편 n 개. PF_N 개가 되면 터진다 (파편의 주인 능력치는 마지막으로 박은 무기)
let pfDep = 0, pfDl = 0;   // pfDl: 화면의 터짐 늦춤 (파편이 날아가는 동안)
function pfAdd(e, st, n) {
  if (e.dead || e.cr) return;
  e.pf = (e.pf || 0) + n; e.pfS = st;
  if (e.pf >= PF_N) pfBoom(e, 1);
}
// 터짐: 박힌 개수 / PF_N 만큼의 피해 x m. 유폭(근처의 파편 박힌 적도 터짐) 다음에 확산(주변 적에게 하나씩)
function pfBoom(e, m) {
  const st = e.pfS, n = Math.min(e.pf, PF_N); e.pf = 0;
  if (!st || !(n > 0)) return;
  const x = e.x, y = e.y;
  fx({ k: 'pfb', d: 0.24 + pfDl + pfDep * 0.07, dl: pfDl + pfDep * 0.07, x, y, r: 18 + 4 * n, n, c: st.color, lt: 1 });   // 유폭은 차례로 조금씩 늦게 (화면)
  hit(e, st.dmg * st.pf * (n / PF_N) * m, st, true);
  if (pfDep >= 4) return;
  pfDep++;
  if (st.pfCh) {
    const list = [];
    for (let i = 0, k = S.enemies.length; i < k; i++) { const o = S.enemies[i]; if (o !== e && !o.dead && o.pf > 0 && Math.hypot(o.x - x, o.y - y) <= PF_CR + o.r * 0.5) list.push(o); }
    for (const o of list) if (o.pf > 0) pfBoom(o, st.pfCh);
  }
  if (st.pfSp) {
    const list = [];
    for (let i = 0, k = S.enemies.length; i < k; i++) { const o = S.enemies[i]; if (o !== e && !o.dead && !o.cr && Math.hypot(o.x - x, o.y - y) <= PF_SR + o.r * 0.5) list.push(o); }
    list.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    const d0 = pfDl; pfDl += 0.16;
    for (let i = 0; i < Math.min(st.pfSp, list.length); i++) { const o = list[i]; fx({ k: 'pfsp', d: 0.3, x, y, x1: o.x, y1: o.y, c: st.color }); pfAdd(o, st, 1); }   // 화면: 파편이 짧은 호를 그리며 날아가 박힘
    pfDl = d0;
  }
  pfDep--;
}
// 파편 이동: 파편이 박힌 적이 죽으면 가장 가까운 적(반경 PF_MR)으로 모두 옮겨 박힌다
function pfMove(e) {
  const st = e.pfS, n = e.pf; e.pf = 0;
  let nx = null, bd = PF_MR;
  for (let i = 0, k = S.enemies.length; i < k; i++) { const o = S.enemies[i]; if (o === e || o.dead || o.cr || o.y + o.r <= 0) continue; const d = Math.hypot(o.x - e.x, o.y - e.y) - o.r; if (d < bd) { bd = d; nx = o; } }
  if (!nx) return;
  fx({ k: 'pfmv', d: 0.42, x: e.x, y: e.y, x1: nx.x, y1: nx.y, n: Math.min(n, PF_N), c: st.color });   // 화면: 조각들이 휘어진 길로 날아가고 궤적이 잠깐 남음
  if (pfDep < 4) { const d0 = pfDl; pfDl += 0.2; pfDep++; pfAdd(nx, st, n); pfDep--; pfDl = d0; }
}
// 일제 포화: 사거리 안에서 체력이 가장 많은 적 (레인 무관)
function volTarget(st) {
  let best = null;
  for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && !e.cr && e.y + e.r > 0 && H - e.y <= st.range * H + e.r && (!best || e.hp > best.hp)) best = e; }
  return best;
}
// 추적 드론의 표적: 사거리 안에서 기지에 가까운 순서로 k 번째 (없으면 첫째)
function droneTarget(st, k) {
  let a = null, b = null;
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i]; if (e.dead || e.cr || e.y + e.r <= 0 || H - e.y > st.range * H + e.r) continue;
    if (!a || e.y > a.y) { b = a; a = e; } else if (!b || e.y > b.y) b = e;
  }
  return k && b ? b : a;
}
// 일제 포화 (T33e 다시, 사용자 2026-12-10): BL.volCd 초마다 표적이 있으면 지원 포탑 BL.volN 대가 내려오고(volIn) 힘을 모은 뒤(volCh)
// 본체·포탑·지원 포탑이 체력이 가장 많은 적에게 한 발씩 쏘고 지원 포탑은 떠난다(volOut). 상태 w.vs = {ph 0 내려옴 1 모음 2 떠남, t 그 단계 시간}
function volStep(w, i, st, n, dt) {
  const v = w.vs;
  if (!v) {
    w.vt = (w.vt == null ? BL.volCd : w.vt) - dt;
    if (w.vt <= 0) { if (volTarget(st)) { hide(w, 'vs', { ph: 0, t: 0 }); w.vt = BL.volCd; } else w.vt = 0; }
    return;
  }
  v.t += dt;
  if (v.ph === 0 && v.t >= BL.volIn) { v.ph = 1; v.t = 0; }
  else if (v.ph === 1 && v.t >= BL.volCh) {
    const cand = [];
    for (let j = 0, m = S.enemies.length; j < m; j++) { const e = S.enemies[j]; if (!e.dead && !e.cr && e.y + e.r > 0 && H - e.y <= st.range * H + e.r) cand.push(e); }
    if (cand.length) {
      const src = [[(i + 0.5) * LW, H - 2]], al = new Map(), dm = st.dmg * st.vol;
      for (let k = 0; k < n; k++) { const tp = turretPos(i, k); src.push([tp[0], tp[1]]); }
      for (const p of volPos(w, i)) src.push([p[0], p[1]]);
      for (const [x, y] of src) {   // 한 발씩: 남은 체력(이미 겨눈 피해를 뺀)이 가장 많은 적에게. 보스가 있으면 대부분 보스에게, 없으면 큰 적부터 나눠 쏜다
        let t = cand[0], bv = -Infinity;
        for (const e of cand) { const v = e.hp - (al.get(e) || 0); if (v > bv) { bv = v; t = e; } }
        al.set(t, (al.get(t) || 0) + dm);
        const ang = Math.atan2(t.x - x, y - t.y);
        bullet(x, y, ang, dm, st, H + 120, { pierce: 0, rico: 0, split: 0, r: 9, vl: 1, smT: t, sp: 820 });
        fx({ k: 'muz', d: 0.14, x, y: y - 6, a: ang, c: st.color, sp: 0, g: 0, vl: 1 });   // 쏘는 순간 (총구 섬광을 크게)
      }
    }
    v.ph = 2; v.t = 0;
  } else if (v.ph === 2 && v.t >= BL.volOut) hide(w, 'vs', null);
}
// 지원 포탑의 자리: [x, y, 보이는 정도 0~1]. 무기 둘레 위쪽에 부채꼴로 늘어서고, 위에서 내려왔다가 위로 떠난다 (화면과 탄의 출발점이 같이 씀)
function volPos(w, slot) {
  const v = w && w.vs; if (!v) return [];
  const out = [], m = BL.volN, cl = (a) => a < 0 ? 0 : a > 1 ? 1 : a;
  for (let j = 0; j < m; j++) {   // 넷이 조금씩 어긋나게 (늦춤 VOL_DL), 바깥쪽에서 비스듬히 내려와 모이고 떠날 때도 바깥쪽으로. 모음(ph 1)에서는 모두 제자리
    const dl = VOL_DL[j % VOL_DL.length], u = v.ph === 0 ? cl((v.t / BL.volIn - dl) / 0.8) : v.ph === 1 ? 1 : 1 - cl((v.t / BL.volOut - dl * 0.5) / 0.9), e = 1 - Math.pow(1 - u, 3);
    const s = (j + 0.5) / m * 2 - 1, x = Math.max(14, Math.min(W - 14, (slot + 0.5) * LW + s * (72 + (1 - e) * 34))), y = H - 54 - (1 - Math.abs(s)) * 22;
    out.push([x, y - (1 - e) * (120 + dl * 90), e]);
  }
  return out;
}
const VOL_DL = [0.1, 0, 0.16, 0.05];
// 난사: 재장전 진행(0~1, 재장전 중이 아니면 -1), 남은 탄띠(0~1), 재장전이 끝난 뒤 지난 시간. 화면 표시용
function sprayState(w) { return { rl: w && w.rl ? Math.max(0, Math.min(1, 1 - w.cd / (SPRAY_RL * (stats(w).rlM || 1)))) : -1, b: w && w.bl != null ? Math.max(0, w.bl / beltOf(stats(w))) : 1, end: w && w.rlE != null ? S.t - w.rlE : 9 }; }
// 예열: 지금 단계(0~1). 화면 표시용
function heatLevel(w) { const st = w && stats(w); return st && st.hw ? heatOf(w, st) / HEAT_MAX : 0; }
// 집광: 같은 적이 이 무기의 빔에 맞은 횟수 (최대 LS.lensN). owner = 무기
function focusN(e, owner) {
  if (e.fcB !== owner || !(S.t - e.fcT <= LS.lensW)) { e.fcB = owner; e.fcN = 0; }
  e.fcT = S.t; const n = e.fcN; if (n < LS.lensN) e.fcN = n + 1; return n;
}
const ORBP = [[0, 0], [0, 0], [0, 0], [0, 0]];
// 공습 간격, 예고선이 보이는 시간, 폭탄 간격 (폭격기가 레인 하나를 지나는 시간), 떨어지는 시간 (폭격기 높이만큼 떨어질 때), 폭격기 높이 (화면에서 위로),
// 폭발 범위 배수 (T10a), 폭격기 길의 기울기 한도 (곧은 길, 2026-12-10)
const AIR_CD = 15, AIR_WARN = 0.8, AIR_GAP = 0.12, AIR_DROP = 0.3, AIR_ALT = 120, AIR_R = 1.3, AIR_SLOPE = 0.22;
// 공습 폭격기가 지나는 길 (땅 위 자리, 화면용과 같이 쓴다): 매듭 [x, y] 사이를 부드럽게 잇는다 (매듭에서 기울기 0). 매듭 밖은 끝 매듭 높이. 매듭이 둘이면 곧은 길
function airTrack(g, x) {
  if (g.length === 2) return g[0][1] + (g[1][1] - g[0][1]) * (x - g[0][0]) / (g[1][0] - g[0][0]);
  if (x <= g[0][0]) return g[0][1];
  for (let i = 1; i < g.length; i++) {
    if (x > g[i][0]) continue;
    const a = g[i - 1], b = g[i], u = (x - a[0]) / Math.max(1e-6, b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * u * u * (3 - 2 * u);
  }
  return g[g.length - 1][1];
}
// 공습 (T10a): 레인마다 그 레인에서 기지에 가장 가까운 적. 빈 레인 몫은 이미 고른 표적의 폭발 범위 밖에서 기지에 가장 가까운 적 (적 하나에 한 발, 모자라면 덜 떨어뜨린다).
// 폭격기는 표적들 위를 왼쪽에서 오른쪽으로 부드럽게 휘어 지나가며, 표적 위를 지날 때 떨어뜨린다 (폭탄은 폭격기 아래에서 표적까지 떨어진다)
function airStrike(st) {
  const live = [], near = [], pick = [], R = st.blast * AIR_R;
  for (const e of S.enemies) if (!e.dead && e.y + e.r > 0) live.push(e);
  if (!live.length) return false;
  for (const e of live) { const l = Math.max(0, Math.min(LANES - 1, Math.floor(e.x / LW))); if (!near[l] || e.y > near[l].y) near[l] = e; }
  for (let l = 0; l < LANES; l++) if (near[l]) pick.push(near[l]);
  if (pick.length < LANES) {
    live.sort(byNear);
    for (const e of live) {
      if (pick.length >= LANES) break;
      if (pick.indexOf(e) < 0 && pick.every((p) => Math.hypot(e.x - p.x, e.y - p.y) > R)) pick.push(e);
    }
  }
  const tg = pick.map((e) => {                  // 떨어질 때의 자리를 앞질러 본다. 자리를 조금씩 흐트러뜨린다 (기계적으로 맞춰 터지지 않게)
    const x = Math.max(8, Math.min(W - 8, e.x + (rnd() - 0.5) * 10)), tt = AIR_WARN + AIR_GAP * (x / LW - 0.5) + AIR_DROP;
    return { x, y: Math.max(20, Math.min(H - 6, e.y + e.speed * H * tt + (rnd() - 0.5) * 10)) };
  }).sort((a, b) => a.x - b.x);
  // 폭격기 길 (사용자 2026-12-10 고침: 표적마다 크게 휘어 요란하던 것을 곧은 길로): 표적들에 맞춘 기울기 낮은 직선 (AIR_SLOPE 까지).
  // 가장 위 표적보다 40 이상 위에서 떨어지게 길을 올린다. 폭탄은 폭격기 아래에서 표적까지 떨어진다 (표적마다 떨어지는 길이가 다르다)
  const nt = tg.length, mx = tg.reduce((a, t) => a + t.x, 0) / nt, my = tg.reduce((a, t) => a + t.y, 0) / nt;
  let sxx = 0, sxy = 0; for (const t of tg) { sxx += (t.x - mx) ** 2; sxy += (t.x - mx) * (t.y - my); }
  const sl = Math.max(-AIR_SLOPE, Math.min(AIR_SLOPE, sxx > 1 ? sxy / sxx : 0));
  let c0 = my; for (const t of tg) c0 = Math.min(c0, t.y + AIR_ALT - 40 - sl * (t.x - mx));
  const knots = [[-80, c0 + sl * (-80 - mx)], [W + 80, c0 + sl * (W + 80 - mx)]], pts = [];
  let end = 0;
  for (const t of tg) {
    const gy = airTrack(knots, t.x), fall = t.y - gy + AIR_ALT, dur = AIR_DROP * Math.sqrt(Math.max(40, fall) / AIR_ALT);
    const wt = AIR_WARN + AIR_GAP * (t.x / LW - 0.5) + rnd() * 0.02;
    S.shells.push({ drop: 1, air: 1, x0: t.x, y0: gy - AIR_ALT, tx: t.x, ty: t.y, p: 0, dur, wt, st, dmg: st.dmg * st.air, R });
    pts.push([t.x, t.y, wt + dur]); end = Math.max(end, wt + dur);
  }
  fx({ k: 'airwarn', d: Math.max(AIR_WARN + 0.9, end + 0.15), g: knots, pt: pts, w: AIR_WARN, c: st.color });   // 예고 (폭격기가 지날 길과 표적 표시)와 폭격기
  snd('air');
  return true;
}
// 스킬이 있는 진화 무기가 매 스텝 하는 일
function skillStep(w, i, st, dt) {
  const wx = (i + 0.5) * LW;
  switch (w.type) {
    case 'rail': {                           // 표지기 (T33k): RL.bcCd 초마다 저격 표적(체력이 가장 많은 적)의 조금 앞에. 처음은 1초 뒤
      if (!st.bcC) break;
      w.bcW = (w.bcW == null ? 1 : w.bcW) - dt;
      if (w.bcW > 0) break;
      let t = null; for (const e of S.enemies) if (inReach(e, wx, st) && (!t || e.hp > t.hp)) t = e;   // 사거리 안 (T42)
      if (!t) { w.bcW = 0.2; break; }
      w.bcW = RL.bcCd; beaconGo(w, i, st, t);
      break;
    }
    case 'blaster': {                        // 보조 포탑: 자기 간격으로 옆 레인을 쏜다. 추적 드론은 떠다니며 기지에 가장 가까운 적을, 일제 포화는 함께 큰 한 방 (T33e)
      if (!st.tur) break;
      const n = st.turTwin ? 2 : 1, one = oneLane(st);
      if (st.drone) {                        // 드론: 표적 아래쪽(사거리 안)으로 날아간다. 표적이 없으면 제자리로. 가속·감속이 있고 둘의 빠르기가 다르다 (BL.dr)
        if (!w.dr) hide(w, 'dr', []);
        for (let k = 0; k < n; k++) {
          const home = turretPos(i, k), d = w.dr[k] || (w.dr[k] = { x: home[0], y: home[1], vx: 0, vy: 0 }), P = BL.dr[k];
          const t = droneTarget(st, k), gx = t ? Math.max(14, Math.min(W - 14, t.x + (k ? 18 : -18))) : (i + 0.5) * LW + (k ? 30 : -30), gy = t ? Math.max(H - st.range * H * 0.55, Math.min(H - 40, t.y + 150)) : H - 22;
          const dx = gx - d.x, dy = gy - d.y, l = Math.hypot(dx, dy) || 1, want = Math.min(P.v, l * 3);   // 다가갈수록 느려짐
          let ax = dx / l * want - d.vx, ay = dy / l * want - d.vy; const al = Math.hypot(ax, ay), am = P.a * dt;
          if (al > am) { ax *= am / al; ay *= am / al; }
          d.vx += ax; d.vy += ay; d.x += d.vx * dt; d.y += d.vy * dt;
        }
      } else if (w.dr) hide(w, 'dr', null);
      if (st.vol) volStep(w, i, st, n, dt);   // 일제 포화
      else if (w.vs) hide(w, 'vs', null);
      for (let k = 0; k < n; k++) {
        const key = k ? 't2' : 't1', P = st.drone ? BL.dr[k] : null;
        w[key] = (w[key] == null ? 0.2 : w[key]) - dt;
        if (w[key] > 0) continue;
        const tp = turretPos(i, k), t = st.drone ? droneTarget(st, k) : nearest((tp[2] + 0.5) * LW, one);
        if (!t) { w[key] = 0.05; continue; }
        w[key] = P ? st.cd / P.r : st.cd;
        const ang = Math.atan2(t.x - tp[0], tp[1] - t.y);
        w[k ? 'g2' : 'g1'] = ang; w[k ? 'f2' : 'f1'] = S.t;
        bullet(tp[0], tp[1], ang, st.dmg * st.turD * (P ? P.d : 1), st, st.range * H + 50, { pierce: 0, rico: 0, split: 0, r: P && k ? 5 : 4, sm: 1, sp: 1000 });
      }
      break;
    }
    case 'shotgun': {                        // 지뢰 설치
      if (!st.mine) break;
      if (S.prep && (S.prep.phase !== 'wave' || S.prep.rdy > 0)) break;   // 정비·준비 시간에는 깔지 않는다 (다음 웨이브에 남지 않게)
      w.mt = (w.mt == null ? 1 : w.mt) - dt;
      if (w.mt > 0) break;
      let cnt = 0; for (const m of S.mines) if (m.wk === w && !m.mini) cnt++;
      if (cnt >= st.mineMax) { w.mt = 0.25; break; }
      w.mt = Math.max(0.5, st.mineCd);
      const j = Math.max(0, Math.min(LANES - 1, i - st.lanes + Math.floor(rnd() * (2 * st.lanes + 1))));
      const x = (j + 0.5) * LW + (rnd() - 0.5) * 50, y = H - st.range * H * (0.3 + 0.6 * rnd());
      S.mines.push({ x, y, t: 12, tr: 16, R: 60 * (1 + st.areaPct), dmg: st.dmg * st.mine, st, wk: w, mini: 0, ph: rnd() * 6, cl: st.clay ? 1 : 0 });   // cl: 크레모아 (T33f)
      fx({ k: 'boom', d: 0.15, x, y, r: 16, c: st.color, mset: 1 });   // mset: 설치 순간 (화면은 지뢰가 날아와 내려앉는 모습으로 그린다)
      break;
    }
    case 'laser': {                          // 상시 빔: 0.1초마다 피해, 5번에 한 번만 적중 효과. 과부하: LS.odCd 초마다 LS.odT 초 동안 굵고 강하게 (T33g)
      if (!st.always) break;
      if (st.od) { const o0 = w.oc || 0; w.oc = o0 + dt; if (o0 < LS.odCd - LS.odT && w.oc >= LS.odCd - LS.odT) { fx({ k: 'odup', d: 0.5, x: wx, c: st.color, y0: H - st.range * H }); snd('laser'); } if (w.oc >= LS.odCd) w.oc -= LS.odCd; }   // 켜지는 순간 연출
      w.bt = (w.bt == null ? 0.1 : w.bt) - dt;
      if (w.bt > 1e-9) break;
      w.bt += 0.1; w.bk = (w.bk || 0) + 1;
      const on = odOn(w, st), full = w.bk % 5 === 0, mul = st.dmg * st.alwaysM * 0.1 / st.cd * (on ? st.od : 1), list = [];
      w.lj = laserLane(i, st); const lx = (w.lj + 0.5) * LW, rc = oneLane(st);   // 측면 포신: 노린 레인 하나만 (화면도 w.lj)
      for (let j = 0, n = S.enemies.length; j < n; j++) { const e = S.enemies[j]; if (inReach(e, lx, rc)) list.push(e); }
      capPick(list, on ? st.capBig : st.cap); const g = grpM(st, list.length);
      if (st.thk) thickY(list);
      list.forEach((e, q) => { hit(e, mul * g * lensM(e, st) * (1 + st.thk * q), st, !full, false, !full); if (full) beamOn(e, st); });
      if (full) frostSpread(list, st);
      break;
    }
    case 'acid': {                           // 왕수 쿨타임 (도구의 예전 방식은 차면 바로 씀). 산성비: RAIN_CD 초마다 적이 가장 많은 레인 (폭우: 둘)
      if (st.ws) { if (w.wsT > 0 && !(S.prep && (S.prep.phase !== 'wave' || S.prep.rdy > 0))) w.wsT = Math.max(0, w.wsT - dt * twM(w)); if (!S.pipe && !(w.wsT > 0)) { if (!wsCast(w, i, st)) w.wsT = 0.25; } }
      if (!st.rain) break;
      w.rn = (w.rn == null ? 2 : w.rn) - dt;
      if (w.rn > 0) break;
      const cnt = [0, 0, 0, 0, 0]; let any = 0;
      for (const e of S.enemies) if (!e.dead && e.y + e.r > 0) { cnt[Math.max(0, Math.min(LANES - 1, Math.floor(e.x / LW)))]++; any = 1; }
      if (!any) { w.rn = 0.5; break; }
      w.rn = RAIN_CD;
      const order = [0, 1, 2, 3, 4].sort((a, b) => cnt[b] - cnt[a] || a - b);
      for (let k = 0; k < (st.rain2 ? 2 : 1); k++) {
        S.pools.push({ kind: 'rain', wk: w, lane: order[k], x: (order[k] + 0.5) * LW, t: st.rainT, d: st.rainT, dps: st.dmg * st.rain, st, c: st.color, cv: CORR_K + st.aVuln, sd: rnd() });
        if (st.rain2) puddles(order[k], st);   // 폭우: 비가 오는 동안 고이는 웅덩이
      }
      snd('rain');
      break;
    }
    case 'tesla': {                          // 먹구름: 1초마다 무작위 적 1마리에게 낙뢰
      if (!st.cloud) break;
      w.cl = (w.cl == null ? 1 : w.cl) - dt;
      if (w.cl > 0) break;
      const pool = S.enemies.filter(e => !e.dead && e.y + e.r > 0);
      if (!pool.length) { w.cl = 0.25; break; }
      w.cl = 1;
      strike(w, pool[Math.floor(rnd() * pool.length)], st.dmg * st.cloud, st, cloudPos(i, S.t));
      break;
    }
    case 'mortar': {                         // 공습: AIR_CD 초마다 레인마다 기지에 가장 가까운 적에게 (빈 레인 몫은 다른 적에게). 대지진: MT.eqCd 초마다 (T33i)
      if (st.nkCd) { if (w.nkT > 0 && !(S.prep && (S.prep.phase !== 'wave' || S.prep.rdy > 0))) w.nkT = Math.max(0, w.nkT - dt * twM(w)); if (!S.pipe && !(w.nkT > 0)) { if (!nukeCast(w, i, st)) w.nkT = 0.25; } }   // 핵탄두 쿨타임 (도구는 차면 바로 씀)
      if (st.eq) { w.eqt = (w.eqt == null ? 2 : w.eqt) - dt; if (w.eqt <= 0) w.eqt = bigQuake(st) ? MT.eqCd : 0.25; }
      if (!st.air) break;
      w.at = (w.at == null ? 3 : w.at) - dt;
      if (w.at > 0) break;
      w.at = airStrike(st) ? AIR_CD : 0.25;
      break;
    }
    case 'pulse': {
      if (w.nv > 0) { w.nv -= dt; if (w.nv <= 0) { w.nv = 0; novaBlast(i, st, st.twinStar, false); } }   // 쌍성: 곧바로 한 번 더
      if (w.ct > 0) w.ct -= dt;              // 역장이 잠깐 밝아지는 시간 (붕괴·반중력, 화면용)
      if (st.agCd) agTick(w, i, st, dt);     // 반중력 (액티브)
      if (st.bf) bulwarkTick(w, i, st, dt, wx);   // 완충막·방호막 (보루)
      if (w.tw) twTick(w, st);               // 시간 왜곡 물결
      if (st.fld) {                          // 역장: 항상 켜져 있다. 안의 적을 옆으로 끌어 무기 앞(가운데)에 모으고 (아래로는 끌지 않는다) 압착 피해를 준다
        const R = st.radius * FLD_R, pull = st.fld * dt, list = FLD; list.length = 0;
        for (let j = 0, n = S.enemies.length; j < n; j++) {
          const e = S.enemies[j];
          if (e.dead || e.y + e.r <= 0 || !within(e.x - wx, e.y - H, R + e.r * 0.5)) continue;
          const dx = wx - e.x, mv = e.cr || ghW(st) ? 0 : Math.min(Math.abs(dx), pull * bcc(e));   // 보급 상자는 끌려가지 않는다 (망령 블록과 이어진 무기는 끌지 않는다)
          if (mv > 0) { e.x += dx > 0 ? mv : -mv; e.pullT = S.t; e.pullD = dx > 0 ? 1 : -1; }   // pullT, pullD: 화면용 (끌려가는 방향)
          list.push(e);
        }
        if (st.fldDps && list.length) {      // 압착: 최대 타격 수까지 (기지에 가까운 적부터)
          capWell(list, st, wx);
          const a = st.dmg * st.fldDps * dt;
          for (const e of list) { dot(e, st.wlV && Math.abs(e.x - wx) < PL.wlX ? a * (1 + st.wlV) : a, st); e.crT = S.t; }   // crT: 화면용 (짓눌리는 빛)
        }
        list.length = 0;
        if (st.cl) collapseTick(w, i, st, dt, wx, R);
      }
      if (st.orbs) {                         // 위성 구체
        const cr = 18 * st.orbSize, dps = st.dmg * st.orbDps, fly = st.mt && w.mt ? w.mt.k : -1;   // 유성으로 날아간 구체는 궤도에서 빠진다
        let top = 1e9;
        for (let k = 0; k < st.orbs; k++) { orbPos(i, st, k, S.t, ORBP[k]); if (k !== fly && ORBP[k][1] < top) top = ORBP[k][1]; }
        top -= cr + 8;                       // 이보다 위에 있는 적은 구체에 닿을 수 없다
        for (let j = 0, n = S.enemies.length; j < n; j++) {
          const e = S.enemies[j];
          if (e.dead || e.y + e.r * 0.6 < top) continue;
          for (let k = 0; k < st.orbs; k++) { if (k === fly) continue; const p = ORBP[k]; if (within(e.x - p[0], e.y - p[1], cr + e.r * 0.6)) dot(e, dps * dt, st); }
        }
        if (st.mt) {                         // 유성 (T33h)
          meteorTick(w, i, st);
          if (!w.mt) { w.mtc = (w.mtc == null ? PL.mtCd : w.mtc) - dt; if (w.mtc <= 0) w.mtc = meteorGo(w, i, st) ? PL.mtCd : 0.25; }
        }
      }
      break;
    }
  }
}
// 붕괴 (T33h): PL.clCd 초마다. 마지막 PL.clG 초 동안 역장 안의 적을 한 점 (무기 앞, 적들의 가운데 높이)으로 모으고 끝에 터뜨린다. w.clc = 남은 초, w.cly = 모이는 높이 (화면용)
function collapseTick(w, slot, st, dt, wx, R) {
  w.clc = (w.clc == null ? PL.clCd : w.clc) - dt;
  if (w.clc > PL.clG) return;
  const list = FLD; list.length = 0;
  let sy = 0;
  for (let j = 0, n = S.enemies.length; j < n; j++) { const e = S.enemies[j]; if (!e.dead && e.y + e.r > 0 && within(e.x - wx, e.y - H, R + e.r * 0.5)) { list.push(e); sy += e.y; } }
  if (w.cly == null) w.cly = list.length ? sy / list.length : H - R * 0.5;   // 모으기 시작할 때 높이를 정한다
  const py = w.cly;
  if (!ghW(st)) for (const e of list) {   // 모으기: 남은 거리의 일정 비율씩 (보스는 BOSS_CC 배 빠르기, 보급 상자는 그대로)
    if (e.cr) continue;
    const f = Math.min(1, dt * 4 * bcc(e)), dy = (py - e.y) * f;
    e.x += (wx - e.x) * f; e.pullT = S.t; e.pullD = wx > e.x ? 1 : -1;
    if (dy < 0) knockE(e, -dy * chRes()); else e.y += dy;   // 위로 끄는 몫은 밀치기처럼 누적 제어 내성을 받는다
  }
  if (w.clc > 0) { list.length = 0; return; }
  const cR = PL.clR * (1 + st.areaPct), hitL = [];
  for (let j = 0, n = S.enemies.length; j < n; j++) { const e = S.enemies[j]; if (!e.dead && e.y + e.r > 0 && within(e.x - wx, e.y - py, cR + e.r * 0.5)) hitL.push(e); }
  capPick(hitL, st.capBig);
  bigFrom(wx, py, 'nova');
  const g = grpM(st, hitL.length);
  for (const e of hitL) hit(e, st.dmg * st.cl * g, st, true);
  bigFrom(null);
  fx({ k: 'ring', d: 0.9, x: wx, y: py, r: cR, c: st.color, fat: 1, full: 1, cl: 1 });   // cl: 붕괴 (화면용)
  if (hitL.length) fx({ k: 'quake', d: 0.35, a: 0.8 });
  w.ct = 0.5;
  if (hitL.length) snd('boom');
  w.clc = PL.clCd; w.cly = null; list.length = 0;
}
// 중력 우물 (사용자 2026-12-11): 최대 타격 수까지 고른 뒤, 남은 적 중 역장 가운데에 모인 적 (무기와 가로 거리 PL.wlX 안)을 st.wlN 명까지 더 (기지에 가까운 적부터)
function capWell(list, st, wx) {
  if (!(list.length > st.cap)) return;
  list.sort(byNear);
  if (st.wlN && !ghW(st)) { let n = 0, k = st.cap; for (let j = st.cap; j < list.length && n < st.wlN; j++) if (Math.abs(list[j].x - wx) < PL.wlX) { list[k++] = list[j]; n++; } list.length = k; }
  else list.length = st.cap;
}
// 반중력 (사용자 2026-12-12, 액티브): 무기 칸을 두 번 누르면 펄스 범위 (눈에 보이는 역장 반원, st.radius x FLD_R) 가 수구처럼 '탁' 튀어 나간다.
//   범위 안의 적은 피해를 받고 무기에서 멀어지는 쪽으로 날아간다 (가운데에 가까울수록 세게). 그 뒤는 당구: 속도가 마찰로 서서히 줄고,
//   부딪히면 무게 (반지름², 보스는 BOSS_CC 로 나눔, 보급 상자는 움직이지 않음) 대로 힘을 나눠 갖는 탄성 충돌 (정면이면 친 적이 서고 맞은 적이 날아감),
//   전장 양옆·위·바닥 (기지 앞 PL.agBot) 은 쿠션처럼 튕긴다. 부딪힐 때마다 둘 다 부딪힌 세기에 비례한 피해. 한 번에 움직이는 적은 최대 capBig 명.
//   위로 가는 몫은 밀치기처럼 누적 제어 내성을 받는다. S.agM: 움직이는 적 [{e, vx, vy, w}], 적의 agW·agN: 움직이게 한 무기와 그 번호
function agIn(i, st) {
  const wx = (i + 0.5) * LW, R = st.radius * FLD_R, list = [];   // 눈에 보이는 역장 반원 (반중력은 역장 뒤 노드)
  for (let j = 0, n = S.enemies.length; j < n; j++) { const e = S.enemies[j]; if (!e.dead && !e.cr && e.y + e.r > 0 && within(e.x - wx, e.y - H, R + e.r * 0.5)) list.push(e); }
  return list;
}
function agCast(w, i, st) {
  const list = agIn(i, st); if (!list.length) return false;
  const wx = (i + 0.5) * LW, R = st.radius * FLD_R;
  w.gvT = st.agCd;
  hide(w, 'agN', (w.agN || 0) + 1); hide(w, 'agK', 0); hide(w, 'agH', 0);   // 이번 번호, 움직이게 한 수, 부딪혀 준 피해 수
  capPick(list, st.capBig); const agG = grpM(st, list.length);
  bigFrom(wx, H, 'nova');
  for (const e of list) {
    hit(e, st.dmg * PL.ag * agG, st, true);
    if (e.dead || ghW(st)) continue;
    const dx = e.x - wx, dy = e.y - H, d = Math.hypot(dx, dy);
    let a = (d > 1 ? Math.atan2(dy, dx) : -Math.PI / 2) + (rnd() - 0.5) * PL.agJit;
    if (Math.sin(a) > -0.15) a = Math.cos(a) >= 0 ? -0.15 : Math.PI + 0.15;   // 아래로는 처음부터 보내지 않는다
    const v = PL.agV * (1 - PL.agFall * Math.min(1, d / R)) * (0.75 + 0.5 * rnd());
    agJoin(w, e, Math.cos(a) * v, Math.sin(a) * v, true);
  }
  bigFrom(null);
  fx({ k: 'agbrk', d: 0.6, x: wx, y: H, r: R, c: st.color, sd: rnd() });   // 범위가 튀어 나가는 자리 (화면용)
  w.ct = 0.5;
  snd('boom');
  return true;
}
function agReady(k) { const w = S && S.slots[k], P = S && S.prep; if (!w || w.off || !P || P.phase !== 'wave' || P.rdy > 0 || S.over || w.gvT > 0) return false; const st = stats(w); return !!st.agCd && agIn(k, st).length > 0; }
function agTick(w, slot, st, dt) {
  if (w.gvT > 0 && !(S.prep && (S.prep.phase !== 'wave' || S.prep.rdy > 0))) w.gvT = Math.max(0, w.gvT - dt * twM(w));
  if (!S.pipe && !(w.gvT > 0)) { if (!agCast(w, slot, st)) w.gvT = 0.25; }   // 도구는 쿨타임이 차면 바로 쓴다
}
const agMass = (e) => { const b = bcc(e); return b > 0 ? (e.r / 12) * (e.r / 12) / b : Infinity; };
// 적 e 에 속도 (vx, vy) 를 준다 (충격량 = 무게 x 속도 차는 부른 쪽이 셈). 새로 움직이면 위로 가는 몫에 누적 제어 내성. 이미 움직이면 속도만 바꿈
function agJoin(w, e, vx, vy, first) {
  if (!S.agM) hide(S, 'agM', []);
  const m = e.agM;
  if (m && S.agM.indexOf(m) >= 0) { m.vx = vx; m.vy = vy; return m; }
  if (!first && !(w.agK < stats(w).capBig)) return null;
  w.agK++;
  if (vy < 0) vy *= ccMul(e);
  if (first) { vx *= bcc(e); vy *= bcc(e); }
  const o = { e, vx, vy, w }; S.agM.push(o);
  hide(e, 'agM', o); hide(e, 'agW', w); hide(e, 'agN', w.agN);
  if (e.agRot == null) hide(e, 'agRot', 0);
  return o;
}
function agStep(dt) {
  const L = S.agM, yb = H - PL.agBot;
  for (let i = L.length - 1; i >= 0; i--) {
    const m = L[i], e = m.e;
    if (e.dead) { L.splice(i, 1); continue; }
    const s0 = Math.hypot(m.vx, m.vy), sp = s0 - PL.agFr * dt;   // 구름 마찰: 고르게 느려지다 선다
    if (sp < PL.agStop) { L.splice(i, 1); hide(e, 'agS', S.t); continue; }
    m.vx *= sp / s0; m.vy *= sp / s0;
    let x = e.x + m.vx * dt, y = e.y + m.vy * dt;
    if (x < e.r) { x = e.r; m.vx = Math.abs(m.vx) * PL.agWall; } else if (x > W - e.r) { x = W - e.r; m.vx = -Math.abs(m.vx) * PL.agWall; }
    if (y < e.r && m.vy < 0) { m.vy = Math.abs(m.vy) * PL.agWall; } else if (y > yb && m.vy > 0) { m.vy = -Math.abs(m.vy) * PL.agWall; }
    if (y < e.y) hide(e, 'cc', ccNow(e) + (e.y - y) / Math.max(1, (e.speed || 0) * H));   // 위로 간 몫은 밀치기처럼 내성에 쌓인다
    e.x = x; e.y = y;
    hide(e, 'agS', S.t); hide(e, 'agA', Math.atan2(m.vy, m.vx)); hide(e, 'agV', sp);
    e.agRot += (m.vx >= 0 ? 1 : -1) * sp * dt / Math.max(6, e.r);   // 구르는 각 (화면용)
  }
  // 부딪힘: 움직이는 적이 닿은 적 (움직이든 서 있든) 과 서로 다가오고 있으면
  for (let i = 0; i < L.length; i++) {
    const m = L[i], e = m.e; if (e.dead) continue;
    const st = stats(m.w), w = m.w;
    for (let j = 0, n = S.enemies.length; j < n; j++) {
      const o = S.enemies[j];
      if (o === e || o.dead || o.y + o.r <= 0) continue;
      const dx = o.x - e.x, dy = o.y - e.y, rr = (o.r + e.r) * 0.85, d2 = dx * dx + dy * dy;
      if (d2 > rr * rr) continue;
      const om = o.agM && L.indexOf(o.agM) >= 0 ? o.agM : null;
      if (om && L.indexOf(om) < i) continue;   // 둘 다 움직이면 한 번만
      const d = Math.sqrt(d2) || 1e-3, nx = dx / d, ny = dy / d;
      const ovx = om ? om.vx : 0, ovy = om ? om.vy : 0, vn = (m.vx - ovx) * nx + (m.vy - ovy) * ny;
      if (vn <= 0) continue;                    // 멀어지는 중
      if (!om && !o.cr && !(w.agK < st.capBig)) continue;   // 한 번에 움직이는 적은 최대 capBig 명 (넘으면 지나감)
      const m1 = agMass(e), m2 = agMass(o), J = (1 + PL.agE) * vn / (1 / m1 + (m2 === Infinity ? 0 : 1 / m2));
      m.vx -= J / m1 * nx; m.vy -= J / m1 * ny;
      if (m2 !== Infinity) {
        const nvx = ovx + J / m2 * nx, nvy = ovy + J / m2 * ny;
        if (om) { om.vx = nvx; om.vy = nvy; } else if (!ghW(st)) agJoin(w, o, nvx, nvy, false);
      }
      if (vn > PL.agHitV && w.agH < PL.agHN) {   // 부딪힌 세기에 비례한 피해 (둘 다)
        w.agH++;
        const k = st.dmg * PL.bk * Math.min(PL.bkMax, vn / PL.agV);
        bigFrom(e.x, e.y, 'nova', nx * vn, ny * vn);
        hit(o, k, st, true); if (!e.dead) hit(e, k, st, true);
        bigFrom(null);
        fx({ k: 'agbump', d: 0.35, x: e.x + nx * e.r, y: e.y + ny * e.r, ux: nx, uy: ny, c: st.color, p: Math.min(1, vn / PL.agV) });   // 부딪힌 자리 (화면용)
      }
      if (e.dead) break;
    }
  }
}
// 보루 (사용자 2026-12-11): 완충막 (펄스 범위의 막) · 방호막 (막는 양이 있는 막) · 시간 왜곡 (n번째 파동마다 퍼지는 시간 물결)
//   w.gdF: 방호막이 남은 비 (0~1), w.gdB: 깨져서 다시 차는 중이면 1. e.bfM: 막을 뚫고 들어온 때 (무기마다)
function bulwarkTick(w, slot, st, dt, wx) {
  const R = st.radius, idle = S.prep && (S.prep.phase !== 'wave' || S.prep.rdy > 0);
  if (st.gd && !idle) {
    if (w.gdF == null) w.gdF = 1;
    if (w.gdF < 1) { w.gdF = Math.min(1, w.gdF + dt / PL.gdT); if (w.gdF >= 1) { w.gdB = 0; fx({ k: 'gdup', d: 0.5, x: wx, y: H, r: R, c: st.color }); } }
  }
  if (!st.bfS || ghW(st)) return;
  for (let j = 0, n = S.enemies.length; j < n; j++) {
    const e = S.enemies[j];
    if (e.dead || e.cr) continue;
    const m = e.bfM, inn = e.y + e.r > 0 && within(e.x - wx, e.y - H, R + e.r * 0.5);
    if (!inn) { if (m && m.has(w)) m.delete(w); continue; }
    if (!m) hide(e, 'bfM', new Map());
    let t0 = e.bfM.get(w);
    if (t0 == null) {                        // 막을 뚫고 들어옴
      t0 = S.t; e.bfM.set(w, t0);
      const a = Math.atan2(e.y - H, e.x - wx);
      fx({ k: 'bfrip', d: 1.0, x: wx + Math.cos(a) * R, y: H + Math.sin(a) * R, a, cx: wx, r: R, c: st.color, big: e.boss ? 1 : 0 });
    }
    const u = Math.min(1, (S.t - t0) / PL.bfT), p = st.bfS + (st.bfI - st.bfS) * u;
    slowOn(e, st, SX.buf, p * bcc(e), 0.2, true);
  }
}
// 기지에 닿는 적의 피해 dmg: 그 적이 들어 있는 완충막 중 가장 큰 감소 하나 (막은 겹쳐도 하나), 그다음 방호막이 대신 받음 (앞 칸부터). 남은 피해를 돌려준다
function guardLeak(e, dmg) {
  let red = 0; const G = [];
  for (let k = 0; k < LANES; k++) {
    const w = S.slots[k]; if (!w || w.off || w.type !== 'pulse' || !w.evo) continue;
    const st = stats(w); if (!st.bf || ghW(st)) continue;
    const wx = (k + 0.5) * LW; if (!within(e.x - wx, e.y - H, st.radius + e.r * 0.5)) continue;
    if (st.bf > red) red = st.bf;
    if (st.gd) G.push(k);
  }
  dmg *= 1 - red;
  for (const k of G) {
    if (!(dmg > 0)) break;
    const w = S.slots[k], st = stats(w), wx = (k + 0.5) * LW;
    if (!w.gdB) {
      const cap = st.gd * ENEMIES.basic.leak * BAL.leakMul(tD()), f = w.gdF == null ? 1 : w.gdF, take = Math.min(dmg, f * cap);
      dmg -= take; w.gdF = f - take / cap;
      fx({ k: 'gdhit', d: 0.45, x: e.x, y: H, cx: wx, r: st.radius, c: st.color });
      if (w.gdF <= 1e-9) { w.gdF = 0; w.gdB = 1; gdBreak(w, k, st, wx); }
    }
  }
  return dmg;
}
function gdBreak(w, slot, st, wx) {
  const list = [], R = st.radius;
  for (let j = 0, n = S.enemies.length; j < n; j++) { const e = S.enemies[j]; if (!e.dead && e.y + e.r > 0 && within(e.x - wx, e.y - H, R + e.r * 0.5)) list.push(e); }
  capPick(list, st.capBig);
  bigFrom(wx, H, 'nova');
  const g = grpM(st, list.length);
  for (const e of list) hit(e, st.dmg * PL.gdD * g, st, true);
  bigFrom(null);
  fx({ k: 'gdbrk', d: 0.9, x: wx, y: H, r: R, c: st.color, sd: rnd() });
  snd('boom');
}
// 시간 왜곡: 무기 자리에서 역장 반경까지 PL.twD 초 동안 퍼지는 물결. 지나간 무기와 적에게 PL.twT 초 동안 (w.twU, e.twU)
function twGo(w, slot, st) {
  hide(w, 'tw', { t0: S.t, x: (slot + 0.5) * LW, R: st.radius * FLD_R, done: new Set() });
  fx({ k: 'twv', d: PL.twD + 0.5, x: (slot + 0.5) * LW, y: H, r: st.radius * FLD_R, c: st.color, sd: rnd() });
}
function twTick(w, st) {
  const q = w.tw; if (!q) return;
  const u = Math.min(1, (S.t - q.t0) / PL.twD), r = q.R * u, end = S.t + PL.twT;
  for (let k = 0; k < LANES; k++) { const o = S.slots[k]; if (o && !q.done.has(o) && Math.abs((k + 0.5) * LW - q.x) <= r) { q.done.add(o); hide(o, 'twU', end); hide(o, 'twS', S.t); } }   // twS: 화면용 (물결이 닿은 때)
  if (!ghW(st)) for (let j = 0, n = S.enemies.length; j < n; j++) {
    const e = S.enemies[j];
    if (e.dead || e.cr || q.done.has(e) || e.y + e.r <= 0 || !within(e.x - q.x, e.y - H, r + e.r * 0.5)) continue;
    q.done.add(e); slowOn(e, st, SX.tw, PL.twS * bcc(e), PL.twT);
    if (e.boss) hide(e, 'twU', end);
  }
  if (u >= 1) hide(w, 'tw', null);
}
// 시간 왜곡을 받은 무기의 액티브 쿨타임 빠르기
function twM(w) { return w && w.twU > S.t ? 1 + PL.twC : 1; }
// 오래 남는 효과 (불길, 용융선, 잔광)
// 한 틱에 피해를 주는 적은 그 무기의 최대 타격 수까지 (기지에 가까운 적부터). CAND: 매 스텝 쓰는 후보 목록 (새로 만들지 않는다)
const CAND = [], FLD = [];   // FLD: 역장 안의 적 (매 스텝 다시 쓴다)
function poolTick(p, dt) {
  const st = p.st, melt = p.kind === 'melt', list = CAND; list.length = 0;
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i];
    if (e.dead || e.y + e.r <= 0) continue;
    if (melt ? !(Math.abs(e.x - p.x) > 8 + e.r * 0.8 || e.y + e.r < p.y) : within(e.x - p.x, e.y - p.y, p.r + e.r * 0.5)) list.push(e);
  }
  capPick(list, p.big ? st.capBig : st.cap);   // big: 잔광 (초신성 범위, T10c)
  const g = grpM(st, list.length);
  for (let i = 0, n = list.length; i < n; i++) {
    const e = list[i]; if (e.dead) continue;
    dot(e, p.dps * dt * g, st, melt);
    if (melt && p.slow && !e.dead && !ghW(st)) slowOn(e, st, SX.melt, p.slow * bcc(e), 0.25);
    if (melt && st.emb && !e.dead && !ghW(st)) burnOn(e, st, SX.emb, st.dmg * st.emb, 0);   // 잔열 (T33g): 선 위를 지난 적에게 3초 화상
  }
}
// 미끼 (T53c1b): SG.bt 초 동안 둘레의 적을 지뢰로 (크레모아는 부채꼴 가운데로) 끌고 터진다. 남은 거리의 st.bait 만큼이 시간에 고르게. 위로 끄는 몫은 밀치기와 같은 내성
function baitTick(m, dt) {
  const st = m.st, u = Math.min(dt, m.bt), x = m.x, y = m.cl ? m.y - 60 : m.y, f = 1 - Math.pow(1 - Math.min(0.95, st.bait), u / SG.bt);
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i]; if (e.dead || e.cr || e.y + e.r <= 0 || !within(e.x - x, e.y - y, SG.btR * (1 + st.areaPct) + e.r * 0.5)) continue;
    const q = f * bcc(e) * chRes(), dy = (y - e.y) * q;
    e.x += (x - e.x) * q; e.pullT = S.t; e.pullD = x > e.x ? 1 : -1;
    if (dy < 0) knockE(e, -dy); else e.y += dy;
  }
  m.bt -= dt; if (m.bt <= 1e-9) { m.bt = 0; mineBlast(m); }
}
// 크레모아 (T33f): 위쪽(적이 오는 쪽) 부채꼴. 쇠구슬이 닿는 범위 (길이 SG.clR, 반각 SG.clA). 알아채는 범위는 길이 SG.clT
function clayIn(m, e, L) {
  const dx = e.x - m.x, dy = m.y - e.y, d = Math.hypot(dx, dy);
  return d <= L + e.r * 0.5 && (d < e.r + 8 || (dy > 0 && Math.abs(Math.atan2(dx, dy)) <= SG.clA + Math.atan2(e.r * 0.5, Math.max(1, d))));
}
// 연쇄 지뢰: 밀어내고 작은 지뢰가 흩어진다
function mineBlast(m) {
  m.dead = true;
  const st = m.st;
  const n0 = S.fx.length;
  let inR;
  if (m.cl) {                                // 크레모아: 위쪽 부채꼴 안의 적에게 쇠구슬 (기지에 가까운 적부터 최대 타격 수 x BIG_CAP)
    snd('boom');
    fx({ k: 'clay', d: 0.7, x: m.x, y: m.y, L: SG.clR, a: SG.clA, c: st.color, sd: m.ph });
    const list = [];
    for (let i = 0, n = S.enemies.length; i < n; i++) { const o = S.enemies[i]; if (!o.dead && o.y + o.r > 0 && clayIn(m, o, SG.clR)) list.push(o); }
    capPick(list, st.capBig); const g = grpM(st, list.length);
    for (const o of list) hit(o, m.dmg * st.clay * g, st, true);
    inR = (o) => clayIn(m, o, SG.clR);
  } else {
    explode(m.x, m.y, m.R, m.dmg, st);
    if (S.fx[n0] && S.fx[n0].k === 'boom') S.fx[n0].mine = m.mini ? 2 : 1;   // 화면용 표시: 지뢰 폭발
    inR = (o) => within(o.x - m.x, o.y - m.y, m.R + o.r * 0.5);
  }
  if (!st.mineChain) return;
  if (!ghW(st)) for (let i = 0, n = S.enemies.length; i < n; i++) { const o = S.enemies[i]; if (!o.dead && inR(o)) knockE(o, 20 * bcc(o) * chRes()); }
  if (m.mini || S.mines.length >= 60) return;
  for (let k = 0; k < 2; k++) {
    const a = (k + rnd() * 0.8) * Math.PI, d = 40 + rnd() * 30;
    S.mines.push({ x: Math.max(12, Math.min(W - 12, m.x + Math.cos(a) * d)), y: Math.max(20, Math.min(H - 12, m.y + Math.sin(a) * d)), t: 12, tr: 12, R: 40, dmg: m.dmg * st.mineChain, st, wk: m.wk, mini: 1, ph: rnd() * 6, ox: m.x, oy: m.y });
  }
}

/* ---------- 보스 능력 ---------- */
function note(text) { if (S.notes.length < 6) S.notes.push(text); }
function boardOn() { return S.m3 && S.prep && S.prep.phase === 'wave' ? S.m3 : null; }   // 웨이브 중인 연결 판 (판에 거는 보스 능력용)
// 방패체 (연결 모드): 방패가 막는 무기의 공격은 아무 효과가 없다 (shH: 막은 때, 화면용)
function shBlock(e, st) { if (!e.sh || !e.sh.up || !st || !st.w || st.w !== e.shW) return false; e.shH = S.t; return true; }
function shTop(e) { let b = null, m = 0; if (e.shD) for (const [w, v] of e.shD) if (v > m && S.slots.indexOf(w) >= 0) { m = v; b = w; } return b; }   // 무방비 동안 가장 많이 피해를 준 무기
function shStep(e, dt) {
  const q = e.sh || (e.sh = { t: SHLD.open, up: 0 });
  if ((q.t -= dt) > 0) return;
  if (q.up) { q.up = 0; q.t = SHLD.open; hide(e, 'shW', null); hide(e, 'shD', null); S.slotDirty = true; return; }
  const w = shTop(e); if (!w) { q.t = 0.2; return; }   // 아직 아무도 맞히지 않았다
  q.up = 1; q.t = SHLD.up; hide(e, 'shW', w); S.slotDirty = true; snd('hitlock');
}
// 돌격체 (연결 모드): 지금 옮겨 갈 레인. 가장 적게 때린 무기의 칸이고, 그런 무기가 여럿이면(아무도 안 때렸을 때 포함) 지금 레인은 빼고 가까운 칸, 지금까지 피해가 적은 무기 순 (사용자 2026-12-19. 화면의 예고도 이것을 쓴다. 난수를 쓰지 않는다)
function chaseTo(e) {
  const hit = (w) => e.shD ? e.shD.get(w) || 0 : 0;
  let lo = Infinity, n = 0;
  for (let k = 0; k < LANES; k++) { const w = S.slots[k]; if (!w) continue; const h = hit(w); if (h < lo) { lo = h; n = 1; } else if (h === lo) n++; }
  let b = -1, bv = null;
  for (let k = 0; k < LANES; k++) {
    const w = S.slots[k]; if (!w || n > 1 && k === e.lane && hit(w) === lo) continue;
    const v = [hit(w), Math.abs(k - e.lane), w.dealt || 0];
    if (!bv || (v[0] - bv[0] || v[1] - bv[1] || v[2] - bv[2]) < 0) { b = k; bv = v; }
  }
  return b < 0 ? e.lane : b;
}
function chaseStep(e, dt) {
  const c = e.ch && e.ch.pw ? e.ch : (e.ch = { pw: 1, ph: 0, t: CHASE.every, to: e.lane });
  if (c.ph === 2) {                          // 옮겨 가는 중 (화면: 잔상)
    const tx = (c.to + 0.5) * LW, dx = tx - e.x, mv = CHASE.side * dt;
    if (Math.abs(dx) <= mv) { e.x = tx; c.ph = 0; } else e.x += Math.sign(dx) * mv;
  }
  if ((c.t -= dt) > 0) return;
  c.t += CHASE.every; const to = chaseTo(e); hide(e, 'shD', null);
  if (to !== e.lane) { c.to = e.lane = to; c.ph = 2; snd('dash'); }
}
// 소환체 (연결 모드): 대형 셋. 부른 졸개는 e.by = 'summon' (화면에서 다르게 보인다)
function summonGo(e) {
  if (S.enemies.length >= 150) return;
  const ks = [0, 1, 2].filter(k => k !== e.sk), k = pick(ks, rndS), n = SUMN.n; e.sk = k;
  const one = (x, y) => {
    x = Math.max(14, Math.min(W - 14, x));
    const q = spawn('swarm', Math.max(0, Math.min(LANES - 1, Math.floor(x / LW))), x, y); q.hp *= SUMN.hp; q.maxHp = q.hp; q.by = 'summon'; return q;
  };
  if (k === 0) for (let i = 0; i < n; i++) { const r = Math.ceil(i / 2), d = i % 2 ? 1 : -1; one(e.x + d * r * 30, e.y + e.r + 34 - r * 22); }   // 화살촉: 보스 앞에서 V 자로 나아간다
  else if (k === 1) { const p = rndS() * 6.28, m = Math.round(n * 1.2); for (let i = 0; i < m; i++) one(W / 2 + Math.sin(p + i * 0.5) * W * 0.42, -12 - i * 25); }   // 뱀: 맨 위에서 구불구불 한 줄로
  else for (let i = 0; i < n; i++) { const q = one(e.x, e.y); q.orb = { t: SUMN.orb, a: i * 6.2832 / n, k: i % LANES, u: 0 }; hide(q, 'orbB', e); }   // 회전: 보스 둘레를 돌다가 다섯 레인으로 흩어져 달린다
  fx({ k: 'ring', d: 0.5, x: e.x, y: e.y, r: e.r * 1.6, c: '#ff5fd0', full: 1 }); snd('alert');
}
// 회전 대형의 졸개 하나: 도는 동안 true (걷지 않는다)
function orbStep(e, dt) {
  const q = e.orb, b = e.orbB;
  if ((q.t -= dt) <= 0 || !b || b.dead) { delete e.orb; e.lane = q.k; e.tx = (q.k + 0.5) * LW; e.spdMul = SUMN.dash; return false; }
  q.u = Math.min(1, q.u + dt * 2.5); q.a += dt * 2.6;
  const R = (b.r + 30) * q.u; e.x = Math.max(12, Math.min(W - 12, b.x + Math.cos(q.a) * R)); e.y = b.y + Math.sin(q.a) * R;
  return true;
}
// 교란 예고(b.jw)에 든 판 칸인가: 가로줄 rows, 세로줄 cols (급류는 rows 만)
function jwHas(b, i) { const j = b.jw; return !!j && (j.rows.indexOf(Math.floor(i / b.C)) >= 0 || !!j.cols && j.cols.indexOf(i % b.C) >= 0); }
// 부식체 (연결 판): 부식이 남아 있어도 every 초마다 다른 종류의 블록에 다시 건다
function rustAb(e, dt, b) {
  e.abT = (e.abT == null ? RUST.first : e.abT) - dt;
  if (e.abT > 0 || rustWarnAt(b) >= 0) return;
  e.abT = RUST.every;
  if (bstats().blkCut >= 1) return;   // 전설 정화 필터: 부식 블록이 생기지 않음
  const had = new Set(); for (const o of b.g) if (o && o.ru > 0) had.add(o.s);
  const i = boardPick(b, had); if (i < 0) return;
  b.g[i].ruw = RUST.warn; castEv(b, e, i, 'ru'); snd('alert');
}
// 보스가 판의 블록에 능력을 건 순간 (화면: 보스에서 그 블록으로 빛줄기, T45). c: 능력 키 (ru 부식, sl 봉쇄, gh 망령, st 석화)
function castEv(b, e, i, c) { const o = b.g[i]; b.ev.push({ k: 'cast', c, i, id: o ? o.id : 0, x: e.x, y: e.y }); }
function rustOn(b, i) { const o = b.g[i], re = o.ru != null; o.ru = RUST.dur * (1 - bstats().blkCut); o.rs = RUST.spread; if (!re) b.ev.push({ k: 'rust', i }); }
const RUST_E = 0.1;   // 남은 시간이 이보다 적은 부식은 사라진 것으로 치고 다시 번진다 (같은 순간에 사라지고 번질 때 끊기지 않게)
function rustTo(b, i) {   // 판 칸 i 의 부식이 번질 수 있는 이웃 칸들 (화면의 번짐 예고도 이것을 쓴다)
  const s = b.g[i].s, r = Math.floor(i / b.C), c = i % b.C;
  return [r > 0 ? i - b.C : -1, r < b.R - 1 ? i + b.C : -1, c > 0 ? i - 1 : -1, c < b.C - 1 ? i + 1 : -1].filter(j => { const p = j >= 0 && b.g[j]; return p && p.s === s && !p.st && !p.rb && !(p.ru > RUST_E) && !p.ruw && !p.sl && !p.gh && !p.ghw; });
}
function rustSoon(b, i) {   // 곧(0.2초 안) 이웃 부식이 다시 번져 올 칸: 잠깐 사라졌다 다시 묻지 않고 이어진다
  for (let j = 0; j < b.g.length; j++) { const p = b.g[j]; if (p && j !== i && p.ru > 0.3 && p.rs < 0.2 && rustTo(b, j).indexOf(i) >= 0) return true; }
  return false;
}
function rustStep(b, dt, on) {   // 부식 블록: 시간이 다 되거나, 굳거나, 황금이 되거나, 부식체가 없어지면 사라진다. spread 초마다 닿은 같은 종류로 번진다
  let add = null;
  for (const o of b.g) if (o && o.ru != null) { o.ru = on && !o.st && o.s !== 'gold' ? o.ru - dt : 0; o.rs -= dt; }
  for (let i = 0; i < b.g.length; i++) {
    const o = b.g[i]; if (!o || !(o.ru > 0) || o.rs > 0) continue;
    o.rs += RUST.spread;
    if (o.ru > RUST_E) for (const j of rustTo(b, i)) (add || (add = new Set())).add(j);
  }
  if (add) { for (const j of add) rustOn(b, j); snd('hitcorr'); }
  for (let i = 0; i < b.g.length; i++) { const o = b.g[i]; if (o && o.ru != null && !(o.ru > 0)) { if (on && rustSoon(b, i)) { o.ru = 1e-3; continue; } delete o.ru; delete o.rs; b.ev.push({ k: 'rustEnd', i }); } }
}
// 결정 배양기 (T32a, 부식체 보스 파츠): 부식 블록과 같은 방식의 결정 블록 (o.cy 남은 시간, o.cs 번짐 시계).
// 웨이브 중(준비 시간 뒤) 이 파츠를 단 무기 바로 아래(0행) 블록이 그 무기 종류면 RUST.spread 초마다 결정이 돋고, 결정은 spread 초마다 닿은 같은 종류 블록으로 모두 번진다.
// 블록마다 RUST.dur 초 뒤 사라지지만 이웃 결정이 다시 번져 와 붙어 있는 동안은 남는다(떼면 사라짐). 굳거나·황금·잡석·부식·봉쇄·망령이 되면 바로 사라진다(부식이 이김).
// 다른 블록으로 바뀌면(교란·급류는 새 블록) 함께 사라지고, 파츠를 단 무기가 없어지면 모두 사라진다
const cyOk = (o) => !!o && !o.st && !o.rb && o.s !== 'gold' && !(o.ru > 0) && !o.sl && !o.gh;
function cyOn(b, i) { const o = b.g[i], re = o.cy != null; o.cy = RUST.dur; o.cs = RUST.spread; if (!re) b.ev.push({ k: 'cryst', i }); }
function cyTo(b, i) {   // 판 칸 i 의 결정이 번질 수 있는 이웃 칸들
  const s = b.g[i].s, r = Math.floor(i / b.C), c = i % b.C;
  return [r > 0 ? i - b.C : -1, r < b.R - 1 ? i + b.C : -1, c > 0 ? i - 1 : -1, c < b.C - 1 ? i + 1 : -1].filter(j => { const p = j >= 0 && b.g[j]; return p && p.s === s && cyOk(p) && !(p.cy > RUST_E); });
}
function cySoon(b, i, seeds) {   // 곧(0.2초 안) 다시 결정이 올 칸: 잠깐 사라졌다 다시 돋지 않고 이어진다
  if (seeds.has(i) && b.cyT < 0.2) return true;
  for (let j = 0; j < b.g.length; j++) { const p = b.g[j]; if (p && j !== i && p.cy > 0.3 && p.cs < 0.2 && cyTo(b, j).indexOf(i) >= 0) return true; }
  return false;
}
function crystStep(b, dt) {
  const seeds = new Set(), on = boardOn() === b && !S.prep.rdy && S.slots.some(w => w && stats(w).cryst);
  if (on) for (let k = 0; k < LANES; k++) { const w = S.slots[k]; if (w && stats(w).cryst && b.g[k] && b.g[k].s === w.type) seeds.add(k); }
  let add = null;
  for (const o of b.g) if (o && o.cy != null) { o.cy = on && cyOk(o) ? o.cy - dt : 0; o.cs -= dt; }
  if (on) {
    b.cyT = (b.cyT == null ? RUST.spread : b.cyT) - dt;
    if (b.cyT <= 0) { b.cyT += RUST.spread; for (const k of seeds) if (cyOk(b.g[k]) && !(b.g[k].cy > RUST_E)) (add || (add = new Set())).add(k); }
    for (let i = 0; i < b.g.length; i++) {
      const o = b.g[i]; if (!o || !(o.cy > 0) || o.cs > 0) continue;
      o.cs += RUST.spread;
      if (o.cy > RUST_E) for (const j of cyTo(b, i)) (add || (add = new Set())).add(j);
    }
  } else b.cyT = null;
  if (add) { for (const j of add) cyOn(b, j); snd('cryst'); }
  for (let i = 0; i < b.g.length; i++) { const o = b.g[i]; if (o && o.cy != null && !(o.cy > 0)) { if (on && cyOk(o) && cySoon(b, i, seeds)) { o.cy = 1e-3; continue; } delete o.cy; delete o.cs; b.ev.push({ k: 'crystEnd', i }); } }
}
function bossStep(dt) {
  const alive = {};
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i];
    if (!e.boss || e.dead || e.cr) continue;
    alive[e.type] = e;
    if (e.gd) { goldBlk(e, dt); continue; }   // 황금 적: 나오자마자 황금 블록 시계가 돈다
    if (e.y <= 0) continue;                  // 화면에 들어온 뒤에만 능력을 쓴다
    const bt = (e.twU > S.t ? dt * (1 - PL.twB) : dt) / (1 + bstats().jam);   // 시간 왜곡 (펄스 보루, 사용자 2026-12-11): 능력 시계가 느리게 돈다. 교란 전파(기지 파츠, T33m): 능력 간격 +%
    switch (e.type) {
      case 'shield': if (S.pipe) shStep(e, e.sh && e.sh.up ? dt : bt); break;   // 방패를 든 동안은 그대로
      case 'summon':
        e.abT = (e.abT == null ? AB_FIRST : e.abT) - bt;
        if (S.pipe) { if (e.abT <= 0) { e.abT += SUMN.every; summonGo(e); } break; }
        if (e.abT <= 0) {
          e.abT += BOSS_AB.sumEvery;
          if (S.enemies.length < 150) for (let k = 0; k < BOSS_AB.sumN; k++) spawn('swarm', e.lane, e.x + (k - 1) * 26 + (rndS() - 0.5) * 10, e.y - e.r * 0.4 - k * 6);
          fx({ k: 'ring', d: 0.4, x: e.x, y: e.y, r: e.r * 1.5, c: '#ff5fd0', full: 1 });
        }
        break;
      case 'jammer': {
        if (S.m3) { const b = boardOn(); if (b) boardAb(e, bt, b, 'sl', SEAL, 'hitlock'); break; }   // 연결 판: 봉쇄 블록
        e.abT = (e.abT == null ? AB_FIRST : e.abT) - bt;
        if (e.abT <= 0) {
          e.abT += 7;
          const c = []; for (let k = 0; k < LANES; k++) if (S.slots[k] && !S.locks[k]) c.push(k);
          if (c.length) { S.locks[pick(c, rndS)] = { w: AB_WARN, l: 0 }; S.slotDirty = true; snd('alert'); }
        }
        break;
      }
      case 'jumble': {                       // 교란체: 판의 줄 JUMBLE.rows 개를 예고한다 (판이 없으면 능력이 없다)
        const b = boardOn(); if (!b) break;
        e.abT = (e.abT == null ? JUMBLE.first : e.abT) - bt;
        if (e.abT <= 0) {
          e.abT += JUMBLE.every;
          if (!b.jw) {
            const col = rndS() < 0.5, rs = []; for (let r = col ? 0 : 1; r < (col ? b.C : b.R); r++) rs.push(r);   // 가로줄은 무기 바로 아래 줄(0행)을 빼고, 세로줄은 0행까지
            const ln = [], m = Math.min(JUMBLE.rows, rs.length); while (ln.length < m) ln.push(rs.splice(Math.floor(rndS() * rs.length), 1)[0]);
            ln.sort((x, y) => x - y); b.jw = { rows: col ? [] : ln, cols: col ? ln : [], t: AB_WARN }; snd('alert');
          }
        }
        break;
      }
      case 'stone': {                        // 석화체: 판의 칸 STONE.n 개를 예고한다 (이미 굳었거나 예고된 칸은 빼고)
        const b = boardOn(); if (!b) break;
        e.abT = (e.abT == null ? STONE.first : e.abT) - bt;
        if (e.abT <= 0) {
          e.abT += STONE.every;
          const w = b.sw || (b.sw = []), c = [];
          for (let i = b.C; i < b.g.length; i++) if (b.g[i] && !b.g[i].st && !b.g[i].hm && !w.some(q => q.i === i)) c.push(i);   // 무기 바로 아래 칸(0행)과 망치 블록은 빼고
          if (!c.length) for (let i = b.C; i < b.g.length; i++) if (b.g[i] && !b.g[i].st && !w.some(q => q.i === i)) c.push(i);   // 보통 블록이 없으면 망치 블록도 굳는다
          for (let k = 0; k < STONE.n && c.length; k++) { const i = c.splice(Math.floor(rndS() * c.length), 1)[0]; w.push({ i, t: AB_WARN }); castEv(b, e, i, 'st'); }
          if (w.length) snd('alert');
        }
        break;
      }
      case 'ghost': {                        // 망령체: 판의 블록 하나를 망령 블록으로 (판이 없으면 능력이 없다)
        const b = boardOn(); if (b) boardAb(e, bt, b, 'gh', GHOST, 'hitghost');
        break;
      }
      case 'scale':                          // SCALE_T 마다 단단함(일식: 피해 x0 무적, 속도 x0.5) <-> 연약함(해: 피해 x2, 속도 x2)
        e.sc.t -= bt;
        if (e.sc.t <= 0) {
          e.sc.t += SCALE_T; e.sc.heavy = !e.sc.heavy;
          const m = e.sc.heavy ? SCALE_HV : SCALE_LT; e.dmgMul = m[0]; e.spdMul = m[1];
          fx({ k: 'ring', d: 0.5, x: e.x, y: e.y, r: e.r * 1.7, c: e.sc.heavy ? '#8d99b3' : '#fff2c4', full: 1 });
          snd('alert');
        }
        break;
      case 'charge': {                       // 돌격체: 걷다가 멈춰 다른 레인을 예고하고, 그 레인으로 옮겨 가며 빠르게 돌진 (예전 방식)
        if (S.pipe) { chaseStep(e, bt); break; }
        const c = e.ch || (e.ch = { ph: 0, t: CHG_FIRST, to: e.lane });
        c.t -= dt;
        if (c.ph === 0 && c.t <= 0) {
          const ls = []; for (let k = 0; k < LANES; k++) if (k !== e.lane) ls.push(k);
          c.to = pick(ls, rndS); c.ph = 1; c.t = CHG_WARN; e.spdMul = 0; snd('alert');
        } else if (c.ph === 1 && c.t <= 0) { c.ph = 2; c.t = CHG_DASH; e.lane = c.to; e.spdMul = CHG_SPD; snd('dash'); }
        else if (c.ph === 2) {
          const tx = (c.to + 0.5) * LW, dx = tx - e.x, mv = CHG_SIDE * dt;
          e.x = Math.abs(dx) <= mv ? tx : e.x + Math.sign(dx) * mv;
          if (c.t <= 0) { c.ph = 0; c.t = CHG_WAIT; e.spdMul = 1; e.x = tx; }
        }
        break;
      }
      case 'corrode':
        if (S.m3) { const b = boardOn(); if (b) rustAb(e, bt, b); break; }   // 연결 판: 부식 블록
        e.abT = (e.abT == null ? AB_FIRST : e.abT) - bt;
        if (e.abT <= 0) {
          e.abT += 12;
          if (!S.corr) {
            let c = []; for (let k = 0; k < LANES; k++) if (S.slots[k] && S.slots[k].lv > 0) c.push(k);
            if (!c.length) for (let k = 0; k < LANES; k++) if (S.slots[k]) c.push(k);
            if (c.length) { S.corr = { k: pick(c, rndS), t: AB_WARN }; S.slotDirty = true; snd('alert'); }
          }
        }
        break;
    }
  }
  // 봉쇄: 경고 3초, 잠금 5초. 봉쇄체가 없으면 모두 풀린다
  if (!alive.jammer) { if (Object.keys(S.locks).length) { S.locks = {}; S.slotDirty = true; } }
  else for (const k of Object.keys(S.locks)) {
    const lk = S.locks[k];
    if (lk.w > 0) { lk.w -= dt; if (lk.w <= 0) { lk.w = 0; lk.l = 5; S.slotDirty = true; abfx('lock', +k); snd('hitlock'); } }
    else { lk.l -= dt; if (lk.l <= 0) { delete S.locks[k]; S.slotDirty = true; } }
  }
  const b = S.m3;
  // 교란: 예고한 줄의 블록을 모두 새 블록으로 (굳은 칸은 그대로). 교란체가 없어지면 예고도 사라진다
  if (b && b.jw) {
    if (!alive.jumble && !b.jw.rp) b.jw = null;   // 급류(rp)의 예고는 보스와 상관없다
    else if ((b.jw.t -= dt) <= 0) {
      const old = [];
      for (let i = 0; i < b.g.length; i++) {
        const o = b.g[i]; if (!o || o.st || !jwHas(b, i)) continue;
        old.push({ i, s: o.s, id: o.id }); b.g[i] = { s: m3Rand(b), id: ++b.id, jz: 1 };
      }
      b.ev.push({ k: 'jumble', rows: b.jw.rows, old }); b.jw = null; snd('hitjumble');
    }
  }
  // 석화: 예고한 칸에 그때 있는 블록이 굳는다. 석화체가 없어지면 남은 예고는 사라진다 (이미 굳은 칸은 웨이브 끝까지)
  if (b && b.sw) {
    if (!alive.stone) b.sw = null;
    else {
      let hit = false;
      for (const w of b.sw) if ((w.t -= dt) <= 0) { const o = b.g[w.i]; if (o && !o.st) { o.st = 1; o.pt = 1; delete o.hm; if (o.sv) { o.svx = o.sv; delete o.sv; } b.ev.push({ k: 'stone', i: w.i }); hammerPut(b, w.i); hit = true; } }   // 예고 칸으로 옮겨 온 망치 블록도 굳고, 그 망치는 없어진다. 깬 석판이 굳으면 석화체 돌이 되고(svx), 다시 깨면 석판 블록으로 돌아온다
      b.sw = b.sw.filter(w => w.t > 0); if (!b.sw.length) b.sw = null;
      if (hit) snd('hitstone');
    }
  }
  if (S.shOn && !alive.shield) S.slotDirty = true;   // 방패체가 사라지면 막힌 무기 칸 표시도
  S.shOn = !!alive.shield;
  // 부식·봉쇄·망령 블록: 시간이 다 되거나, 굳거나, 그 보스가 없어지면 사라진다
  if (b) rustStep(b, dt, !!alive.corrode);
  if (b) crystStep(b, dt);   // 결정 배양기 (T32a)
  if (b) for (const [k, boss, end] of [['sl', 'jammer', 'sealEnd'], ['gh', 'ghost', 'ghostEnd']]) {
    const i = blkAt(b, k);
    if (i >= 0) { const o = b.g[i]; if (!alive[boss] || o.st || (o[k] -= dt) <= 0) { delete o[k]; b.ev.push({ k: end, i }); } }
  }
  // 망령 예고 (T17c): 다 되면 그 블록(그동안 옮겨졌으면 옮겨진 자리)이 망령 블록이 된다. 굳거나 보스가 없어지면 예고도 사라진다
  if (b) { const i = blkAt(b, 'ghw'); if (i >= 0) { const o = b.g[i];
    if (!alive.ghost || o.st) delete o.ghw;
    else if ((o.ghw -= dt) <= 0) { delete o.ghw; o.gh = GHOST.dur * (1 - bstats().blkCut); b.ev.push({ k: 'ghost', i }); snd('hitghost'); }
  } }
  // 부식 예고 (망령 예고와 같은 방식, 2026-12-05): 다 되면 그 블록(그동안 옮겨졌으면 옮겨진 자리)이 부식 블록이 된다
  if (b) { const i = blkAt(b, 'ruw'); if (i >= 0) { const o = b.g[i];
    if (!alive.corrode || o.st || o.s === 'gold') delete o.ruw;
    else if ((o.ruw -= dt) <= 0) { delete o.ruw; rustOn(b, i); snd('hitcorr'); }
  } }
  // 부식: 예고한 칸의 무기 강화 단계를 5 낮춘다. 0 아래로 내려가면 무기가 파괴된다 (판이 없는 예전 방식)
  if (S.corr) {
    if (!alive.corrode) { S.corr = null; S.slotDirty = true; }
    else {
      S.corr.t -= dt;
      if (S.corr.t <= 0) {
        const w = S.slots[S.corr.k];
        abfx('corr', S.corr.k);
        if (w && w.evo) {                    // 진화한 무기: 단계만 낮아진다 (진화한 단계 아래로는 안 내려감)
          if (evoLose(w, 5) > 0) note('<b>부식체</b>가 <b>' + WEAPONS[w.type].name + '</b>의 강화 단계를 낮췄습니다. (★+' + w.lv + ')');
          snd('hitcorr');
        } else if (w) {
          if (w.lv - 5 < 0) {
            S.slots[S.corr.k] = null;
            note('부식: ' + WEAPONS[w.type].name + ' 파괴됨');
          } else {
            w.hi = Math.max(w.hi || 0, w.lv);   // 이미 받은 증강은 다시 받지 못하게 기록
            w.lv -= 5; dirty(w);
            note('<b>부식체</b>가 <b>' + WEAPONS[w.type].name + '</b>의 강화 단계를 낮췄습니다. (+' + w.lv + ')');
          }
          snd('hitcorr');
        }
        S.corr = null; S.slotDirty = true;
      }
    }
  }
}

/* ---------- 한 프레임 진행 ---------- */
function step(dt) {
  if (!S || S.over || S.pendingAug || S.pendingPact || S.fcP) return;
  S.t += dt;
  if (S.hitFlash > 0) S.hitFlash -= dt;

  // 적 등장
  if (CFG.waves) waveStep(dt);
  else {                                     // 예전 연속 등장 (밸런스 도구)
    S.spawnAcc += BAL.spawnRate(S.t) * dt;
    while (S.spawnAcc >= 1) { S.spawnAcc -= 1; spawnWave(); }
    if (S.t >= S.nextBoss) { S.nextBoss += bossInterval(); spawnBoss(); }
  }
  const idle = offDuty();                    // 정비·준비 시간: 시간이 흐르는 전투 효과는 멈춘다
  if (S.pendingBoss && (S.pendingBoss.t -= dt) <= 0) appearBoss();
  if (!idle) crateStep(dt);

  bossStep(dt);

  // 무기
  const th3St = (st) => Object.assign({}, st, { dmg: st.dmg * (1 + st.third), th3: 1 });   // 과충전 차례의 능력치 사본
  if (S.pacts.length) pactTick();
  const pl = S.pipe && S.m3 ? pipeLinks() : null;   // 연결: 칸마다 연결 수
  const cold = S.warmOn;                            // 예열: 웨이브 시작 뒤 잠시 쏘지 않는다
  const ri = pl && rustAt(S.m3) >= 0, si = pl ? sealAt(S.m3) : -1, gi = pl ? ghostAt(S.m3) : -1;   // 부식 블록, 봉쇄 블록, 망령 블록이 있는 판 칸
  const need = pl ? pipeP().need : 0, vOn = !!pl && !!boardOn(); let vn = 0;   // 수맥: 웨이브 중 켜진 무기들이 이은 블록 합
  for (let i = 0; i < LANES; i++) {
    const w = S.slots[i]; if (!w) continue;
    w.au = pl ? pl[i][2] : 0;                                // 이어진 황금 블록 수 (황금체에게 주는 피해)
    { const ln = pl ? pl[i][0] : 0; if ((w.lkN || 0) !== ln) { w.lkN = ln; if (stats(w).linkD) dirty(w); } }   // 연결 증폭 (T33c): 이은 블록 수
    if (vOn && pl[i][0] >= need) vn += pl[i][0];
    const rz = ri && pl[i][1].some(j => S.m3.g[j].ru > 0) ? 1 : 0;  // 부식 블록과 이어져 있으면 공격력이 준다
    if ((w.rz || 0) !== rz) { w.rz = rz; dirty(w); S.slotDirty = true; }
    let cz = 0; if (pl) for (const j of pl[i][1]) if (S.m3.g[j].cy > 0) cz++;   // 이어진 결정 블록 수 (결정 배양기, T32a)
    if ((w.cz || 0) !== cz) { w.cz = cz; dirty(w); S.slotDirty = true; }
    const sz = si >= 0 && pl[i][1].indexOf(si) >= 0 ? 1 : 0;  // 봉쇄 블록과 이어져 있으면 쏘지 않는다
    if ((w.sz || 0) !== sz) { w.sz = sz; S.slotDirty = true; }
    const gz = gi >= 0 && pl[i][1].indexOf(gi) >= 0 && !stats(w).noGhost ? 1 : 0;  // 망령 블록과 이어져 있으면 공격이 피해 대신 회복 (탄 색이 바뀌므로 능력치 사본을 버린다). 흡혼 장치는 그대로
    if ((w.gz || 0) !== gz) { w.gz = gz; dirty(w); S.slotDirty = true; }
    if (idle && w.hnT > 0) w.hnT += dt;                        // 사냥 본능의 남은 시간은 비전투 시간에 줄지 않는다
    if (!idle && w.cbT > 0 && (w.cbT -= dt) <= 0) { w.cbT = 0; dirty(w); S.slotDirty = true; }   // 사신의 서약이 꺼진다
    let rm = 1;                                                // 특별 파츠(T18)의 공격 속도 배수
    const free = !!pl && !!pl[i][3];                           // 유격 동력기: 판과 상관없이 늘 켜짐
    if (w.mvT > 0) { if (free) rm *= 1 + stats(w).roam; if (!idle) w.mvT = Math.max(0, w.mvT - dt); }
    if (pl && vOn && !S.prep.rdy) {
      const ws = stats(w);
      if (ws.coil) {                                           // 충전 코일: 끊기거나 봉쇄되어 못 쏜 시간 x k 를 모았다가 다시 쏠 때 빨라진다
        if (sz || (!free && pl[i][0] < need)) { if (!cold) w.chg = Math.min(COIL.cap, (w.chg || 0) + dt * COIL.k); }
        else if (w.chg > 0) { rm *= 1 + ws.coil; w.chg = Math.max(0, w.chg - dt); }
      }
      if (ws.quick) {                                          // 순발 회로: 이 무기의 물길(이어진 칸들) 모양이 바뀌면 잠시 빨라진다
        const sig = pl[i][1].slice().sort((a, c) => a - c).join(',');
        if (w.qSig != null && sig !== w.qSig) w.qT = QUICK.t;
        w.qSig = sig;
        if (w.qT > 0) { rm *= 1 + ws.quick; w.qT -= dt; }
      }
    }
    const lk = S.locks[i], lr = pl && !free ? linkRate(w, pl[i][0], idle || S.prep.rdy ? 0 : dt) : 1;   // 연결 공격 속도 (물길 잔류 포함)
    w.off = sz || cold || (lk && lk.l > 0) || (pl && !free && !(lr > 0)) ? 1 : 0;   // 꺼진 무기: 상시 연출(상시 빔·위성 구체·역장·먹구름)도 그리지 않는다 (화면용)
    if (sz || cold) continue;
    if (lk && lk.l > 0) continue;     // 봉쇄된 칸은 발사하지 않는다
    if (pl && !free && !(lr > 0)) continue;                       // 연결이 모자란 무기는 쏘지 않는다 (보통 1개, 굵은 물길 3개. 물길 잔류 동안은 쏨)
    const spd = (pl ? lr * rm : 1) * (w.twU > S.t ? 1 + PL.twA : 1) * (S.alT > S.t ? 1 + bstats().alarm : 1);   // 시간 왜곡 (펄스 보루): 공격 속도 +. 반격 경보(T33m)
    if (w.spd !== spd) hide(w, 'spd', spd);
    if (!idle) w.cd -= dt * spd;             // 비전투 시간에는 쿨타임도 흐르지 않는다
    if (w.rl && !idle && w.cd > 0) { const hs = stats(w); if (hs.hw) { w.hwT = (w.hwT || 0) - dt; if (w.hwT <= 1e-9) { w.hwT += BL.hwTk; heatWave(w, i, hs, BL.hwTk); } } }   // 열파: 재장전 내내
    if (w.lb > 0 && !idle) { const ls = stats(w); if (ls.lbN) lastBelt(w, i, ls, dt); else w.lb = 0; }
    if (w.rl && w.cd <= 0) { w.rl = 0; w.rlE = S.t; snd('rack'); }   // 난사: 재장전 끝 (철컥)
    if (w.ag > 0) {                          // 2연발의 두 번째 발사
      w.ag -= dt;
      if (w.ag <= 0) { w.ag = 0; const st = stats(w); if (fire(w, i, Object.assign({}, st, { dmg: st.dmg * st.again, ag2: 1 }))) snd(st.spray ? 'spray' : w.type); }
    }
    if (w.bq > 0) {                          // 점사: 같은 표적에게 BURST_GAP 초 간격으로 더 쏜다
      w.bT -= dt;
      if (w.bT <= 1e-9) { const st = stats(w); w.bT += BURST_GAP * aimK(w, st); w.bq--; burstShot(w, i, st); }
    }
    if (w.tq > 0) {                          // 이중 저격: 주 저격 TWIN_GAP 초 뒤
      w.tT -= dt;
      if (w.tT <= 1e-9) twinShot(w, i, stats(w));
    }
    if (w.maT) { const ms = stats(w); if (ms.ma) maFill(w, ms); else hide(w, 'maT', null); }   // 다중 조준: 꺾쇠가 붙은 적이 죽으면 다른 적에게
    if (w.aimT > 0) {                        // 저격포 조준 중: 표적을 따라가다 시간이 되면 발사
      w.aimT -= dt;
      const f = w.aimFx, a = w.aim;
      if (f && a && !a.dead) { f.x1 = a.x; f.y1 = a.y; }
      if (w.aimT <= 0) { w.aimT = 0; const rs = stats(w); railShoot(w, i, w.a3 ? th3St(rs) : rs); w.a3 = 0; }   // a3: 과충전 차례에 조준한 한 발
    }
    if (!idle && w.cd <= 0 && !(w.bq > 0) && !(w.tq > 0) && !(w.aimT > 0)) {   // 조준과 점사·이중 저격이 끝나기 전에는 다음 조준을 시작하지 않는다 (다시 조준하면 앞의 한 발이 사라진다)
      const st = stats(w);
      if (st.crowd || st.lone) w.crN = crowdN(i, st);   // 난전·각개 격파 (T33c, T42)
      if (w.dud) {                           // 과열 헛방 (T47g): 공격 차례를 연기만 내고 넘긴다
        w.dud = 0; w.cd = st.cd; fx({ k: 'smoke', d: 0.6, x: (i + 0.5) * LW, y: H - 16, r: 13 }); snd('fizz');
      } else {
      const c3 = st.third && (w.n + 1) % 3 === 0;   // 과충전 (T33c): 이번이 3번째 공격이면 공격력을 올린 사본으로 쏜다 (fire 가 성공하면 w.n 이 1 오름)
      if (c3 && w.type === 'rail') w.a3 = 1;
      if (fire(w, i, c3 ? th3St(st) : st)) {
        snd(st.spray ? 'spray' : w.type);
        if (st.smag) w.smB = Math.min(2, (w.smB || 0) + 1);   // 분열 탄창: 공격 한 번에 한 번 (탄이 날아가는 동안 다음 공격이 나가도 되게 둘까지)
        let cd = st.cd;
        if (st.ramp) { w.rp = Math.min(st.ramp, (w.rp || 0) + 0.03); cd /= 1 + w.rp; }
        if (st.hunt && w.hnT > S.t) cd /= 1 + st.hunt * w.hnN;   // 사냥 본능 (T33c)
        if (st.spray) {                      // 난사: 탄띠를 쏜 시간만큼 줄이고, 다 쓰면 재장전 (발사 간격이 짧아 남은 시간을 넘겨 끊김 없이 쏜다)
          cd /= st.spray;
          if (w.bl == null) w.bl = beltOf(st);
          w.bl -= cd;
          if (w.bl <= 1e-9) { w.bl = beltOf(st); w.rl = 1; w.cd = SPRAY_RL * (st.rlM || 1); w.hwT = 0; if (st.lbN) { w.lb = st.lbN; w.lbT = 0; } }
          else w.cd = Math.max(0, cd + Math.max(w.cd, -cd));
        } else w.cd = st.dbl && rnd() < st.dbl ? Math.min(0.1, cd) : cd;
        if (st.again) w.ag = Math.min(0.13, 0.6 * w.cd / spd);   // 다음 발사 전에 두 번째 발사가 나가게
        if (hasPact('overheat') && rnd() < PACT.heatMiss / (1 - PACT.heatMiss)) w.dud = 1;   // 과열: 다음 공격 차례는 헛방 (공격 차례의 heatMiss 몫이 헛방이 되게)
      } else { w.cd = 0.05; if (w.rp) w.rp = Math.max(0, w.rp - 0.02); }
      }
    }
    { const st = stats(w); if (st.evo && !idle) skillStep(w, i, st, dt); }
  }
  if (S.pipe && vn !== (S.veinN || 0)) { S.veinN = vn; if (bstats().vein) for (const w of S.slots) dirty(w); }   // 수맥: 합이 바뀌면 능력치 사본을 버린다

  // 지속 빔
  for (const b of S.beams) {
    b.t -= dt; b.tick -= dt;
    if (b.tick <= 1e-9) {                    // 0.1초마다 (부동소수 오차로 마지막 틱이 빠지지 않게 아주 작은 여유를 둔다)
      b.tick += 0.1;
      const wx = (b.k + 0.5) * LW;
      const bs_ = b.st, list = [];
      const rc = oneLane(bs_);   // 지속 빔: 쏜 레인 하나만 (측면 포신이면 노린 레인)
      for (let j = 0, n = S.enemies.length; j < n; j++) { const e = S.enemies[j]; if (inReach(e, wx, rc)) list.push(e); }
      capPick(list, bs_.cap); const g = grpM(bs_, list.length);
      if (bs_.thk) thickY(list);
      list.forEach((e, q) => { hit(e, bs_.dmg * bs_.holdD * g * lensM(e, bs_) * (1 + bs_.thk * q), bs_); if (bs_.daz && !e.dead && !e.cr && !ghW(bs_)) { slowOn(e, bs_, SX.daz, bs_.daz * bcc(e), LS.dzT); e.dzT = S.t; } });
    }
  }

  // 탄환
  for (const b of S.bullets) {
    if (b.wt > 0) { b.wt -= dt; continue; }   // 사령 나팔의 아군: 넋이 닿을 때까지 기다림
    const mvx = b.vx * dt, mvy = b.vy * dt;
    b.x += mvx; b.y += mvy; b.left -= Math.hypot(mvx, mvy);
    if (b.left <= 0 || b.y < -20 - (b.al ? b.r : 0) || b.y > H + 20 || b.x < -20 || b.x > W + 20) { b.dead = true; continue; }
    if (b.smT) {                             // 분열 탄창의 탄: 노린 적만 따라가 맞힌다 (그 적이 쓰러지면 사라짐)
      const o = b.smT; if (o.dead) { b.dead = true; continue; }
      const dx = o.x - b.x, dy = o.y - b.y, l = Math.hypot(dx, dy) || 1;
      if (l <= o.r + b.r) {
        if (b.vl && !(S.t - (o.vlT == null ? -9 : o.vlT) < 0.1)) { o.vlT = S.t; fx({ k: 'boom', d: 0.42, x: o.x, y: o.y, r: 30 + o.r * 0.8, c: b.st.color }); }   // 일제 포화가 맞은 자리 (화면, 함께 맞으면 한 번)
        smIn = true; hit(o, b.dmg, b.st, true); smIn = false; if (b.smg === 1) smagGo(o, b.st, 2, b.smC); b.dead = true; continue; }
      const sp = Math.hypot(b.vx, b.vy); b.vx = dx / l * sp; b.vy = dy / l * sp;
      continue;
    }
    if (b.al) {                              // 사령 나팔의 아군: 닿은 적마다 min(남은 체력, 적 체력)
      for (let i = 0, n = S.enemies.length; i < n; i++) {
        const o = S.enemies[i];
        if (o.dead || b.hit.indexOf(o) >= 0 || Math.hypot(o.x - b.x, o.y - b.y) > o.r + b.r * 0.8) continue;
        b.hit.push(o);
        const a = Math.min(b.al.hp, o.hp); smIn = true; alIn = b.al.big ? 2 : true; hit(o, a, b.st, true, true, true); smIn = alIn = false;
        if ((b.al.hp -= a) <= 1e-9) {          // 체력을 다 씀: 승천 연출 (T32g, 화면 위로 나가는 것은 연출 없음)
          b.dead = true;
          fx({ k: 'alx', d: b.al.big ? 0.8 : 0.62, x: b.x, y: b.y, r: b.al.r, ty: b.al.ty, c: b.c, big: b.al.big, sp: b.sp, f: Math.max(0.35, Math.min(1, (b.al.hp + a) / b.al.h0)), b });
          break;
        }
      }
      continue;
    }
    for (let i = 0, n = S.enemies.length; i < n; i++) {
      const e = S.enemies[i];
      if (e.dead || b.hit.indexOf(e) >= 0) continue;
      if (Math.hypot(e.x - b.x, e.y - b.y) <= e.r + b.r) {
        b.hit.push(e);
        if (b.bk) bigFrom(b.x, b.y, b.bk, b.vx, b.vy);   // 슬러그, 용 머리, 일제 포화: 맞아 죽은 적이 탄이 가는 쪽으로 날아간다 (T10c)
        let bm = 1;
        if (b.pb) {                          // 영거리 사격 (T53c1b): 기지 바로 앞에서 1, 사거리 끝에서 0
          const c = Math.max(0, Math.min(1, 1 - (H - e.y - e.r) / (b.st.range * H))); bm = 1 + b.st.pb * c;
          if (c > 0.45 && !(S.t - (e.pbT == null ? -9 : e.pbT) < 0.1)) { e.pbT = S.t; fx({ k: 'pbl', d: 0.26, x: b.x, y: b.y, a: Math.atan2(b.vx, -b.vy), v: c, c: b.st.color, sd: rnd() }); }
        }
        hit(e, b.dmg * bm, b.st, false, false, false, b.drg);
        if (b.bk) bigFrom(null);
        if (!ghW(b.st)) {                    // 망령 블록과 이어진 무기: 밀치기, 기절, 작은 폭발, 분열 없음
        if (b.kn && !e.dead && !(b.slg && S.t - (e.slkT == null ? -9 : e.slkT) < 1)) {   // 슬러그는 같은 적을 1초에 한 번만 밀어낸다 (여러 자루가 겹쳐도)
          const y0 = e.y; knockE(e, b.kn * bcc(e) * chRes()); if (b.slg) e.slkT = S.t;
          if (b.st.clash) clashGo(e, y0, b.st);
        }
        if (b.slg && b.st.hr && !e.dead && !e.cr && rnd() < b.st.hr) homeRun(e, b);   // 홈런 (T33f). 보스는 남은 체력의 BOSS_PCT
        if (b.pf && !e.dead) pfAdd(e, b.st, b.st.deep && e.lc ? 2 : 1);   // 점착탄 (T33e)
        if (b.split) {                       // 분열탄
          const base = Math.atan2(b.vx, -b.vy), m = b.split;
          for (let k = 0; k < m; k++) {
            const off = m === 2 ? (k ? 0.5 : -0.5) : (k - 1) * 0.55;
            bullet(b.x, b.y, base + off, b.dmg * b.st.splitD, b.st, 240, { split: 0, rico: 0, pierce: 0, r: 3.5 }).hit.push(e);
          }
          b.split = 0;
        }
        }
        if (b.rico > 0) {                    // 도탄: 가까운 다른 적에게 방향을 바꾼다
          let nx = null, bd = 280;
          for (let j = 0; j < n; j++) {
            const o = S.enemies[j];
            if (o.dead || o.y + o.r <= 0 || b.hit.indexOf(o) >= 0) continue;
            const dd = Math.hypot(o.x - b.x, o.y - b.y);
            if (dd < bd) { bd = dd; nx = o; }
          }
          if (nx) {
            const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(nx.x - b.x, b.y - nx.y);
            b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp;
            b.rico--; b.dmg *= 0.5; b.left = Math.max(b.left, 320);
            break;
          }
        }
        if (b.pierce-- <= 0) { b.dead = true; break; }
        if (!b.drg) b.dmg *= b.big ? 0.85 : b.pk;   // 관통할수록 약해진다 (가속 관통: 덜 약해진다). 용 머리는 줄지 않는다
      }
    }
  }

  // 포탄 (박격포 포탄, 미사일, 떨어지는 폭탄, 산성 덩어리). 도중에 분리 탄두와 뒤따르는 폭탄이 더해진다
  for (let q = 0; q < S.shells.length; q++) {
    const s = S.shells[q];
    if (s.dead) continue;
    if (s.wt > 0) { s.wt -= dt; continue; }   // 공습, 뒤따르는 폭탄: 떨어지기 전 기다림
    if (s.dg > 0) { s.dg -= dt; if (s.dg > 0) continue; s.dead = true; shellBlast(s); continue; }   // 지연 신관: 박힌 포탄이 터진다 (T33i)
    if (s.tg && !s.tg.dead) { s.tx = s.tg.x; s.ty = s.tg.y; }   // 미사일: 표적을 따라간다 (표적이 죽으면 그 자리로)
    s.p += dt / s.dur;
    if (s.mirv && !s.split && s.p >= 0.8) mirvSplit(s);
    if (s.p < 1) continue;
    if (s.ws) { if (s.p >= 1) { s.dead = true; wsLand(s); } continue; }   // 왕수 (T33l)
    if (s.st.dl && !s.acid && !s.mini && !s.air && !s.dgd) {   // 지연 신관: 땅에 박혔다가 늦게 더 크게 터진다
      s.dgd = 1; s.dg = MT.dlT; s.p = 1; if (s.tg) s.tg = null;
      s.R = (s.R || s.st.blast) * MT.dlR; s.dmg *= MT.dlM; if (s.cdm) s.cdm *= MT.dlM;
      continue;
    }
    s.dead = true;
    if (s.acid) { acidPool(s.tx, s.ty, s.st); continue; }
    shellBlast(s);
  }

  // 화염 지대
  const aSeen = new Map();
  let eSeen = null, rSeen = null, bSeen = null, nSeen = null, dvN = 0;   // 전격기: 전기장, 줄, 구체 / 산성비 (종류마다 따로)
  for (const p of S.pools) {
    p.t -= dt;
    if (p.acid) { if (p.rp) p.r = puddleR(p); acidTick(p, dt, aSeen); continue; }   // 폭우의 고이는 웅덩이: 반경이 커졌다 줄어든다
    switch (p.kind) {
      case 'fire': fireTick(p, dt, aSeen); continue;
      case 'efield': fieldTick(p, dt, eSeen || (eSeen = new Map())); continue;
      case 'arc': arcTick(p, dt, rSeen || (rSeen = new Map())); continue;
      case 'ball': ballTick(p, dt, bSeen || (bSeen = new Map())); if (p.st.devour) dvN++; continue;
      case 'rain': rainTick(p, dt, nSeen || (nSeen = new Map())); continue;
      case 'rip': ripTick(p, dt); continue;   // 물결 (T33h)
      case 'dud': dudTick(p, dt); continue;     // 불발탄 (T53c1b)
      case 'crk': crackTick(p, dt); continue;   // 균열 (T33i)
      case 'bcn': bcnTick(p, dt); continue;   // 표지기 (T33k)
      case 'fall': p.y = Math.max(-p.r, p.y - MT.foV * dt); break;   // 낙진: 위로 흘러간다 (T33i)
    }
    poolTick(p, dt);                         // 용융선, 잔광, 박격포 낙진
  }
  S.dvN = dvN;                               // 탐식 구체가 떠 있는 수 (처치 때 devourOn 을 부를지)

  if (S.blobs.length) blobStep(dt);          // 점액 덩이 (T33l)
  if (S.agM && S.agM.length) agStep(dt);     // 반중력 당구
  // 지뢰: 적이 밟으면 터진다
  if (S.mines.length) {
    for (let q = 0, nm = S.mines.length; q < nm; q++) {
      const m = S.mines[q]; if (!idle) m.t -= dt;   // 지뢰 수명도 비전투 시간에는 줄지 않는다
      if (m.t <= 0) { m.dead = true; continue; }
      if (m.bt > 0) { baitTick(m, dt); continue; }   // 미끼 (T53c1b): 터지기 직전 끌어 모으는 중
      if (m.cl && m.t > 12 - SG.clArm) continue;   // 크레모아는 던져져 내려앉은 뒤에 작동 (T33f-그림: 내려앉기 전에 터져 안 보이던 것)
      for (let i = 0, n = S.enemies.length; i < n; i++) {
        const e = S.enemies[i];
        if (!e.dead && e.y + e.r > 0 && (m.cl ? clayIn(m, e, SG.clT) : within(e.x - m.x, e.y - m.y, m.tr + e.r * 0.6))) { if (m.st.bait && !m.mini && !ghW(m.st)) { m.bt = SG.bt; m.t = Math.max(m.t, SG.bt + 0.1); fx({ k: 'bait', d: SG.bt, x: m.x, y: m.cl ? m.y - 60 : m.y, r: SG.btR, c: m.st.color, sd: rnd() }); } else mineBlast(m); break; }
      }
    }
    if (S.mines.some(m => m.dead)) S.mines = S.mines.filter(m => !m.dead);
  }

  // 기지의 자동 효과
  const bs = bstats(), B = S.base;
  if (!idle && bs.regenPct && S.hp < S.maxHp) S.hp = Math.min(S.maxHp, S.hp + S.maxHp * bs.regenPct * dt * healMul());   // 1초마다 최대 체력의 일정 비율
  if (bs.turret && !idle) {                  // 방어 포탑
    B.tt -= dt;
    if (B.tt <= 0) {
      let t = null;
      for (const e of S.enemies) if (!e.dead && e.y + e.r > 0 && (!t || e.y > t.y)) t = e;
      if (t) {
        bullet(W / 2, H - 6, Math.atan2(t.x - W / 2, H - 6 - t.y), bestDps() * bs.turret * 0.5, bs.st, H + 150, { pierce: 0, rico: 0, split: 0, r: 6 });
        snd('blaster'); B.tt = 0.5;
      } else B.tt = 0.1;
    }
  }
  if (bs.fence && !idle) {                   // 전기 울타리
    const dps = bestDps() * bs.fence;
    for (let i = 0, n = S.enemies.length; i < n; i++) { const e = S.enemies[i]; if (!e.dead && e.y + e.r > H * 0.86) dot(e, dps * dt, bs.st); }
  }
  if (bs.wave && !idle) {                    // 빙결 파동
    B.wv += dt;
    if (B.wv >= bs.wave && S.enemies.some(e => !e.dead && e.y + e.r > 0)) {
      B.wv = 0;
      for (const e of S.enemies) {
        if (e.dead || e.y + e.r <= 0) continue;
        stunE(e, 1.5 * bcc(e) * chRes(), true, srcK(bs.st, SX.wave));
      }
      fx({ k: 'ring', d: 0.7, x: W / 2, y: H, r: Math.hypot(W / 2, H) * 1.05, c: '#8fe3ff', fat: 1 });
      snd('pulse');
    }
  }
  if (B.bc > 0 && !idle) B.bc -= dt;
  if (!idle && bs.bomb && B.bc <= 0 && S.hp / S.maxHp < bs.bomb / 100 && S.enemies.length) {   // 비상 폭격
    B.bc = bs.bombCd || 60;
    const bd = bestDps() * 8;
    fx({ k: 'flash', d: 0.3 });
    for (let i = 0, n = S.enemies.length; i < n; i++) {
      const e = S.enemies[i]; if (e.dead || e.y + e.r <= 0) continue;
      fx({ k: 'boom', d: 0.4, x: e.x, y: e.y, r: 60, c: '#ffffff' });
      hit(e, bd, bs.st, true);
    }
    snd('bosskill');
  }

  // 적 이동
  for (let i = 0, n = S.enemies.length; i < n; i++) {
    const e = S.enemies[i]; if (e.dead) continue;
    if (e.flash > 0) e.flash -= dt;
    if (e.hl > 0) e.hl -= dt;                 // 망령 회복 빛 (화면용)
    if (S.ch) { if (e.rg > 0) e.rg -= dt; if (!e.boss && !e.cr && S.ch.c.indexOf('regen') >= 0) chalRegen(e, dt); }   // 도전 웨이브 재생 (e.rg: 회복 중 표시, 화면용)
    if (e.vulnT > 0) { if (e.vl) { for (const o of e.vl) o.t -= dt; e.vl = e.vl.filter((o) => o.t > 0); vulnAgg(e); } else { e.vulnT = 0; e.vulnPct = 0; } }
    if (e.cor > 0 && e.corS !== S.t && (e.corH -= dt) <= 0) { e.corH += CORR_DROP; e.corA = 0; if (--e.cor <= 0) { e.corV = 0; e.xpV = 0; e.vtV = 0; } }   // 부식: 나간 뒤 CORR_HOLD 초 유지, 그 뒤 한 겹씩
    if (e.bn && e.bn.length) {                 // 화상 (잔열, 화염 산탄): 무기마다 따로, 피해 기록도 그 무기로 (T17q)
      for (const o of e.bn) { o.t -= dt; if (!e.dead && o.st) dot(e, o.dps * dt, o.st, !o.f); }   // 잔열(f 0)도 소멸을 받는다 (T33g)
      if (e.dead) continue;
      e.bn = e.bn.filter((o) => o.t > 0); burnAgg(e);
    }
    if (e.cr) { if (!idle && (e.cr.t -= dt) <= 0) { e.dead = true; fx({ k: 'crfade', d: 0.6, x: e.x, y: e.y, r: e.r, id: e.cr.id }); } continue; }   // 보급 상자: 움직이지 않고, 시간이 다 되면 사라진다 (보상 없음)
    if (e.stunT > 0) { stunTick(e, dt); continue; }
    if (e.orb && orbStep(e, dt)) continue;    // 소환체의 회전 대형
    if (e.tx != null) { const dx = e.tx - e.x, mv = 150 * dt; if (Math.abs(dx) <= mv) { e.x = e.tx; e.tx = null; } else e.x += Math.sign(dx) * mv; }   // 옆 레인으로 옮겨 가는 적 (분열체, 회전 대형)
    let sp = e.speed;
    if (e.spdMul != null) sp *= e.spdMul;   // 천칭의 교대, 돌격체의 멈춤(0)과 돌진
    if (e.slowT > 0) { sp *= 1 - e.slowPct; slowTick(e, dt); }
    if (bs.nearSlow && e.y > H * 0.75) sp *= 1 - bs.nearSlow * bcc(e) * chRes();
    e.y += sp * H * dt;
    if (e.y + e.r * 0.3 >= H) {
      e.dead = true;
      if (S.wallN > 0 && (!e.boss || rnd() < BOSS_PCT)) {   // 철벽 문장 (T18): 웨이브마다 처음 닿는 적 몇 마리의 피해를 막는다 (보스는 BOSS_PCT 확률, 못 막으면 횟수를 안 씀)
        S.wallN--; fx({ k: 'ring', d: 0.45, x: e.x, y: H, r: 60, c: '#7af0c1', fat: 1 }); snd('leak'); continue;
      }
      const dmg = Math.round(guardLeak(e, e.leak * BAL.leakMul(tD()) * (1 - bs.shield) * (1 - bs.dmgRed) * (hasPact('blood') ? PACT.bloodDmg : 1)) * 10) / 10;   // guardLeak: 펄스 완충막·방호막
      if (!(dmg > 0)) continue;              // 방호막이 다 받음
      if (!(S.cheat && S.cheat.god)) S.hp = S.tut ? Math.max(1, S.hp - dmg) : S.hp - dmg;   // 테스트: 기지 무적. 튜토리얼: 1 아래로 안 내려감
      if (bs.alarm) S.alT = S.t + ALARM.t;   // 반격 경보 (T33m)
      if (S.prep) S.lkW = S.wt;               // 배속 추천: 기지가 맞은 때 (무적이어도 맞은 것으로 친다)
      const d0 = S.wr ? S.wr.d : 0;
      if (S.wr && !S.wr.done) S.wr.d += dmg;  // 이번 웨이브 기록: 받은 피해
      if (bs.clean && !(d0 > 0) && dmg > 0) bdirty();   // 무결점 훈장: 이번 웨이브 첫 피해에 보너스가 꺼진다
      S.hitFlash = 0.3;
      fx({ k: 'leak', d: 0.5, x: e.x, n: dmg });
      snd('leak');
      if (bs.shock) {                        // 충격 방벽
        const R = 150, bd = bestDps() * bs.shock / 100;
        fx({ k: 'ring', d: 0.45, x: e.x, y: H, r: R, c: '#7af0c1', fat: 1 });
        for (let j = 0; j < n; j++) {
          const o = S.enemies[j];
          if (o.dead || Math.hypot(o.x - e.x, o.y - H) > R + o.r * 0.5) continue;
          if (!o.cr) knockE(o, bs.shock * bcc(o) * chRes());
          hit(o, bd, bs.st, true);
        }
      }
    }
  }

  // 정리
  if (S.enemies.some(e => e.dead)) S.enemies = S.enemies.filter(e => !e.dead);
  if (S.bullets.some(b => b.dead)) S.bullets = S.bullets.filter(b => !b.dead);
  if (S.shells.some(s => s.dead)) S.shells = S.shells.filter(s => !s.dead);
  if (S.pools.some(p => p.t <= 0)) S.pools = S.pools.filter(p => p.t > 0);
  if (S.beams.some(b => b.t <= 0)) S.beams = S.beams.filter(b => b.t > 0);
  for (const f of S.fx) f.t -= dt;
  if (S.fx.some(f => f.t <= 0)) S.fx = S.fx.filter(f => f.t > 0);

  { const rl = S.t < (S.rlT || 0); if (rl !== !!S.rlOn) { S.rlOn = rl; if (bstats().rally) bdirty(); } }   // 결전의 북 (T33m)
  { const hf = S.hp >= S.maxHp * HEART_FULL; if (hf !== !!S.hFull) { S.hFull = hf; if (bstats().fullDmg) bdirty(); } }   // 거인의 심장 (T18): 체력이 가득한가

  // 보스 보상은 빈 칸이 생길 때 들어온다
  for (let i = 0; i < S.drops.length; i++) { const st = stackOf(S.drops[i]); if (st) { st.n += S.drops[i].n; S.drops.splice(i--, 1); S.invDirty = true; } }   // 승급석은 있는 무더기에 쌓인다
  while (S.drops.length && freeSlot() >= 0) { S.inv[freeSlot()] = S.drops.shift(); S.newDrop = true; S.invDirty = true; }

  if (S.hp <= 0) {
    const k = B.parts.findIndex(p => p && p.id === 'barrier');
    if (k >= 0) {                            // 비상 방벽: 한 번 막고 사라진다
      const v = PARTS.barrier.v[B.parts[k].g];
      B.parts[k] = null; bdirty();
      S.hp = Math.max(1, Math.round(S.maxHp * v / 100));
      for (const e of S.enemies) if (!e.dead && !e.cr && e.y > H * 0.5) e.y -= H * 0.3 * bcc(e);
      fx({ k: 'flash', d: 0.4 }); fx({ k: 'ring', d: 0.7, x: W / 2, y: H, r: H * 0.8, c: '#7af0c1', fat: 1 });
      snd('bosskill'); S.revived = true; S.invDirty = true;
    } else { S.hp = 0; S.over = true; }
  }
}

/* ---------- 연결 판 (연결 모드에서만 S.m3 가 생긴다) ---------- */
// 판은 5x5. 블록 종류는 성장 갈래 난수(rndG)로 고른다. 블록 = 장착한 무기 종류(모자라면 안 가진 무기로 5종).
// 이웃한 두 블록을 아무 때나 맞바꾼다(터지지 않는다). 무기 바로 아래 칸(0행)에서 시작해 상하좌우로 이어진 그 무기 종류 블록 수가
// 연결 수. 1개 이상이면 무기가 켜지고, 공격 속도는 1개일 때 PIPE.base 배에서 하나 더 이을 때마다 +PIPE.step (1개 50%, 2개 75%, 3개 100%, 4개 125% ...).
// g[r * C + c]: 위(r=0)에서 아래로. 새 블록의 fy 는 화면이 그 블록을 처음 그릴 때 어디서 나타나는지(칸 단위 차이)다.
function m3Pool(b) {
  const own = [...new Set(S.slots.filter(Boolean).map(w => w.type))], rest = WEAPON_IDS.filter(id => own.indexOf(id) < 0);
  while (own.length < 5 && rest.length) own.push(rest.splice(Math.floor(rndG() * rest.length), 1)[0]);
  b.pool = own;
}
function m3Rand(b) { return b.pool[Math.floor(rndG() * b.pool.length)]; }
function m3Fill(b, fy) {   // 판을 새로 채운다 (아무렇게나 깐다)
  m3Pool(b);
  b.g = new Array(b.R * b.C).fill(null);
  for (let i = 0; i < b.g.length; i++) b.g[i] = { s: m3Rand(b), id: ++b.id, fy };
  // 무기 종류마다 최소 1개는 나오게: 무작위 서로 다른 칸 하나씩을 그 종류로 정한다
  const idx = b.g.map((_, i) => i);
  for (let k = 0; k < b.pool.length && k < idx.length; k++) {
    const j = k + Math.floor(rndG() * (idx.length - k));
    [idx[k], idx[j]] = [idx[j], idx[k]];
    b.g[idx[k]].s = b.pool[k];
  }
  b.jw = null; b.sw = null;   // 판에 걸린 보스 능력 예고도 새 판과 함께 사라진다 (굳은 칸, 황금 블록도)
}
// 튜토리얼 (T50): 따로 하는 판 (기록 없음). 무기는 TUT.ws 고정, 첫 판은 TUT.grid (무기 칸 번호, 0행이 무기 바로 아래).
// 처음엔 어느 무기도 이어져 있지 않다. 가운데 블래스터: (1,2)를 위로 → 1개, (1,1)을 오른쪽으로 → 2개, (3,2)를 위로 → 3개 (TUT.moves).
// 왼쪽 둘·오른쪽 둘은 0행의 두 블록을 맞바꾸면 함께 켜진다. 웨이브 1은 보스 없이 짧게(spawn 초), 준비 시간 ready 초, 기지 체력은 1 아래로 안 내려간다
const TUT = { ws: ['shotgun', 'laser', 'blaster', 'pulse', 'tesla'], k: 2, part: 'heat', gold: 400, spawn: 25, ready: 20,
  grid: [1, 0, 3, 4, 3,  4, 2, 2, 1, 0,  0, 4, 1, 3, 4,  3, 1, 2, 0, 1,  4, 0, 4, 1, 0],
  moves: [{ i: 7, dx: 0, dy: -1 }, { i: 6, dx: 1, dy: 0 }, { i: 17, dx: 0, dy: -1 }] };
function tutGame(h) {
  newGame(h, 'pipe', TUT.ws);
  S.tut = 1;
  const b = S.m3; for (let i = 0; i < b.g.length; i++) b.g[i].s = TUT.ws[TUT.grid[i]];
  return S;
}
function m3New() {
  const b = { mode: 'pipe', R: 5, C: LANES, g: null, id: 0, ev: [] };
  m3Fill(b);
  return b;
}
// 이웃한 두 블록 맞바꾸기 (굳은 칸(석화체)은 안 바뀜. 망치 블록(i)을 석화체 돌(j) 쪽으로 밀면 돌이 깨진다. 같은 종류끼리도 바뀌어 블록에 붙은 부식·봉쇄·망령이 옮겨진다)
function m3Swap(i, j) {
  const b = S && S.m3; if (!b || S.over) return { ok: false };
  const N = b.C, n = b.R * N;
  if (i < 0 || j < 0 || i >= n || j >= n || Math.abs(Math.floor(i / N) - Math.floor(j / N)) + Math.abs(i % N - j % N) !== 1) return { ok: false };
  if (!b.g[i] || !b.g[j]) return { ok: false };
  if (gateLock()) return { ok: false, gate: true };   // 고집 불통
  const p = b.g[i], q = b.g[j];
  if (p.hm && q.st && (q.pt || q.sv)) {   // 망치를 석화체 돌·석판 쪽으로: 둘 다 제자리에서 원래 블록이 된다 (석판은 옮길 수 있는 석판 블록)
    const sl = q.sv && !q.svx ? 1 : 0; delete p.hm; delete q.st; delete q.pt; if (q.svx) { q.sv = q.svx; delete q.svx; } b.ev.push({ k: 'smash', i: j, from: i, sl });   // sl: 석판을 깸 (굳은 깬 석판은 석화체 돌로 보이니 0)
    return { ok: false, smash: true };
  }
  if (p.st || q.st) return { ok: false, stone: true };
  const x = b.g[i]; b.g[i] = b.g[j]; b.g[j] = x; return { ok: true };
}
function blkAt(b, k) { for (let i = 0; i < b.g.length; i++) if (b.g[i] && b.g[i][k] > 0) return i; return -1; }
function rustAt(b) { return blkAt(b, 'ru'); }   // 부식 블록이 있는 칸 (없으면 -1)
function sealAt(b) { return blkAt(b, 'sl'); }   // 봉쇄 블록이 있는 칸 (없으면 -1)
function ghostAt(b) { return blkAt(b, 'gh'); }  // 망령 블록이 있는 칸 (없으면 -1)
function rustWarnAt(b) { return blkAt(b, 'ruw'); }   // 부식 예고가 걸린 블록이 있는 칸 (없으면 -1)
function ghostWarnAt(b) { return blkAt(b, 'ghw'); }   // 망령 예고가 걸린 블록이 있는 칸 (없으면 -1)
// 부식·봉쇄·망령 블록을 걸 칸: 0행, 굳은 칸, 황금 블록, 이미 걸린 블록(망령 예고 포함)은 빼고, 켜진 무기와 이어진 블록이 있으면 그중에서 (없으면 아무 칸)
function boardPick(b, had) {   // had: 되도록 피할 블록 종류 (부식체)
  const ok = (i) => { const o = b.g[i]; return i >= b.C && o && !o.st && !o.rb && o.s !== 'gold' && !o.ru && !o.sl && !o.gh && !o.ghw && !o.ruw; };
  const on = new Set(); const need = pipeP().need; for (const [n, cells] of pipeLinks()) if (n >= need) for (const i of cells) if (ok(i)) on.add(i);
  let c = [...on].sort((x, y) => x - y);
  if (had && had.size) { const d = c.filter(i => !had.has(b.g[i].s)); if (d.length) c = d; else { c = []; for (let i = 0; i < b.g.length; i++) if (ok(i) && !had.has(b.g[i].s)) c.push(i); } }
  if (!c.length) for (let i = 0; i < b.g.length; i++) if (ok(i)) c.push(i);
  return c.length ? pick(c, rndS) : -1;
}
// 부식체·봉쇄체·망령체: 판에 하나만. 있는 동안(예고 포함)은 보스의 시계가 gap 에 머물고, 사라진 뒤 gap 초에 다시 건다.
// P.warn 이 있으면(망령체) 먼저 블록에 예고(키 k + 'w')를 걸고, 예고가 다 되면 bossStep 이 그 블록에 능력을 건다
function boardAb(e, dt, b, k, P, sound) {
  if (blkAt(b, k) >= 0 || (P.warn && blkAt(b, k + 'w') >= 0)) { e.abT = P.gap; return; }
  e.abT = (e.abT == null ? P.first : e.abT) - dt;
  if (e.abT > 0) return;
  e.abT = P.gap;
  if (bstats().blkCut >= 1) return;   // 전설 정화 필터: 봉쇄·망령 블록이 생기지 않음
  const i = boardPick(b); if (i < 0) return;
  castEv(b, e, i, k);
  if (P.warn) { b.g[i][k + 'w'] = P.warn; snd('alert'); return; }
  b.g[i][k] = P.dur * (1 - bstats().blkCut); b.ev.push({ k: BOARD_EV[k], i }); snd(sound);   // 정화 필터: 지속 감소
}
// 연결: 칸마다 [연결 수, 연결된 판 칸 번호들, 그중 황금 블록 수]. 무기 바로 아래 칸(0행)이 그 무기 종류일 때 거기서 상하좌우로 이어진 같은 종류 블록.
// 황금 블록(황금체)은 어느 무기 종류로도 친다. 굳은 칸(석화체)은 연결에 들지 않고 그 너머로 이어지지도 않는다
const PIPE = { need: 1, base: 0.5, step: 0.25 };
const PIPE_THICK = { need: 3, base: 1, step: 0.6 };   // 거래 굵은 물길: 3개부터 쏘고 3개면 보통, 하나 더 이을 때마다 +60% (T47h: 판 5개 이음으로 재서 +80% -> +60%)
// 지금 쓰는 연결 수치 (화면도 이것을 쓴다). 굵은 물길이면 PIPE_THICK, 고집 불통이면 더하는 몫 x2, 연장관(기지 파츠)은 그 위에 더한다.
// free: 정화 필터 (블록 3−free 개 이상 이으면 free 개 더 이은 것으로 침. 굵은 물길(need 3)에는 효과 없음)
function pipeP() {
  const P = hasPact('thick') ? PIPE_THICK : PIPE, bs = S && S.base ? bstats() : null;
  return { need: P.need, base: P.base, step: P.step * (hasPact('gate') ? PACT.gateStep : 1) + (bs ? bs.pipeStep : 0), free: bs && P.need < 3 ? bs.pipeFree : 0 };
}
// 이음 수 n 의 공격 속도 배수. FILT.b 0 = 정화 필터 안 A (3−free~2 개 이음의 감소만 없앰), 1 = 안 B (3−free 개부터 free 개 더 이은 것으로 침, 보류 2026-12-20. tools/filter_arena.js)
const FILT = { b: 0 };
function rateOf(n, P) {
  if (n < P.need) return 0;
  const on = P.free && n >= 3 - P.free, r = P.base + P.step * (n + (on && FILT.b ? P.free : 0) - P.need);
  return on && !FILT.b ? Math.max(1, r) : r;   // 안 A: 감소만 없앰 (보통 = 1)
}
function pipeLinks(b) {
  b = b || S.m3; const N = b.C, R = b.R, out = [];
  for (let k = 0; k < LANES; k++) {
    const w = S.slots[k], t = w && w.type, ok = (o) => !!o && !o.rb && (o.st ? o.sv === t : o.s === t || o.s === 'gold');   // 굳은 칸(석화체)과 잡석(도전 웨이브)은 이어지지 않고 그 너머로도 안 이어진다. 석판 각인기의 돌(o.sv = 무기 종류)은 그 종류에만 이어진다
    if (w && stats(w).roam) { out.push([0, [], 0, 1]); continue; }   // 유격 동력기 (T18): 판과 이어지지 않고 늘 켜져 있다 (네 번째 값)
    if (!w || !ok(b.g[k])) { out.push([0, [], 0]); continue; }
    const seen = new Set([k]), q = [k];
    while (q.length) {
      const i = q.pop(), r = Math.floor(i / N), c = i % N;
      for (const j of [r > 0 ? i - N : -1, r < R - 1 ? i + N : -1, c > 0 ? i - 1 : -1, c < N - 1 ? i + 1 : -1]) {
        if (j < 0 || seen.has(j) || !ok(b.g[j])) continue;
        seen.add(j); q.push(j);
      }
    }
    let au = 0, sv = 0; for (const i of seen) { if (b.g[i].sv) sv++; else if (b.g[i].s === 'gold') au++; }
    out.push([seen.size + sv * (SLAB_N - 1), [...seen], au]);   // 석판 각인기의 돌은 하나를 SLAB_N 개로 센다
  }
  return out;
}
function pipeRate(n) { return rateOf(n, pipeP()); }
// 물길 잔류 (정화 필터, 2026-12-20): 이음이 줄거나 끊겨도 pipeHold 초 동안 이전 공격 속도. 웨이브 중 한 걸음마다 부름 (dt 0 이면 읽기만, 화면용)
// w.prV = 붙잡은 값, w.prT = 남은 시간. 지금 값이 붙잡은 값 이상이면 그 값으로 다시 붙잡는다
function linkRate(w, n, dt) {
  const r = pipeRate(n), T = S && S.base ? bstats().pipeHold : 0;
  if (!T) return r;
  if (!(r < (w.prV || 0))) { if (dt) { w.prV = r; w.prT = T; } return r; }
  if (dt) w.prT = (w.prT || 0) - dt;
  if (!(w.prT > 0)) { if (dt) { w.prV = r; w.prT = T; } return r; }
  return w.prV;
}
// 병주고 약주고: 새 판에 만능(황금) 블록과 돌을 놓는다. 황금은 아무 칸, 돌은 0행과 황금 칸을 뺀 칸 (판을 깔 때라 부식·봉쇄·망령 블록은 아직 없지만 빼고 고른다)
function mixedPut(b) { boardPut(b, PACT.mixGold, PACT.mixStone); }
// 석판 각인기 (T18): 새 판에서 다른 종류 블록 몇 개를 무작위로 골라 그 무기 종류의 돌(o.st, o.sv = 종류)로 바꾼다(그 종류 블록이 늘어남). 0행·황금·돌은 뺀다 (사용자 2026-12-08: 예전엔 그 종류 블록부터 골라 이음이 늘지 않았음)
// 돌마다 석화체처럼 망치 블록이 하나 생긴다(돌을 다 놓은 뒤에. 사용자 2026-12-15: 멀리 생긴 돌을 깨서 옮겨 잇게)
function slabPut(b) {
  const put = [];
  for (const w of S.slots) {
    const n = w ? stats(w).slab : 0; if (!n) continue;
    const c = [];
    for (let i = b.C; i < b.g.length; i++) { const o = b.g[i]; if (o && !o.st && !o.rb && !o.hm && o.s !== 'gold' && o.s !== w.type) c.push(i); }
    for (let k = 0; k < n && c.length; k++) { const i = c.splice(Math.floor(rndG() * c.length), 1)[0], o = b.g[i]; o.st = 1; o.sv = w.type; o.s = w.type; put.push(i); }
  }
  for (const i of put) hammerPut(b, i, rndG);
}
// 정렬 장치 (기지 증강, T33m, 사용자 2026-12-13): 새 판의 옮길 수 있는 블록(돌은 빼고)을 다시 놓아 무기들의 연결이 가장 좋게 한다.
// 점수 = 무기마다 공격 속도 배수(pipeRate)의 합, 그다음 이음 수 합, 그다음 빠진 블록이 제 덩어리(이음이 없는 무기는 그 무기 바로 아래 칸)에 가까운 쪽.
// 담금질 (2026-12-19): 두 칸 맞바꾸기를 iters 번, 처음에는 나빠지는 것도 받아(온도 t0 -> t1) 고개를 넘고 점점 좋아지는 것만 받는다. 섞어서 다시 하기를 rounds 번,
// 넘을 수 없는 점수(무기마다 제 종류와 황금 블록을 모두 이음)에 닿으면 멈추고, 마지막에 더 오르지 않을 때까지 맞바꾸기. 난수는 rndG 로 한 번 심은 자기 난수.
// 예전 언덕 오르기는 한 번 내려갔다 올라야 하는 판(빠진 블록을 덩어리 옆으로 옮기면 그 칸 블록이 끊김, 황금 블록을 여러 덩어리 사이에 두어 함께 세기)에서 멈췄다.
// 오래 담금질한 결과보다 모자란 판 (판 60개, 예전 -> 지금): 보통 7% -> 0, 황금 블록 2개 48% -> 0, 석판 17% -> 0, 굵은 물길 3% -> 2%, 병주고 약주고 52% -> 7% (이음 1개 차).
// 채점은 pipeLinks 와 같은 규칙을 칸 배열로 센다. PC 에서 보통 판 약 8ms, 황금 블록 판 약 30ms
const ALIGN = { iters: 3000, rounds: 10, t0: 40, t1: 0.3 };
function boardAlign(b) {
  const N = b.C, R = b.R, L = b.g.length, P = pipeP(), G = 98, X = -1, tid = {}, ws = [];
  for (let k = 0; k < LANES; k++) { const w = S.slots[k]; if (w && !stats(w).roam) ws.push(k, tid[w.type] != null ? tid[w.type] : (tid[w.type] = Object.keys(tid).length)); }
  if (!ws.length) return;
  const T = Object.keys(tid).length, ty = new Int8Array(L), wt = new Int8Array(L), ob = b.g.slice(), mv = [];
  for (let i = 0; i < L; i++) {   // 칸마다 종류 번호(황금 G, 이어지지 않음 X)와 이음 수(석판 SLAB_N)
    const o = b.g[i]; wt[i] = o && o.sv ? SLAB_N : 1;
    ty[i] = !o || o.rb ? X : o.st ? (o.sv && tid[o.sv] != null ? tid[o.sv] : X) : o.s === 'gold' ? G : tid[o.s] != null ? tid[o.s] : X;
    if (o && !o.st) mv.push(i);
  }
  const rate = (n) => rateOf(n, P);
  const nb = new Int8Array(L * 4).fill(-1), dm = new Int8Array(L * L);   // 이웃 칸, 칸 사이 거리
  for (let i = 0; i < L; i++) {
    const r = (i / N) | 0, c = i % N; if (r > 0) nb[i * 4] = i - N; if (r < R - 1) nb[i * 4 + 1] = i + N; if (c > 0) nb[i * 4 + 2] = i - 1; if (c < N - 1) nb[i * 4 + 3] = i + 1;
    for (let j = 0; j < L; j++) dm[i * L + j] = Math.abs(r - ((j / N) | 0)) + Math.abs(c - j % N);
  }
  const mark = new Int32Array(L), inA = new Int32Array(L), stk = new Int8Array(L), AC = L * LANES, anc = new Int8Array(T * AC), an = new Int32Array(T); let stamp = 0, aSt = 0;
  const score = () => {   // 덩어리 칸은 anc (종류마다), 이음이 없는 무기는 그 바로 아래 칸
    let r = 0, n = 0; aSt++; an.fill(0);
    for (let q = 0; q < ws.length; q += 2) {
      const k = ws[q], t = ws[q + 1], o = t * AC;
      if (ty[k] !== t && ty[k] !== G) { anc[o + an[t]++] = k; continue; }
      const s0 = ++stamp; let top = 0, c = 0; mark[k] = s0; stk[top++] = k;
      while (top) {
        const i = stk[--top]; c += wt[i]; inA[i] = aSt; anc[o + an[t]++] = i;
        for (let z = i * 4, z1 = z + 4; z < z1; z++) { const j = nb[z]; if (j >= 0 && mark[j] !== s0 && (ty[j] === t || ty[j] === G)) { mark[j] = s0; stk[top++] = j; } }
      }
      r += rate(c); n += c;
    }
    let d = 0;
    for (let i = 0; i < L; i++) {   // 빠진 블록은 제 덩어리까지의 거리만큼 깎아, 멀리 떨어진 블록도 한 칸씩 다가오게 한다
      const y = ty[i]; if (y === X || inA[i] === aSt) continue;
      let m = 99; const di = i * L;
      for (let t = y === G ? 0 : y, t1 = y === G ? T : y + 1; t < t1; t++) for (let z = t * AC, z1 = z + an[t]; z < z1; z++) { const v = dm[di + anc[z]]; if (v < m) m = v; }
      d += m;
    }
    return r * 100 + n * 10 - d;
  };
  const sw = (i, j) => { let x = ty[i]; ty[i] = ty[j]; ty[j] = x; x = wt[i]; wt[i] = wt[j]; wt[j] = x; const o = ob[i]; ob[i] = ob[j]; ob[j] = o; };
  const same = (i, j) => ty[i] === ty[j] && wt[i] === wt[j];
  let sd = (rndG() * 4294967296) >>> 0;
  const rnd = () => { sd = (sd + 0x6D2B79F5) >>> 0; let z = sd; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
  let ub = 0;   // 넘을 수 없는 점수: 무기마다 제 종류와 황금 블록을 모두 이었을 때. 닿으면 더 볼 것이 없다 (황금 블록이 없는 판은 대개 여기서 끝남)
  for (let q = 0; q < ws.length; q += 2) { let c = 0; for (let i = 0; i < L; i++) if (ty[i] === ws[q + 1] || ty[i] === G) c += wt[i]; ub += rate(c) * 100 + c * 10; }
  let cur = score(), best = cur, bo = ob.slice(), bt = ty.slice(), bw = wt.slice();
  const M = mv.length, A = ALIGN, k1 = Math.log(A.t1 / A.t0) / A.iters;
  for (let rd = 0; rd < A.rounds && best < ub - 1e-9; rd++) {
    if (rd) { for (let k = M - 1; k > 0; k--) sw(mv[k], mv[(rnd() * (k + 1)) | 0]); cur = score(); }   // 판마다 섞어서 처음부터
    for (let it = 0; it < A.iters && M > 1 && best < ub - 1e-9; it++) {
      const i = mv[(rnd() * M) | 0], j = mv[(rnd() * M) | 0]; if (i === j || same(i, j)) continue;
      sw(i, j); const sc = score();
      if (sc >= cur || rnd() < Math.exp((sc - cur) / (A.t0 * Math.exp(k1 * it)))) { cur = sc; if (sc > best) { best = sc; bo = ob.slice(); bt = ty.slice(); bw = wt.slice(); } }
      else sw(i, j);
    }
  }
  for (let i = 0; i < L; i++) { ob[i] = bo[i]; ty[i] = bt[i]; wt[i] = bw[i]; }
  cur = best;
  for (let up = true; up;) {   // 마무리: 가장 크게 오르는 맞바꾸기를 더 오르지 않을 때까지
    up = false; let bi = -1, bj = -1, top = cur;
    for (let x = 0; x < M; x++) for (let y = x + 1; y < M; y++) {
      const i = mv[x], j = mv[y]; if (same(i, j)) continue;
      sw(i, j); const sc = score(); sw(i, j);
      if (sc > top) { top = sc; bi = i; bj = j; }
    }
    if (bi >= 0) { sw(bi, bj); cur = top; up = true; }
  }
  b.g = ob;
}
function boardPut(b, nGold, nStone, nRubble) {   // 만능 주형(기지 파츠)도 이것으로 황금 블록을 놓는다. 잡석(도전 웨이브)도 0행과 황금·돌 자리는 피해 놓는다
  const free = (i) => { const o = b.g[i]; return !!o && !o.st && !o.rb && !o.hm && !o.sv && o.s !== 'gold' && !o.ru && !o.sl && !o.gh && !o.ghw && !o.ruw; };
  const take = (from, n, f) => { const c = []; for (let i = from; i < b.g.length; i++) if (free(i)) c.push(i); for (let k = 0; k < n && c.length; k++) f(b.g[c.splice(Math.floor(rndG() * c.length), 1)[0]]); };
  take(0, nGold, (o) => { o.s = 'gold'; });
  take(b.C, nStone, (o) => { o.st = 1; });
  if (nRubble) take(b.C, nRubble, (o) => { o.rb = 1; });
}

/* ---------- 정비 시간 (연결 모드에서만 S.prep 이 생긴다) ---------- */
// 웨이브는 적이 다 나오고(PREP.spawnT) 모두 쓰러지면(보스 예고, 떨어진 보급 상자는 빼고) 끝난다. 그 뒤 정비 시간(시간 제한 없음, 2026-11-28),
// '다음 웨이브'를 누르면 다음 웨이브. 웨이브 중에는 무기·인벤토리 옮기기만 된다(화면이 막는다).
// 난이도는 웨이브마다 한 단계씩 오른다 (T12 O1): 웨이브 n 은 예전 식(연속 등장)의 [span(n-1), span·n) 초 구간을 그대로 옮긴 것이다.
// 그 구간의 적 가운데 fill 몫이 spawnT 초 동안 고르게 나온다 (fill = spawnT / span 이라 초당 밀도는 예전 연속 등장과 같다). 재화는 gk 가 맞춰 fill 과 상관없이 구간 전체 몫이다. 웨이브 안에서는 난이도 시간이 고정이고,
// 그 값은 구간 가운데 span(n-1) + span/2 다 (예전 연속 등장에서 그 구간에 나온 적의 평균 등장 시각, 예전 웨이브가 세기를 정하던 시점도 구간 가운데).
// 적 체력, 처치 재화, 웨이브 세기와 종류 가중치, 기지 피해 배수, 황금체·보급 상자 재화가 이 값을 쓴다. 정비 시간과 실제 흐른 시간은 난이도와 무관하다.
// T53b1 (사용자 2026-12-22): 웨이브 90 -> 60초. spawnT 90 -> 60, fill 1 -> 2/3, bossAt 45 -> 30. span 은 웨이브 하나가 맡는 '난이도 시간'이라 90 그대로 (웨이브 번호마다의 적 체력·재화가 그대로).
//   보스 체력과 능력 주기는 그대로 둔다: 보스가 걸어오는 시간은 웨이브 길이와 상관없다. 시험장(tools/tempo.js)에서 보스 시각 15·20·30초는 차이가 없고, 전체는 적이 줄어 약 8~15% 쉬워짐 (T53d 에서 맞춤)
// fill: 웨이브 세기 배수. 예전 방식의 CFG.waveFill(1.2)은 12초에 몰아 나오고 8초 쉬는 구조를 봇에 맞춘 보정이라 쓰지 않는다 (고르게 나오면 연속 등장과 같으니 1)
// ready: 웨이브 시작 전 준비 시간 (T17e, 사용자 결정 2026-12-01: 3초 → 2026-12-05: 5초, 배속과 상관없이 실제 시간, 일시정지면 멈춤, '바로 시작'으로 건너뜀).
//   그동안 적이 나오지 않고 웨이브 시계(S.wt)도 멈춰 보스 시각·웨이브 막대는 준비 뒤부터, 플레이 시간에도 들지 않는다(정비 시간 P.rest 에 더함). 남은 시간 P.rdy
//   웨이브가 오르면 짧아진다 (사용자 결정 2026-12-05): 웨이브 1 은 ready0 초, 웨이브 readyN 부터 ready 초, 그 사이는 고르게
const PREP = { spawnT: 60, span: 90, fill: 2 / 3, bossAt: 30, ready0: 12, ready: 5, readyN: 10 };
// 도전 웨이브 (T11④, 사용자 결정 2026-12-02, 연결 모드만): 피해 없이 막은 웨이브가 streak 개 이어지면 p 확률로 다음 웨이브를 시작할 때 제안(조건 2개 중 하나만 보임, wait 초 안에 안 고르면 보통 웨이브, 2026-12-03). 받으면 그 웨이브 n 이 도전(준비 시간이 연출만큼 rdyUp 초 길고, 그동안 조건을 다 보임):
// 난이도 수치가 웨이브 n+up 것(tD)이고 조건이 얹힌다. 막으면 웨이브가 skip 만큼 넘어가고(n -> n+skip) 건너뛴 웨이브의 보상은 뒷면 카드 cards(종류별 개수) 중 pick 장.
// 카드 등급마다 장수 cards[일반·희귀·영웅·전설], 재화 카드 = 웨이브 card0(일반)·card1(희귀) 개치, 전설 카드가 도전 파츠일 확률 spP (T25, chalReward). 값은 모두 여기 한곳 (테스트 수치 조절 '도전' 묶음)
// T47f(사용자 2026-12-17): 조건마다 세기가 조건 평균 ±10% (시험장 tools/chal_cand.js·ctab.js). 급습 60초 → 30초 + 일반 적 속도 x0.5(적 수는 그대로: 몰려오는 컨셉), 선봉 보스 체력 x1.5(일찍 나오기만 하면 조건 없을 때보다 쉬움), 잡석 4 → 3
// T53b1(60초 웨이브): 급습 30초 → 20초·속도 x0.5 → x0.65, 밀물 20초 → 13초, 선봉 -30초 → -20초(최소 5). 60초에 급습 x0.5 는 평균의 0.80배로 약했음
// 조건: rush 급습(적이 rush 초 동안, 일반 적 이동 속도 x rushSpd, 보스 시각도 같은 비율로 당김), tide 밀물(적의 tideShare 몫이 마지막 tide 초에), van 선봉(보스 시각 -van 초, 최소 vanMin, 보스 체력 x vanHp), regen 재생(regenDelay 초 안 맞으면 초당 regenRate),
//   resist 저항(둔화·얼림·기절·밀치기 x resist), guard 호위대(보스가 나올 때 대형 적 guard 마리), rubble 잡석(웨이브 시작 판에 잡석 블록 rubble 개). 급습·밀물·선봉은 같은 묶음('time')이라 둘이 함께 걸리지 않는다
const CHAL = { p: 0.3, streak: 3, wait: 15, rdyUp: 2, up: 2, skip: 3, card0: 0.4, card1: 0.8, spP: 0.5, cards: [4, 3, 2, 1], pick: 3,
  rush: 20, rushSpd: 0.65, tide: 13, tideShare: 0.5, van: 20, vanMin: 5, vanHp: 1.5, regenDelay: 3, regenRate: 0.05, resist: 0.5, guard: 4, rubble: 3 };
const CHAL_C = {   // desc 는 화면에서 HTML 로 넣는다 (효과 둘이면 <br> 로 줄을 나눔)
  raid:   { name: '급습', g: 'time', get desc() { return `적이 ${CHAL.rush}초 동안 떼 지어 나옵니다<br>적 이동 속도 ${Math.round((CHAL.rushSpd - 1) * 100)}%`; } },
  tide:   { name: '밀물', g: 'time', get desc() { return `적의 ${Math.round(CHAL.tideShare * 100)}%가 마지막 ${CHAL.tide}초에 나옵니다`; } },
  van:    { name: '선봉', g: 'time', get desc() { return `보스가 ${CHAL.van}초 일찍 나옵니다<br>보스 체력 +${Math.round((CHAL.vanHp - 1) * 100)}%`; } },
  regen:  { name: '재생', get desc() { return `적이 ${CHAL.regenDelay}초 맞지 않으면 체력을 되찾습니다`; } },
  resist: { name: '저항', get desc() { return `적이 둔화·얼림·기절·밀치기를 ${Math.round((1 - CHAL.resist) * 100)}% 덜 받습니다`; } },
  guard:  { name: '호위대', get desc() { return `보스와 함께 대형 적 ${CHAL.guard}마리가 나옵니다`; } },
  rubble: { name: '잡석', get desc() { return `블록판에 어느 무기와도 이어지지 않는 잡석 ${CHAL.rubble}개가 생깁니다`; } },
};
const CHAL_IDS = Object.keys(CHAL_C);
const chHas = (id) => !!(S && S.ch && S.ch.c.indexOf(id) >= 0);   // 지금 도전 웨이브에 이 조건이 걸려 있나
function chRes() { return S.ch && S.ch.c.indexOf('resist') >= 0 ? CHAL.resist : 1; }   // 저항: 적이 받는 둔화 세기·얼림과 기절 시간·밀치기 거리에 곱한다 (도전 웨이브가 아니면 1)
let rdyK = 1;   // 준비 시간이 게임 시간 1초에 줄어드는 양 (화면이 1/배속으로 맞춰 실제 시간으로 흐르게 한다. 도구는 1)
function readyScale(k) { rdyK = k > 0 ? k : 1; }
function readyBase(n) { return PREP.ready + (PREP.ready0 - PREP.ready) * Math.max(0, 1 - (Math.max(1, n) - 1) / (PREP.readyN - 1)); }   // 웨이브 n 의 준비 시간
function readyT() { if (S.tut) return TUT.ready; return readyBase(S.wn) + (S.ch ? CHAL.rdyUp : 0) + (hasPact('gate') ? PACT.gateReady : 0); }   // 이번 준비 시간 (고집 불통이면 더 길다)
function rapidStep(dt) {   // 급류: 웨이브 중(준비 시간 뒤) rapidEvery 초마다 판의 한 줄을 예고한다 (교란체 예고가 걸려 있으면 이번은 거른다)
  const b = S.m3; if (!b) return;
  S.rpT = (S.rpT == null ? PACT.rapidEvery : S.rpT) - dt;
  if (S.rpT > 0) return;
  S.rpT += PACT.rapidEvery;
  if (!b.jw) { b.jw = { rows: [Math.floor(rndS() * b.R)], t: AB_WARN, rp: 1 }; snd('alert'); }
}
// 고집 불통: 준비 시간이 끝난 웨이브 중에는 판의 블록을 옮길 수 없다
function gateLock() { const P = S && S.prep; return hasPact('gate') && !!P && P.phase === 'wave' && !(P.rdy > 0); }
function readyGo() {   // 바로 시작: 준비 시간을 건너뛴다
  const P = S && S.prep; if (!P || P.phase !== 'wave' || !(P.rdy > 0)) return false;
  P.rdy = 0; snd('wave'); return true;
}
function tD() { return S.prep ? PREP.span * (Math.max(1, S.wn) - 0.5 + (S.ch ? CHAL.up : 0)) : S.t; }   // 도전 웨이브: 웨이브 n + CHAL.up 것 (번호 표시는 n 그대로)
function playT() { return S.t - (S.prep ? S.prep.rest : 0); }   // 기록의 플레이 시간: 정비 시간은 빼고 웨이브 중에 흐른 시간만 (사용자 결정 2026-11-29)
const spawnT = () => S.prep ? (chHas('raid') ? CHAL.rush : PREP.spawnT) : CFG.waveSpawnT;   // 웨이브 하나에서 적이 나오는 시간 (도전 웨이브 급습은 짧다)
// 배속 추천 (T13d, 연결 모드): 적이 쉽게 쓰러지는 동안 화면이 2배를 권한다. 웨이브 시계(S.wt, 게임 시간)로 재서 배속과 상관없고 난수를 쓰지 않는다.
// 조건 둘 (사용자와 정함 2026-11-28, 같은 날 ②를 고쳤다): ① 최근 win 초 동안 기지 피해 없음 ② 그 동안 쓰러진 일반 적(보스, 상자 제외) 중 처음 맞고 hit 초 안에 쓰러진 적(한 방에 쓰러진 적 포함)이 n명 이상
// ("맞으면 바로 쓰러진다" = 화력이 남는다. 사거리에 들기 전 시간은 세지 않으니 무기 사거리와 상관없다).
// 재는 방법: 이번 웨이브 안의 최근 win 초만 보므로 웨이브 시작 win 초 뒤부터.
// 다른 안(나타나서 쓰러지기까지, 무기가 노릴 적 없이 쉰 시간 비율, 헛쓴 피해 비율)은 사거리 짧은 팀·긴 팀·산성 팀 중 하나에서 갈리지 않았다 (docs/tasks.md 의 T13d).
// show: 화면에 떠 있는 시간(초, 눌리지 않으면 사라지고 그 웨이브에는 다시 뜨지 않는다. ui spdSync)
const SPD_TIP = { win: 20, n: 8, hit: 1, show: 10, keep: 64 };   // keep: 처치 기록을 남기는 수 (고리 배열)
function tipLog(e) {   // 처치 기록: [웨이브 시각, 처음 맞고 쓰러지기까지] 를 이어 붙인 배열
  const L = S.kl || (S.kl = []);
  L.push(S.wt, e.f0 >= 0 ? S.t - e.f0 : 0);
  if (L.length > SPD_TIP.keep * 2) L.splice(0, L.length - SPD_TIP.keep * 2);
}
function spdTip() {
  const P = S && S.prep, wv = S && S.wave, L = S && S.kl, T = SPD_TIP;
  if (!P || P.phase !== 'wave' || !wv || S.over || !L || S.wt - wv.t0 < T.win) return false;
  const from = S.wt - T.win;
  if (S.lkW != null && S.lkW >= from) return false;                    // ① 기지 피해 없음
  let q = 0;
  for (let i = L.length - 2; i >= 0 && L[i] >= from; i -= 2) if (L[i + 1] <= T.hit) q++;
  return q >= T.n;                                                      // ② 맞고 1초 안에 쓰러진 적이 8마리 이상
}
// 웨이브 기록 (T16c): 정비 화면에 지난 웨이브의 걸린 시간(플레이 시간), 처치, 받은 재화(가진 재화의 차, 웨이브 중에는 쓸 곳이 없다), 받은 피해. 시작 때 값을 넣고 막을 때 차로 바꾼다
function waveRec() { S.wr = { n: S.wn, t: playT(), k: S.kills, g: S.gold, d: 0, done: false }; }
function prepGo() {   // 다음 웨이브 시작
  const P = S && S.prep; if (!P || P.phase !== 'rest' || S.over || S.pendingAug || S.augQ) return false;   // 증강을 고르는 중(무기 교체 뒤 차례 포함)에는 시작하지 않는다
  if (S.chRw && !S.chRw.done) return false;                       // 도전 보상 카드를 다 고르기 전에는 시작하지 않는다 (증강처럼)
  S.chRw = null;
  if (S.chOff) { if (chalOpen()) return false; S.chOff.t = CHAL.wait; snd('dare'); return true; }   // 도전 제안이 있으면 먼저 묻는다 (chalAnswer 가 웨이브를 연다)
  return waveGo();
}
function chalOpen() { const P = S && S.prep; return !!P && P.phase === 'rest' && !S.over && !!S.chOff && S.chOff.t > 0; }   // 도전 제안을 묻고 있나
// 도전 제안에 답한다: 받으면 이번 웨이브(n = S.ch.n)가 도전, 아니면(시간이 다 되어도) 보통 웨이브
function chalAnswer(yes) {
  if (!chalOpen()) return false;
  S.ch = yes === true ? { c: S.chOff.c.slice(), n: S.wn + 1 } : null; S.chOff = null;
  return waveGo();
}
function waveGo() {
  const P = S.prep;
  P.phase = 'wave'; S.wEnd = S.wt; startWave();
  S.invDirty = true; S.slotDirty = true; P.rdy = readyT(); S.rpT = PACT.rapidEvery;
  waveRec();
  if (S.m3) {   // 판도 새로 (정비 때 무기가 바뀌었을 수 있다). 병주고 약주고: 만능 블록과 돌, 만능 주형: 만능 블록
    const b = S.m3; m3Fill(b, -b.R - 0.5); if (hasPact('mixed')) mixedPut(b);
    const n = bstats().mold + (S.pch || 0); if (n) boardPut(b, n, 0);   // 만능 주형, 황금 블록 주머니
    S.pch = 0;
    slabPut(b);
    if (chHas('rubble')) boardPut(b, 0, 0, CHAL.rubble);   // 잡석 (황금·돌을 놓은 뒤라 그 자리는 피한다)
    if (bstats().align) boardAlign(b);   // 정렬 장치 (기지 증강, T33m): 가장 잘 이어진 배치로
  }
  S.wallN = bstats().wall;   // 철벽 문장: 이번 웨이브에 막을 수
  for (const w of S.slots) if (w) { w.chg = 0; w.qT = 0; w.qSig = null; w.prV = 0; w.prT = 0; w.rp = 0; w.gdF = 1; w.gdB = 0; if (S.agM) S.agM.length = 0; if (w.cb || w.cbT) { w.cb = 0; w.cbT = 0; dirty(w); } }   // 방호막은 웨이브마다 다시 가득   // 충전 코일·순발 회로·사신의 서약은 웨이브마다 처음부터
  return true;
}
function prepStep(dt) {
  const P = S.prep;
  if (P.phase === 'rest') {
    P.rest += dt;                          // 정비는 시간 제한이 없다. '다음 웨이브'를 눌러야 시작한다
    if (chalOpen()) {                      // 도전 제안: 실제 시간 CHAL.wait 초 안에 안 고르면 보통 웨이브
      const O = S.chOff, t0 = O.t; O.t = Math.max(1e-6, O.t - dt * rdyK);
      if (O.t <= 1e-6) chalAnswer(false); else if (O.t < 5 && Math.ceil(O.t) < Math.ceil(t0)) snd('tick');
    }
    return;
  }
  if (!S.wave) { S.wEnd = S.wt; startWave(); waveRec(); P.rdy = readyT(); S.rpT = PACT.rapidEvery; }   // 첫 웨이브도 준비 시간부터
  if (P.rdy > 0) {                         // 준비 시간: 적이 나오지 않고 웨이브 시계도 멈춘다 (플레이 시간에도 안 듦)
    P.rest += dt; const r0 = P.rdy; P.rdy = Math.max(0, P.rdy - dt * rdyK);
    if (P.rdy <= 0) snd('wave'); else if (Math.ceil(P.rdy) < Math.ceil(r0)) snd('tick');
    return;
  }
  const wv = S.wave;
  S.wt += dt;
  if (hasPact('rapid')) rapidStep(dt);
  const sT = wv.sT || PREP.spawnT, el = S.wt - wv.t0;   // sT: 이 웨이브에서 적이 나오는 시간 (급습이면 짧다. 예전 저장은 sT 가 없다)
  if (el < sT) S.spawnAcc += (wv.tide && el >= wv.tide.at ? wv.tide.rate : wv.rate) * dt;   // 밀물: 마지막 몇 초는 따로 몰려 나온다
  while (S.spawnAcc >= 1) { S.spawnAcc -= 1; waveSpawn(wv); }
  if (wv.bq.length && !S.pendingBoss && S.wt - wv.t0 >= wv.bq[0] - WARN_T) {   // 보스: 예고(WARN_T초)가 끝나는 때가 bq 의 시각
    const i = (wv.bt ? wv.bt.length : 1) - wv.bq.length; wv.bq.shift(); spawnBoss(null, i > 0);
    S.pendingBoss.wb = wv.n * 10 + i;      // 웨이브 막대의 몇 번째 보스인지 (화면용. 나타나면 적에게 옮긴다)
    if (hasPact('hunt')) S.pendingBoss.hn = i + 1;   // 사냥철 (T47g): 이 웨이브의 몇 번째 보스 (마지막만 보상)
  }
  if (el >= sT && !wv.bq.length && !S.pendingBoss && !S.enemies.some(e => !e.dead && !e.cr)) {   // 웨이브를 막았다: 정비 시간
    P.phase = 'rest'; P.up = 0; S.invDirty = true; S.slotDirty = true; snd('clear');
    if (S.m3 && S.m3.jw && S.m3.jw.rp) S.m3.jw = null;   // 급류 예고는 웨이브와 함께 끝난다
    if (S.wr && !S.wr.done) { const r = S.wr; r.done = true; r.t = playT() - r.t; r.k = S.kills - r.k; r.g = Math.max(0, S.gold - r.g); }   // 기록 마감 (이자는 빼고)
    // 도전 웨이브였으면 웨이브가 넘어간다 (S.wn 이 CHAL.skip - 1 만큼 오른다. 번호 표시는 막은 웨이브 n = S.wr.n). 장기전은 넘어간 웨이브 몫까지 센다 (이자는 한 번, T47g). 난이도 수치는 넘기기 전과 같다(tD 는 n + up 것)
    const dn = S.wn, nw = S.ch ? CHAL.skip : 1;
    if (S.ch) { S.wn += nw - 1; S.ch = null; if (S.wr) S.wr.ch = 1; }
    if (hasPact('interest')) { const v = Math.floor(Math.min((S.bank || 0) * PACT.intrRate, waveGold() * PACT.intrCap)); S.bank = (S.bank || 0) + v; S.intr = { n: dn, v }; }   // 이자 (T47g, T48 통장): 통장 재화로, 막으면 통장에 붙음(웨이브 중에는 통장이 그대로). 도전 웨이브도 한 번   // 이자: 화면은 '웨이브 N 막음' 아래에 (예전 방식은 정비가 없어 이자도 없다)
    if (hasPact('long')) { S.longK = (S.longK || 0) + nw; pactDirty(); }   // 장기전: 막은 웨이브 수   // 화면은 판이 가라앉은 뒤 인벤토리로 바뀐다 (ui prepSync)
    chalAfter(dn, nw > 1);
    if (S.tut) S.gold = Math.max(S.gold, TUT.gold);   // 튜토리얼: 적을 놓쳤어도 파츠를 사고 강화할 수 있게
    shopRoll(true);
  }
}
// 웨이브를 막은 뒤 도전 웨이브의 일: 도전을 막았으면 카드 보상, 연속 수를 세고 다음 웨이브에 도전을 제안한다
function chalAfter(dn, was) {
  if (was) chalReward();
  S.chS = S.wr && S.wr.d > 0 ? 0 : (S.chS || 0) + 1;   // 피해 없이 막은 웨이브가 이어진 수 (도전 웨이브도 한 웨이브)
  let off = false;
  if (!S.chLast && S.chS >= CHAL.streak && rndG() < Math.max(CHAL.p, bstats().chalP)) {   // 도전자의 인장: 확률이 오른다
    S.chOff = { c: chalConds(subG()), t: 0 }; off = true; }   // t: 묻는 중 남은 시간 (다음 웨이브를 누르면 CHAL.wait)
  if (bstats().clean) bdirty();                       // 무결점 훈장: 이어진 수가 바뀌었다
  S.chLast = off;                                       // 제안이 뜬 바로 다음 정비에는 굴리지 않는다 (받았든 넘겼든)
}
// 다음 웨이브에 천칭이 나올 차례인가 (보스를 정하는 아이템이 못 쓰는 때. 도전 제안과는 상관없다, 사용자 2026-12-16. 천칭은 웨이브의 기본 보스 하나만 센다. 사냥철의 둘째 보스는 세지 않는다)
function chalScaleNext() { return !!S.dT || (S.bossN + 1) % SCALE_EVERY === 0; }
// 조건 2개를 고른다 (r: 난수열, pre: 미리 정한 것). 같은 묶음(시간)은 둘이 함께 걸리지 않는다
function chalConds(r, pre) {
  const out = []; for (const id of pre || []) if (CHAL_C[id] && out.indexOf(id) < 0 && !out.some((o) => CHAL_C[o].g && CHAL_C[o].g === CHAL_C[id].g)) out.push(id);
  const pool = CHAL_IDS.filter((id) => out.indexOf(id) < 0);
  while (out.length < 2 && pool.length) {
    const id = pool.splice(Math.floor(r() * pool.length), 1)[0];
    if (!out.some((o) => CHAL_C[o].g && CHAL_C[o].g === CHAL_C[id].g)) out.push(id);
  }
  return out.slice(0, 2);
}
// 도전 웨이브를 막은 보상: 뒷면 카드 10장 (T25). 카드 등급 q: 일반 4 · 희귀 3 · 영웅 2 · 전설 1, 섞은 순서.
// 재화 카드의 값은 웨이브 재화 CHAL.card0(일반)·card1(희귀) 개치. 조각 카드 자리는 파츠 금고 (T53b2: 일반 보급형 ITEM.pbox 개, 희귀 특제형 ITEM.sbox 개)
// 전설은 CHAL.spP 확률로 도전 파츠, 아니면 전설 아이템. 파츠와 아이템은 보스 보상처럼 S.drops 로
// 등급 값(웨이브 재화 몇 개치) 0.4 / 0.8 / 1.6 / 3.2, 3장 기대 약 3.2 (2026-12-16 사용자와 다시 맞춤, docs/tasks.md T43). 아이템 값: 승급석 0.19 · 황금 블록 0.1 · 신호탄 1.0 · 꾸러미 금고 0.9
//   · 재선택권 2.0 · 거래 티켓 1.8 · 수배서 2.3 · 파츠 금고·도전 파츠 2.8 · 황금 티켓 3.3 (파츠 하나 = 생성 약 5.5번, 전설 ≈ 1.9, 보스·도전 파츠는 그 1.5배)
const CARD_POOL = [['g', 'pbox', 'stone', 'pouch'], ['g', 'sbox', 'stone', 'pouch', 'flare', 'safe'], ['stone', 'reaug', 'deal', 'wanted'], ['vault', 'gold', 'stone']];
function chalReward() {
  const rg = subG(), cards = [];
  const make = (id, q) => {
    if (id === 'g') return { k: 'g', q, v: Math.round((q ? CHAL.card1 : CHAL.card0) * waveGold()) };
    return { k: 'i', q, items: [mkItem(id, q)] };
  };
  for (let q = 0; q < 3; q++) {                       // 같은 등급 안에서는 되도록 서로 다른 것
    let pool = [];
    for (let i = 0; i < CHAL.cards[q]; i++) { if (!pool.length) pool = CARD_POOL[q].slice(); cards.push(make(pool.splice(Math.floor(rg() * pool.length), 1)[0], q)); }
  }
  for (let i = 0; i < CHAL.cards[3]; i++) cards.push(rg() < CHAL.spP ? { k: 'p', q: 3, items: [spSwap(newPart(true, rg, 3), rg, (id) => PARTS[id].sp === 'chal', SP_LEGEND.chal)] } : make(pick(CARD_POOL[3], rg), 3));
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(rg() * (i + 1)); const x = cards[i]; cards[i] = cards[j]; cards[j] = x; }
  S.chRw = { cards, picked: [], done: false };
}
// 카드를 한 장 고른다 (CHAL.pick 장까지, 같은 카드는 한 번). 다 고르면 done. 파츠는 인벤토리에 빈 칸이 생길 때 들어온다 (보스 보상과 같다)
// 사신의 서약 (T18): 웨이브 중(준비 시간 제외) 웨이브마다 한 번 켠다
function clutchReady(k) { const w = S && S.slots[k], P = S && S.prep; return !!w && !w.off && !!P && P.phase === 'wave' && !(P.rdy > 0) && !S.over && !w.cb && !!stats(w).clutchOn; }
function clutch(k) { if (!clutchReady(k)) return false; const w = S.slots[k], c0 = stats(w).cd;
  w.cb = 1; w.cbT = CLUTCH.t; dirty(w); S.slotDirty = true;
  if (!w.rl && w.cd > 0) w.cd *= stats(w).cd / c0;   // 느릴 때 남은 대기 시간도 같은 비율로 줄여 바로 쏜다 (난사 재장전은 공속과 무관해 그대로)
  return true;
}
function chalPickN() { return CHAL.pick + (S && S.base && bstats().chalPick ? 1 : 0); }   // 고를 카드 수 (도전자의 인장: 한 장 더)
function chalPick(i) {
  const R = S && S.chRw;
  if (!R || R.done || S.over || !(i >= 0) || i >= R.cards.length || R.picked.indexOf(i) >= 0) return { ok: false };
  const c = R.cards[i]; R.picked.push(i);
  if (c.k === 'g') S.gold += c.v;
  else for (const it of c.items) S.drops.push(Object.assign({}, it));
  if (R.picked.length >= chalPickN()) R.done = true;
  S.invDirty = true;
  return { ok: true, card: c, done: R.done };
}
// 호위대: 보스가 나올 때 대형 적이 함께 (보스 레인과 양옆, 위에서 걸어 들어온다. 보통 등장과 같은 길이라 그 웨이브 체력·재화 수치)
function chalGuard(p) {
  const L = [p.lane, p.lane - 1, p.lane + 1], r = ENEMIES.heavy.r;
  for (let k = 0; k < CHAL.guard; k++) spawn('heavy', Math.max(0, Math.min(LANES - 1, L[k % 3])), null, -r - Math.floor(k / 3) * r * 2.4);
}
// 재생: 일반 적(보스·상자 제외)이 CHAL.regenDelay 초 동안 피해를 받지 않으면 초당 최대 체력의 CHAL.regenRate 만큼 회복 (e.rg: 화면용 회복 중 표시. 망령 회복과는 다르다)
function chalRegen(e, dt) {
  if (e.hp >= e.maxHp || S.t - (e.dmT == null ? e.born : e.dmT) < CHAL.regenDelay) return;
  e.hp = Math.min(e.maxHp, e.hp + e.maxHp * CHAL.regenRate * dt); e.rg = 0.3;
}

/* ---------- 테스트 수치 조절 (T17d) ---------- */
// 테스트 게임에서만 바꾸는 수치 표. id 는 코드의 이름(내보내기 글에 그대로 쓴다), g 묶음, u 단위('%' 면 0.25 -> 25%로 보인다).
// 기본값은 처음 불러왔을 때의 값. 일반 게임(newGame, 테스트 아닌 이어하기)은 늘 기본값으로 되돌린다.
// 웨이브 시작에 정하는 값(보스 등장 시각, 상자)은 다음 웨이브부터, 나타날 때 정하는 값(체력, 속도)은 다음에 나오는 적부터 먹는다.
const firstAll = (v) => { AB_FIRST = v; CHG_FIRST = v; JUMBLE.first = STONE.first = RUST.first = SEAL.first = GHOST.first = v; };
const TUNE = [
  ['AB_FIRST', '보스 공통', '첫 능력까지', 0, 10, 0.5, '초', () => AB_FIRST, firstAll],
  ['AB_WARN', '보스 공통', '능력 예고 (교란·석화)', 0.5, 10, 0.5, '초', () => AB_WARN, (v) => { AB_WARN = v; }],
  ['WARN_T', '보스 공통', '등장 예고', 0.5, 8, 0.5, '초', () => WARN_T, (v) => { WARN_T = v; }],
  ['PREP.bossAt', '보스 공통', '등장 시각', 5, 55, 5, '초', () => PREP.bossAt, (v) => { PREP.bossAt = v; }],
  ['BAL.bossHp', '보스 공통', '체력 배수', 0.2, 8, 0.1, '배', () => BAL.bossHp, (v) => { BAL.bossHp = v; }],
  ['BAL.bossSpd', '보스 공통', '속도 배수', 0.2, 2, 0.05, '배', () => BAL.bossSpd, (v) => { BAL.bossSpd = v; }],
  ['JUMBLE.every', '블록판 보스', '교란체 간격', 2, 40, 1, '초', () => JUMBLE.every, (v) => { JUMBLE.every = v; }],
  ['JUMBLE.rows', '블록판 보스', '교란체 줄 수', 1, 5, 1, '줄', () => JUMBLE.rows, (v) => { JUMBLE.rows = v; }],
  ['STONE.every', '블록판 보스', '석화체 간격', 2, 40, 1, '초', () => STONE.every, (v) => { STONE.every = v; }],
  ['STONE.n', '블록판 보스', '석화체 칸 수', 1, 5, 1, '칸', () => STONE.n, (v) => { STONE.n = v; }],
  ['RUST.dur', '블록판 보스', '부식 지속', 1, 30, 1, '초', () => RUST.dur, (v) => { RUST.dur = v; }],
  ['RUST.every', '블록판 보스', '부식 간격', 3, 40, 1, '초', () => RUST.every, (v) => { RUST.every = v; }],
  ['RUST.spread', '블록판 보스', '부식이 번지는 간격', 0.5, 15, 0.5, '초', () => RUST.spread, (v) => { RUST.spread = v; }],
  ['RUST.cut', '블록판 보스', '부식 공격력 감소', 0, 1, 0.05, '%', () => RUST.cut, (v) => { RUST.cut = v; }],
  ['SEAL.dur', '블록판 보스', '봉쇄 지속', 1, 30, 1, '초', () => SEAL.dur, (v) => { SEAL.dur = v; }],
  ['SEAL.gap', '블록판 보스', '봉쇄 쉼', 0, 30, 1, '초', () => SEAL.gap, (v) => { SEAL.gap = v; }],
  ['RUST.warn', '블록판 보스', '부식 예고', 0, 10, 0.5, '초', () => RUST.warn, (v) => { RUST.warn = v; }],
  ['GHOST.warn', '블록판 보스', '망령 예고', 0, 10, 0.5, '초', () => GHOST.warn, (v) => { GHOST.warn = v; }],
  ['GHOST.dur', '블록판 보스', '망령 지속', 1, 30, 1, '초', () => GHOST.dur, (v) => { GHOST.dur = v; }],
  ['GHOST.gap', '블록판 보스', '망령 쉼', 0, 30, 1, '초', () => GHOST.gap, (v) => { GHOST.gap = v; }],
  ['GIANT.hp', '다른 보스', '거대체 체력', 0.5, 8, 0.1, '배', () => GIANT.hp, (v) => { GIANT.hp = v; }],
  ['SUMN.every', '다른 보스', '소환체 간격', 2, 20, 0.5, '초', () => SUMN.every, (v) => { SUMN.every = v; }],
  ['SUMN.n', '다른 보스', '소환체 졸개 수', 3, 20, 1, '마리', () => SUMN.n, (v) => { SUMN.n = v; }],
  ['SUMN.hp', '다른 보스', '소환체 졸개 체력', 0.2, 8, 0.1, '배', () => SUMN.hp, (v) => { SUMN.hp = v; }],
  ['SHLD.open', '다른 보스', '방패체 무방비', 1, 15, 0.5, '초', () => SHLD.open, (v) => { SHLD.open = v; }],
  ['SHLD.up', '다른 보스', '방패체 방패', 1, 15, 0.5, '초', () => SHLD.up, (v) => { SHLD.up = v; }],
  ['SPLIT.hp0', '다른 보스', '분열체 중간 체력 (대형의)', 0.2, 10, 0.1, '배', () => SPLIT.hp[0], (v) => { SPLIT.hp[0] = v; }],
  ['SPLIT.hp1', '다른 보스', '분열체 작은 것 체력 (대형의)', 0.2, 10, 0.1, '배', () => SPLIT.hp[1], (v) => { SPLIT.hp[1] = v; }],
  ['CHASE.every', '다른 보스', '돌격체가 레인을 고르는 간격', 1, 15, 0.5, '초', () => CHASE.every, (v) => { CHASE.every = v; }],
  ['CHASE.spd', '다른 보스', '돌격체 속도', 0.5, 4, 0.1, '배', () => CHASE.spd, (v) => { CHASE.spd = v; }],
  ['SCALE_HP', '다른 보스', '천칭 체력 (거대체의)', 0.5, 8, 0.1, '배', () => SCALE_HP, (v) => { SCALE_HP = v; ENEMIES.scale.hp = ENEMIES.giant.hp * v; }],
  ['SCALE_T', '다른 보스', '천칭 교대 간격', 1, 20, 0.5, '초', () => SCALE_T, (v) => { SCALE_T = v; }],
  ['SCALE_LT.1', '다른 보스', '천칭 해일 때 속도', 1, 6, 0.25, '배', () => SCALE_LT[1], (v) => { SCALE_LT[1] = v; }],
  ['GOLD.hp', '황금체·보급 상자', '황금체 체력 (거대체의)', 0.2, 8, 0.1, '배', () => GOLD.hp, (v) => { GOLD.hp = v; }],
  ['CRATE.waves', '황금체·보급 상자', '상자 재화 (웨이브 몇 개치)', 0.1, 5, 0.1, '개', () => CRATE.waves, (v) => { CRATE.waves = v; }],
  ['GOLD.waves', '황금체·보급 상자', '황금체 재화 (웨이브 몇 개치)', 0.5, 20, 0.5, '개', () => GOLD.waves, (v) => { GOLD.waves = v; }],
  ['GOLD.blk0', '황금체·보급 상자', '첫 황금 블록까지', 0, 10, 0.5, '초', () => GOLD.blk0, (v) => { GOLD.blk0 = v; }],
  ['GOLD.blk', '황금체·보급 상자', '황금 블록 간격', 0.5, 10, 0.5, '초', () => GOLD.blk, (v) => { GOLD.blk = v; }],
  ['GOLD.blkDmg', '황금체·보급 상자', '황금 블록당 피해', 0, 2, 0.05, '%', () => GOLD.blkDmg, (v) => { GOLD.blkDmg = v; }],
  ['CRATE.hp', '황금체·보급 상자', '상자 체력 (거대체의)', 0.1, 8, 0.1, '배', () => CRATE.hp, (v) => { CRATE.hp = v; }],
  ['CRATE.stay', '황금체·보급 상자', '상자 머무는 시간', 2, 30, 1, '초', () => CRATE.stay, (v) => { CRATE.stay = v; }],
  ['CRATE.p', '황금체·보급 상자', '상자 나올 확률 (웨이브마다)', 0, 1, 0.05, '%', () => CRATE.p, (v) => { CRATE.p = v; }],
  ['CRATE.from', '황금체·보급 상자', '상자 나오기 시작 (난이도 시간)', 0, 600, 15, '초', () => CRATE.from, (v) => { CRATE.from = v; }],
  ['CHAL.p', '도전', '제안 확률 (조건이 맞을 때마다)', 0, 1, 0.05, '%', () => CHAL.p, (v) => { CHAL.p = v; }],
  ['CHAL.wait', '도전', '제안을 고르는 시간', 5, 60, 5, '초', () => CHAL.wait, (v) => { CHAL.wait = v; }],
  ['CHAL.rdyUp', '도전', '더하는 준비 시간', 0, 15, 1, '초', () => CHAL.rdyUp, (v) => { CHAL.rdyUp = v; }],
  ['CHAL.streak', '도전', '제안까지 피해 없이 막은 웨이브', 1, 10, 1, '개', () => CHAL.streak, (v) => { CHAL.streak = v; }],
  ['CHAL.card0', '도전', '일반 카드 값 (웨이브 몇 개치)', 0.1, 5, 0.1, '개', () => CHAL.card0, (v) => { CHAL.card0 = v; }],
  ['CHAL.card1', '도전', '희귀 카드 값 (웨이브 몇 개치)', 0.1, 5, 0.1, '개', () => CHAL.card1, (v) => { CHAL.card1 = v; }],
  ['CHAL.spP', '도전', '전설 카드가 도전 파츠일 확률', 0, 1, 0.05, '%', () => CHAL.spP, (v) => { CHAL.spP = v; }],
  ['CHAL.rush', '도전', '급습: 적이 나오는 시간', 10, 55, 5, '초', () => CHAL.rush, (v) => { CHAL.rush = v; }],
  ['CHAL.tide', '도전', '밀물: 몰려 나오는 마지막 시간', 5, 40, 1, '초', () => CHAL.tide, (v) => { CHAL.tide = v; }],
  ['CHAL.tideShare', '도전', '밀물: 그때 나오는 적의 몫', 0.1, 0.9, 0.05, '%', () => CHAL.tideShare, (v) => { CHAL.tideShare = v; }],
  ['CHAL.rushSpd', '도전', '급습: 일반 적 이동 속도 배수', 0.2, 1.5, 0.05, '배', () => CHAL.rushSpd, (v) => { CHAL.rushSpd = v; }],
  ['CHAL.van', '도전', '선봉: 보스를 당기는 시간', 0, 25, 5, '초', () => CHAL.van, (v) => { CHAL.van = v; }],
  ['CHAL.vanHp', '도전', '선봉: 보스 체력 배수', 0.5, 3, 0.1, '배', () => CHAL.vanHp, (v) => { CHAL.vanHp = v; }],
  ['CHAL.regenDelay', '도전', '재생: 안 맞고 기다리는 시간', 0, 10, 0.5, '초', () => CHAL.regenDelay, (v) => { CHAL.regenDelay = v; }],
  ['CHAL.regenRate', '도전', '재생: 초당 회복 (최대 체력의)', 0.01, 0.3, 0.01, '%', () => CHAL.regenRate, (v) => { CHAL.regenRate = v; }],
  ['CHAL.resist', '도전', '저항: 적이 받는 효과 (둔화·얼림·기절·밀치기)', 0.1, 1, 0.05, '%', () => CHAL.resist, (v) => { CHAL.resist = v; }],
  ['CHAL.guard', '도전', '호위대: 대형 적 수', 1, 10, 1, '마리', () => CHAL.guard, (v) => { CHAL.guard = v; }],
  ['CHAL.rubble', '도전', '잡석: 블록 수', 1, 10, 1, '개', () => CHAL.rubble, (v) => { CHAL.rubble = v; }],
  ['BAL.hpK', '적·재화 식', '적 체력 시간 상수 (작을수록 어려움)', 100, 800, 10, '', () => BAL.hpK, (v) => { BAL.hpK = v; }],
  ['BAL.waveG', '적·재화 식', '웨이브 재화', 200, 5000, 50, '', () => BAL.waveG, (v) => { BAL.waveG = v; }],
  ['CFG.upCost', '적·재화 식', '강화 비용', 5, 200, 5, '', () => CFG.upCost, (v) => { CFG.upCost = v; }],
  ['SHOP.rr', '적·재화 식', '상점 새로고침 첫 비용', 0, 200, 5, '', () => SHOP.rr, (v) => { SHOP.rr = v; }],
  ['BAL.leakK', '적·재화 식', '기지 피해 시간 상수 (작을수록 아픔)', 120, 3000, 60, '', () => BAL.leakK, (v) => { BAL.leakK = v; }],
].map(([id, g, name, min, max, step, u, get, set]) => ({ id, g, name, min, max, step, u, get, set, def: get() }));
const TUNE_BY = {}; for (const t of TUNE) TUNE_BY[t.id] = t;
let tuneOn = false;   // 기본값과 다른 값이 있을 수 있음 (되돌릴 때만 돈다)
function tuneReset() { if (!tuneOn) return; for (const t of TUNE) t.set(t.def); tuneOn = false; }
// 값 하나를 바꾼다 (간격에 맞추고 범위 안으로). 반환: 실제로 넣은 값 (없는 id 면 null)
function tuneSet(id, v) {
  const t = TUNE_BY[id]; if (!t || typeof v !== 'number' || !isFinite(v)) return null;
  v = Math.min(t.max, Math.max(t.min, Math.round(v / t.step) * t.step));
  v = Math.round(v * 1e6) / 1e6;
  t.set(v); if (v !== t.def) tuneOn = true;
  if (S) { for (const w of S.slots) if (w) dirty(w); S.slotDirty = true; }   // 능력치 사본에 든 값이 있을 수 있어 다시 계산
  return v;
}

/* ---------- 테스트 모드 ---------- */
// S.cheat 는 테스트 게임에만 있다. 일반 게임에서는 아래 함수가 아무 일도 하지 않고, 본문의 분기도 `S.cheat &&` 뒤에만 있다.
const CHEAT_KEYS = ['gold', 'succ', 'god', 'melt'];   // 재화 무한, 강화 100%, 기지 무적, 용해로 무한
function testOn() { return !!S && !!S.cheat && !S.over; }
function testIdle() { return testOn() && !S.pendingAug && !S.pendingPact && !S.fcP; }
function testWeapons() { const a = []; if (testOn()) for (let k = 0; k < S.slots.length; k++) if (S.slots[k]) a.push(k); return a; }
function nextBossTest() { if (!S.prep) S.nextBoss = (CFG.waves ? S.wt : S.t) + bossInterval(); }   // 부른 보스 다음 정기 보스는 한 주기 뒤
function testTop(w) { w.lv = w.hi = w.evo ? CFG.maxLv : CFG.evoLv; dirty(w); if (w.lv > S.maxLv) S.maxLv = w.lv; }   // hi 를 맞춰 건너뛴 증강은 다시 받지 못한다
const test = {
  KEYS: CHEAT_KEYS,
  // 테스트 게임 시작. flags: { gold, succ, god, melt }
  newGame(flags, h, mode, picks) {
    newGame(h, mode, picks);
    S.cheat = {};
    for (const k of CHEAT_KEYS) S.cheat[k] = !!(flags && flags[k]);
    return S;
  },
  // 수치 조절 (T17d): 표, 하나 바꾸기, 여러 개 한꺼번에(저장한 값), 모두 기본값으로. 테스트 게임에서만
  TUNE,
  tune(id, v) { return testOn() ? tuneSet(id, v) : null; },
  tuneLoad(m) { if (!testOn() || !m) return 0; let n = 0; for (const id in m) if (tuneSet(id, m[id]) != null) n++; return n; },
  tuneReset() { if (!testOn()) return false; tuneOn = true; tuneReset(); if (S) { for (const w of S.slots) if (w) dirty(w); S.slotDirty = true; } return true; },
  set(key, on) {
    if (!S || !S.cheat || CHEAT_KEYS.indexOf(key) < 0) return false;
    S.cheat[key] = !!on; return true;
  },
  // 무기 받기: 인벤토리에 넣는다 (가득 차면 -1). 연결 모드는 무기가 인벤토리에 들어가지 않으니 k 번 칸의 무기를 새 0강 무기로 바꾼다 (반환: 칸 번호)
  give(type, k) {
    if (!testOn() || !WEAPONS[type]) return -1;
    if (S.pipe) {
      if (k == null || k < 0 || k >= S.slots.length || isClosed(k) || isLocked(k)) return -1;
      unrust(S.slots[k]); S.slots[k] = newWeapon(type); S.slotDirty = true;
      return k;
    }
    const i = addItem(newWeapon(type));
    if (i >= 0) S.invDirty = true;
    return i;
  },
  // 모두 최고 강화: 장착한 무기 전부 (진화 전은 50강, 진화한 무기는 100강과 스킬 포인트 모두). 증강은 주지 않는다
  maxAll() {
    const ks = testWeapons();
    for (const k of ks) { const w = S.slots[k]; testTop(w); if (w.evo) w.skp = Math.max(w.skp || 0, SK_TOTAL); }
    if (ks.length) S.slotDirty = true;
    return ks.length;
  },
  // 모두 진화: 장착한 무기 전부 진화(첫 형태) + 100강 + 스킬 포인트 10 (재화를 쓰지 않는다. 이미 진화한 무기는 형태와 찍은 스킬 그대로)
  evolveAll() {
    const ks = testWeapons();
    for (const k of ks) {
      const w = S.slots[k];
      w.evo = true; if (w.form == null) w.form = 0; if (!w.sk) w.sk = {};
      w.skp = SK_TOTAL; testTop(w);
    }
    if (ks.length) S.slotDirty = true;
    return ks.length;
  },
  // 형태 바꾸기: 그 칸의 진화한 무기를 다른 형태로 (스킬은 비우고 포인트는 그대로)
  form(slot) {
    const w = testOn() ? S.slots[slot] : null; if (!w || !w.evo) return null;
    w.form = w.form === 0 ? 1 : 0; w.sk = {}; dirty(w); S.slotDirty = true;
    return formOf(w).name;
  },
  // 스킬 초기화: 장착한 진화 무기의 스킬을 모두 되돌린다 (포인트는 그대로 남으므로 다시 찍을 수 있다)
  resetSkills() {
    let n = 0;
    for (const k of testWeapons()) { const w = S.slots[k]; if (!w.evo) continue; w.sk = {}; dirty(w); n++; }
    if (n) S.slotDirty = true;
    return n;
  },
  // 기지 100강: 기지를 100강으로 (증강은 주지 않는다. hi 를 맞춰 건너뛴 증강은 다시 받지 못한다)
  baseMax() {
    if (!testOn()) return false;
    S.base.lv = CFG.maxLv; S.base.hi = CFG.maxLv; bdirty(); S.slotDirty = true;
    return true;
  },
  // 기지 증강 뽑기: 기지에 100강 기준 선택지를 띄운다
  baseAug() {
    if (!testIdle()) return false;
    S.pendingAug = { base: true, slot: -1, lv: CFG.maxLv, options: rollAugs(S.base.augs, AUG_POOL.base, CFG.maxLv) };
    return true;
  },
  // 증강 뽑기: 그 칸의 무기에 50강 기준 선택지를 띄운다 (진화한 무기도)
  aug(slot) {
    const w = testIdle() ? S.slots[slot] : null;
    if (!w) return false;
    S.pendingAug = { slot, lv: CFG.augTop, options: rollAugs(w.augs, AUG_POOL[w.type], CFG.augTop) };
    return true;
  },
  // 시간 건너뛰기: 적 체력과 등장 곡선이 그만큼 진행한다. 그 사이의 보스는 건너뛴다.
  // 연결 모드는 난이도가 웨이브 번호로 정해지므로 웨이브 번호를 그만큼(PREP.span 초에 하나) 올린다
  addTime(sec) {
    if (!testOn() || !(sec > 0)) return false;
    S.t += sec;
    if (S.prep) { S.wn += Math.max(1, Math.round(sec / PREP.span)); return true; }
    if (!CFG.waves) while (S.nextBoss <= S.t) S.nextBoss += bossInterval();   // 웨이브 방식은 웨이브 시계가 따로라 보스 순서가 그대로다
    return true;
  },
  // 보스 부르기: 다음 보스를 지금 예고한다 (다음 정기 보스는 지금부터 한 주기 뒤). type 을 주면 그 보스 (BOSS_IDS 또는 'scale')
  boss(type) {
    if (!testIdle() || S.pendingBoss || (type != null && type !== 'scale' && BOSS_IDS.indexOf(type) < 0)) return false;
    spawnBoss(type || null); nextBossTest();
    return true;
  },
  // 다음 웨이브: 쉬는 시간을 건너뛰고 지금 시작한다
  nextWave() {
    if (!testIdle() || !CFG.waves) return false;
    if (S.prep) return prepGo();             // 정비 중일 때만
    S.wt = S.wEnd;
    return true;
  },
  // 황금체 부르기: 지금 황금체를 예고한다 (천칭 차례여도. 다음 정기 보스는 지금부터 한 주기 뒤)
  gold() {
    if (!testIdle() || S.pendingBoss) return false;
    const n = S.bossN; if ((n + 1) % SCALE_EVERY === 0) S.bossN++;
    S.gT++; spawnBoss(); nextBossTest();
    return true;
  },
  // 보급 상자 부르기: 지금 바로 날아온다 (이미 있으면 false)
  crate() {
    if (!testIdle()) return false;
    return !!spawnCrate();
  },
  // 도전 제안 띄우기: 정비 때 바로 묻는다 (연속 수·간격 조건은 보지 않는다). ids: 넣을 조건 (모자라면 무작위로 채움). 반환: 제안 또는 null
  chal(ids) {
    const P = S && S.prep;
    if (!testIdle() || !P || P.phase !== 'rest' || !S.m3 || S.augQ || (S.chRw && !S.chRw.done)) return null;
    S.chRw = null; S.chOff = { c: chalConds(subG(), Array.isArray(ids) ? ids : []), t: CHAL.wait }; S.chLast = true; snd('dare');
    return S.chOff;
  },
  // 거래 고르기: 그 거래 하나만 든 천칭 제안을 띄운다 (받는 것은 보통 거래 창 그대로). 이미 맺었거나 이 모드에 없는 거래는 false
  pact(id) {
    if (!testIdle() || S.pendingPact || !PACTS[id] || S.pacts.indexOf(id) >= 0 || !boardOk(PACTS[id])) return false;
    S.pendingPact = [id];
    return true;
  },
  // 황금 티켓 받기: 인벤토리에 넣는다 (가득 차면 -1)
  // 특별 파츠 받기 (T18): 보스 전리품·도전 훈장을 인벤토리 빈 칸만큼 차례로 (받은 수)
  spParts() {
    if (!testOn()) return 0;
    let n = 0; for (const id of SP_IDS) if (addItem({ kind: 'p', id, g: 3 }) >= 0) n++;
    if (n) S.invDirty = true;
    return n;
  },
  // 아이템 받기 (T25): 종류마다 하나씩 (승급석은 6개)
  items() {
    if (!testOn()) return 0;
    let n = 0; for (const id of Object.keys(ITEMS)) { const it = mkItem(id, id === 'pouch' ? 2 : 3); if (id === 'stone') it.n = 6; const st = stackOf(it); if (st) { st.n += it.n; n++; } else if (addItem(it) >= 0) n++; }
    if (n) S.invDirty = true;
    return n;
  },
  ticket() {
    if (!testOn()) return -1;
    const i = addItem({ kind: 't' });
    if (i >= 0) S.invDirty = true;
    return i;
  },
  // 웨이브 끝내기: 지금 웨이브(연결 모드, 준비 시간 포함)의 남은 등장·보스 예고를 없애고 적을 보상 없이 모두 지워, 바로 막은 것으로 한다
  endWave() {
    const P = S && S.prep;
    if (!testOn() || !P || P.phase === 'rest' || !S.wave) return false;
    const wv = S.wave;
    wv.bq = []; wv.sT = -1; S.pendingBoss = null; S.spawnAcc = 0; P.rdy = 0;
    for (const e of S.enemies) e.dead = true;
    S.enemies = [];
    return true;
  },
  // 적 지우기: 보상 없이 모두 없앤다
  clear() {
    if (!testOn()) return 0;
    const n = S.enemies.length;
    for (const e of S.enemies) e.dead = true;
    S.enemies = [];
    return n;
  },
};

const Core = {
  LANES, LW, W, GRADES, CFG, BAL, WEAPONS, WEAPON_IDS, PARTS, AUGS, AUG_POOL, ENEMIES,
  get S() { return S; }, get H() { return H; },
  newGame, setState, setH, step, stats, dirty, SHOP, BOX_W, BOXES, boxMax, shopRoll, shopNo, shopBan, shopPrice, shopRrCost, shopBlock, shopBuy, shopReroll, shopHold, shopItem, boardAlign, ALIGN, ALARM, discard, moveInv, equipWeapon, unequipWeapon, swapSlots, isLocked, get WARN_T() { return WARN_T; }, get AB_WARN() { return AB_WARN; }, get SCALE_T() { return SCALE_T; },
  attachPart, replacePart, putPart, partDup, meltPart, meltValue, meltAll, meltSafe, meltable, craftPart, detachPart, orbPos, turretPos, volPos, volTarget, heatLevel, sprayState, SPRAY_ON, SPRAY_RL, BL, PF_N, CAP_M, beamStop, odOn, LS, PL, meteorPos, CAP_NONE, shellPos, AIR_CD, AIR_WARN, AIR_GAP, AIR_DROP, AIR_ALT, AIR_R, AIR_SLOPE, airTrack, cloudPos, FLD_R, ARC_MAX, BALL_BOOM_R, RL, BOSS_PCT, critP, BURST_GAP, TWIN_GAP, MARK_MAX, RAIN_CD, SMALL_MAX, AC, wsReady, wsAim, nkReady, nukeAim, agReady, agIn, twM, actReady, actList, actName, act, BIG_CAP, NOVA_N, TWIN_N, HALO_T, SLUG_N, DRAGON_N, SG, BALL_N2, BALL_STUN, NOVA_K, MT, NUKE_R0, SLUG_KN, BALL_TW, BALL_BOOM, TS, PUD_SITE, PUD_LOBE, PUD_R, PUD_DRY, puddleR, CORR_K, CORR_MAX, CORR_DT, CORR_HOLD, CORR_DROP,
  bstats, bdirty, hit, offerPact, basePut, baseDetach, upgradeBase, goalInfo, bossDrop, bestDps, BASE_PART_IDS, WEAPON_PART_IDS, SP_IDS, SP_LEGEND, partTag, COIL, QUICK, CLUTCH, ROAM, CRYST, SMAG, BUGLE, RESO, resoTie, clutch, clutchReady, upgrade, upgradeInfo, chooseAug, skipAug, goldCount, meltCount, freeSlot,
  partDesc, augDesc, newWeapon, seed,
  SKILLS, canEvolve, evolve, skillUp, skillInfo, skillPoints, skillRank, skillText, skLine, skLines, skAltTaken, skLeft, skEarn, SK_TOTAL, formOf, TREE, SN, LINE, evoLose, SWAP, canSwap, swapWeapon, swapCost,
  laserAim, WAVES, WAVE_IDS, waveK, BOSS_IDS, get CHG_WARN() { return CHG_WARN; }, JUMBLE, STONE, SLAB_N, RUST, SEAL, GHOST, GIANT, BOSS_HPP, SPLIT, SUMN, SHLD, CHASE, chaseTo, rustTo, cyTo, shTop, jwHas, rustAt, rustWarnAt, sealAt, ghostAt, ghostWarnAt, ELITE_HP, GOLD, useTicket, ITEMS, ITEM, SAFE_POOL, CARD_POOL, WANTED, bossPart, mkItem, itemBlock, useItem, pouchMax, promoteInfo, promote, chalScaleNext, waveGold, CRATE, dropCrate,
  crackShape, BOSS_PG, intrNext, bankOk, bankMove, focusPick, upSpent, PACTS, PACT, PACT_IDS, hasPact, longMul, loanGold, killGoldMul, kill, startWave, spawn, pathW: () => pathW, isClosed, craftCost, craftBase, craftOdds, choosePact, skipPact, meltList, meltAllValue, SCALE_EVERY,
  CHAL, CHAL_C, CHAL_IDS, chalOpen, chalAnswer, chalPick, chalPickN,
  m3Swap, tutGame, TUT, PREP, prepGo, readyGo, readyScale, readyT, gateLock, boardPut, SPD_TIP, spdTip, PIPE, PIPE_THICK, pipeP, FILT, m3Fill, mixedPut, pipeLinks, pipeRate, linkRate, PART_FIT, partFits, partFitW, AUG_FIT, augFits, partOn, coreNb, HUNT, HEAT, CROWD, GRP, BALK, CC, stunE, knockE, FRZ_T, BURN_T, condMul, inReach, acidPool, fightT, playT, tD: () => tD(),
  test,
};
if (typeof module !== 'undefined' && module.exports) module.exports = Core;
else root.Core = Core;
})(typeof window !== 'undefined' ? window : globalThis);
