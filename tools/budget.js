'use strict';
/* 예산표 검사 (T47c): 예산표 tools/budget.json 하나 + 이 명령 하나. 측정 없이 표만 보고 몇 초 안에 끝난다.
   예산표의 줄 = 항목 하나: 목표(lo~hi) · 측정값(val) · 잰 날(at) · 잰 출처(src) · 정의 사본(def: 잴 때의 core 수치) · 운용 난이도(op).
   알리는 것:
     밖        측정값이 목표 밖
     다시 잼   지금 core 의 정의가 잴 때의 사본과 다름 (수치를 바꾸고 다시 안 잼). 바뀐 값을 보여 줌
     표에 없음 core 에 새로 생긴 항목 (새 무기·보스·웨이브 종류·도전 조건·거래). --sync 가 줄을 만든다
     추정·빠른 측정·전체 측정   무기 수치를 바꿨을 때 얼마나 재야 하나 (T63, 아래 TIER). 추정으로 통과한 것은 문제로 안 셈
     문구만 바뀜 거래의 설명 글만 다르고 수치는 같음 (문제로 안 셈. 뜻이 바뀐 것이면 다시 잰다)
     안 잼     목표는 있는데 측정값이 없음
     규칙      무기 격차 규칙 ②③ (tools/wgap.js)
   계산하는 줄(보상): 측정 없이 core 와 환산식(tools/econ.js)으로 매번 다시 셈.
   정의 사본은 core 의 수치(표의 값)만 담는다. 기구(코드)를 바꾸면 그 항목을 손으로 다시 잰다(--measure).
   항목의 값은 다른 항목에 조금 기댄다(보스 = 보스 10종 평균 대비, 웨이브 종류 = 거대체 웨이브 대비, 무기 = 무기 11종 평균 대비). 기준이 되는 항목을 크게 바꾸면 그 묶음을 다 다시 잰다.
   파츠·증강(무기·기지)은 표에 옮기지 않고 판정 도구(ntable.js·value.js)를 불러 같이 알린다 (T52).
   사용: node tools/budget.js              검사 (문제만)
         node tools/budget.js --all        모든 줄
         node tools/budget.js --sync       wgap.json·btab.json 의 측정을 표로 옮기고 새 항목 줄을 만듦 (잰 뒤 한 번)
         node tools/budget.js --quick [blaster,rail]    무기 빠른 측정(wgap_quick.js, 하나에 약 4~5분) 뒤 표에 적음. 이름을 안 주면 '빠른 측정' 이 뜬 무기 모두
         node tools/budget.js --measure boss.giant,wave.fast    그 항목만 다시 재고 --sync (보스·웨이브 종류: btab.js --only, 무기: wgap.js 전체 약 40분, 도전 조건·거래: ctab.js 묶음 전체)
   모듈: require('./budget.js').defOf(Core, 'boss.giant') -> 정의 사본 글 */
const path = require('path'), fs = require('fs');
const FILE = path.join(__dirname, 'budget.json');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };

// 운용 난이도 (사용자 2026-12-16, 수치는 2026-12-17 T47e): 목표 예산 = 등급 예산 x 맞는 무기 웃돈 x OP[op] (x RARE: 보스·도전 파츠). 단계 기준은 docs/tasks.md T47e
const OP = [1, 1.15, 1.3, 1.5], RARE = 1.2;
// 파츠·특별 파츠·기지 파츠·진화 노드의 운용 난이도 (사용자 2026-12-18, T47j). 없으면 0. 거래는 tools/ctab.js 의 OPS.
//   3: 웨이브 중 계속 신경 씀. 2: 순발 회로(사용자: 실제로는 1.5 쯤). 1: 액티브(사신의 서약·왕수·핵탄두·반중력: 원할 때 쓰려고 기다리는 손해),
//   무결점 훈장(오래 버텨야 득), 석판 각인기(처음에 돌을 깨야, 사용자: 1.5 쯤), 결정 배양기(퍼지길 기다림 + 끊기면 사라짐).
//   궁합 증강 5종(제압·대물·근접·저격·사거리 확장)은 1: 알맞은 무기에 뜨는 것 자체를 난이도로 봄, 고출력보다 세야 고르는 뜻이 있음 (사용자 2026-12-23, T71). 어느 무기에나 비슷한 증강은 0
//   0: 나머지(그 밖의 증강, 거래형 포함 일반 파츠, 기지 파츠, 모방 칩, 도전자의 인장, 액티브를 키우는 하위 노드, 택일 노드)
const OP_ITEM = { roam: 3, coil: 3, quick: 2, clutch: 1, medal: 1, slab: 1, cryst: 1, mimic: 1, wangsu: 1, nukeb: 1, antigrav: 1, onestroke: 1, hack: 1, a_mob: 1, a_boss: 1, a_close: 1, a_far: 1, a_range: 1 };
const opOf = (id) => OP_ITEM[id] || 0, opMul = (id) => OP[opOf(id)];
const KIND = { weapon: '무기', boss: '보스', wave: '웨이브 종류', chal: '도전 조건', pact: '거래', reward: '보상' };
// 처음 목표 (새 줄을 만들 때). null = 목표 안 정함
const TARGET = {
  weapon: [0.9, 1.1],            // 무기 격차 규칙 ① (사용자 2026-12-17, 2026-12-22 새 규칙에서도 그대로)
  boss: [0.9, 1.1],              // 보스 = 황금체를 뺀 10종 평균 ±10% (사용자 2026-12-17)
  wave: [0.9, 1.1],              // 평소 웨이브 ±10% (메인, 사용자가 맡김 2026-12-17)
  chal: [0.9, 1.1],              // 조건 7개 평균 ±10% (메인 안, 사용자 승인 2026-12-17. tools/ctab.js)
  pact: [0.95, 1.05],            // 기준값(값 / 1.2) = 운용 난이도 수치 OP[op] ±5% (사용자 2026-12-17 T47e). 검사에서 OP 를 곱함
};
// 거래: 잘 맞으면(가장 좋은 팀) 기준값이 OP x PACT_BEST 를 넘으면 너무 셈 (예전 어림 목표 '잘 맞으면 1.8 까지' = 1.8 / 1.2)
const PACT_BEST = 1.5;
// 무기 수치를 바꿨을 때 얼마나 재나 (T63, 사용자 2026-12-23: 자잘한 수정은 빨리 넘어가게. 기준 수치는 해 보면서 바꾼다)
//   est   피해·간격(cd)만, 마지막으로 잰 수치에서 합쳐 이 몫 안: 재지 않고 SLOPE 로 추정. 추정 값이 목표 끝에서 edge 안이면 빠른 측정으로
//   quick 그 밖의 수치 하나하나가 이 몫 안이거나 개수(CNT)가 1 바뀜: 빠른 측정 --quick. 이보다 크거나 수치가 새로 생기고 없어지면 전체 측정
//   many  전체 측정 뒤 추정·빠른 측정으로 넘어간 무기가 이만큼이면 전체 측정을 권함
const TIER = { est: 0.1, quick: 0.3, edge: 0.01, many: 4 }, CNT = ['cap', 'chain', 'x.max'];
// 피해 기울기: 피해가 ln 으로 1 오를 때 무기 값이 ln 으로 오르는 몫 (웨이브 3·10 평균). d = 피해, c = 공격 빈도(1/cd, 없으면 d 와 같음). 근거 tools/balance_log.md T63
const SLOPE = { blaster: { d: 0.12 }, shotgun: { d: 0.26 }, laser: { d: 0.065 }, pulse: { d: 0.18 }, mortar: { d: 0.13 }, rail: { d: 0.28, c: 0.31 }, drone: { d: 0.23 }, cloud: { d: 0.2 },
  tesla: { d: 0.25 }, blade: { d: 0.2 }, acid: { d: 0.09, c: 0.17 } };
// 정의 사본에 드는 수치 (도전 조건 = CHAL 의 키, 거래 = PACT 의 키 앞머리)
const CHAL_K = { raid: ['rush', 'rushSpd'], tide: ['tide', 'tideShare'], van: ['van', 'vanMin', 'vanHp'], regen: ['regenDelay', 'regenRate'], resist: ['resist'], guard: ['guard'], rubble: ['rubble'] };
const PACT_K = { glass: 'glass', overheat: 'heat', greed: 'greed', rush: 'rush', hunt: 'hunt', forge: 'forge', focus: 'focus', gamble: 'gamble', relic: 'relic', blood: 'blood', smuggle: 'smuggle',
  long: 'long', giant: 'giant', sweep: 'sweep', brink: 'brink', path: 'path', fat: 'fat', grit: 'grit', warm: 'warm', interest: 'intr', loan: 'loan', coin: 'coin', mixed: 'mix', rapid: 'rapid', gate: 'gate' };
const EASY = { gold: '쉬운 보스로 둠 (사용자 2026-12-17)' };
const BOSS_K = { giant: 'GIANT', split: 'SPLIT', summon: 'SUMN', shield: 'SHLD', charge: 'CHASE', jumble: 'JUMBLE', stone: 'STONE', corrode: 'RUST', jammer: 'SEAL', ghost: 'GHOST', gold: 'GOLD' };

// 정의 사본: 세기에 드는 수치만 (이름·설명·색·뽑기 가중치 빼고). 정렬된 JSON 글
const plain = (o, drop) => {
  if (o == null || typeof o !== 'object') return o;
  if (Array.isArray(o)) return o.map((x) => plain(x, []));
  const r = {};
  for (const k of Object.keys(o).sort()) if (!(drop || []).includes(k) && typeof o[k] !== 'function') r[k] = plain(o[k], []);
  return r;
};
function defOf(C, key) {
  const [k, id] = key.split('.');
  if (!id || universe(C).indexOf(key) < 0) return null;
  let d = null;
  if (k === 'weapon') { d = plain(C.WEAPONS[id], ['name', 'color', 'desc', 'fc']); const x = baseX(C, id); if (x) d.x = x; }
  else if (k === 'boss') d = { e: plain(C.ENEMIES[id], ['name', 'hint', 'tip']), hpp: C.BOSS_HPP[id] || 1, ab: BOSS_K[id] ? plain(C[BOSS_K[id]], ['col', 'coin', 'ticket', 'old']) : null, t: id === 'scale' ? C.SCALE_T : undefined };
  else if (k === 'wave') d = { w: plain(C.WAVES[id], ['name', 'desc', 'p']), elite: id === 'elite' ? C.ELITE_HP : undefined };
  else if (k === 'chal') { d = { up: C.CHAL.up }; for (const x of CHAL_K[id] || []) d[x] = C.CHAL[x]; }
  else if (k === 'pact') {
    d = { up: C.PACTS[id].up, dn: C.PACTS[id].dn, v: {} };
    for (const x of Object.keys(C.PACT)) if (PACT_K[id] && x.startsWith(PACT_K[id])) d.v[x] = C.PACT[x];
    if (id === 'overheat' || id === 'gamble') d.v.minSucc = C.PACT.minSucc;
    if (id === 'thick') d.v.pipe = C.PIPE_THICK;
  }
  return d == null ? null : JSON.stringify(d);
}
// 무기 표(WEAPONS) 밖에 있는 기본 공격 수치 (T53d1): 칼의 선, 드론의 비행, 구름의 비와 움직임, 펄스 집중, 산성 부식
const BASE_X = { blade: ['BLD', ['len', 'lw', 'pick']], drone: ['DRN', ['v', 'a', 'rg', 'hov', 'stk']], cloud: ['CLD', ['len', 'up', 'v', 'a', 're', 'bw', 'near', 'oth']], pulse: ['PULSE_FOC', ['n0', 'k']], acid: ['CORR', ['k', 'max', 'hold', 'drop', 'n', 'sn', 'sd', 'fly']] };
function baseX(C, id) { const b = BASE_X[id], t = b && C[b[0]]; if (!t) return null; const o = {}; for (const k of b[1]) o[k] = t[k]; return o; }
// core 에 있는 항목 전부
function universe(C) {
  const out = [];
  for (const id of C.WEAPON_IDS) out.push('weapon.' + id);
  for (const id of C.BOSS_IDS.concat(['scale'])) out.push('boss.' + id);
  for (const id of C.WAVE_IDS) if (id !== 'mix') out.push('wave.' + id);
  for (const id of C.CHAL_IDS) out.push('chal.' + id);
  for (const id of C.PACT_IDS) out.push('pact.' + id);
  return out;
}
const nameOf = (C, key) => {
  const [k, id] = key.split('.');
  if (k === 'weapon') return C.WEAPONS[id].name;
  if (k === 'boss') return C.ENEMIES[id].name;
  if (k === 'wave') return C.WAVES[id].name;
  if (k === 'chal') return C.CHAL_C[id].name;
  if (k === 'pact') return C.PACTS[id].name;
  return id;
};
// 사본끼리 다른 값 (점 경로: 옛 -> 새)
function diff(a, b) {
  const out = [], walk = (x, y, p) => {
    if (JSON.stringify(x) === JSON.stringify(y)) return;
    if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x)) { for (const k of new Set(Object.keys(x).concat(Object.keys(y)))) walk(x[k], y[k], p ? p + '.' + k : k); return; }
    out.push(`${p || '값'}: ${x === undefined ? '없음' : JSON.stringify(x)} -> ${y === undefined ? '없음' : JSON.stringify(y)}`);
  };
  walk(a ? JSON.parse(a) : undefined, b ? JSON.parse(b) : undefined, '');
  return out;
}

// 설명 글(up·dn)을 뺀 정의 사본: 문구만 바뀐 것을 가른다 (T63)
const noTxt = (s) => { if (!s) return s; const o = JSON.parse(s); for (const k of ['up', 'dn']) if (typeof o[k] === 'string') delete o[k]; return JSON.stringify(o); };
// 무기: 잰 뒤 바뀐 수치로 얼마나 다시 재야 하나 -> { t: 'est'|'quick'|'full', val(추정), why }
function tierOf(id, it, now) {
  const flat = (o, p, r) => { for (const k of Object.keys(o)) { const q = p ? p + '.' + k : k; if (o[k] && typeof o[k] === 'object') flat(o[k], q, r); else r[q] = o[k]; } return r; };
  if (!it.def || it.val == null) return { t: 'full', why: '잰 적 없음' };
  const a = flat(JSON.parse(it.def), '', {}), b = flat(JSON.parse(now), '', {}), ch = [...new Set(Object.keys(a).concat(Object.keys(b)))].filter((k) => a[k] !== b[k]), eps = 1e-9;
  let quick = '';
  for (const k of ch) {
    if (typeof a[k] !== 'number' || typeof b[k] !== 'number') return { t: 'full', why: `${k} 이(가) 새로 생기거나 없어짐` };
    const d = a[k] ? Math.abs(b[k] / a[k] - 1) : Infinity;
    if (CNT.includes(k) && Math.abs(b[k] - a[k]) === 1) { quick = quick || k + ' 가 바뀜'; continue; }
    if (d > TIER.quick + eps) return { t: 'full', why: `${k} ${isFinite(d) ? (d * 100).toFixed(0) + '%' : '0 에서'} 바뀜` };
    if (k !== 'dmg' && k !== 'cd') quick = quick || k + ' 가 바뀜'; else if (d > TIER.est + eps) quick = quick || `${k} ${(d * 100).toFixed(0)}% 바뀜`;
  }
  const fd = b.dmg / a.dmg, fc = a.cd / b.cd, all = Math.abs(fd * fc - 1);
  if (all > TIER.quick + eps) return { t: 'full', why: `피해와 간격을 합쳐 ${(all * 100).toFixed(0)}% 바뀜` };
  if (quick) return { t: 'quick', why: quick };
  if (all > TIER.est + eps) return { t: 'quick', why: `피해와 간격을 합쳐 ${(all * 100).toFixed(0)}% 바뀜` };
  const s = SLOPE[id]; if (!s) return { t: 'quick', why: '피해 기울기를 모름' };
  const val = it.val * Math.exp(s.d * Math.log(fd) + (s.c == null ? s.d : s.c) * Math.log(fc));
  if (it.lo != null && (val < it.lo + TIER.edge || val > it.hi - TIER.edge)) return { t: 'quick', val, why: `추정 ${val.toFixed(2)} 이 목표 끝에 가까움` };
  return { t: 'est', val, why: '' };
}

/* ---------- 보상 (계산하는 줄) ---------- */
// 아이템 값 (W = 웨이브 재화 몇 개치, T43 판단·계산. budget.json 의 itemW 가 기준이고 없으면 이것)
const ITEM_W0 = { stone: 0.19, blk: 0.1, flare: 1.0, safe: 0.9, reaug: 2.0, deal: 1.8, wanted: 2.3, vault: 2.8, chalPart: 2.8, gold: 3.3, part: 0.3 };
function cardW(C, IW, id, q) {
  if (id === 'g') return q ? C.CHAL.card1 : C.CHAL.card0;
  if (id === 'pbox' || id === 'sbox') return C.ITEM[id] * C.SHOP.item[id] / C.BAL.waveG;   // 파츠 금고: 상점 값 (T53b2)
  if (id === 'stone') return C.ITEM.stone[Math.min(3, q)] * IW.stone;
  if (id === 'pouch') return C.ITEM.pouch[Math.min(3, q)] * IW.blk;
  return IW[id];
}
const outTxt = (v, lo, hi) => { const c = (lo + hi) / 2, d = (v / c - 1) * 100; return `밖 ${d > 0 ? '+' : ''}${d.toFixed(0)}% (목표 ±${((hi - lo) / 2 / c * 100).toFixed(0)}%)`; };   // 목표 가운데 대비
// 웨이브 n 에서 팀 공격력 a 를 강화로 살 때 드는 W (이분법)
function atkW(E, n, a) { let lo = 0, hi = 50; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (E.wVal(n, m).atk < a) lo = m; else hi = m; } return (lo + hi) / 2; }
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
function rewards(C, IW) {
  const E = require('./econ.js'); E.init(C);
  const g = [0, 1, 2, 3].map((q) => mean(C.CARD_POOL[q].map((id) => cardW(C, IW, id, q))));
  g[3] = C.CHAL.spP * IW.chalPart + (1 - C.CHAL.spP) * g[3];
  const tot = C.CHAL.pick * C.CHAL.cards.reduce((a, n, q) => a + n * g[q], 0) / C.CHAL.cards.reduce((a, b) => a + b, 0);
  const sw = C.ITEM.safeW, safe = [1, 2, 3].reduce((a, q, i) => a + sw[i] / (sw[0] + sw[1] + sw[2]) * mean(C.SAFE_POOL[q].map((id) => cardW(C, IW, id, q))), 0);
  // 파츠 값은 읽는 법이 셋 (T47c): 표 = T43 판단(희소성 포함), 비용 = 상점 값(T53b2), 화력 = 같은 팀 화력을 강화로 살 때의 W (영웅 파츠 = 한 무기 공격력 +30%, value.js HERO_BUDGET).
  // 표는 둘 사이에 둔다(사용자 승인 T43: 칸이 셋뿐이고 전설은 돈으로 사기 어려움). 그래서 검사하지 않고 보여만 준다
  const avgG = 0.66 * 0.25 + 0.25 * 0.5 + 0.075 * 1 + 0.015 * 2.5, fire = (n, g) => atkW(E, n, Math.pow(1 + 0.30 * g, 1 / 5) - 1);
  const rd = (n) => `웨이브 ${n}: 평균 파츠 화력 ${fire(n, avgG).toFixed(2)} · 비용 ${E.partW().toFixed(2)}, 전설 화력 ${fire(n, 2.5).toFixed(2)} · 비용 ${(C.SHOP.price[3] / C.BAL.waveG).toFixed(2)}`;
  const at10 = (w) => E.wVal(10, w).atk;
  return [
    { key: 'reward.cards', name: '도전 보상 3장 (W)', lo: 3.0, hi: 3.5, val: tot, src: 'CARD_POOL·CHAL·ITEM x 아이템 값 (T43 목표 3.0~3.5)',
      info: `등급 평균 일반 ${g[0].toFixed(2)} · 희귀 ${g[1].toFixed(2)} · 영웅 ${g[2].toFixed(2)} · 전설 ${g[3].toFixed(2)} (T43 등급 값 0.4/0.8/1.6/3.2). 웨이브 10 에서 3장 = 팀 공격력 +${(at10(tot) * 100).toFixed(0)}% (강화에 다 쓸 때)` },
    { key: 'reward.safe', name: '꾸러미 금고 (W)', lo: IW.safe * 0.9, hi: IW.safe * 1.1, val: safe, src: `SAFE_POOL·ITEM.safeW 로 계산 / 아이템 값 ${IW.safe}` },
    { key: 'reward.part', name: '파츠 하나 (W)', lo: null, hi: null, val: IW.part, src: '표 = T43 판단 (희소성 포함, 전설 파츠 1.9 · 금고·도전 파츠 2.8 · 승급석 0.19 의 바탕)',
      info: [5, 10, 20].map(rd).join(' / ') + '. 표 값은 화력과 비용 사이에 둔 판단 (검사 안 함)' },
  ];
}

/* ---------- 표 ---------- */
function load() { return fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { note: '', itemW: Object.assign({}, ITEM_W0), items: {} }; }
function save(B) {
  const keys = Object.keys(B.items).sort((a, b) => Object.keys(KIND).indexOf(a.split('.')[0]) - Object.keys(KIND).indexOf(b.split('.')[0]));
  const items = {}; for (const k of keys) items[k] = B.items[k];
  B.items = items;
  fs.writeFileSync(FILE, JSON.stringify(B, null, 1) + '\n');
}
const day = (f) => fs.statSync(f).mtime.toLocaleDateString('sv');
function sync(C) {
  const B = load(), msg = [];
  B.note = '예산표 (T47c). 검사 node tools/budget.js, 설명은 파일 머리(tools/budget.js)와 tools/README.md. lo~hi = 목표, val = 측정값, def = 잴 때의 core 수치 사본, op = 운용 난이도(0~3)';
  B.op = { mul: OP, rare: RARE, note: '목표 예산 = 등급 예산 x 맞는 무기 웃돈 x mul[op] (보스·도전 파츠는 x rare 더). 파츠·특별 파츠·진화 노드의 단계는 budget.js OP_ITEM, 판정은 tools/ntable.js·eq_lib.js SKV' };
  if (!B.itemW) B.itemW = Object.assign({}, ITEM_W0);
  for (const key of universe(C)) {
    if (B.items[key]) continue;
    const [k, id] = key.split('.'), t = EASY[id] ? null : TARGET[k];
    B.items[key] = { name: nameOf(C, key), lo: t ? t[0] : null, hi: t ? t[1] : null, val: null, at: null, src: null, def: null, op: null, note: EASY[id] || '' };
    msg.push('새 줄 ' + key);
  }
  for (const key of Object.keys(B.items)) {   // 목표가 뒤에 정해진 묶음 (T47d 도전 조건·거래): 빈 목표를 채움
    const [k, id] = key.split('.'), t = EASY[id] ? null : TARGET[k], it = B.items[key];
    if (t && it.lo == null) { it.lo = t[0]; it.hi = t[1]; msg.push('목표 ' + key); }
  }
  const put = (key, val, src, at, def, extra) => {
    const it = B.items[key]; if (!it) return;
    Object.assign(it, { val: +val.toFixed(3), src, at, def }, extra || {});
  };
  const take = (f, kind, fn) => {
    if (!fs.existsSync(f)) { msg.push(`${path.basename(f)} 없음`); return; }
    const J = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (J.ev) { msg.push(`${path.basename(f)}: --eval 로 잰 것(${J.ev})이라 안 옮김`); return; }
    const fb = [];   // 정의 사본이 없는 옛 측정: 지금 core 의 정의로 적는다
    fn(J, (key) => { if (J.defs && J.defs[key]) return J.defs[key]; fb.push(key); return defOf(C, key); }, day(f));
    if (fb.length) msg.push(`${path.basename(f)}: 정의 사본이 없는 옛 측정 ${fb.length}개 -> 지금 core 의 정의로 적음 (잰 뒤 수치를 바꿨으면 다시 재야 함)`);
  };
  take(path.join(__dirname, 'wgap.json'), 'weapon', (J, dof, at) => {
    const st = require('./wgap.js').wstats(J).out, sig = require('./wgap_quick.js').sigOf(J);
    for (const w of Object.keys(st)) { const it = B.items['weapon.' + w]; if (it && it.quick && it.quick.sig === sig) continue; if (it) delete it.quick;   // 이 전체 측정 뒤에 빠른 측정으로 적은 값은 덮지 않음 (T63)
     put('weapon.' + w, st[w].g, `wgap.json 웨이브 ${J.wn.join('·')} x 종류 ${J.types.length}, 시드 ${J.seeds}, 팀 ${J.nTeam}`, at, dof('weapon.' + w),
      { good: st[w].good.length, poor: st[w].poor.length, sits: st[w].n, flags: st[w].bad.filter((b) => !b.startsWith('①')), span: [+st[w].lo.toFixed(2), +st[w].hi.toFixed(2)] }); }
  });
  take(path.join(__dirname, 'btab.json'), 'boss', (J, dof, at) => {
    const r = require('./btab.js').report(J);
    for (const b of Object.keys(r.bo)) if (r.bo[b] != null && b !== 'none') put('boss.' + b, r.bo[b], `btab.json 웨이브 ${J.wn.join('·')}, 팀 ${require('./btab.js').TEAMS.length}, 시드 ${J.seeds}`, at, dof('boss.' + b));
    for (const v of Object.keys(r.vo)) if (r.vo[v] != null && v !== 'mix') put('wave.' + v, r.vo[v], `btab.json 웨이브 ${J.wn.join('·')}, 팀 ${require('./btab.js').TEAMS.length}, 시드 ${J.seeds}`, at, dof('wave.' + v));
  });
  take(path.join(__dirname, 'ctab.json'), 'chal', (J, dof, at) => {
    const T = require('./ctab.js'), st = T.stats(J, C);
    for (const id of Object.keys(st.chal)) { const x = st.chal[id]; if (T.NOMEAS.indexOf(id) >= 0) { Object.assign(B.items['chal.' + id], { lo: null, hi: null, val: null, def: dof('chal.' + id), at, src: 'ctab.json', note: '시험장은 기본 무기만이라 상태이상이 없어 못 잼 (판단)' }); continue; } put('chal.' + id, x.rel, `ctab.json 도전 웨이브 ${J.chWn.join('·')}, 팀 ${require('./btab.js').TEAMS.length}, 시드 ${J.seeds}`, at, dof('chal.' + id), { raw: +x.g.toFixed(3), span: [+x.lo.toFixed(2), +x.hi.toFixed(2)] }); }
    for (const id of Object.keys(st.pact)) {
      const x = st.pact[id];
      put('pact.' + id, x.std, `ctab.json 기준값(값 / ${T.PT.base}) ${x.measured ? '전투 웨이브 ' + J.paWn + ' x ' : ''}성장(환산식)${id === 'sage' ? ', 판단' : ''}`, at, dof('pact.' + id),
        { op: x.op, raw: +x.val.toFixed(3), best: +x.stdBest.toFixed(3), fight: +x.fight.toFixed(3), econ: +x.econ.toFixed(3), fire: +x.stdF.toFixed(3), note: T.NOTE[id] || '', judge: T.JUDGE.indexOf(id) >= 0 ? 1 : undefined, hold: T.HOLD[id] || undefined });
      Object.assign(B.items['pact.' + id], { lo: TARGET.pact[0], hi: TARGET.pact[1] });
    }
  });
  save(B);
  return msg;
}
function check(C, all) {
  const B = load(), L = [], bad = { out: [], stale: [], miss: [], none: [], rule: [], quick: [], est: [], txt: [] }, ok = {}, pend = {};
  const U = universe(C);
  for (const key of U) if (!B.items[key]) bad.miss.push(key);
  const fmt = (x) => (x == null ? '-' : x.toFixed(2));
  const rows = [];
  for (const key of Object.keys(B.items)) {
    const it = B.items[key], k = key.split('.')[0];
    if (U.indexOf(key) < 0) { rows.push([key, it.name, '없어짐(core 에 없음)']); continue; }
    const st = [];
    const now = defOf(C, key);
    if (it.val == null) { if (it.lo != null) { bad.none.push(key); st.push('안 잼'); } else { pend[k] = (pend[k] || 0) + 1; st.push('목표·측정 없음'); } }
    else {
      const T = k === 'weapon' && it.def !== now ? tierOf(key.split('.')[1], it, now) : null, df = T && diff(it.def, now).join(', ');
      if (T && T.t === 'est') { bad.est.push(key); st.push(`추정 ${T.val.toFixed(2)}: ${df}`); }
      else if (T) { (T.t === 'quick' ? bad.quick : bad.stale).push(key); st.push(`${df} (${T.why})`); }
      else if (it.def !== now && noTxt(it.def) === noTxt(now)) { bad.txt.push(key); st.push('문구만 바뀜: ' + diff(it.def, now).join(', ')); }
      else if (it.def !== now) { bad.stale.push(key); st.push('다시 잼: ' + diff(it.def, now).join(', ')); }
      if (k === 'pact') {   // 기준값 = OP[op] ±5%
        const m = OP[it.op || 0], lo = it.lo * m, hi = it.hi * m;
        if (it.val < lo - 1e-9 || it.val > hi + 1e-9) { bad.out.push(key); st.push(outTxt(it.val, lo, hi) + ` (운용 ${it.op || 0}단계 ${m})`); }
        else if (it.best > m * PACT_BEST) { bad.out.push(key); st.push(`잘 맞으면 너무 셈 (${it.best.toFixed(2)} > ${(m * PACT_BEST).toFixed(2)})`); }
      } else if (it.lo != null && (it.val < it.lo - 1e-9 || it.val > it.hi + 1e-9)) { bad.out.push(key); st.push(outTxt(it.val, it.lo, it.hi)); }
      const fl = (it.flags || []).filter((f) => !f.includes('괜찮음'));
      if (fl.length) { bad.rule.push(key); st.push('규칙 ' + fl.join(', ')); }
      if (!st.length || st.length === 1 && (bad.est.includes(key) || bad.txt.includes(key))) { ok[k] = (ok[k] || 0) + 1; if (!st.length) st.push(it.lo == null ? '(목표 없음)' : '안'); }
    }
    const om = k === 'pact' ? OP[it.op || 0] : 1;   // 거래 목표 = 운용 난이도 수치 x (0.95~1.05)
    rows.push([key, it.name, `${fmt(it.val)} (목표 ${it.lo == null ? '-' : fmt(it.lo * om) + '~' + fmt(it.hi * om)})${it.at ? ' ' + it.at : ''}`, st.join(' / '), it.note]);
  }
  const rw = rewards(C, Object.assign({}, ITEM_W0, B.itemW || {}));
  for (const r of rw) {
    if (r.lo == null) { rows.push([r.key, r.name, `${fmt(r.val)} (판단)`, '참고', r.info || '']); continue; }
    const st = r.val < r.lo - 1e-9 || r.val > r.hi + 1e-9 ? outTxt(r.val, r.lo, r.hi) : '안';
    if (st !== '안') bad.out.push(r.key); else ok.reward = (ok.reward || 0) + 1;
    rows.push([r.key, r.name, `${fmt(r.val)} (목표 ${fmt(r.lo)}~${fmt(r.hi)}) 계산`, st, r.info || '']);
  }
  // 판단 값인 항목(it.judge, T47h 사용자 2026-12-18)의 '밖' 은 따로 묶고 문제 수에 안 셈 (시험장이 못 재는 몫을 판단으로 둔 것)
  const jOut = bad.out.filter((k) => B.items[k] && B.items[k].judge); bad.out = bad.out.filter((k) => jOut.indexOf(k) < 0);
  // 밖이지만 두고 안을 보낸 거래 (it.hold, ctab.js HOLD, T53d4): 까닭과 안을 같이 보이고 문제 수에 안 셈
  const hOut = bad.out.filter((k) => B.items[k] && B.items[k].hold); bad.out = bad.out.filter((k) => hOut.indexOf(k) < 0);
  const nBad = bad.out.length + bad.stale.length + bad.miss.length + bad.none.length + bad.rule.length + bad.quick.length;
  L.push(`예산표 검사 (tools/budget.json): 문제 ${nBad}개` + (jOut.length ? ` (판단 값의 밖 ${jOut.length}개는 따로)` : '') + (hOut.length ? ` (밖이지만 두고 안을 보낸 것 ${hOut.length}개는 따로)` : ''));
  const show = (key) => { const r = rows.find((x) => x[0] === key); return r ? `  ${r[0]} ${r[1]}: ${r[2]} - ${r[3]}` : `  ${key}`; };
  if (bad.miss.length) { L.push('표에 없음 (--sync 로 줄을 만들고 잰다):'); for (const k of bad.miss) L.push('  ' + k + ' ' + nameOf(C, k)); }
  if (bad.quick.length) { L.push(`빠른 측정 필요 (node tools/budget.js --quick, 약 ${bad.quick.length * 5}분):`); for (const k of bad.quick) L.push(show(k)); }
  if (bad.stale.length) { L.push('다시 잼 (정의가 바뀜. 무기는 전체 측정 --measure):'); for (const k of bad.stale) L.push(show(k)); }
  if (bad.out.length) { L.push('밖:'); for (const k of bad.out.filter((k) => bad.stale.indexOf(k) < 0)) L.push(show(k)); }
  if (jOut.length) { L.push('밖 (판단 값, 시험장이 못 잼):'); for (const k of jOut.filter((k) => bad.stale.indexOf(k) < 0)) L.push(show(k) + (B.items[k].note ? ` (${B.items[k].note})` : '')); }
  if (hOut.length) { L.push('밖이지만 둔 것 (tools/ctab.js HOLD, 사용자가 정할 것):'); for (const k of hOut.filter((k) => bad.stale.indexOf(k) < 0)) L.push(show(k) + ` (${B.items[k].hold})`); }
  if (bad.rule.length) { L.push('규칙 (무기 격차 ②③, 설계서 1절):'); for (const k of bad.rule.filter((k) => bad.out.indexOf(k) < 0 && bad.stale.indexOf(k) < 0)) L.push(show(k)); }
  if (bad.none.length) { L.push('안 잼:'); for (const k of bad.none) L.push(show(k)); }
  if (bad.est.length) { L.push('추정으로 통과 (안 재도 됨):'); for (const k of bad.est) L.push(show(k)); }
  if (bad.txt.length) L.push('문구만 바뀜 (안 셈): ' + bad.txt.map((k) => nameOf(C, k)).join(', '));
  const fast = Object.keys(B.items).filter((k) => B.items[k].quick || bad.est.includes(k) || bad.quick.includes(k));
  if (fast.length >= TIER.many) L.push(`전체 측정 뒤 추정·빠른 측정으로 넘어간 무기 ${fast.length}종: 한가할 때 전체 측정을 권함 (node tools/budget.js --measure weapon.${fast[0].split('.')[1]}, 40분 넘음)`);
  const cnt = (k) => Object.keys(B.items).filter((x) => x.startsWith(k + '.')).length;
  L.push('안: ' + Object.keys(KIND).filter((k) => ok[k]).map((k) => `${KIND[k]} ${ok[k]}/${k === 'reward' ? rw.filter((r) => r.lo != null).length : cnt(k)}`).join(', '));
  if (Object.keys(pend).length) L.push('목표·측정 없음(도구 없음·못 잼): ' + Object.keys(pend).map((k) => `${KIND[k]} ${pend[k]}개`).join(', '));
  const it = items(C);
  L.push(`파츠·증강 (등급마다 한 칸): 무기 ${it.nW}칸, 기지 ${it.nB}칸 중 밖 ${it.out.length}개, 다시 잼 ${it.stale.length}개` + (it.okd.length ? `, 밖이지만 정한 대로 둔 것 ${it.okd.length}개` : ''));
  for (const x of it.out.concat(it.stale)) L.push('  ' + x);
  if (all) for (const x of it.okd) L.push('  (둠) ' + x);
  const nAll = nBad + it.out.length + it.stale.length;
  L.push('여기서 안 보는 것: 특별 파츠·진화 노드의 세기(sp_arena.js·skill_eq.js), 코드 변경(node tools/mech.js), 여럿을 합쳤을 때(node tools/combo.js)');
  if (all) { L.push(''); L.push('== 모든 줄 =='); for (const r of rows) L.push(`  ${r[0]} ${r[1]}: ${r[2]} - ${r[3]}${r[4] ? ' (' + r[4] + ')' : ''}`); }
  return { txt: L.join('\n'), nBad: nAll };
}
// 파츠·증강 (T52): 표에 옮기지 않고 판정 도구를 그대로 불러 모은다. 무기 것은 대응표(ntable.js, 측정), 기지 것은 계산기(value.js)
//   OKAY = 밖이지만 그대로 두기로 정한 칸 (항목.등급: 까닭)
const OKAY = { 'bbomb.3': '계산기가 못 따라가 추정으로 정함 2026-12-18 (T47j 다음, balance_log)',
  'spread.1': '사용자 확정 2026-12-18 (T47k, 정수 2명. 레이저 피해가 오른 뒤에도 그대로 2026-12-23)',
  'filter.0': '계산기가 못 셈, 시험장 filter_arena.js 로 잼 (T51)', 'filter.1': '계산기가 못 셈, 시험장 filter_arena.js 로 잼 (T51)' };
function items(C) {
  const N = require('./ntable.js'), V = require('./value.js'), GR = ['일반', '희귀', '영웅', '전설'], o = { nW: 0, nB: 0, out: [], okd: [], stale: [] };
  const put = (id, g, txt) => { const k = id + '.' + g; if (OKAY[k]) o.okd.push(txt + ' - ' + OKAY[k]); else o.out.push(txt); };
  for (const id of C.WEAPON_PART_IDS.concat(Object.keys(C.AUGS).filter((x) => C.AUGS[x].for !== 'base' && C.AUGS[x].pool !== false))) {
    if (id === 'gold' || id === 'a_gold') continue;   // 재화는 화력으로 안 셈
    const D = C.PARTS[id] || C.AUGS[id];
    for (let g = D.min || 0; g <= (D.max != null ? D.max : 3); g++) {
      const J = N.judgeItem(id, g); o.nW++;
      if (!J) { o.stale.push(`${id} ${D.name} ${GR[g]}: 측정 없음`); continue; }
      const old = Object.keys(J.per).filter((t) => J.per[t].how === '다시 잼');
      if (old.length) o.stale.push(`${id} ${D.name} ${GR[g]}: 잰 뒤 수치가 바뀜 (${old.join(', ')})`);
      if (J.flag) put(id, g, `${id} ${D.name} ${GR[g]}: 예산의 ${J.r.toFixed(2)}배 (목표 0.90~1.10, ${J.best})`);
    }
  }
  const T = V.buildTables();
  for (const r of T.base) o.nB += Object.keys(r.g).length;
  for (const f of T.flags) if (f.kind.startsWith('기지')) put(f.label.split(' ')[0], f.g, `${f.label} ${GR[f.g]}: 예산의 ${f.r.toFixed(2)}배 (목표 0.90~1.10, 계산기)`);
  return o;
}
function measure(C, ids) {
  const cp = require('child_process'), run = (a) => { console.log('> node ' + a.join(' ')); const r = cp.spawnSync(process.execPath, a, { stdio: 'inherit', cwd: path.join(__dirname, '..') }); if (r.status) process.exit(r.status); };
  const bw = [], wp = [], no = [], ct = new Set();
  for (const key of ids) { const [k, id] = key.split('.'); if (k === 'boss' || k === 'wave') bw.push(id); else if (k === 'weapon') wp.push(id); else if (k === 'chal' || k === 'pact') ct.add(k); else no.push(key); }
  if (no.length) console.log('측정 도구 없음: ' + no.join(', '));
  for (const k of ct) run([path.join(__dirname, 'ctab.js'), '--only', k, '--resume']);   // 도전 조건·거래는 묶음 전체를 다시 잰다 (조건 = 7개 평균 대비, 거래 = 같은 '안 맺음' 기준. 약 10분)
  if (bw.length) run([path.join(__dirname, 'btab.js'), '--only', bw.join(',')]);
  if (wp.length) run([path.join(__dirname, 'wgap.js')]);   // 무기는 고른 66팀을 다 다시 잰다 (값이 무기 11종 평균 대비라 하나만 잴 수 없음. 후보를 빨리 볼 때는 wgap_cand.js)
}

// 무기 빠른 측정 뒤 표에 적음 (T63)
async function quick(C, ids) {
  const B = load(), Q = require('./wgap_quick.js');
  if (!ids.length) for (const w of C.WEAPON_IDS) { const it = B.items['weapon.' + w], now = defOf(C, 'weapon.' + w); if (it && it.def !== now && tierOf(w, it, now).t === 'quick') ids.push(w); }
  if (!ids.length) { console.log('빠른 측정이 필요한 무기 없음'); return; }
  const R = await Q.quick(ids);
  for (const w of ids) {
    const r = R[w]; console.log(Q.line(w, r));
    Object.assign(B.items['weapon.' + w], { val: +r.val.toFixed(3), at: new Date().toLocaleDateString('sv'), src: `빠른 측정 (wgap_quick.js, 전체 측정 ${r.base.toFixed(3)} 대비)`, def: r.def, quick: { sig: r.sig, d: +r.d.toFixed(4) } });
  }
  save(B);
}

module.exports = { tierOf, TIER, SLOPE, defOf, universe, check, sync, OP, RARE, OP_ITEM, opOf, opMul };   // 먼저 내보낸다 (ctab.js 가 이 파일을 되불러 OP 를 씀)
if (require.main === module) (async () => {
  const C = require(path.resolve(__dirname, '..', 'src', 'core.js'));
  if (process.argv.includes('--measure')) { measure(C, arg('measure', '').split(',').filter(Boolean)); for (const m of sync(C)) console.log(m); }
  else if (process.argv.includes('--quick')) { const a = arg('quick', '') || ''; await quick(C, a.startsWith('--') ? [] : a.split(',').filter(Boolean).map((x) => x.replace('weapon.', ''))); }
  else if (process.argv.includes('--sync')) for (const m of sync(C)) console.log(m);
  const r = check(C, process.argv.includes('--all'));
  console.log(r.txt);
  process.exitCode = r.nBad ? 1 : 0;
})();
