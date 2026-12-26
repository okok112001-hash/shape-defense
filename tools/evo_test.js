'use strict';
/* 진화와 스킬 점검: node tools/evo_test.js [core.js] [--quick]
   (--quick: 20분 스트레스를 무기 종류마다 2분으로 줄인다) */
const assert = require('assert');
const path = require('path');
const argv = process.argv.slice(2);
const CORE = path.resolve(argv.find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'src', 'core.js'));
const QUICK = argv.includes('--quick');
const Core = require(CORE);
// T33c: 증강·파츠 개편으로 없어진 예전 항목 중 기구 검사에 쓰던 것을 이 검사 안에서만 되살린다 (pool: false 라 뽑기에 안 나옴, 생성 목록은 불러올 때 정해져 영향 없음)
{ const pct = (k) => (s, v) => { s[k] += v / 100; }, mx = (k) => (s, v) => { s[k] = Math.max(s[k], v / 100); };
  const P = { dmg: { v: [5.3, 10.5, 21, 53], ap: pct('dmgPct') }, rate: { v: [3.6, 6.5, 15, 35], ap: pct('ratePct') }, crit: { v: [5.8, 10.5, 23, 40], ap: pct('crit') }, mob: { v: [6.5, 14, 26, 67], ap: pct('mobPct') } };
  for (const id in P) Core.PARTS[id] = Object.assign({ name: '(검사) ' + id, min: 0, d: (v) => id + ' ' + v }, P[id]);
  const A = { l_burn: { v: [12.5, 25, 50, 125], ap: pct('ign') }, p_frost: { v: [19, 33, 58, 78], ap: (s, v) => { s.slow = Math.max(s.slow, v / 100); } },
    r_twin: { v: [0, 0, 53, 100], ap: mx('twin') }, c_corrode: { v: [2.2, 4.5, 8.1, 20], ap: pct('aVuln') }, l_lens: { v: [50, 103, 220, 620], ap: pct('lens') },
    l_orbit: { v: [0, 0, 47, 120], ap: mx('orbit') }, s_knock: { v: [48, 48, 48, 48], ap: (s, v) => { s.knock += v; } },
    b_frost: { v: [62, 62, 62, 62], w: [3, 20, 65, 200], ap: (s, v, w) => { s.slow = Math.max(s.slow, v / 100); s.onSlow += w / 100; } },
    r_mark: { v: [17, 33, 59, 160], ap: (s, v) => { s.vuln = Math.max(s.vuln, v / 100); s.vulnT = 4; } }, t_chain: { v: [1, 1, 2, 10], ap: (s, v) => { s.chain += v; } } };
  for (const id in A) Core.AUGS[id] = Object.assign({ name: '(검사) ' + id, min: 0, for: 'all', pool: false, d: (v) => id + ' ' + v }, A[id]); }
Core.PREP.ready = Core.PREP.ready0 = 0;   // 웨이브 앞 준비 시간(T17e)은 맨 끝 묶음에서 따로 본다
const { CFG, BAL, WEAPONS, WEAPON_IDS, SKILLS } = Core;
// 사거리 모양 (T42): 다른 검사는 예전처럼 전장 전체를 보게 끄고, 사거리 모양 검사에서만 켠다
// 시드로 뽑는 시작 무기는 처음 8종에서만: 새 무기가 늘어도(T53c3 칼부터) 시드마다의 장면이 그대로다. 새 무기의 검사는 따로 (맨 아래)
const T0 = { newGame: Core.test.newGame };   // 원래 것 (모든 무기에서 뽑음)
for (const o of [Core, Core.test]) { const f = o.newGame; o.newGame = function (...a) { if (a.some(Array.isArray)) return f.apply(this, a); const cut = WEAPON_IDS.splice(8); try { return f.apply(this, a); } finally { WEAPON_IDS.push(...cut); } }; }
const ZONE0 = {}; for (const t of WEAPON_IDS) if (WEAPONS[t].zone) { ZONE0[t] = WEAPONS[t].zone; WEAPONS[t].zone = null; }
// T33a: 스킬 저장이 노드 id 로 바뀜. 예전 (가지, 단계) 주소를 노드 id 로
//   T53c: 형태 둘로 줄었지만 검사는 예전 가지 번호를 그대로 쓴다. 빈 줄 [] 은 T53c2 에서 코드째 지운 가지 (번호가 밀리지 않게 자리만 남김)
const OLD = {
  blaster: [['hang', 'spray', 'bltrain', 'endless'], [], ['stick', 'uboom', 'oldshard', 'pfmove'], ['tracer', 'lastbelt', 'deepst', 'backbl']],
  shotgun: [['slugb', 'shove', 'homer'], [], ['mineb', 'wreckm', 'chainm', 'clay'], ['clash', 'kickup', 'bait']],
  laser: [['holdb', 'lens', 'always', 'overload', 'tilt'], ['prismb', 'mirror', 'rainbow'], [], [], ['thickb', 'hotend', 'scatter', 'gather']],
  pulse: [['bhole', 'rback'], [], ['fieldb', 'well', 'collapse', 'antigrav'], ['parry', 'fwall'], ['buffer', 'guard', 'timewarp']],
  mortar: [['nukeb', 'shockw', 'critm', 'fallout'], [], [], ['crackb', 'aftersh', 'bigquake', 'delayf'], ['tacnuke', 'dud', 'linkck', 'pillar']],
  tesla: [[], ['loop', 'widen', 'cage', 'shortc', 'snapc'], ['arcb'], ['ballb', 'eat', 'dive', 'twinball'], ['spark', 'linkb']],
  rail: [['overkill', 'relay', 'streak'], ['laserm', 'markv', 'crack'], ['wedgeb', 'twinsn'], ['beacon'], ['sleepb']],
  acid: [['strongac', 'dsvb', 'wangsu'], [], ['holearm', 'react'], ['blob', 'breed', 'kingb'], ['blobpop', 'slimeth']],
  blade: [['iai', 'halve', 'onestroke', 'shift'], ['recut'], ['afterim'], ['flurry', 'shade', 'hack', 'wound'], ['bdance'], ['longtip']],
  drone: [['addfl', 'encirc', 'volley'], ['kamikaze'], ['swoop'], ['bigbody', 'tractor', 'hangar'], ['bombrun'], ['supply']],
  cloud: [['thunderb', 'efield', 'darkcl'], ['lrod', 'clap'], ['scud', 'downpour', 'flood', 'murk'], ['dump'], ['evap']],
};   // 무기마다 마지막 줄은 T53c1b 의 새 노드
for (const t in OLD) assert.deepStrictEqual([].concat(...OLD[t]).sort(), SKILLS[t].all.map((n) => n.id).sort(), t + ': 옛 가지와 노드가 같다');
const oldBr = (t) => OLD[t].map((ids) => ({ name: ids[0], nodes: ids.map((id) => SKILLS[t].by[id]) }));
const K = (w, l, t) => OLD[w.type][l][t];
function skLine(w, l, ranks) { if (!w.sk || Array.isArray(w.sk)) w.sk = {}; OLD[w.type][l].forEach((id, t) => { const r = ranks[t] || 0; if (r) w.sk[id] = r; else delete w.sk[id]; }); Core.dirty(w); }
function skLines(w, lines) { w.sk = {}; lines.forEach((r, l) => { if (r && OLD[w.type][l]) skLine(w, l, r); }); }
const UP = (k, l, t) => Core.skillUp(k, K(Core.S.slots[k] || { type: 'blaster' }, l, t));
const INF = (w, l, t) => Core.skillInfo(w, K(w, l, t));
const TXT = (w, l, t, r) => Core.skillText(w, K(w, l, t), r);
const CM = Core.CAP_M;   // 궁극(포인트 3개)의 핵심 수치 배율
let n = 0;
const ok = (name) => { n++; console.log('ok  ' + name); };
function mulberry32(a) { return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const num = (st) => { const o = {}; for (const k in st) if (typeof st[k] === 'number') o[k] = st[k]; return o; };
const finite = (st, what) => { for (const k in st) if (typeof st[k] === 'number') assert(Number.isFinite(st[k]), `${what}: ${k} = ${st[k]}`); };
function game(seed) { Core.seed(seed || 1); Core.newGame(520); const S = Core.S; S.gold = 1e9; return S; }
function put(type, k, lv, evo) {   // k번 칸에 무기를 놓는다. evo면 그 단계에서 진화시킨다 (형태 없이: 모든 노드를 찍을 수 있고 포인트 0)
  const S = Core.S, w = Core.newWeapon(type); w.lv = lv; S.slots[k] = w;
  if (evo) { assert(Core.evolve(k, 0).ok); delete w.form; w.skp = 0; }
  return w;
}

/* 1. 진화 조건과 비용 (T53c: 50강, 형태 둘 중 하나, 단계는 이어짐) */
{
  const S = game(), w = put('blaster', 0, 49);
  w.parts[0] = { id: 'dmg', g: 2 }; w.augs[1] = { id: 'a_dmg', g: 1 };
  assert.strictEqual(Core.canEvolve(0).ok, false); assert.strictEqual(Core.canEvolve(0).reason, 'lv');
  assert.strictEqual(Core.canEvolve(3).reason, 'none');
  assert.strictEqual(Core.evolve(0, 0).ok, false); assert(!w.evo && w.lv === 49);
  assert(!Core.upgradeInfo(w).max); w.lv = 50; assert(Core.upgradeInfo(w).max, '진화 전은 50강에서 멈춤'); assert.strictEqual(Core.upgrade(0).reason, 'max');
  S.gold = CFG.evoCost - 1;
  assert.strictEqual(Core.canEvolve(0).ok, false); assert.strictEqual(Core.canEvolve(0).reason, 'gold');
  S.gold = CFG.evoCost + 7; S.pendingAug = { slot: 0, lv: 50, options: [] };
  assert.strictEqual(Core.canEvolve(0).reason, 'busy'); S.pendingAug = null;
  assert.strictEqual(Core.evolve(0).reason, 'form', '형태를 골라야 함'); assert.strictEqual(Core.evolve(0, 2).reason, 'form'); assert.strictEqual(S.gold, CFG.evoCost + 7);
  const r = Core.evolve(0, 1);
  assert(r.ok); assert.strictEqual(S.gold, 7, '진화 비용 차감');
  assert(w.evo === true && w.lv === 50 && w.form === 1, '단계는 그대로, 형태 1');
  assert.strictEqual(Core.formOf(w).name, '기폭');
  assert.strictEqual(w.parts[0].id, 'dmg'); assert.strictEqual(w.augs[1].id, 'a_dmg', '파츠와 증강 유지');
  assert.strictEqual(Core.canEvolve(0).reason, 'evo'); assert.strictEqual(Core.evolve(0, 0).ok, false, '한 번만');
  assert.strictEqual(Core.skillPoints(w).left, 1, '진화하면 1점');
  assert.strictEqual(Core.skillInfo(w, 'hang').reason, 'form', '다른 형태의 노드'); for (const t of WEAPON_IDS) for (const n of SKILLS[t].all) if (n.br < 0) assert.strictEqual(Core.skillInfo(Object.assign(Core.newWeapon(t), { evo: true, form: 0, sk: {}, skp: 1 }), n.id).reason, 'form', '형태에 들지 않은 노드');
  assert.strictEqual(Core.skillUp(0, 'hang').ok, false); assert(Core.skillUp(0, 'stick').ok); assert(!Core.upgradeInfo(w).max);
  ok('진화 조건(50강, 형태, 재화, 한 번만), 단계·파츠·증강 유지, 1점, 다른 형태는 잠김');
}

/* 1b. 형태 (T53c, 설계서 docs/overhaul.md 1절) */
{
  const T = { blaster: ['탄막 14', '기폭 14'], shotgun: ['강타 14', '함정 14'], laser: ['끈질긴 빛 16', '프리즘 14'], pulse: ['특이점 13', '보루 13'], mortar: ['초토화 14', '땅울림 14'], tesla: ['갈래 번개 14', '떠돌이 번개 14'], rail: ['표적 14', '연쇄 처치 14'], acid: ['녹아내림 14', '살아 있는 산 14'], blade: ['발도 14', '난무 14'], drone: ['편대 14', '모함 14'], cloud: ['폭풍 14', '궂은 날씨 14'] };
  assert.strictEqual(Core.SK_TOTAL, 10); assert.deepStrictEqual([50, 54, 55, 75, 95, 100, 130].map(Core.skEarn), [1, 1, 2, 6, 10, 10, 10]);
  // 남는 포인트 없음 (사용자 2026-12-22): 10점을 어떤 순서로 찍어도 쓸 데 없이 남지 않는다. 모든 찍기 상태를 훑는다.
  const waste = (N, P) => { const seen = new Set(), ix = {}; N.forEach((n, i) => { ix[n.id] = i; }); let w = 0;
    const go = (r, left) => { const k = r.join(); if (seen.has(k)) return; seen.add(k); let any = false;
      N.forEach((n, i) => { if (r[i] >= n.max || n.cost > left || (n.par != null && r[ix[n.par]] < N[ix[n.par]].max) || (n.alt && N.some((m, q) => m !== n && m.alt === n.alt && r[q]))) return; any = true; const q = r.slice(); q[i]++; go(q, left - n.cost); });
      if (!any) w = Math.max(w, left); }; go(N.map(() => 0), P); return w; };
  for (const t of WEAPON_IDS) for (const b of SKILLS[t].br) { assert.strictEqual(waste(b.nodes, Core.SK_TOTAL), 0, b.name + ' 남는 포인트'); assert(waste(b.nodes, Core.SK_TOTAL + Core.BUILDS.archive.pts) <= Core.BUILDS.archive.pts, b.name + ' 대서고'); }   // 지혜의 대서고(T84b)의 12점은 3점짜리 큰 스킬만 남긴 무기에서 1~2점이 남을 수 있다
  for (const t of WEAPON_IDS) {
    const pts = SKILLS[t].br.map((b) => { const g = {}; let s = 0; for (const n of b.nodes) { const v = n.max * n.cost; if (n.alt) g[n.alt] = v; else s += v; } return b.name + ' ' + (s + Object.values(g).reduce((a, x) => a + x, 0)); });
    assert.deepStrictEqual(pts, T[t], t + ' 형태와 점수');
    for (let f = 0; f < 2; f++) {   // 형태마다: 100강까지 받은 포인트로 다 찍을 수 있고, 다 찍으면 skLeft 0
      const S = game(), w = put(t, 0, 100); assert(Core.evolve(0, f).ok); assert.strictEqual(Core.skillPoints(w).left, 10, '100강에서 진화하면 10점'); assert(Core.skLeft(w) === 10); w.skp = 20;
      for (let k = 0; k < 9; k++) for (const n of SKILLS[t].br[f].nodes) while (Core.skillUp(0, n.id).ok);
      assert.strictEqual(Core.skLeft(w), 0, t + ' ' + f + ' 다 찍음'); assert(Object.keys(w.sk).every((id) => SKILLS[t].by[id].br === f));
      w.sk.nope = 1; w.sk[SKILLS[t].br[1 - f].root] = 1; Core.setState(S); assert(!w.sk.nope && !w.sk[SKILLS[t].br[1 - f].root], '다른 형태의 저장은 버림'); assert(w.lv === 100 && w.form === f, '새 저장은 그대로');
    }
  }
  // T53c 앞의 저장: 진화 뒤 0강부터 세던 무기는 100 + 단계로 (공격력 같음), 형태는 많이 찍은 가지로, 스킬은 다시
  const S = game(), w = put('tesla', 0, 100); w.evo = true; w.lv = 12; w.skp = 2; w.sk = { ballb: 2, thunderb: 3 }; delete S.ev; Core.setState(S);
  assert(w.lv === 112 && w.form === 1 && w.skp === 10 && !Object.keys(w.sk).length); assert(Math.abs(Core.stats(w).dmg - WEAPONS.tesla.dmg * CFG.evoAtk * Math.pow(1.05, 100) * Math.pow(1.03, 12)) < 1e-6 * Core.stats(w).dmg);
  // T53c2: 코드째 지운 스킬이 든 저장 (개편판의 것, 형태가 없던 예전 것): 그 노드만 버리고 포인트가 돌아오며 오류 없이 돈다
  { const GONE = { shotgun: ['flameb', 'sea', 'dragon'], laser: ['meltb', 'ember', 'vanish', 'frostb', 'frostsp', 'shatter'], pulse: ['twinstar', 'afterg', 'orbb', 'reson', 'meteor', 'rwback'],
      mortar: ['carpet', 'bombbay', 'airstrike', 'missile', 'mirv', 'twinm'], tesla: ['hvarc', 'thunderb', 'efield', 'cloud', 'chainb', 'multid', 'stepup', 'longarc'], rail: ['multiaim', 'bwatch', 'bboom'], acid: ['rainb', 'downpour'] };
    for (const t in GONE) for (const old of [0, 1]) {
      const S = game(3), w = put(t, 2, 80); assert(Core.evolve(2, 0).ok); const root = SKILLS[t].br[0].root; w.skp = 7; w.sk = { [root]: 1 };
      for (const id of GONE[t]) { assert(!SKILLS[t].by[id], '지운 노드 ' + id); w.sk[id] = 1; }
      w.mt = { k: 0, t0: 0, ta: 1 }; w.at = 1; w.nv = 0.2; w.mtc = 1;   // 지운 기구가 남긴 값
      if (old) { delete w.form; w.lv = 30; delete S.ev; }
      const T = JSON.parse(JSON.stringify(S)); for (const x of T.slots) if (x) delete x._s; Core.setState(T);
      const v = Core.S.slots[2]; assert.deepStrictEqual(v.sk, old ? {} : { [root]: 1 }, '저장 정리 ' + t); assert(v.form === 0 && Core.skillPoints(v).left === (old ? Core.SK_TOTAL : 6), '포인트가 돌아옴 ' + t);
      Core.S.spawnAcc = -1e9; foe(250, 420); foe(150, 300); for (let i = 0; i < 240; i++) Core.step(1 / 60); finite(num(Core.stats(v)), t + ' 저장'); assert(Core.S.enemies.every((e) => Number.isFinite(e.hp)));
    } }
  ok('형태 16개의 점수, 받는 포인트 10, 어떻게 찍어도 안 남음, 다 찍으면 남은 몫 0, 저장 정리와 예전 저장 옮기기');
}

/* 2. 전투력 연속성 */
for (const t of WEAPON_IDS) {
  const S = game(), w = put(t, 0, 50);
  w.parts[0] = { id: 'crit', g: 1 }; w.augs[0] = { id: 'a_rate', g: 2 };
  const a = num(Core.stats(w)); assert(Core.evolve(0, 0).ok); const b = num(Core.stats(w));
  assert(CFG.evoAtk > 1 && Math.abs(b.dmg / a.dmg - CFG.evoAtk) < 1e-9, t + ': 진화하면 공격력 배수 (T74)'); b.dmg = a.dmg;
  assert.deepStrictEqual(b, a, t + ': 진화 직후 나머지 능력치가 50강과 같다');
  assert(Math.abs(Core.stats(w).dmg - WEAPONS[t].dmg * CFG.evoAtk * BAL.lvMul(50) * (1 + 0.058 * 0 + Core.stats(w).dmgPct)) < 1e-6 * Core.stats(w).dmg);
}
ok('진화 직후 능력치 = 50강 능력치 x 진화 공격력 (모든 무기)');

/* 3. 비용 고정(T53b2), 성공률, 피해 배수, 5강마다 포인트, 증강 없음 */
{
  const S = game(7), w = put('rail', 0, 50); assert(Core.evolve(0, 0).ok);
  const rate = (L) => Math.max(0.03, Math.min(1, BAL.success(L) + Core.bstats().luck));
  let tries = 0, gotAt = [];
  while (w.lv < 110 && tries < 20000) {
    const info = Core.upgradeInfo(w); tries++;
    assert.strictEqual(info.cost, CFG.upCost, '진화해도 강화 비용은 같다'); assert.strictEqual(info.rate, rate(w.lv + 1), '성공률은 단계 기준'); assert(!info.max);
    const before = S.gold, lv0 = w.lv, p0 = Core.skillPoints(w).total;
    const r = Core.upgrade(0); assert(r.ok);
    assert(!S.pendingAug, '진화한 무기는 증강 제안이 없다');
    if (r.success) {
      assert.strictEqual(w.lv, lv0 + 1);
      const expect = (w.lv % CFG.skEvery === 0 && w.lv <= CFG.skEnd) ? 1 : 0;
      assert.strictEqual(Core.skillPoints(w).total - p0, expect, `${w.lv}강 포인트`); assert.strictEqual(!!r.point, !!expect);
      if (expect) gotAt.push(w.lv);
      const st = Core.stats(w), want = WEAPONS.rail.dmg * CFG.evoAtk * Math.pow(1.05, Math.min(100, w.lv)) * Math.pow(1.03, Math.max(0, w.lv - 100));
      assert(Math.abs(st.dmg - want) < 1e-9 * st.dmg, '피해 = 100강까지 1.05배, 그 뒤 1.03배씩');
    }
    if (!r.saved) assert.strictEqual(before - S.gold, CFG.upCost);
  }
  assert.strictEqual(w.lv, 110); assert.deepStrictEqual(gotAt, Array.from({ length: 9 }, (_, i) => 55 + i * 5));
  assert.strictEqual(Core.skillPoints(w).total, 10); assert(Math.abs(BAL.success(150) - 0.1) < 1e-12, '100강 뒤 성공률 10%');
  // 일반 무기와 기지
  const w2 = put('rail', 1, 4); assert.strictEqual(Core.upgradeInfo(w2).cost, CFG.upCost); assert.strictEqual(Core.upgradeInfo(S.base).cost, CFG.upCost); S.base.lv = 60; assert(!Core.upgradeInfo(S.base).max); S.base.lv = 100; assert(Core.upgradeInfo(S.base).max, '기지는 100강까지');
  ok('강화 비용 고정, 성공률 곡선 그대로, 피해 배수, 5강마다 포인트(모두 10), 증강 제안 없음, 100강 뒤에도 강화');
}

/* 4. 포인트 하락 뒤 다시 올라도 중복 지급 없음 */
{
  const S = game(3), w = put('laser', 0, 60); Core.evolve(0, 0); assert.strictEqual(w.skp, 3);
  assert.strictEqual(Core.evoLose(w, 5), 5); assert.strictEqual(w.lv, 55); assert.strictEqual(w.hi, 60);
  let g = 0; while (w.lv < 60 && g++ < 500) Core.upgrade(0);
  assert.strictEqual(w.lv, 60); assert.strictEqual(w.skp, 3, '이미 받은 55, 60강은 다시 주지 않는다');
  g = 0; while (w.lv < 65 && g++ < 500) Core.upgrade(0);
  assert.strictEqual(w.skp, 4);
  ok('가장 높이 도달한 단계 보호 (포인트 중복 없음)');
}

/* 5. 선행 조건과 포인트 소모 (T33k: 저격포 나무 연쇄 처치 [과잉 살상 3랭크 → 증폭 전달 2랭크 → 연속 사냥 3점]) */
{
  const S = game(), w = put('rail', 0, 100, true);
  assert.strictEqual(UP(0, 0, 0).ok, false); assert.strictEqual(UP(0, 0, 0).reason, 'points');
  w.skp = 20;
  assert.strictEqual(UP(0, 0, 1).reason, 'lock'); assert.strictEqual(UP(0, 0, 2).reason, 'lock');
  for (let i = 0; i < 2; i++) assert(UP(0, 0, 0).ok);
  assert.strictEqual(UP(0, 0, 1).ok, false, '앞 노드 2/3에서는 다음 노드 잠김');
  assert(UP(0, 0, 0).ok); assert.strictEqual(UP(0, 0, 0).reason, 'max');
  assert(UP(0, 0, 1).ok); assert.strictEqual(UP(0, 0, 2).ok, false, '1/2에서는 마지막 노드 잠김');
  assert(UP(0, 0, 1).ok); assert(UP(0, 0, 2).ok); assert.strictEqual(UP(0, 0, 2).ok, false);
  assert.strictEqual(Core.skillPoints(w).spent, 8, '큰 노드는 한 번에 3점'); assert.strictEqual(Core.skillPoints(w).left, 12);
  { const w2 = put('laser', 1, 100, true); w2.skp = 12; skLine(w2, 0, [5, 5, 0]); Core.dirty(w2); assert.strictEqual(Core.skillPoints(w2).left, 2); assert.strictEqual(UP(1, 0, 2).reason, 'points', '큰 노드는 2점으로는 못 찍는다'); assert.strictEqual(INF(w2, 0, 2).cost, 3); w2.skp = 13; assert(UP(1, 0, 2).ok); assert.strictEqual(Core.skillPoints(w2).left, 0); }
  for (let l = 1; l < 3; l++) for (let t = 0; t < 3; t++) { while (UP(0, l, t).ok); }
  assert.strictEqual(Core.skillPoints(w).left, 0); assert.strictEqual(UP(0, 3, 0).reason, 'points');
  const nw = put('blaster', 1, 100); assert.strictEqual(UP(1, 0, 0).ok, false, '일반 무기는 스킬을 못 찍는다');
  ok('스킬 선행 조건(앞 노드를 다 찍어야 열림), 최대 랭크, 큰 노드 3점, 포인트 소모, 환불 없음');
}

/* 5b. 나무 구조 (T33a): 부모, 갈라짐, 택일 묶음, 큰 노드, 저장 정리 */
{
  const { TREE, SN, LINE } = Core, old = SKILLS.blaster;
  // 가지 A: hang(3) -> bltrain(2, 택일 x) / endless(큰 노드 3점, 택일 x),  bltrain -> spray(1).  가지 B: stick(2) 하나. 가지 C: turret(1, 택일 r) / slugb(1, 택일 r) (가지 뿌리끼리 택일)
  SKILLS.blaster = TREE([LINE('A', [SN('hang', 3), SN('bltrain', 2, 1, { alt: 'x' }), SN('endless', 1, 3, { par: 'hang', alt: 'x' }), SN('spray', 1, 1, { par: 'bltrain' })]),
    LINE('B', [SN('stick', 2)]), LINE('C', [SN('addfl', 1, 1, { alt: 'r' }), SN('slugb', 1, 1, { par: null, alt: 'r' })])]);
  try {
    const T = SKILLS.blaster;
    assert.deepStrictEqual(T.nodes.map((n) => n.dp), [1, 2, 2, 3, 1, 1, 1], '깊이'); assert.deepStrictEqual(T.by.hang.kids, ['bltrain', 'endless'], '갈라짐');
    assert.deepStrictEqual(T.br.map((b) => b.root), ['hang', 'stick', 'addfl']);
    const S = game(), w = put('blaster', 0, 100, true); w.skp = 20;
    const up = (id) => Core.skillUp(0, id), why = (id) => Core.skillInfo(w, id).reason;
    assert.strictEqual(why('bltrain'), 'lock'); assert.strictEqual(why('endless'), 'lock'); assert.strictEqual(why('spray'), 'lock');
    up('hang'); up('hang'); assert.strictEqual(why('bltrain'), 'lock', '앞 노드를 다 찍어야 열림'); up('hang');
    assert(Core.skillInfo(w, 'bltrain').can && Core.skillInfo(w, 'endless').can, '갈라진 두 노드 모두 열림');
    assert(up('bltrain').ok); assert.strictEqual(why('endless'), 'alt', '택일: 한쪽에 1점이면 다른 쪽 잠김'); assert.strictEqual(Core.skillInfo(w, 'endless').alt, 'bltrain');
    assert.strictEqual(up('endless').ok, false); assert.strictEqual(why('spray'), 'lock'); up('bltrain'); assert(up('spray').ok, '찍은 쪽의 다음 노드');
    assert(up('addfl').ok); assert.strictEqual(why('slugb'), 'alt', '가지 뿌리끼리 택일'); assert(up('stick').ok);
    assert.strictEqual(Core.skillPoints(w).spent, 3 + 2 + 1 + 1 + 1); assert.deepStrictEqual(w.sk, { hang: 3, bltrain: 2, spray: 1, addfl: 1, stick: 1 });
    const st = Core.stats(w); assert(st.hang === 3 * Core.BL.hgN && st.rain > 0 && st.fln === 1 && st.pf > 0 && !st.endT && !st.slug, '찍은 노드만 적용');
    const w2 = put('blaster', 1, 100, true); w2.skp = 20; Core.skillUp(1, 'hang'); Core.skillUp(1, 'hang'); Core.skillUp(1, 'hang');
    w2.skp = 5; assert.strictEqual(Core.skillInfo(w2, 'endless').reason, 'points'); w2.skp = 6; assert(Core.skillUp(1, 'endless').ok, '큰 노드 3점'); assert.strictEqual(Core.skillPoints(w2).left, 0);
    assert.strictEqual(Core.skillInfo(w2, 'bltrain').reason, 'alt');
    // 저장 정리: 없는 노드 id 와 예전 줄 배열은 버림
    w.sk.nope = 2; w2.sk = [[5, 5, 1], [0, 0, 0], [0, 0, 0]]; Core.setState(Core.S);
    assert(!('nope' in w.sk) && w.sk.hang === 3, '없는 노드만 버림'); assert.deepStrictEqual(w2.sk, {}, '예전 줄 배열은 버림');
  } finally { SKILLS.blaster = old; }
  ok('나무 구조: 깊이·갈라짐, 앞 노드 다 찍어야 열림, 택일(갈림·가지 뿌리), 큰 노드 점수, 저장 정리');
}

/* 6. 모든 노드, 모든 랭크가 능력치를 바꾼다 */
{
  let cnt = 0;
  for (const t of WEAPON_IDS) {
    for (const node of SKILLS[t].all) {
      const line = SKILLS[t].br[node.br] || { name: '(보관)' };
      for (let r = 1; r <= node.max; r++) {
        game(); const w = put(t, 0, 100, true);
        for (let p = node.par; p != null; p = SKILLS[t].by[p].par) w.sk[p] = SKILLS[t].by[p].max;   // 앞 노드(부모 사슬)를 다 찍은 상태에서 (배율로 곱하는 노드가 있다)
        w.sk[node.id] = r - 1; Core.dirty(w); const a = num(Core.stats(w)); finite(a, `${t} ${node.id} r${r - 1}`);
        w.sk[node.id] = r; Core.dirty(w); const b = num(Core.stats(w)); finite(b, `${t} ${node.id} r${r}`);
        const diff = Object.keys(b).filter((k) => b[k] !== a[k]);
        assert(diff.length, `${t} ${line.name} ${node.id} 랭크 ${r}: 능력치 변화 없음`);
        const txt = Core.skillText(w, node.id, r); assert(txt && !/NaN|undefined/.test(txt), `${t} ${node.id} 설명: ${txt}`);
        cnt++;
      }
    }
  }
  ok(`모든 노드 x 모든 랭크 ${cnt}개: 능력치 변화, NaN 없음, 설명 문구`);
}

/* 6b. 새 줄은 증강과 더해진다 */
{
  game(); const b = put('blaster', 0, 100, true); b.augs[0] = { id: 'a_rate', g: 2 }; b.sk = { hang: 3, spray: 3 }; Core.dirty(b);
  assert(Math.abs(Core.stats(b).ratePct - Core.AUGS.a_rate.v[2] / 100) < 1e-12 && Core.stats(b).spray > 0 && Core.stats(b).hang > 0, '증강(영웅 속사) + 난사');
  // 새 줄은 증강과 더해진다: 파츠/증강의 공격 속도, 화상, 둔화와 함께
  game(); const sg = put('shotgun', 0, 100, true); sg.augs[0] = { id: 'l_burn', g: 3 }; sg.parts[0] = { id: 'rate', g: 2 }; sg.sk = { mineb: 3 }; Core.dirty(sg);
  assert(Core.stats(sg).ign > 0 && Core.stats(sg).mine > 0, '증강 화상과 지뢰가 함께 있다');
  game(); const pl = put('pulse', 0, 100, true); pl.augs[0] = { id: 'p_frost', g: 3 }; skLine(pl, 2, [3, 2, 0]); Core.dirty(pl);
  assert(Math.abs(Core.stats(pl).slow - Core.AUGS.p_frost.v[3] / 100) < 1e-12 && Core.stats(pl).fld === 3 * Core.PL.fldP, '빙결장 둔화와 역장 끌어당김은 따로 있다');
  ok('새 줄은 증강과 더해진다 (공격 속도, 화상, 둔화)');
}

/* 7. 새 노드의 동작 (줄마다 아래 7c~7f 와 11) */
function foe(x, y, hp) { const e = { type: 'basic', lane: Math.floor(x / 100), x, y, r: 19, hp: hp || 1e9, maxHp: hp || 1e9, speed: 0, leak: 1, gold: 0, boss: false, born: 0, slowT: 0, slowPct: 0, vulnT: 0, vulnPct: 0, burnT: 0, burnDps: 0, burnSt: null, stunT: 0, dead: false, flash: 0 }; Core.S.enemies.push(e); return e; }
function maxNodes(w, l) { SKILLS[w.type].br[l].nodes.forEach((nd, t) => { w.sk[K(w, l, t)] = nd.max; }); Core.dirty(w); }

/* 8. 단계 손실: 진화한 무기는 50강 아래로 내려가지 않고 진화가 풀리지 않는다 (T53c) */
{
  const corr = (S) => { S.enemies.push({ type: 'corrode', boss: true, y: 100, x: 250, r: 52, hp: 1e12, maxHp: 1e12, speed: 0, leak: 0, gold: 0, slowT: 0, vulnT: 0, burnT: 0, stunT: 0, dead: false, abT: 0.001 }); S.corr = { k: 0, t: 0.01 }; Core.step(1 / 60); Core.step(1 / 60); };
  const evo = (t, lv) => { const w = put(t, 0, lv); assert(Core.evolve(0, 0).ok); return w; };
  let S = game(5), w = evo('blaster', 53); w.sk.hang = 1; w.parts[0] = { id: 'dmg', g: 1 };
  corr(S); assert(w.evo && w.lv === 50 && w.hi === 53 && w.sk.hang === 1 && S.slots[0] === w && w.parts[0].id === 'dmg', '부식 -5: 50강에서 멈추고 스킬 유지'); assert(S.notes.length, '알림');
  S = game(5); w = evo('mortar', 77); corr(S); assert(w.evo && w.lv === 72, '부식 77 -> 72');
  Core.evoLose(w, 1000); assert(w.evo && w.lv === 50, '손실이 아무리 커도 50강');
  // 일반 무기는 예전 규칙: 3강 -5 -> 파괴
  S = game(5); w = put('rail', 0, 3); corr(S); assert(S.slots[0] === null, '일반 3강 부식: 파괴(기존 규칙)');
  // 도박사: 50강에서는 하락이 없고, 90강에서는 89강
  let t = 0; const orig = BAL.success; BAL.success = () => 0;
  S = game(9); w = evo('blaster', 50); S.pacts.push('gamble'); S.gold = 1e12;
  while (t++ < 300) { w.lv = 50; Core.dirty(w); const r = Core.upgrade(0); assert(r.ok && !r.drop && w.evo && w.lv === (r.success ? 51 : 50), '도박사: 50강 진화 무기는 안 내려감'); }
  S = game(11); w = evo('blaster', 90); S.pacts.push('gamble'); S.gold = 1e12; t = 0; let dropSeen = false;
  while (!dropSeen && t++ < 20000) { w.lv = 90; Core.dirty(w); const r = Core.upgrade(0); if (r.drop) { dropSeen = true; assert(w.evo && w.lv === 89); } }
  assert(dropSeen); BAL.success = orig;
  // 유물 거래 (T47g): 전설 파츠 둘, 다음 2웨이브 상점 못 씀 (강화는 그대로)
  S = game(13); w = put('laser', 1, 63, true); S.wn = 7; S.gold = 1e9;
  let r = Core.choosePact.call(null, (S.pendingPact = ['relic'], 0));
  assert(w.evo && w.lv === 63 && r.items.length === 2 && r.items.every((o) => o.item.g === 3), '유물: 전설 둘, 강화 그대로');
  Core.shopRoll(true); assert(Core.shopBuy(0).reason === 'ban' && Core.shopReroll().reason === 'ban'); S.wn = 8; assert(Core.shopBuy(0).ok, '유물: 웨이브 번호 +relicBan 뒤 상점');
  ok('단계 손실: 부식·도박사는 50강 아래로 안 내려감, 유물(상점 금지), 일반 무기 규칙 유지');
}

/* 9. 분해와 단계 비교 */
{
  const S = game(), w = Core.newWeapon('laser'); w.lv = 0; const w2 = Core.newWeapon('blaster'); w2.lv = 100; w2.evo = true; w2.lv = 0; w2.sk = {};
  const w3 = Core.newWeapon('pulse');
  S.inv[0] = w; S.inv[1] = w2; S.inv[2] = w3; S.inv[3] = { kind: 'p', id: 'dmg', g: 0 };
  assert.strictEqual(Core.meltSafe(w2), true); const v = Core.meltAllValue(); assert.strictEqual(v.n, 3, '진화 무기는 모두 분해에서 제외');
  const res = Core.meltAll(); assert.strictEqual(res.n, 3); assert(S.inv[1] === w2, '진화한 무기는 남는다');
  w2.lv = 112; assert.strictEqual(Core.meltValue(w2), Math.round(30 + 4 * 112 + 0.04 * 112 * 112));
  Core.seed(1); ok('모두 분해 제외, 분해 값은 단계 기준');
}

/* 11. 새 스킬 줄(블래스터, 산탄포, 레이저, 펄스)의 동작: 모든 노드 x 모든 랭크가 눈에 보이는 변화를 만든다 */
const FOE_KEYS = { type: 'basic', r: 19, speed: 0, leak: 1, gold: 0, boss: false, born: 0, slowT: 0, slowPct: 0, vulnT: 0, vulnPct: 0, burnT: 0, burnDps: 0, burnSt: null, stunT: 0, dead: false, flash: 0, hlN: 0, hol: 0 };
function foe2(x, y, o) { const e = Object.assign({ lane: Math.max(0, Math.min(4, Math.floor(x / 100))), x, y, hp: 1e12, maxHp: 1e12 }, FOE_KEYS, o || {}); Core.S.enemies.push(e); return e; }
function layout(type, speed, line) {
  const L = [];
  if (type === 'pulse') { for (const r of [45, 70, 95, 120, 135, 150, 165]) for (const a of [35, 60, 90, 120, 145]) L.push([250 + r * Math.cos(a * Math.PI / 180), 520 - r * Math.sin(a * Math.PI / 180)]); if (line === 0 || line === 3) L.push([200, 180], [250, 150], [300, 190], [260, 230]); }   // 검은 구멍·앞선 막: 역장 밖 위쪽의 무리 (T82c)
  else {
    for (let y = 120; y <= 480; y += 40) L.push([250, y]);
    for (const y of [300, 360, 420, 480]) { L.push([150, y]); L.push([350, y]); }
    for (const y of [300, 420]) { L.push([50, y]); L.push([450, y]); }
  }
  const hpOf = (y) => (y >= 440 ? 1e4 : y >= 400 ? 2.5e4 : y >= 360 ? 6e4 : y >= 300 ? 2e5 : 1e12);   // 기지에 가까운 적일수록 죽기 쉽다. 안쪽 적은 안 죽는다
  if (type === 'acid') { const D = Core.WEAPONS.acid.dmg * Math.pow(1.05, 100) * CFG.evoAtk; return L.map(([x, y], i) => foe2(x, y, { speed: speed || 0, hp: D * (0.3 + i * 0.06) * (line === 2 ? 8 : 1), maxHp: D * (0.3 + i * 0.06) * (line === 2 ? 8 : 1) })); }   // 애시드: 방울에 녹고 죽는 적이 나오게 (용해)
  if (type === 'tesla' && line === 3) { const D = Core.WEAPONS.tesla.dmg * Math.pow(1.05, 100); return L.map(([x, y], i) => foe2(x, y, { speed: speed || 0, hp: D * (0.6 + i * 0.12), maxHp: D * (0.6 + i * 0.12) })); }   // 떠돌이 번개: 구체 안에서 쓰러지는 적이 나오게 (받아먹기, T82b)
  if (type === 'shotgun' && line === 2) { const D = Core.WEAPONS.shotgun.dmg * Math.pow(1.05, 100) * CFG.evoAtk; return L.map(([x, y], i) => foe2(x, y, { speed: speed || 0, hp: D * (0.6 + i * 0.12), maxHp: D * (0.6 + i * 0.12) })); }   // 함정: 산탄에 쓰러지는 적이 나오게 (잔해 매설, T82)
  if (type === 'blade') { const D = Core.WEAPONS.blade.dmg * Math.pow(1.05, 100) * CFG.evoAtk; return L.map(([x, y], i) => foe2(x, y, { speed: speed || 0, hp: D * (2 + i * 0.61), maxHp: D * (2 + i * 0.61) })); }   // 칼: 베고 조금 남는 적이 나오게 (일도양단, T77)
  if (type === 'rail') {   // 저격포는 체력이 가장 많은 적을 노린다. 과잉 살상: 한 발에 죽는 적 / 조준 레이저: 고정한 적을 몇 발에 잡고 다음 적으로 (표식 이전, 균열이 보이게 여러 발에 죽는 적) / 쐐기탄·잠든 탄: 몇 발 버티다 쓰러지는 적
    if (line === 0) for (let y = 150; y <= 450; y += 50) for (let x = 50; x <= 450; x += 100) L.push([x + 20, y + 13]);   // 과잉 살상: 한 발에 여럿이 죽으므로 연속 사냥이 이어지게 적을 더 둔다
    const k = Core.WEAPONS.rail.dmg / 120;   // 장면 체력은 기본 공격력 120 에 맞춘 것이라 공격력을 바꾸면 같은 비율로 (2026-12-08 120 -> 108)
    const hp = (i) => k * (line === 0 ? 1200 + i * 45 : line === 1 ? (i === 6 ? 2e5 : 4e4 + i * 2e3) : line === 4 ? 120 * 131.5 * CFG.evoAtk * (i === 6 ? 1.5 : 0.3 + i * 0.01) : 3e4 + i * 7e3);
    return L.map(([x, y], i) => foe2(x, y, { speed: speed || 0, hp: hp(i), maxHp: hp(i) }));
  }
  return L.map(([x, y]) => foe2(x, y, { speed: speed || 0, hp: hpOf(y), maxHp: hpOf(y) }));
}
// 장면: 무기를 2번 칸에 놓고 secs초 돌린 뒤 눈에 보이는 결과를 모은다
function scene(type, lines, secs, opt) {
  opt = opt || {};
  const S = game(7), w = put(type, 2, 100, true);
  if (Array.isArray(lines)) skLines(w, lines.map((r) => r.slice())); else w.sk = Object.assign({}, lines);   // 객체면 {노드 id: 랭크}
  Core.dirty(w);
  if (opt.setup) opt.setup(w);
  S.hp = S.maxHp = 1e9; S.spawnAcc = -1e9; S.nextBoss = 1e9;
  const foes = layout(type, opt.speed, opt.line);
  if (opt.emptyLane) for (const e of foes) if (Math.floor(e.x / 100) === 2) e.dead = true;   // 기우는 빔: 자기 레인이 비어야 기욺 (T82i)
  if (opt.foe) foes.forEach(opt.foe);
  const seenB = new WeakSet(), seenM = new WeakSet(), seenP = new WeakSet(), seenF = new WeakSet(), seenBeam = new WeakSet();
  const o = { b: 0, bsm: 0, bbig: 0, m: 0, mini: 0, p: {}, beams: 0, fx: {}, shots: [], tb: 0, mt: [] };
  const N = Math.round(secs * 60); let nPrev = 0; o.cds = [];
  for (let i = 0; i < N; i++) {
    S.hp = S.maxHp; Core.step(1 / 60);
    if (w.n > nPrev) { nPrev = w.n; if (o.cds.length < 60) o.cds.push(+w.cd.toFixed(6)); }   // 발사 직후의 다음 발사까지 간격
    for (const b of S.bullets) if (!seenB.has(b)) { seenB.add(b); o.b++; if (b.sm) o.bsm++; if (b.big) o.bbig++; if (b.tb) o.tb++; if (o.shots.length < 40) o.shots.push(+S.t.toFixed(4)); }
    for (const m of S.mines) if (!seenM.has(m)) { seenM.add(m); o.m++; o.mt.push(+S.t.toFixed(3)); if (m.mini) o.mini++; }
    for (const p of S.pools) if (!seenP.has(p)) { seenP.add(p); o.p[p.kind || 'x'] = (o.p[p.kind || 'x'] || 0) + 1; }
    for (const b of S.beams) if (!seenBeam.has(b)) { seenBeam.add(b); o.beams++; }
    for (const f of S.fx) if (!seenF.has(f)) { seenF.add(f); o.fx[f.k] = (o.fx[f.k] || 0) + 1; }
  }
  o.dealt = +(w.dealt || 0).toPrecision(9); o.n = w.n;
  o.foes = foes.map((e) => [+e.hp.toPrecision(9), +e.y.toFixed(3), +e.x.toFixed(3), +e.slowPct.toFixed(4), e.stunT > 0 ? 1 : 0, +(e.vulnT > 0 ? e.vulnPct : 0).toFixed(4), e.cor || 0, e.dead ? 1 : 0]);
  finite(num(Core.stats(w)), type + ' scene stats');
  for (const e of foes) assert(Number.isFinite(e.hp) && Number.isFinite(e.y), type + ' scene enemy');
  assert(Number.isFinite(S.dealt) && Number.isFinite(S.gold));
  return { S, w, foes, o };
}
{
  let cnt = 0;
  const spd = { shotgun: 0.04, laser: 0, blaster: 0, pulse: 0.05, mortar: 0.03, tesla: 0.03, rail: 0.02, acid: 0.03, blade: 0.05, drone: 0.03, cloud: 0.03 };
  for (const t of WEAPON_IDS) {
    oldBr(t).forEach((line, l) => {
      line.nodes.forEach((node, tier) => {
        for (let r = 1; r <= node.max; r++) {
          const mk = (rank) => { const o = {}; for (let p = node.par; p != null; p = SKILLS[t].by[p].par) o[p] = SKILLS[t].by[p].max; if (rank) o[node.id] = rank; return o; };   // 앞 노드(부모 사슬) 최대 + 이 노드
          const secs = node.id === 'blobpop' ? 20 : t === 'blaster' || t === 'drone' ? 15 : t === 'mortar' && node.id === 'critm' ? Core.MT.nkCd + Core.MT.cmT + 6 : node.id === 'crack' ? 20 : t === 'mortar' || t === 'rail' || t === 'acid' || t === 'cloud' ? 12 : t === 'pulse' && l === 2 ? 13 : 8;   // 펄스 특이점: 붕괴가 12초마다 (2026-12-10)   // 저격포: 연속 사냥이 이어지게
          const su = (w) => { w.n = 179; w.sfC = Core.BLD.sfN - 1; if (node.id === 'supply') put('laser', 1, 50); if (node.id === 'wedgeb') put('rail', 1, 50); if (node.id === 'holearm' || node.id === 'slimeth') put('laser', 1, 50); if (node.id === 'react') { put('laser', 1, 50).parts[0] = { kind: 'p', id: 'ember', g: 2 }; Core.dirty(Core.S.slots[1]); } if (node.id === 'deepst') { w.augs[0] = { id: 'a_crit', g: 2 }; Core.dirty(w); } };   // 첫 발이 180번째: n번째마다 오는 간격 스킬(핵탄두, 거대탄, 슬러그, 쌍구전 등)이 바로 들어간다 (T10c 에서 간격이 길어짐)
          const foe = node.id === 'dsvb' ? (e) => { e.cor = 7; e.corV = 0.12; e.corH = 99; } : node.id === 'holearm' ? (e) => { e.cor = 4; e.corV = 0.12; e.corH = 99; e.hp = e.maxHp = e.hp * 60; } : node.id === 'slimeth' ? (e) => { e.hp = e.maxHp = e.hp * 60; } : null;   // 용해: 거의 다 찬 적, 점액 실: 덩이가 붙은 채 버티는 적
          const A = JSON.stringify(scene(t, mk(r - 1), secs, { speed: spd[t], line: l, setup: su, foe, emptyLane: node.id === 'tilt' }).o), B = JSON.stringify(scene(t, mk(r), secs, { speed: spd[t], line: l, setup: su, foe, emptyLane: node.id === 'tilt' }).o);
          let seen = A !== B;
          if (!seen && r > 1) {   // 랭크 2 이상은 세기만 키울 수 있다 (예: 포탑 폭발 피해). 장면의 결과 숫자가 가려질 수 있어 능력치로도 본다
            game(7); const w = put(t, 2, 100, true); w.sk = mk(r - 1); Core.dirty(w); const a = num(Core.stats(w)); w.sk = mk(r); Core.dirty(w); const bb = num(Core.stats(w));
            seen = Object.keys(bb).some((k) => bb[k] !== a[k]);
          }
          assert(seen, `${t} ${line.name} ${node.id} 랭크 ${r}: 장면에서 눈에 보이는 변화 없음`);
          cnt++;
        }
      });
    });
  }
  ok(`새 스킬 노드 x 랭크 ${cnt}개: 피해, 만들어진 탄/지뢰/빔, 적의 상태가 바뀐다 (이전 랭크와 비교)`);
}
// 줄마다 핵심 모습이 실제로 만들어지는지
{
  const full = (t, l) => { const L = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; L[l] = [5, 5, 1]; return L; };
  const root = (l, r) => { const L = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; L[l][0] = r; return L; };
  // 블래스터 (T33e 나무)
  const BL = Core.BL;
  { game(1); const w = put('blaster', 2, 100, true); w.sk = { hang: 3, spray: 3 }; Core.dirty(w); foe2(250, 200); const S = Core.S; S.spawnAcc = -1e9; w.cd = 0; const st = Core.stats(w);
    assert(Math.abs(st.spray - BL.spray) < 1e-12, '난사 배수 BL.spray');
    const T = [], angs = []; let racks = 0;
    for (let i = 0; i < 60 * 13; i++) { const n0 = w.n; S.snd.length = 0; Core.step(1 / 60); if (S.snd.includes('rack')) racks++; if (w.n > n0) { T.push(S.t); const b = S.bullets[S.bullets.length - 1]; angs.push(Math.atan2(b.vx, -b.vy)); } }
    const gaps = []; for (let i = 1; i < T.length; i++) gaps.push(T[i] - T[i - 1]);
    const rl = gaps.map((g, i) => (g > 0.5 ? i : -1)).filter((i) => i >= 0);
    assert(rl.length >= 2 && racks >= 2, '난사: 탄띠를 다 쓰면 재장전 ' + rl.length + ' ' + racks);
    for (const i of rl) assert(Math.abs(gaps[i] - Core.SPRAY_RL) < 0.06, '재장전 SPRAY_RL 초 동안 쉼 ' + gaps[i]);
    const burst = T[rl[1]] - T[rl[0] + 1], fast = gaps.slice(rl[0] + 1, rl[1]), cdW = st.cd / st.spray;
    assert(Math.abs(burst + cdW - Core.SPRAY_ON) < 0.12, '난사 SPRAY_ON 초어치 (마지막 발 뒤 간격 포함) ' + burst);
    assert(Math.abs(fast.reduce((x, y) => x + y, 0) / fast.length - cdW) < cdW * 0.08, '난사 중 간격 = 간격 / 배수 ' + cdW);
    assert(Math.max(...angs) > 0.02 && Math.min(...angs) < -0.02 && Math.max(...angs.map(Math.abs)) <= 0.04 + 1e-9, '난사 탄은 ±0.04 rad 안에서 흩뿌려진다');
    S.enemies.length = 0; const bl = w.bl, n0 = w.n; for (let i = 0; i < 900; i++) Core.step(1 / 60);
    assert(w.bl === bl && !w.rl && w.n === n0, '적이 없어 쉬는 동안 탄띠와 발사 수가 그대로다 (멈춘 탄은 걸리지만)'); assert(w.hg.length === 3 * BL.hgN, '멈춘 탄이 가득 ' + w.hg.length); }
  { // 끝없는 탄띠: 처치가 이어지면 재장전 없이 계속
    const run = (sk) => { game(1); const w = put('blaster', 2, 100, true); w.sk = sk; Core.dirty(w); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9;
      for (let i = 0; i < 60; i++) foe2(250, 120 + (i % 30) * 6, { hp: 1, maxHp: 1 });
      let racks = 0; for (let i = 0; i < 60 * 7; i++) { S.snd.length = 0; Core.step(1 / 60); if (S.snd.includes('rack')) racks++; } return { racks, w }; };
    const a = run({ hang: 3, spray: 3 }), b = run({ hang: 3, spray: 3, endless: 1 });
    assert(a.racks >= 1 && b.racks === 0 && b.w.kills >= 15, '끝없는 탄띠: 처치마다 탄띠 ' + a.racks + ' ' + b.racks + ' ' + b.w.kills); }
  { // 점착탄·유폭·이동
    game(1); const w = put('blaster', 2, 100, true); w.sk = { stick: 3 }; Core.dirty(w); const S = Core.S; S.spawnAcc = -1e9;
    const e = foe2(250, 300); const pfs = []; w.cd = 0;
    for (let i = 0; i < 400 && pfs.length < 12; i++) { const p0 = e.pf || 0; Core.step(1 / 60); if ((e.pf || 0) !== p0) pfs.push(e.pf); }
    assert(pfs.includes(4) && pfs.includes(0) && Math.max(...pfs) < Core.PF_N, '점착탄: 쌓이다 PF_N 개에 터짐 ' + pfs);
    w.sk = { stick: 3, uboom: 3 }; Core.dirty(w); S.enemies.length = 0; S.bullets.length = 0;
    const a = foe2(250, 300), nb = foe2(320, 300), d = foe2(200, 290), sw = Core.stats(w); a.pf = 4; a.pfS = sw; d.pf = 2; d.pfS = sw; w.cd = 0;
    for (let i = 0; i < 60 && a.pf === 4; i++) Core.step(1 / 60);
    assert(nb.pf >= 1, '유폭: 주변 적에 하나씩'); assert(d.hp < 1e12, '유폭: 근처의 파편 박힌 적도 터짐');
    w.sk = { stick: 3, uboom: 3, pfmove: 1 }; Core.dirty(w); S.enemies.length = 0; S.bullets.length = 0;
    const f = foe2(250, 300, { hp: 1, maxHp: 1 }), g2 = foe2(330, 300); f.pf = 3; f.pfS = Core.stats(w); w.cd = 0;
    for (let i = 0; i < 60 && !f.dead; i++) Core.step(1 / 60);
    assert(f.dead && g2.pf === 3, '파편 이동: 죽은 적의 파편이 옮겨 박힘 ' + g2.pf); }
  // 샷건 (T33f·T82): 강타 [슬러그탄 3 → 밀고 나가기 2 → 홈런 3점]. 밀고 나가기·걷어차기·잔해 매설은 아래 T82 절
  { game(1); const w = put('shotgun', 2, 100, true); skLine(w, 0, [1, 0, 0]); Core.dirty(w); foe2(250, 400); Core.S.spawnAcc = -1e9; const st = Core.stats(w);
    let slugs = 0, shots = 0; for (let i = 0; i < 900 && shots < 3 * Core.SLUG_N; i++) { const n0 = w.n; w.cd = Math.min(w.cd, 0); Core.step(1 / 60); if (w.n > n0) { shots++; const sb = Core.S.bullets.filter((b) => b.big && !b.sn); sb.forEach((b) => { b.sn = 1; }); if (sb.length) { slugs++; assert(shots % Core.SLUG_N === 0 && sb.length === 1 && sb[0].kn === Core.SLUG_KN && Math.abs(sb[0].dmg - st.dmg * Core.SG.slug) < 1e-9 && sb[0].pierce >= 99, '슬러그: SLUG_N 번째, 피해 SG.slug x 랭크, 밀어냄 SLUG_KN'); } } }
    assert(slugs >= 2);
    // 홈런: 슬러그에 맞은 보스 아닌 적은 확률 SG.hr 로 전장 밖으로 (남은 체력을 다 깎고 처치로 셈). 보스는 날아가지 않는다
    skLine(w, 0, [3, 2, 1]); Core.dirty(w); const hr0 = Core.SG.hr; Core.SG.hr = 1; Core.dirty(w); assert(Core.stats(w).hr === 1);
    const S = Core.S; S.enemies.length = 0; S.bullets.length = 0; S.fx.length = 0; const k0 = S.kills;
    const ew = foe2(250, 420), eb = foe2(250, 380, { boss: true, type: 'giant' }); w.n = Core.SLUG_N - 1; w.cd = 0; Core.step(1 / 60); w.cd = 99;
    for (let i = 0; i < 40; i++) Core.step(1 / 60);
    assert(ew.dead && S.kills === k0 + 1 && S.fx.some((f) => f.k === 'homer'), '홈런: 일반 적은 날아가 처치'); assert(!eb.dead && eb.hp <= eb.maxHp * (1 - Core.BOSS_PCT) * 1.0001, '보스는 날아가지 않고 남은 체력의 BOSS_PCT ' + eb.hp / eb.maxHp);
    Core.SG.hr = 0; Core.dirty(w); S.enemies.length = 0; S.bullets.length = 0; const ew2 = foe2(250, 420); w.n = Core.SLUG_N - 1; w.cd = 0; Core.step(1 / 60); w.cd = 99; for (let i = 0; i < 40; i++) Core.step(1 / 60);
    assert(!ew2.dead, '확률 0 이면 날아가지 않음'); Core.SG.hr = hr0; }
  { // 슬러그는 같은 적을 1초에 한 번만 밀어낸다: 두 발이 곧바로 이어 맞아도 한 번
    game(1); const cc0 = Core.CC.C; Core.CC.C = 1e9; const S = Core.S; S.spawnAcc = -1e9; const w1 = put('shotgun', 2, 100, true);
    skLine(w1, 0, [3, 0, 0]); Core.dirty(w1); const slug = () => { w1.n = Core.SLUG_N - 1; w1.cd = 0; Core.step(1 / 60); w1.cd = 99; };
    const e = foe2(250, 300); const y0 = e.y; slug(); for (let i = 0; i < 6; i++) Core.step(1 / 60); slug();
    for (let i = 0; i < 40; i++) Core.step(1 / 60);
    assert(Math.abs(y0 - e.y - Core.SLUG_KN) < 1e-9, '두 발이 맞아도 한 번만 밀린다 ' + (y0 - e.y));
    for (let i = 0; i < 40; i++) Core.step(1 / 60);
    const y1 = e.y; slug(); for (let i = 0; i < 40; i++) Core.step(1 / 60);
    assert(Math.abs(y1 - e.y - Core.SLUG_KN) < 1e-9, '1초가 지나면 다시 밀린다 ' + (y1 - e.y)); Core.CC.C = cc0; }
  // 함정 [산탄 지뢰 3 → 잔해 매설 2 → 연쇄 지뢰 3 / 크레모아 3점]
  { game(1); const w = put('shotgun', 2, 100, true); skLine(w, 2, [1, 0, 0]); Core.dirty(w); const S = Core.S; S.spawnAcc = -1e9; w.cd = 99; foe2(250, 300);
    for (let i = 0; i < 70; i++) Core.step(1 / 60); assert(S.mines.length === 1 && S.mines[0].t > 10 && Math.abs(S.mines[0].dmg - Core.stats(w).dmg * Core.SG.mine) < 1e-9 && S.mines[0].R === 60 && !S.mines[0].cl, '4초마다 지뢰 1개 ... 첫 설치');
    for (let i = 0; i < 60 * 40; i++) Core.step(1 / 60); assert(S.mines.filter((m) => !m.mini).length === 3, '최대 3개');
    skLine(w, 2, [3, 2, 3]); Core.dirty(w); const st = Core.stats(w); assert(st.mineMax === 3 && st.mineCd === 4 && st.wrN === Core.SG.wrN[2], '잔해 매설은 설치 간격·개수를 안 바꿈');
    S.mines.length = 0; S.enemies.length = 0; w.mt = 0; for (let i = 0; i < 3; i++) Core.step(1 / 60);
    S.enemies.length = 0; const mine = S.mines[0], e = foe2(mine.x, mine.y), e2 = foe2(mine.x + 20, mine.y - 30, { hp: 1e12, maxHp: 1e12 }); const y0 = e2.y;
    Core.step(1 / 60); assert(!S.mines.includes(mine), '밟으면 터진다'); assert(e2.y < y0 - 10, '연쇄 지뢰: 밀어낸다 (세기 20)'); assert(S.mines.filter((m) => m.mini).length === 2 && S.mines.filter((m) => m.mini).every((m) => Math.abs(m.dmg - mine.dmg * 3 * Core.SG.chain) < 1e-9), '작은 지뢰 2개 (피해 SG.chain x 랭크)');
    // 크레모아: 지뢰가 위쪽 부채꼴을 지키다 앞에 적이 다가오면 쇠구슬 (피해 지뢰 x SG.clay). 아래·옆의 적은 맞지 않는다
    skLine(w, 2, [3, 2, 3, 1]); Core.dirty(w); const sc = Core.stats(w); assert(sc.clay === Core.SG.clay);
    S.mines.length = 0; S.enemies.length = 0; w.mt = 0; Core.step(1 / 60); w.mt = 99; S.mines = S.mines.filter((m) => !m.mini); const cm0 = S.mines[0]; assert(cm0 && cm0.cl === 1, '크레모아로 깔림');
    cm0.x = 250; cm0.y = 600; S.enemies.length = 0;
    const far = foe2(250, 600 - Core.SG.clT - 40, { speed: 0 }); for (let i = 0; i < 5; i++) Core.step(1 / 60); assert(S.mines.includes(cm0), '알아채는 길이 밖이면 기다림');
    const sideE = foe2(250 + 150, 560, { speed: 0 }), below = foe2(250, 680, { speed: 0 }), near = foe2(250, 600 - Core.SG.clT + 20, { speed: 0 });
    cm0.t = 12; Core.step(1 / 60); assert(S.mines.includes(cm0), '내려앉기 전(SG.clArm)에는 안 터짐'); cm0.t = 12 - Core.SG.clArm - 0.02;
    const h = [far, sideE, below, near].map((o) => o.hp); Core.step(1 / 60);
    assert(!S.mines.includes(cm0) && S.fx.some((f) => f.k === 'clay'), '앞에 다가오면 터짐');
    const d = [far, sideE, below, near].map((o, i) => h[i] - o.hp);
    assert(d[0] > 0 && d[3] > 0 && d[1] === 0 && d[2] === 0, '부채꼴 안만 맞음 ' + d.map((x) => (x / sc.dmg).toFixed(2)));
    assert(Math.abs(d[3] - cm0.dmg * Core.SG.clay) < 1e-6 * cm0.dmg || d[3] > cm0.dmg * Core.SG.clay, '쇠구슬 피해 = 지뢰 x SG.clay (치명타면 더)'); }
  // 레이저 (T33g, T82i): 끈질긴 빛 [지속 빔 3 → 상시 빔 3점 → 택일 넘치는 빛 3점 / 기우는 빔 3점, 지속 빔 뒤 집광 2, 굵어지는 빔 3 → 열점 2] / 프리즘 [굴절 3 → 궤도 거울 2 → 무지개 3점]
  { const LS = Core.LS;
    const lz = (sk) => { game(1); const w = put('laser', 2, 100, true); w.sk = sk; Core.dirty(w); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; const st = Core.stats(w); st.crit = 0; return { w, S, st }; };
    { const { w, S } = lz({ holdb: 1 }); foe2(250, 300); w.cd = 0; Core.step(1 / 60);
      assert(S.beams.length === 1 && Math.abs(S.beams[0].t - LS.holdT + 1 / 60) < 1e-6, '지속 빔: 랭크 1 = LS.holdT 초'); }
    { const { w, S, st } = lz({ holdb: 3 }); assert(Math.abs(st.holdT - 3 * LS.holdT) < 1e-9 && st.holdD === LS.holdD);
      const e = foe2(250, 300); w.cd = 99; S.beams.push({ k: 2, t: st.holdT, tick: 0.1, st }); const dm = []; for (let i = 0; i < 60; i++) { const h = e.hp; Core.step(1 / 60); if (h - e.hp > 0) dm.push(h - e.hp); }
      assert(dm.length === Math.floor(st.holdT / 0.1 + 1e-9) && Math.abs(dm[0] - st.dmg * LS.holdD) < 1e-6 * st.dmg && Math.abs(dm[dm.length - 1] - dm[0]) < 1e-6 * dm[0], '지속 빔: 0.1초마다 같은 피해 ' + dm.length); }
    // 집광: 빔에 hlN 번 맞은 적에게 구멍이 한 번. 뚫린 적은 최대 타격 수에 안 센다. 보급 상자는 안 뚫림
    { const { w, S, st } = lz({ holdb: 3, lens: 2 }); const e = foe2(250, 300); w.cd = 99; const push = () => S.beams.push({ k: 2, t: 9, tick: 0.1, st }), D = st.dmg * LS.holdD; push(); e.hlN = LS.hlN - 2;
      const dm = []; for (let i = 0; i < 40; i++) { const h = e.hp; Core.step(1 / 60); if (h - e.hp > 0) dm.push(h - e.hp); }
      assert(e.hol === 1 && Math.abs(dm[0] - D) < 1e-3 * D && Math.abs(dm[1] - D - st.dmg * 2 * LS.hl) < 1e-3 * dm[1] && dm.slice(2).every((x) => Math.abs(x - D) < 1e-3 * D), '집광: 한 번 뚫림 ' + dm.map((x) => (x / D).toFixed(2)));
      S.enemies.length = 0; const L = []; for (let y = 460; y >= 100; y -= 30) L.push(foe2(250, y)); for (const q of [0, 2, 3]) L[q].hol = 1; w.cd = 0; S.beams.length = 0; Core.step(1 / 60);
      assert.strictEqual(L.map((q) => (q.hp < 1e12 ? 1 : 0)).join(''), '1111111110000', '뚫린 적 셋은 안 셈: 여섯 + 셋'); const f = S.fx.filter((q) => q.k === 'beam').pop(); assert(f.ab && f.y0 < L[8].y && f.y0 > L[9].y, '빔은 여섯 번째로 센 적에서 멈춤'); }
    // 상시 빔: 그대로
    { const { w, S, st } = lz({ holdb: 3, always: 1 }); const e = foe2(250, 300); w.cd = 99; S.t = 100;
      const seen = []; for (let i = 0; i < 70; i++) { const h = e.hp; Core.step(1 / 60); if (h - e.hp > 0) seen.push(h - e.hp); }
      const base = st.dmg * LS.alw * 0.1 / st.cd; assert(seen.length >= 6 && S.beams.length === 0 && seen.every((x) => Math.abs(x - base) < 1e-3 * base), '상시 빔: 따로 켜진 빔이 계속, 틱 = 공격력 x LS.alw x 0.1 / 간격'); }
    // 넘치는 빛 (T82i3): 맞은 적이 odN 보다 적으면 남는 빛이 양옆 무기의 적중에. 체력·거리·종류는 안 본다
    { const OV = { holdb: 3, always: 1, overload: 1 }, run = (t) => { for (let i = 0; i < Math.round(t * 60); i++) Core.step(1 / 60); }, near = (a, b, m) => assert(Math.abs(a - b) < 1e-3 * Math.abs(b) + 1e-6, m + ' ' + a + ' ' + b), low = (n) => Math.pow(LS.odN / n, LS.odK);
      assert(low(1) < 1.5 && low(1) < Math.sqrt(8) / 1.5, '적이 적을 때의 보정은 펄스 집중보다 뚜렷하게 작다');
      for (let n = 0, u = -1; n <= LS.odN + 1e-9; n += 0.25) { const v = Core.lightUse(n); assert(v > u && v <= 1, '쓰는 빛은 끊기지 않고 는다'); u = v; } near(Core.lightUse(1) * LS.odN, low(1), '한 마리에게 쓴 빛 + 남은 빛 = odN 마리 몫');
      // 빔: n 마리에게 (odN / n)^odK 배, odN 이상이면 보통 세기로 모두 꿰뚫음 (틱·쏜 빔 둘 다)
      const beam = (n, o) => { const { w, S, st } = lz(OV), L = []; for (let i = 0; i < n; i++) L.push(foe2(250, 480 - i * 20, o)); w.cd = 1e9; run(1); const h = L.map((e) => e.hp); w.bt = 0.01; w.bk = 1; Core.step(1 / 60); const tick = L.map((e, i) => h[i] - e.hp), h2 = L.map((e) => e.hp); w.bt = 9; w.cd = 0; Core.step(1 / 60);
        return { tick, shot: L.map((e, i) => h2[i] - e.hp), base: st.dmg * LS.alw * 0.1 / st.cd, st }; };
      for (const n of [1, 3, 6, 20]) { const r = beam(n), m = n < LS.odN ? low(n) : 1; assert(r.tick.every((x) => Math.abs(x - r.base * m) < 2e-3 * r.base) && r.shot.every((x) => Math.abs(x - r.st.dmg * m) < 2e-3 * r.st.dmg), '빔 ' + n + '마리 ' + r.tick[0] / r.base); }
      { const a = beam(1, { speed: 0.0001 }), b = beam(1, { hp: 1e11, maxHp: 1e12, speed: 0.01 }); near(a.tick[0], b.tick[0], '체력·빠르기를 안 봄'); }
      // 옆 무기: 자기 레인이 비면 한 적에게 초당 odE 마리 몫씩, 피해는 레이저의 기록. 빠른 무기든 느린 무기든 받는 양이 같다
      const side = (gap, o) => { o = o || {}; const { w, S, st } = lz(OV); w.cd = 1e9; const v = put('blaster', 1, 100, true), vs = Core.stats(v); v.cd = 1e9; if (o.both) put('blaster', 3, 100, true).cd = 1e9; if (o.two) { const g = put('laser', 0, 100, true); g.sk = Object.assign({}, OV); Core.dirty(g); Core.stats(g).crit = 0; g.cd = 1e9; } const e = foe2(o.x || 150, 300, { r: 10 }); for (let i = 0; i < (o.own || 0); i++) foe2(250, 480 - i * 20);
        run(2); Core.hit(e, 1, vs, true, true); const d0 = w.dealt || 0, h0 = e.hp, u0 = w.lx.us; let k = 0; for (let i = 0; i < 600; i++) { Core.step(1 / 60); if ((i + 1) % Math.round(gap * 60) === 0) { Core.hit(e, 1, vs, true, true); k++; } }
        return { d: (w.dealt || 0) - d0, u: w.lx.us - u0, h: h0 - e.hp - k, D: st.dmg * (1 + st.alwaysM) / st.cd, w, v, e }; };
      const f = side(0.1), g = side(2); near(f.d, f.u, '빛의 피해는 준 레이저의 기록'); assert(Math.abs(f.u / f.D / 10 / LS.odE - 1) < 0.02 && Math.abs(g.u / g.D / 10 / LS.odE - 1) < 0.02, '한 적에게는 초당 odE 마리 몫 ' + [f.u / f.D, g.u / g.D]); assert(!Object.keys(f.w).includes('lx') && !Object.keys(f.v).includes('ltT') && !Object.keys(f.e).includes('ltE'), '저장하지 않음');
      { const m = side(0.1, { own: 8 }); assert(m.u === 0 && m.w.lx.n === LS.odN, '여섯 이상 맞으면 남는 빛이 없음 ' + m.u); }
      // 양옆이 있으면 반씩, 한쪽만 있으면 다. 아무도 없으면 흩어지고 빔은 그대로
      { const q = (b) => { const { w, st } = lz(OV); w.cd = 1e9; put('blaster', 1, 100, true).cd = 1e9; if (b) put('blaster', 3, 100, true).cd = 1e9; run(1); return w.lx.q.map((x) => x / (st.dmg * (1 + st.alwaysM) / st.cd * LS.odN * LS.odS)); }; const a = q(0), b = q(1); assert(a[1] === 0 && a[0] > 0.8 && Math.abs(b[0] - b[1]) < 1e-9 && Math.abs(b[0] * 2 - a[0]) < 1e-6, '양옆에 고르게 ' + a + ' / ' + b);
        const { w } = lz(OV); w.cd = 1e9; run(6); assert.deepStrictEqual(w.lx.q, [0, 0], '받을 무기가 없으면 흩어짐'); }
      { const { w, st } = lz(OV); w.cd = 1e9; put('blaster', 1, 100, true).cd = 1e9; run(20); assert(Math.abs(w.lx.q[0] / (st.dmg * (1 + st.alwaysM) / st.cd * LS.odN * LS.odS) - LS.odC) < 1e-6, '쌓이는 한도 odC 초'); }
      // 레이저 둘이 옆 무기 하나에: 저마다의 몫. 레이저끼리 붙어 있어도 불어나지 않음
      { const a = side(0.1, { two: 1 }); near(a.u, f.u, '다른 레이저가 있어도 내 몫은 그대로');
        const { w } = lz(OV), v = put('laser', 1, 100, true); v.sk = Object.assign({}, OV); Core.dirty(v); const vs = Core.stats(v); vs.crit = 0; foe2(150, 300); foe2(250, 300); run(10); const D = vs.dmg * (1 + vs.alwaysM) / vs.cd; assert(w.lx.us > 0 && v.lx.us > 0 && w.lx.us / D < 10.5 + LS.odC && v.lx.us / D < 10.5 + LS.odC, '레이저 둘 ' + [w.lx.us / D, v.lx.us / D]); }
      // 빛은 공격으로 안 침: 쐐기탄·적중 효과를 부르지 않음
      { const r = side(0.5), st = Core.stats(r.w); st.knock = 50; st.ign = 1; const y = r.e.y; Core.hit(r.e, 1, Core.stats(r.v), true, true); run(0.2); assert(r.e.y === y && !(r.e.burnT > 0), '적중 효과 없음'); }
    }
    // 기우는 빔 (T82i2): 기울면 체력을 더 깎을 때 바로 옆 레인으로. 곧 기지에 닿을 자기 레인의 적은 두고 가지 않는다
    { const mkT = () => { const o = lz({ holdb: 3, always: 1, tilt: 1 }); o.w.cd = 0; return o; }, run = (t) => { for (let i = 0; i < t * 60; i++) Core.step(1 / 60); };
      { const { w } = mkT(); const far = foe2(50, 300), nb = foe2(350, 300); run(1.5); assert(Math.abs(w.tl - Math.atan2(100, Core.H - 300)) < 1e-6 && nb.hp < 1e12 && far.hp === 1e12, '자기 레인이 비면 옆 레인으로'); assert(!Object.keys(w).includes('tlE'), '겨눈 적은 저장하지 않음');
        nb.dead = true; run(1); assert(w.tl === 0 && far.hp === 1e12, '바로 옆 레인까지만'); const bs = foe2(350, Core.H - 39, { boss: true, type: 'giant', r: 40 }); run(1); assert(Math.abs(w.tl - LS.tiA) < 1e-6 && bs.hp < 1e12, '기지에 다 온 옆 레인의 적도 닿음'); }
      { const { w } = mkT(); foe2(250, 200); foe2(350, 300); run(1.5); assert.strictEqual(w.tl, 0, '비슷하면 곧게'); }
      { const { w } = mkT(); foe2(250, 200); const L = [[350, 300], [370, 260], [390, 220]].map(([x, y]) => foe2(x, y)); run(1.5); assert(w.tl > 0.3 && L.every((e) => e.hp < 1e12), '옆이 더 많으면 자기 레인에 적이 있어도 기욺');
        const own = foe2(250, 340, { speed: 0.12 }); run(0.7); assert(w.tl === 0 && own.hp < 1e12, '곧 닿을 자기 레인의 적에게 돌아옴'); }
      { const { w } = mkT(); foe2(250, 200); [[350, 300], [370, 260], [390, 220]].forEach(([x, y]) => foe2(x, y, { hp: 1 })); w.bt = 99; w.cd = 99; run(0.5); assert.strictEqual(w.tl, 0, '겉 피해가 아니라 남은 체력으로 견줌'); } }
    // 열점: 빔이 멈춘 끝의 뒤쪽 적, 안 멈췄으면 사거리 끝. 빔에 맞은 적은 다시 안 맞음
    { const { w, S, st } = lz({ thickb: 3, hotend: 2 }); const L = []; for (let y = 460; y >= 60; y -= 40) L.push(foe2(250, y)); const sd = foe2(330, 260), fr = foe2(450, 260); w.cd = 0; Core.step(1 / 60); const d = L.map((e) => 1e12 - e.hp), X = st.dmg * 2 * LS.ht;
      assert(Math.abs(d[6] - X) < 1e-3 * X && d[9] === 0 && Math.abs(1e12 - sd.hp - X) < 1e-3 * X && fr.hp === 1e12, '열점: 못 닿던 뒤쪽과 옆 ' + d.map((x) => (x / X).toFixed(2))); assert(Math.abs(d[5] - st.dmg * (1 + 15 * LS.tk)) < 1e-3 * d[5], '빔에 맞은 적은 빔 피해만');
      S.enemies.length = 0; S.fx.length = 0; foe2(250, 300); const e2 = foe2(170, 40); w.cd = 0; Core.step(1 / 60); assert(S.fx.some((f) => f.k === 'hotp' && Math.abs(f.y - (Core.H - st.range * Core.H)) < 1e-6) && Math.abs(1e12 - e2.hp - X) < 1e-3 * X, '안 멈춘 빔은 사거리 끝에서'); }
    // 예전 저장: 눈부심 → 열점, 집광은 랭크 그대로 (능력만 바뀜), 과부하의 달아오른 정도·남은 시간은 지움 (T82i3)
    { const S = game(3), w = put('laser', 2, 95); assert(Core.evolve(2, 0).ok); w.skp = 10; w.sk = { holdb: 3, lens: 2, thickb: 3, dazzle: 2 }; const v = put('laser', 1, 95); assert(Core.evolve(1, 0).ok); v.skp = 10; v.sk = { holdb: 3, always: 1, overload: 1, lens: 1 }; v.oc = 0.6; v.odL = 1.5;
      const T = JSON.parse(JSON.stringify(S)); for (const x of T.slots) if (x) delete x._s; T.beams = [{ k: 2, t: 0.5, tick: 0.1, st: Object.assign({}, Core.stats(w), { w: null, one: null, focus: 0.014, daz: 0.4, hole: undefined }) }]; T.enemies = [];
      Core.setState(T); assert.deepStrictEqual(Core.S.slots[2].sk, { holdb: 3, lens: 2, thickb: 3, hotend: 2 }); assert.deepStrictEqual(Core.S.slots[1].sk, { holdb: 3, always: 1, overload: 1, lens: 1 }); assert(!('oc' in Core.S.slots[1]) && !('odL' in Core.S.slots[1])); assert.strictEqual(Core.skillPoints(Core.S.slots[2]).left, 0);
      Core.S.spawnAcc = -1e9; foe2(250, 420); for (let i = 0; i < 180; i++) Core.step(1 / 60); }
    { const { w, S, st } = lz({ prismb: 1 });
      const f1 = foe2(250, 400), l1 = foe2(150, 200), l2 = foe2(150, 450), r1 = foe2(350, 300), o1 = foe2(50, 200); w.cd = 0; Core.step(1 / 60);
      assert(1e12 - l1.hp > 0 && 1e12 - r1.hp > 0 && l2.hp === 1e12 && o1.hp === 1e12, '굴절: 첫 적보다 위의 양옆 레인 적만'); assert(Math.abs(1e12 - l1.hp - st.dmg * LS.pr) < 1e-3 * st.dmg, 'LS.pr');
      assert(S.fx.filter((f) => f.k === 'dbeam').length === 2 && S.fx.some((f) => f.k === 'dbeam' && f.x0 === 250 && f.y0 === 400), '대각선 빔 2개'); }
    { const { w, S, st } = lz({ prismb: 3, mirror: 2 }); foe2(250, 470); const a = [foe2(50, 100), foe2(50, 200), foe2(50, 300)], b = foe2(450, 300), sd = foe2(150, 100); w.cd = 0; Core.step(1 / 60);
      assert(a.every((e) => 1e12 - e.hp >= st.dmg * LS.mir * 2 * 0.999) && b.hp === 1e12, '궤도 거울: 적이 가장 많은 다른 레인 (' + a.map((e) => (1e12 - e.hp) / st.dmg) + ')'); assert(S.fx.some((f) => f.k === 'beam' && f.sky && f.x === 50), '위에서 내리꽂는 빔');
      for (const e of S.enemies) e.hp = 1e12; S.enemies.length = 0; foe2(250, 470); const c = []; for (let y = 60; y <= 460; y += 40) c.push(foe2(50, y)); w.cd = 0; Core.step(1 / 60);
      const hitN = c.filter((e) => e.hp < 1e12); assert(hitN.length === st.cap && hitN.every((e) => e.y <= c[st.cap - 1].y), '거울 빔은 먼 적(위쪽)부터 최대 타격 수까지'); }
    { const { w, S, st } = lz({ prismb: 3, mirror: 2, rainbow: 1 }); foe2(250, 400); const l1 = foe2(150, 200), oo = foe2(50, 250), o2 = foe2(450, 200); w.cd = 0; Core.step(1 / 60);
      assert(S.fx.filter((f) => f.k === 'dbeam').length === 4 && S.fx.some((f) => f.rb), '무지개: 한 번 더 갈라져 바깥 레인까지, 무지개색');
      const d1 = 1e12 - l1.hp; assert(Math.abs(d1 - st.dmg * 3 * LS.pr * LS.rbM) < 1e-3 * st.dmg, '무지개: 갈라진 빔 x LS.rbM'); assert(Math.abs(st.mir - 2 * LS.mir * LS.rbM) < 1e-12); }
  }
  // 펄스 (T33h, T82c): 특이점 [역장 3 → 중력 우물 2 → 택일 붕괴 3점 / 반중력 3점 (액티브), 역장 뒤 검은 구멍 3, 되울림 2] / 보루 [완충막 3 → 방호막 2 → 시간 왜곡 3점, 완충막 뒤 받아치기 3 → 앞선 막 2]
  { const PL = Core.PL;
    const pz = (sk) => { game(1); const w = put('pulse', 2, 100, true); w.sk = sk; Core.dirty(w); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; const st = Core.stats(w); st.crit = 0; return { w, S, st }; };
    // 검은 구멍: 역장 밖 위쪽의 무리를 한 점으로. 보스는 절반, 상자와 먼 적은 그대로, 위로 끄는 몫은 누적 제어 내성
    { const { w, S, st } = pz({ fieldb: 3, bhole: 3 }); foe2(250, 470); const L = [foe2(200, 150), foe2(300, 150), foe2(250, 100), foe2(250, 200)], far = foe2(460, 60), bs = foe2(310, 180, { boss: true, type: 'giant' });
      w.bhC = 0; for (let i = 0; i < PL.bhN; i++) { assert(!S.pools.some((p) => p.kind === 'bhl'), 'PL.bhN 번째 전에는 안 열림'); w.cd = 0; Core.step(1 / 60); } w.cd = 99;
      const p = S.pools.find((q) => q.kind === 'bhl'); assert(p && Math.abs(p.d - 3 * PL.bhT) < 1e-9 && p.y < 520 * PL.bhY && w.bhC === 0, '검은 구멍: PL.bhN 번째 파동마다 위쪽에');
      const db0 = Math.hypot(bs.x - p.x, bs.y - p.y), d0 = Math.hypot(L[0].x - p.x, L[0].y - p.y); for (let i = 0; i < 20; i++) Core.step(1 / 60);
      const db1 = Math.hypot(bs.x - p.x, bs.y - p.y), d1 = Math.hypot(L[0].x - p.x, L[0].y - p.y); assert(db1 < db0 && db1 / db0 > d1 / d0 + 0.1, '보스는 덜 끌림 ' + (db1 / db0).toFixed(2) + ' / ' + (d1 / d0).toFixed(2));
      for (let i = 0; i < 60 * 1.6; i++) Core.step(1 / 60);
      assert(!S.pools.some((q) => q.kind === 'bhl') && Math.max(...L.map((e) => Math.abs(e.x - L[0].x))) < 12 && Math.max(...L.map((e) => Math.abs(e.y - L[0].y))) < 55, '둘레의 적이 한곳으로 모임 (처음 100 x 100)'); assert(L[3].cc > 0, '위로 끌린 몫은 누적 제어 내성');
      assert(far.x === 460 && far.y === 60 && far.hp === 1e12 && L.every((e) => 1e12 - e.hp > 0 && !(e.slowPct > 0)), '먼 적은 그대로, 끌린 적은 피해 (둔화 없음)'); }
    { const { w, S } = pz({ fieldb: 3, bhole: 3 }); foe2(250, 470); foe2(100, 150); w.bhC = 99; w.cd = 0; Core.step(1 / 60); assert(!S.pools.length && w.bhC === 100, '모인 적이 없으면 다음 파동으로 미룸');
      foe2(120, 160); w.cd = 0; Core.step(1 / 60); assert(S.pools.length === 1 && w.bhC === 0); }
    // 되울림: 파동마다 한 번 되돌아오며 때리고, 옆으로만 끌어당김
    { const { w, S, st } = pz({ fieldb: 3, rback: 2 }); st.fld = 0; st.fldDps = 0; const a = foe2(340, 470), b = foe2(250, 420), bs = foe2(160, 470, { boss: true, type: 'giant' }), out = foe2(250, 300); w.cd = 0; Core.step(1 / 60); w.cd = 99;
      const h = [a, b].map((e) => e.hp), xa = a.x, xb = bs.x; for (let i = 0; i < 60; i++) Core.step(1 / 60);
      const f = Math.sqrt(8 / 3); assert([a, b].every((e, i) => Math.abs((h[i] - e.hp) / st.dmg - 2 * PL.rb * f) < 1e-3), '되울림: 한 번 더 (집중 포함) ' + [a, b].map((e, i) => ((h[i] - e.hp) / st.dmg).toFixed(3)));
      assert(xa - a.x > 3 && a.y === 470 && !(a.slowPct > 0), '무기 앞으로 끌려옴 ' + (xa - a.x).toFixed(1)); assert(bs.x > xb && bs.x - xb < xa - a.x, '보스는 덜'); assert(out.hp === 1e12 && !S.pools.length, '파동 밖은 그대로, 다 모이면 사라짐'); }
    { const { w, S, st } = pz({ fieldb: 3 }); w.cd = 99; assert(st.fld === 3 * PL.fldP && Math.abs(st.fldDps - 3 * PL.fldD) < 1e-12);
      const near = foe2(290, 480), out = foe2(290, 520 - st.radius * Core.FLD_R - 120), bs = foe2(210, 480, { boss: true, type: 'giant' }); const x0 = near.x, y0 = near.y, xo = out.x, xb = bs.x; Core.step(1 / 60);
      assert(Math.abs(x0 - near.x - st.fld / 60) < 1e-9 && near.y === y0 && near.slowPct === 0, '역장: 안의 적을 무기 쪽으로 끌어당김 (아래로는 안 끌고 둔화 없음)');
      assert(out.x === xo && Math.abs(bs.x - xb - st.fld / 120) < 1e-9, '범위 밖은 그대로, 보스는 절반'); }
    { const { w, S, st } = pz({ fieldb: 3, well: 2, collapse: 1 }); w.cd = 99; const L = [foe2(200, 440), foe2(300, 470), foe2(250, 400)]; const bs = foe2(180, 330, { boss: true, type: 'giant' }), lo = foe2(260, 500); let blast = 0, minSp = 1e9, by0 = bs.y, bx0 = bs.x;
      for (let i = 0; i < 60 * (PL.clCd + 0.2); i++) { const h = L.map((e) => e.hp); Core.step(1 / 60); if (S.fx.some((f) => f.k === 'ring' && f.cl && f.t > f.d - 0.02)) { blast = S.t; minSp = Math.max(...L.map((e) => Math.hypot(e.x - L[0].x, e.y - L[0].y))); assert(L.every((e, j) => h[j] - e.hp >= st.dmg * PL.cl * 0.999), '붕괴: 모은 적에게 피해'); } }
      assert(Math.abs(blast - PL.clCd) < 0.05 && minSp < 40, '붕괴: PL.clCd 초마다 모았다가 터뜨림 ' + blast + ' 퍼짐 ' + minSp);
      assert(bs.y !== by0 && bs.x > bx0, '보스도 끌림 (절반 빠르기, 사용자 2026-12-12)'); assert(lo.cc > 0, '위로 끌린 몫은 누적 제어 내성에 쌓임'); }
    // 중력 우물 (사용자 2026-12-11): 역장 가운데에 모인 적은 최대 타격 수와 따로 더
    { const { w, S, st } = pz({ fieldb: 3, well: 2 }); w.cd = 0; assert(st.wlN === 2 * PL.wlN); const side = [], mid = [];
      for (const dx of [40, 55, 70, 85, 100]) { side.push(foe2(250 - dx, 500)); side.push(foe2(250 + dx, 500)); }
      for (const [dx, y] of [[-10, 430], [10, 430], [-10, 445], [10, 445]]) mid.push(foe2(250 + dx, y));
      Core.step(1 / 60); const hs = side.filter((e) => e.hp < 1e12).length, hm = mid.filter((e) => e.hp < 1e12).length;
      assert(hs === st.cap && hm === 4, '중력 우물: 최대 타격 수 ' + st.cap + ' + 가운데 모인 적 ' + hs + ' ' + hm); }
    // 반중력 (액티브, 사용자 2026-12-12): 펄스 범위가 튀어 나가 안의 적을 당구공처럼 날림. 부딪히면 힘을 나누고 둘 다 피해, 보스는 무거움
    { const { w, S, st } = pz({ fieldb: 3, well: 2, antigrav: 1 }); w.cd = 99; assert(st.agCd === PL.agCd && !st.cl);
      const L = [foe2(250, 430), foe2(200, 450), foe2(300, 450)], far = foe2(60, 120), p0 = L.map((e) => [e.x, e.y]);
      Core.step(1 / 60); assert(Math.abs(w.gvT - PL.agCd) < 0.05 && S.fx.some((f) => f.k === 'agbrk'), '반중력: 쿨타임이 차면 (도구는 바로) 범위가 튀어 나감');
      assert(L.every((e) => 1e12 - e.hp >= st.dmg * PL.ag * 0.999) && far.hp === 1e12, '범위 안만 피해 ' + L.map((e) => ((1e12 - e.hp) / st.dmg).toFixed(2)));
      for (let i = 0; i < 180; i++) { w.cd = 99; Core.step(1 / 60); }
      assert(!S.agM.length, '마찰로 멈춤');
      assert(L.every((e, j) => e.y < p0[j][1] - 30), '무기에서 멀어지는 쪽으로 날아감 ' + L.map((e, j) => Math.round(p0[j][1] - e.y)));
      assert(L.some((e) => e.cc > 0), '위로 간 몫은 누적 제어 내성'); }
    { const { w, S, st } = pz({ fieldb: 3, well: 2, antigrav: 1 }); w.cd = 99; const a = foe2(250, 440), b = foe2(250, 320);
      Core.seed(3); Core.step(1 / 60); const va = Math.hypot(S.agM[0].vx, S.agM[0].vy);
      for (let i = 0; i < 180; i++) { w.cd = 99; Core.step(1 / 60); }
      assert(320 - b.y > 30 && 1e12 - b.hp > 0 && b.agW === w && 1e12 - a.hp > st.dmg * PL.ag, '당구: 날아간 적에 부딪힌 적도 날아가고 둘 다 피해 ' + Math.round(320 - b.y) + ' ' + ((1e12 - b.hp) / st.dmg).toFixed(2));
      assert(va > 300, '처음 빠르기 ' + Math.round(va)); }
    { const { w, S, st } = pz({ fieldb: 3, well: 2, antigrav: 1 }); w.cd = 99; const n = foe2(190, 450), bs = foe2(310, 450, { boss: true, type: 'giant' });
      for (let i = 0; i < 120; i++) { w.cd = 99; Core.step(1 / 60); }
      const dn = Math.hypot(n.x - 190, n.y - 450), db = Math.hypot(bs.x - 310, bs.y - 450);
      assert(db < dn * 0.5, '보스는 무거워 덜 날아감 ' + Math.round(db) + ' / ' + Math.round(dn)); }
    // 보루 (사용자 2026-12-11): 완충막 → 방호막 → 시간 왜곡
    { const { w, S, st } = pz({ buffer: 3 }); w.cd = 99; const R = st.radius; const e = foe2(250, 520 - R - 15); Core.step(1 / 60); assert(!(e.slowPct > 0), '막 밖은 그대로');
      e.y = 520 - R + 20; Core.step(1 / 60); assert(Math.abs(e.slowPct - 3 * PL.bfS) < 0.02 && S.fx.some((f) => f.k === 'bfrip'), '완충막: 뚫고 들어오면 크게 느려지고 막이 출렁임 ' + e.slowPct);
      for (let i = 0; i < 60 * (PL.bfT + 0.2); i++) Core.step(1 / 60); assert(Math.abs(e.slowPct - 3 * PL.bfI) < 0.02, '안에서는 약하게 ' + e.slowPct);
      e.y = 120; for (let i = 0; i < 30; i++) Core.step(1 / 60); assert(!(e.slowPct > 0), '나가면 풀림');
      const a = foe2(250, 519), h0 = S.hp; Core.step(1 / 60); const d1 = h0 - S.hp; const b = foe2(30, 519), h1 = S.hp; Core.step(1 / 60); const d2 = h1 - S.hp;
      assert(d2 > 0 && Math.abs(d1 / d2 - (1 - 3 * PL.bfR)) < 0.06, '막 안의 적이 기지에 닿으면 피해 감소 ' + d1 + ' / ' + d2); }
    { const { w, S, st } = pz({ buffer: 3, guard: 2 }); w.cd = 99; const h0 = S.hp; foe2(250, 519); Core.step(1 / 60);
      assert(S.hp === h0 && w.gdF < 1 && w.gdF > 0, '방호막: 막는 양 안에서는 기지 피해 없음 ' + w.gdF);
      const near = foe2(300, 470); let n = 0; while (!w.gdB && n++ < 20) { foe2(250, 519); Core.step(1 / 60); }
      assert(w.gdB && S.fx.some((f) => f.k === 'gdbrk') && 1e12 - near.hp >= st.dmg * PL.gdD * 0.999, '다 받으면 깨지며 파편 피해 ' + n);
      const h1 = S.hp; foe2(250, 519); Core.step(1 / 60); assert(S.hp < h1, '깨진 동안은 못 막음');
      for (let i = 0; i < 60 * (PL.gdT + 0.2); i++) Core.step(1 / 60); assert(w.gdF === 1 && !w.gdB, PL.gdT + '초에 걸쳐 다시 참'); }
    { game(1); const w = put('pulse', 2, 100, true); w.sk = { buffer: 3, guard: 2, timewarp: 1 }; Core.dirty(w); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9;
      const o0 = put('blaster', 0, 1), o1 = put('blaster', 1, 1), o4 = put('blaster', 4, 1); const st = Core.stats(w);
      const e = foe2(250, 470), bs = foe2(330, 470, { boss: true, type: 'summon', abT: 10 }), out = foe2(250, 120);
      w.n = PL.twN - 1; w.cd = 0; Core.step(1 / 60); w.cd = 99; assert(w.tw, '시간 왜곡: ' + PL.twN + '번째 파동마다 물결');
      for (let i = 0; i < 60 * PL.twD + 3; i++) Core.step(1 / 60);
      assert(o0.twU > S.t && o1.twU > S.t && o4.twU > S.t && w.twU > S.t, '역장 반경 안의 무기 칸에 닿음');
      assert(Math.abs(o1.spd - (1 + PL.twA)) < 1e-9 && Core.twM(o1) === 1 + PL.twC, '공속 + · 액티브 쿨타임 빠르게 ' + o1.spd);
      assert(e.slowPct >= PL.twS - 1e-9 && !(out.slowPct > 0), '닿은 적 둔화 (먼 적은 그대로)');
      const t0 = bs.abT; Core.step(0.5); assert(bs.twU > S.t && Math.abs((t0 - bs.abT) - 0.5 * (1 - PL.twB)) < 0.02, '보스 능력 시계가 느리게 ' + (t0 - bs.abT)); }
    { const T = Core.SKILLS.pulse; assert(T.br.length === 2 && T.br[1].name === '보루' && T.by.antigrav.par === 'well' && T.by.antigrav.alt === 'pG' && T.by.collapse.alt === 'pG' && T.by.antigrav.dp === 3 && T.by.timewarp.dp === 3, '펄스 나무: 특이점 택일 붕괴/반중력, 둘째 형태 보루'); }
    // 받아치기: 막에 PL.pyN 마리가 들어오면 고리 하나. 같은 적은 고리 하나에 한 번만 셈
    { const { w, S, st } = pz({ buffer: 3, parry: 1 }); assert(Math.abs(st.py - PL.py) < 1e-12 && !st.fw); w.cd = 99; const top = foe2(50, 80), mid = foe2(450, 300), one = foe2(250, 470); const rings = () => S.pools.filter((p) => p.kind === 'rip').length;
      Core.step(1 / 60); assert(w.pyN === 1); for (let i = 0; i < 5; i++) { one.y = 200; Core.step(1 / 60); one.y = 470; Core.step(1 / 60); } assert(w.pyN === 1, '같은 적이 드나들어도 한 번');
      for (let i = 0; i < PL.pyN - 2; i++) foe2(200 + 20 * i, 480); Core.step(1 / 60); assert(w.pyN === PL.pyN - 1 && !rings()); foe2(250, 440); Core.step(1 / 60); assert(w.pyN === 0 && rings() === 1, '받아치기: 가득 차면 고리');
      const hits = []; let hm = 0; for (let i = 0; i < 60 * 3; i++) { const a = top.hp, b = mid.hp; Core.step(1 / 60); if (top.hp < a) hits.push(a - top.hp); if (mid.hp < b) hm++; }
      assert(hits.length === 1 && hm === 1 && !rings(), '고리가 지나가며 한 번씩 때리고 끝에서 사라짐');
      const R0 = st.radius, u = (Math.hypot(200, 440) - R0) / (520 - R0); assert(hits[0] < st.dmg * PL.py * (1 - (1 - PL.pyEnd) * Math.max(0, u - 0.1)) && hits[0] > st.dmg * PL.py * PL.pyEnd * 0.99, '멀어질수록 약해짐 ' + hits[0] / st.dmg); }
    // 앞선 막: 전장 가운데에 멈춰 넘어오는 적을 때리고 기지 피해를 줄임. 충격은 안 쌓임, 무기마다 하나
    { const { w, S, st } = pz({ buffer: 3, parry: 3, fwall: 2 }); assert(st.fw === 2 * PL.fwT); w.cd = 99; const ring = () => S.pools.filter((p) => p.kind === 'rip');
      const fire = () => { for (let i = 0; i < PL.pyN; i++) foe2(200 + 15 * i, 480); Core.step(1 / 60); };
      fire(); for (let i = 0; i < 60; i++) Core.step(1 / 60); const p = ring()[0]; assert(p.hd > 0 && p.r === 520 * PL.fwY, '앞선 막: 전장 가운데에 멈춤');
      const L = []; for (let i = 0; i < 12; i++) L.push(foe2(180 + 12 * i, 520 - p.r - 25, { speed: 0.3 })); const n0 = w.pyN || 0;
      for (let i = 0; i < 40; i++) Core.step(1 / 60); assert(L.every((e) => e.hp < 1e12 && e.fwR === st.bf && !(e.slowPct > 0)), '넘어온 적은 한 번 맞고 표시가 남음 (둔화 없음)'); assert((w.pyN || 0) === n0 && ring().length === 1, '앞선 막은 충격을 쌓지 않음');
      const o = foe2(30, 519), h0 = S.hp; Core.step(1 / 60); const d0 = h0 - S.hp; const q = foe2(30, 519); q.fwR = st.bf; const h1 = S.hp; Core.step(1 / 60); assert(Math.abs((h1 - S.hp) / d0 - (1 - 3 * PL.bfR)) < 0.06, '넘어온 적은 기지에 주는 피해가 줄어듦');
      for (const e of L) e.dead = true; fire(); for (let i = 0; i < 40; i++) Core.step(1 / 60); assert(ring().filter((x) => x.hd > 0).length === 1 && !(p.hd > 0), '새 막이 서면 앞의 막은 마저 퍼져 나감');
      for (let i = 0; i < 60 * (st.fw + 2); i++) { Core.step(1 / 60); } assert(!ring().length || w.pyN >= 0, '끝나면 사라짐'); }
    // 예전 저장: 뺀 노드는 그 자리를 이은 노드로, 앞 노드가 모자라면 포인트로 (T82c)
    { const { w, S } = pz({ fieldb: 3, novab: 3, echo: 2 }); w.form = 0; w.skp = 10; const mk = (k, f, sk) => { const x = put('pulse', k, 100, true); x.form = f; x.skp = 10; x.sk = sk; Core.dirty(x); };
      mk(3, 1, { buffer: 3, guard: 2, ripple: 3, rwmulti: 2 }); mk(1, 0, { fieldb: 1, novab: 3, echo: 2 }); mk(0, 1, { ripple: 3, rwmulti: 2 });
      Core.setState(JSON.parse(JSON.stringify(Object.assign({}, S, { pools: [], fx: [], enemies: [] })))); const T = Core.S.slots;
      assert.deepStrictEqual([T[2].sk, T[3].sk, T[1].sk, T[0].sk], [{ fieldb: 3, bhole: 3, rback: 2 }, { buffer: 3, guard: 2, parry: 3, fwall: 2 }, { fieldb: 1 }, {}]);
      assert(Core.skillPoints(T[1]).left === 9 && Core.skillPoints(T[0]).left === 10, '앞 노드가 모자라면 포인트로'); Core.step(1 / 60); }
  }
  ok('블래스터·산탄포·레이저·펄스 스킬의 핵심 모습: 탄, 지뢰, 빔, 파동, 역장이 실제로 만들어진다');
}

/* 7c. 박격포 나무 (T33i): 초토화 [핵탄두 3 (액티브) → 충격파 2 → 택일 임계 질량 3점 / 낙진 3점] (T82e)
   / 땅울림 [균열탄 3 → 여진 2 → 택일 대지진 3점 / 지연 신관 3점] */
{
  const MT = Core.MT;
  const mk = (sk) => { game(1); const w = put('mortar', 2, 100, true); w.sk = sk; Core.dirty(w); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; w.cd = 99; w.at = 99; w.eqt = 99; w.nkT = 99; const st = Core.stats(w); st.crit = 0; return { w, S, st }; };
  const fireOnce = (w) => { const n0 = w.n; w.cd = 0; Core.step(1 / 60); w.cd = 99; assert.strictEqual(w.n, n0 + 1, '한 번 발사'); };
  const fly = (sec) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) Core.step(1 / 60); };
  const near = (a, b, what) => assert(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a} != ${b}`);
  const took = (e) => 1e12 - e.hp;
  // 핵탄두 1 (액티브, 사용자 2026-12-10): 보통 공격에는 없고, 쿨타임이 차면 (도구는 바로) 가장 앞의 적에게. 범위 x(NUKE_R0 + nkR), 피해 x(1 + nk), 쿨타임 nkCd
  const nkGo = (w) => { w.nkT = 0; Core.step(1 / 60); };
  { const { w, S, st } = mk({ nukeb: 1 }); const t = foe2(250, 300); foe2(150, 200);
    for (let k = 0; k < 24; k++) { S.shells.length = 0; fireOnce(w); assert(S.shells.length === 1 && !S.shells[0].nuke, '보통 포탄에는 핵탄두 없음'); }
    S.shells.length = 0; nkGo(w); const sh = S.shells.filter((q) => q.nuke); assert.strictEqual(sh.length, 1, '쿨타임이 차면 핵탄두'); near(w.nkT, MT.nkCd, '쿨타임 nkCd');
    near(sh[0].R, st.blast * (Core.NUKE_R0 + MT.nkR), '핵 범위'); near(sh[0].dmg, st.dmg * (1 + MT.nk), '핵 피해'); assert(Math.abs(sh[0].tx - t.x) < 1, '가장 앞의 적');
    fly(0.3); assert(!S.shells.some((q) => q.nuke && q !== sh[0]), '쿨타임 동안 다시 안 쏨'); }
  // 핵탄두 3 + 충격파 2: 폭발 범위 안은 D x (1 + 3 nk) + 화상·기절 (보스는 화상만), 밖(2배 안)은 D x 2 sw 와 밀어내기 swKn (보스는 피해만), 더 먼 적은 그대로
  { const { w, S, st } = mk({ nukeb: 3, shockw: 2 }); const R = st.blast * (Core.NUKE_R0 + 3 * MT.nkR);
    const t = foe2(250, 300), inn = foe2(250, 300 - R * 0.5), bin = foe2(250 + R * 0.5, 290, { boss: true, type: 'giant' }), out = foe2(250, 300 - R * 1.5), bs = foe2(250 - R * 1.5, 300, { boss: true, type: 'giant' }), far = foe2(250 + R * 1.5, 300 - R * 1.6);
    nkGo(w); assert(S.shells.some((q) => q.nuke === 1)); const y0 = out.y; let n = 0; while (!S.fx.some((f) => f.k === 'nuke') && n++ < 60) Core.step(1 / 60);
    const ND = st.dmg * (1 + 3 * MT.nk), brn = (e) => took(e) >= ND * 0.9999 && took(e) <= ND + st.dmg * 3 * MT.nkB * 0.05;   // 화상이 한 틱 더해질 수 있음
    assert(brn(t) && brn(inn), '표적·안쪽 적: D x (1 + 3 nk) ' + took(t) / ND); near(took(out), st.dmg * 2 * MT.sw, '충격파 피해'); near(y0 - out.y, MT.swKn, '충격파 밀어내기');
    assert(t.stunT > MT.nkSt * 0.5 && inn.stunT > 0 && bin.stunT > 0 && bin.stunT <= MT.nkSt * 0.5 + 1e-9 && !(out.stunT > 0), '핵에 맞은 적 기절 (보스는 절반)');
    near(t.burnDps, st.dmg * 3 * MT.nkB, '화상 초당 nkB r'); assert(bin.burnDps > 0 && !(out.burnDps > 0), '보스도 화상, 충격파는 화상 없음');
    near(took(bs), st.dmg * 2 * MT.sw, '보스도 충격파 피해'); assert.strictEqual(bs.x, 250 - R * 1.5); assert.strictEqual(took(far), 0, '2배 밖은 그대로');
    const nf = S.fx.find((f) => f.k === 'nuke'); assert(nf && Math.abs(nf.s2 - 2 * R) < 1e-9, '핵폭발 연출과 충격파 범위'); assert(S.fx.some((f) => f.k === 'boom' && f.nk), '보통 폭발 그림은 숨김');
    assert(S.fx.some((f) => f.k === 'quake'), '화면 흔들림'); assert(!S.pools.some((p) => p.kind === 'fall'), '낙진 전에는 구름 없음'); }
  // 임계 질량 (T82e): 쿨타임이 찬 뒤 cmT 초에 걸쳐 피해 x(1 + cmD)·범위 x(1 + cmR) 까지. 상한 있음, 쏘면 처음부터. 쿨타임 동안은 안 쌓임
  { const { w, S, st } = mk({ nukeb: 3, shockw: 2, critm: 1 }); foe2(250, 300); w.nkT = 1; fly(0.9); assert(!(w.nkM > 0), '쿨타임 동안은 안 쌓임'); fly(0.2 + MT.cmT / 2); const m = Core.nkMass(w, st); assert(m > 0.4 && m < 0.6, '절반 ' + m);
    S.pipe = true; fly(MT.cmT * 3); near(w.nkM, MT.cmT, '상한'); assert(!S.shells.some((q) => q.nuke), '저절로 안 쏨'); S.pipe = false; Core.step(1 / 60); const sh = S.shells.find((q) => q.nuke);
    near(sh.dmg, st.dmg * st.nuke * (1 + MT.cmD), '다 쌓인 피해'); near(sh.R, st.blast * st.nukeR * (1 + MT.cmR), '다 쌓인 범위'); assert(w.nkM === 0 && w.nkT > 0 && Core.nkMass(w, st) === 0, '쏘면 처음부터');
    assert.strictEqual(Core.skillInfo(w, 'fallout').reason, 'alt', '택일: 낙진 잠김'); }
  // 낙진: 핵이 터진 자리에 구름 (foT 초, 초당 fo, 큰 한 방 최대 타격 수), 위로 흘러감. 택일로 임계 질량이 잠김
  { const { w, S, st } = mk({ nukeb: 3, shockw: 2, fallout: 1 }); foe2(250, 300); nkGo(w); fly(0.6);
    const p = S.pools.find((q) => q.kind === 'fall'); assert(p && p.big === 1 && Math.abs(p.dps - st.dmg * MT.fo) < 1e-6 * st.dmg && p.t > MT.foT - 0.2, '낙진 구름');
    const y0 = p.y, e = foe2(p.x, p.y - 10), h = e.hp; fly(1); assert(y0 - p.y > MT.foV * 0.9, '위로 흘러감'); assert(h - e.hp > st.dmg * MT.fo * 0.5, '구름 안의 적 피해');
    fly(MT.foT); assert(!S.pools.some((q) => q.kind === 'fall'), '시간이 지나면 사라짐');
    assert.strictEqual(Core.skillInfo(w, 'critm').reason, 'alt', '택일: 임계 질량 잠김'); }
  // 연결 모드: 핵탄두는 웨이브 중에 두 번 누르면 (actReady / act), 쓰면 쿨타임. 저절로는 안 쏨
  { Core.seed(2); Core.newGame(520, 'pipe'); const S = Core.S; S.gold = 1e9; const w = put('mortar', 2, 100, true); w.sk = { nukeb: 3 }; Core.dirty(w);
    assert(!Core.actReady(2), '정비 때는 못 씀'); Core.prepGo(); while (S.prep.rdy > 0) Core.step(1 / 60);
    foe2(250, 300, { hp: 1e4, maxHp: 1e4 }); S.m3.g[2].s = 'cut'; Core.step(1 / 60); assert(w.off && !Core.actReady(2) && !Core.act(2), '꺼진 무기(연결 없음)는 못 씀');
    S.m3.g[2].s = 'mortar'; for (let i = 0; i < 30; i++) Core.step(1 / 60); assert(!S.shells.some((q) => q.nuke), '저절로는 안 쏨');
    assert(Core.actReady(2), '웨이브 중'); assert(Core.act(2) && !Core.actReady(2) && w.nkT === MT.nkCd && S.shells.some((q) => q.nuke), '쓰면 쿨타임'); }
  // 액티브 둘 (핵탄두 + 사신의 서약): actList 로 둘 다 보이고, act(k, id) 는 고른 것 하나만 켠다 (2026-12-11)
  { Core.seed(2); Core.newGame(520, 'pipe'); const S = Core.S; S.gold = 1e9; const w = put('mortar', 2, 100, true); w.sk = { nukeb: 3 }; w.parts[0] = { kind: 'p', id: 'clutch', g: 3 }; Core.dirty(w);
    Core.prepGo(); while (S.prep.rdy > 0) Core.step(1 / 60); foe2(250, 300, { hp: 1e4, maxHp: 1e4 }); S.m3.g[2].s = 'mortar'; Core.step(1 / 60);
    assert.deepStrictEqual(Core.actList(2), ['clutch', 'nk'], '둘 다 켤 수 있음'); assert.strictEqual(Core.actName('nk'), '핵탄두');
    assert(Core.act(2, 'nk') && w.nkT > 0 && !w.cb, '핵탄두만'); assert.deepStrictEqual(Core.actList(2), ['clutch'], '서약은 남음');
    assert(Core.act(2, 'clutch') && w.cb && Core.actList(2).length === 0, '서약'); }
  // 균열탄 3: 터진 자리에서 여러 갈래로 금이 뻗고 (길이 합 약 ckL), 금에 닿는 적에게 포탄 피해 x 3 ck 한 번씩 (금에서 먼 적은 그대로). 2026-12-10 모양이 여러 가지로
  { const { w, S, st } = mk({ crackb: 3 }); const t = foe2(250, 400), far = foe2(250 + MT.ckL + 80, 400 - MT.ckL - 80);
    fireOnce(w); const ty = S.shells[0].ty; let crk = null; for (let i = 0; i < 60 && !crk; i++) { Core.step(1 / 60); crk = S.pools.find((p) => p.kind === 'crk'); }
    assert(crk && crk.y0 === ty && crk.d < crk.D, '균열이 터진 자리에서 뻗기 시작');
    let len = 0; for (const o of crk.br) len += o[o.length - 1] - o[3]; assert(len > MT.ckL * 0.6 && len < MT.ckL * 1.4, '길이 합 ' + len);
    const o = crk.br.find((b) => b[b.length - 1] === crk.D), tip = foe2(o[o.length - 3], o[o.length - 2]);
    fly(0.9); const C = st.dmg * 3 * MT.ck; near(took(tip), C, '금 끝의 적: 균열 피해만'); near(took(t), st.dmg + C, '표적: 폭발 + 균열');
    assert.strictEqual(took(far), 0, '먼 적은 그대로'); assert(!S.pools.some((p) => p.kind === 'crk'), '균열은 곧 사라짐');
    const sh = new Set(); for (let k = 0; k < 40; k++) { fireOnce(w); for (let i = 0; i < 40; i++) Core.step(1 / 60); for (const p of S.pools) if (p.kind === 'crk') sh.add(p.br.length + ':' + Math.round(p.D / 20)); }
    assert(sh.size >= 4, '모양이 여러 가지 ' + sh.size); }
  // 여진 2: 균열이 다 뻗고 asT 초 뒤 균열 위의 적에게 균열 피해 x 2 as
  { const { w, S, st } = mk({ crackb: 3, aftersh: 2 }); foe2(250, 400);
    fireOnce(w); let crk = null; for (let i = 0; i < 60 && !crk; i++) { Core.step(1 / 60); crk = S.pools.find((p) => p.kind === 'crk'); }
    const o = crk.br.find((b) => b[b.length - 1] === crk.D), tip = foe2(o[o.length - 3], o[o.length - 2]);
    fly(crk.D / MT.ckV + 0.05); const C = st.dmg * 3 * MT.ck; near(took(tip), C, '여진 전');
    fly(MT.asT); near(took(tip), C * (1 + 2 * MT.as), '여진: 한 번 더'); assert(S.pools.some((p) => p.kind === 'crk' && p.erT), '솟구친 그림'); fly(1); assert(!S.pools.some((p) => p.kind === 'crk')); }
  // 대지진: eqCd 초마다 모든 적 eqSt 초 기절 (보스 제외), 기지에 가까운 적부터 최대 타격 수 x BIG_CAP 에게 D x eq
  { const { w, S, st } = mk({ crackb: 3, aftersh: 2, bigquake: 1 }); const L = []; for (let i = 0; i < 30; i++) L.push(foe2(30 + (i % 10) * 45, 60 + Math.floor(i / 10) * 120 + i)); const bq = foe2(250, 30, { boss: true, type: 'giant' });
    w.eqt = 0.001; Core.step(1 / 60); const hitN = L.filter((e) => e.hp < 1e12).length; assert.strictEqual(hitN + (bq.hp < 1e12 ? 1 : 0), st.capBig, '대지진: 큰 한 방 최대 타격 수');
    assert(L.every((e) => e.stunT > MT.eqSt * 0.5) && bq.stunT > 0 && bq.stunT <= MT.eqSt * 0.5 + 1e-9, '모든 적 기절 (맞지 않은 적도, 보스는 절반)');
    const near1 = L.slice().sort((a, b) => b.y - a.y)[0]; near(took(near1), st.dmg * MT.eq, '한 명 D x eq'); assert(S.fx.some((f) => f.k === 'eqk') && S.fx.some((f) => f.k === 'quake'), '흔들림과 금');
    let n = 1; const seen = new WeakSet(S.fx); for (let i = 0; i < 60 * (2 * MT.eqCd + 0.1); i++) { Core.step(1 / 60); for (const f of S.fx) if (f.k === 'eqk' && !seen.has(f)) { seen.add(f); n++; } } assert.strictEqual(n, 3, 'eqCd 초마다 ' + n);
    assert.strictEqual(Core.skillInfo(w, 'delayf').reason, 'alt', '택일: 지연 신관 잠김'); }
  // 지연 신관 (T82e, T82e2): 떨어진 자리에서는 안 터지고 땅속으로 레인을 따라 올라가며 가르고(포탄 피해 x dlG, 한 번씩), dlN 번째로 가른 적 밑에서 피해 x dlM 으로 터짐. 가를 적이 더 없으면 dlLo 만 가서 터짐
  { const go = (ys, side) => { const { w, S, st } = mk({ crackb: 3, aftersh: 2, delayf: 1 }); const E = ys.map((y) => foe2(255, y)), sd = side ? foe2(250 + MT.dlW + 40, side) : null; fireOnce(w); fly(0.56); const p = S.pools.find((q) => q.bore);
      assert(p && !S.shells.length && p.br.length === 1 && !S.fx.some((f) => f.k === 'boom'), '땅속으로'); near(took(E[0]), st.dmg * MT.dlG, '표적: 가르는 피해'); const y0 = p.y0; let n = 0; while (!S.fx.some((f) => f.k === 'boom') && n++ < 120) Core.step(1 / 60);
      assert(p.D <= MT.dlL && p.br[0][p.br[0].length - 1] === p.D && Math.abs(p.bore.R - st.blast * MT.dlR) < 1e-9 && Math.abs(p.bore.dmg - st.dmg * MT.dlM) < 1e-9, '끊긴 길과 터질 포탄'); return { S, st, E, p, sd, up: y0 - p.bore.ty }; };
    const a = go([420, 345, 270]); assert(a.up >= 36 && a.up < 60, '둘째 적 밑 ' + a.up); assert(took(a.E[1]) >= a.st.dmg * (MT.dlG + MT.dlM) * 0.999, '둘째 적: 가르기 + 폭발'); assert(a.S.pools.some((q) => q.kind === 'crk' && !q.bore), '터진 자리에서 균열');
    const b = go([420]); assert(Math.abs(b.up - MT.dlLo) < 8 && took(b.E[0]) >= b.st.dmg * (MT.dlG + MT.dlM) * 0.999, '혼자면 조금 가서 터짐: 그 적도 맞음 ' + b.up);
    const c = go([420, 290], 370); assert(c.up > a.up + 25 && c.up <= MT.dlL, '더 먼 둘째 적까지 ' + c.up); fly(1.5); assert(!Core.S.pools.some((q) => q.bore), '가른 자리도 닫힘'); }
  { const { w, S } = mk({ crackb: 3, aftersh: 2, delayf: 1 }); foe2(250, 28); fireOnce(w); fly(0.6); assert(!S.pools.some((q) => q.bore) && S.fx.some((f) => f.k === 'boom'), '맨 위에서는 바로 터짐'); }
  // 이어진 금 (T82e): 금이 lkT x 랭크 초 더 남고, 새 금이 닿으면 이어진 것이 모두 함께 (같은 적은 한 번만). 안 닿은 금은 그대로. 남는 수 상한
  { const { w, S, st } = mk({ crackb: 3, linkck: 3 }); near(st.lkT, 3 * MT.lkT, '남는 시간'); const bar = (x, y, dx, dy) => { const o = [1]; for (let i = 0; i < 9; i++) o.push(x + dx * i * 13, y + dy * i * 13, i * 13); return [o]; };
    const sh = (x, y) => ({ st, tx: x, ty: y, dmg: st.dmg, nuke: 0 }), C = st.dmg * st.ck;
    Core.test.crackAdd(sh(100, 100), bar(100, 100, 1, 0)); Core.test.crackAdd(sh(200, 60), bar(200, 60, 0, 1)); Core.test.crackAdd(sh(100, 400), bar(100, 400, 1, 0)); fly(1.2); const P = S.pools.filter((q) => q.kind === 'crk'); assert(P.length === 3 && P.every((q) => q.lg > 0), '남아 있음');
    const a = foe2(110, 100), b = foe2(200, 100), c = foe2(110, 400); P.forEach((q) => { q.leN = 0; }); Core.test.crackAdd(sh(200, 150), bar(200, 150, 0, 1)); fly(0.6);
    near(took(a), C * st.lk, '이어진 금 위의 적'); near(took(b), C * st.lk, '두 금에 겹친 적도 한 번'); assert.strictEqual(took(c), 0, '안 닿은 금'); assert(P[0].leN === 1 && P[1].leN === 1 && !P[2].leN, '함께 솟구침');
    for (let k = 0; k < 8; k++) Core.test.crackAdd(sh(300, 200), bar(300, 200 + k, 1, 0)); assert(S.pools.filter((q) => q.kind === 'crk' && !q.old).length === MT.lkMx, '남는 수 상한'); fly(1.5 + st.lkT); assert(!S.pools.some((q) => q.kind === 'crk'), '시간이 지나면 닫힘'); }
  // 예전 저장 (T82e): 뺀 노드(원자로·갈라진 땅)와 앞 노드 없이 찍은 전술핵은 포인트로 돌아온다
  { const go = (f, sk) => { const S = game(1), w = put('mortar', 2, 95, true); w.form = f; w.skp = 10; w.sk = sk; Core.setState(JSON.parse(JSON.stringify(S))); const q = Core.S.slots[2]; return [q.sk, Core.skillPoints(q).left]; };
    assert.deepStrictEqual(go(0, { nukeb: 3, shockw: 2, reactor: 1, tacnuke: 2 }), [{ nukeb: 3, shockw: 2, tacnuke: 2 }, 3]); assert.deepStrictEqual(go(0, { nukeb: 1, tacnuke: 3 }), [{ nukeb: 1 }, 9]); assert.deepStrictEqual(go(1, { crackb: 3, aftersh: 2, delayf: 1, softgr: 2 }), [{ crackb: 3, aftersh: 2, delayf: 1 }, 2]); }
  ok('박격포 나무: 핵탄두 액티브(화상·기절, 충격파, 택일 임계 질량/낙진), 균열탄(여진, 택일 대지진/지연 신관, 이어진 금), 예전 저장');
}
/* 7d. 스파크 나무 (T82b): 갈래 번개 [닫힌 회로 3 → 번지는 회로 2 → 택일 전기 우리 / 합선, 끊긴 회로 3, 곁가지 전류 사슬 3]
   / 떠돌이 번개 [구전 3 → 받아먹기 3 → 택일 내리꽂기 / 쌍구전, 잔가지 번개 2, 이어진 구체 3] */
{
  const TS = Core.TS, F = WEAPONS.tesla.chain + 1;
  const mk = (sk) => { game(1); const w = put('tesla', 2, 100, true); w.sk = sk; Core.dirty(w); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; w.cd = 99; w.cl = 99; const st = Core.stats(w); st.crit = 0; return { w, S, st }; };
  const fireOnce = (w) => { const n0 = w.n; w.cd = 0; Core.step(1 / 60); w.cd = 99; assert.strictEqual(w.n, n0 + 1, '한 번 발사'); };
  const run = (sec, each) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { Core.step(1 / 60); if (each) each(); } };
  const near = (a, b, what, tol) => assert(Math.abs(a - b) <= (tol || 1e-4) * Math.max(1, Math.abs(b)), `${what}: ${a} != ${b}`);
  const took = (e) => 1e12 - e.hp;
  const newFx = (S, seen, k) => S.fx.filter((f) => f.k === k && !seen.has(f) && seen.add(f));
  const pools = (S, k) => S.pools.filter((p) => p.kind === k);
  const TRI = () => [foe2(250, 470), foe2(180, 380), foe2(300, 370)];
  // 닫힌 회로: 셋을 이으면 처음 적에게 돌아온다. 꼭짓점과 안의 적이 D x lp x 3, 밖의 적은 그대로. 둘뿐이면 도형 없음
  { const { S, st, w } = mk({ loop: 3 }); const [a, b, c] = TRI(), d = foe2(245, 405, { r: 4 }), out = foe2(430, 200), seen = new WeakSet(); d.y = 405; const D = st.dmg, lp = 3 * TS.lp;
    // 연쇄는 가까운 적부터라 가운데 적도 꼭짓점이 될 수 있다: 맞은 양으로 견준다
    fireOnce(w); const f = newFx(S, seen, 'loop'), bo = newFx(S, seen, 'bolt'); assert.strictEqual(f.length, 1); assert.strictEqual(f[0].pt.length, 2 * F, '삼각형'); assert.strictEqual(bo[0].pts.length, 1 + F + 1, '번개가 한 바퀴'); assert.deepStrictEqual(bo[0].pts[1], bo[0].pts[F + 1], '처음 적에게 돌아옴');
    near(took(a) + took(b) + took(c) + took(d), D * (1 + 0.8 + 0.64) + D * lp * f[0].pt.length / 2 + ([a, b, c, d].some((e) => Math.abs(took(e) - D * lp) < 1e-6 * D) ? D * lp : 0), '도형 피해'); assert.strictEqual(took(out), 0, '밖의 적');
    assert(!pools(S, 'cir').length, '우리·끊긴 회로가 없으면 도형은 안 남음'); }
  { const { S, w } = mk({ loop: 3 }); foe2(250, 470); foe2(250, 390); fireOnce(w); assert(!S.fx.some((f) => f.k === 'loop'), '둘이면 도형 없음'); }
  // 안의 적: 도형 하나를 크게 만들어 꼭 안에 든 적을 본다 (연쇄 거리 밖에 둘 수 없으니 loopClose 를 바로 부르는 대신 남은 우리로)
  { const { S, w, st } = mk({ loop: 3, widen: 2, cage: 1 }); TRI(); fireOnce(w); const p = pools(S, 'cir')[0]; near(p.t, TS.cgT, '우리 시간', 0.02); near(p.dps, st.dmg * TS.cg, '우리 피해');
    S.enemies.length = 0; const cx = p.x, cy = p.y, inn = foe2(cx, cy), out = foe2(cx + 160, cy); fireOnce(w); const h = took(inn), n = pools(S, 'cir').length; assert.strictEqual(n, 1, '하나로는 새 도형 없음');
    run(0.5); near(took(inn) - h, st.dmg * TS.cg * 0.5, '안의 적 0.5초', 1e-3); const ho = took(out); run(TS.cgT); near(took(out), ho, '밖의 적'); assert(!pools(S, 'cir').length, '시간이 지나면 사라짐'); }
  // 번지는 회로: 도형을 이룰 때마다 하나 더 (랭크 1 은 wd[0], 2 는 wd[1] 까지), 더 이은 적의 번개는 x wdM, wdT 초 쉬면 처음부터
  const row = (n) => { const L = []; for (let i = 0; i < n; i++) L.push(foe2(i % 2 ? 210 : 290, 470 - i * 40)); return L; };
  for (const k of [1, 2]) { const { S, w, st } = mk({ loop: 3, widen: k }); row(10); const seen = new WeakSet(), got = [];
    for (let i = 0; i < 5; i++) { fireOnce(w); got.push(newFx(S, seen, 'loop')[0].pt.length / 2); } assert.deepStrictEqual(got, [0, 1, 2, 3, 4].map((i) => F + Math.min(i, TS.wd[k - 1])), '번지는 회로 ' + got);
    run(TS.wdT + 0.1); fireOnce(w); assert.strictEqual(newFx(S, seen, 'loop')[0].pt.length / 2, F, '쉬면 처음부터');
    S.enemies.length = 0; w.lpN = 0; row(10); w.lpN = TS.wd[k - 1]; w.lpT = S.t + 9; fireOnce(w); let sum = 0; for (let i = 0; i < F + TS.wd[k - 1]; i++) sum += Math.pow(0.8, i) * (i < F ? 1 : TS.wdM);
    const tot = S.enemies.reduce((a, e) => a + took(e), 0); assert(tot >= st.dmg * (sum + (F + TS.wd[k - 1]) * 3 * TS.lp) - 1e-3 && tot < st.dmg * (sum + (F + TS.wd[k - 1] + 6) * 3 * TS.lp), '더 이은 적의 피해'); }
  // 합선: 육각형이면 크게 터지고 삼각형부터 다시
  { const { S, w, st } = mk({ loop: 3, widen: 2, shortc: 1 }); row(10); assert.strictEqual(Core.skillInfo(w, 'cage').reason, 'alt'); const seen = new WeakSet(), got = [], bm = [];
    for (let i = 0; i < 5; i++) { const h = S.enemies.map(took); fireOnce(w); const f = newFx(S, seen, 'loop')[0]; got.push(f.pt.length / 2); bm.push(newFx(S, seen, 'ballboom').length); if (f.big) assert(S.enemies.some((e, j) => took(e) - h[j] >= st.dmg * TS.sh)); }
    assert.deepStrictEqual(got, [3, 4, 5, 6, 3]); assert.deepStrictEqual(bm, [0, 0, 0, 1, 0]); }
  // 끊긴 회로: 꼭짓점이 쓰러지면 (누가 쓰러뜨렸든) 나머지 꼭짓점에게 D x sn x 3. 기지에 닿아 사라진 적은 아님. 둘째 도형이 생기면 앞 도형은 잊음
  { const { S, w, st } = mk({ loop: 3, snapc: 3 }); const [a, b, c] = TRI(), o = foe2(60, 200); fireOnce(w); const h = [took(b), took(c)]; run(0.2); near(took(b), h[0], '그냥은 그대로');
    a.hp = -1; a.dead = true; run(0.1); near(took(b) - h[0], st.dmg * 3 * TS.sn, '끊긴 회로'); near(took(c) - h[1], st.dmg * 3 * TS.sn, '끊긴 회로'); assert(!took(o) && S.fx.some((f) => f.k === 'snapc'));
    b.dead = true; run(0.1); near(took(c) - h[1], st.dmg * 3 * TS.sn, '체력이 남은 채 사라지면 그대로'); assert(!JSON.stringify(S.pools).includes('"es"'), '적 참조는 저장되지 않음'); }
  { const { S, w } = mk({ loop: 3, snapc: 3 }); TRI(); fireOnce(w); fireOnce(w); assert.strictEqual(pools(S, 'cir').filter((p) => p.es).length, 1, '마지막 도형만'); run(TS.snT + 0.1); assert(!pools(S, 'cir').length); }
  // 전류 사슬 1: 연쇄된 적 사이에 1초 남는 줄 (적을 따라 움직임), 줄에 닿는 적은 초당 D x TS.arc. 같은 두 적이면 시간만 새로. 줄끼리 겹쳐도 한 번만. 도형이면 돌아오는 변에도
  { const { w, S, st } = mk({ arcb: 1 }); const a = foe2(250, 470), b = foe2(250, 390), c = foe2(250, 310);
    fireOnce(w); let arcs = S.pools.filter((p) => p.kind === 'arc');
    assert.strictEqual(arcs.length, 2, '줄 2개 (적 3명 연쇄)'); assert(!JSON.stringify(S.pools).includes('"ea"'), '적 참조는 저장되지 않음');
    const dps = st.dmg * TS.arc; for (const p of arcs) { near(p.dps, dps, '줄 피해'); assert(Math.abs(p.t - (1 - 1 / 60)) < 1e-9 && p.hw === 7); }
    const by = foe2(262, 430);                // 첫 줄에 닿는 적
    const h0 = took(by), hb = took(b); run(0.5); near(took(by) - h0, dps * 0.5, '닿은 적 0.5초'); near(took(b) - hb, dps * 0.5, '두 줄 끝에 걸린 적도 한 번만');
    b.x = 280; Core.step(1 / 60); assert(arcs[0].x1 === 280 || arcs[1].x0 === 280 || arcs[0].x0 === 280 || arcs[1].x1 === 280, '적을 따라 움직임');
    S.enemies.splice(S.enemies.indexOf(by), 1); b.x = 250; fireOnce(w); assert.strictEqual(S.pools.filter((p) => p.kind === 'arc').length, 2, '같은 두 적: 시간만 새로');
    run(1.05); assert(!S.pools.some((p) => p.kind === 'arc'), '1초 뒤 사라짐'); }
  { const { w, S } = mk({ loop: 3, arcb: 3 }); TRI(); fireOnce(w); assert.strictEqual(pools(S, 'arc').length, 3, '도형의 세 변'); }
  // 구전 1: BALL_EV 번째 공격마다 표적 쪽으로 떠가는 구체 (반경 46, 초속 70, 4초). 닿는 적은 초당 D x TS.ball
  { const { w, S, st } = mk({ ballb: 1 }); const t = foe2(330, 300); const seen = new WeakSet(), got = [];
    for (let k = 0; k < 8; k++) { fireOnce(w); got.push(S.pools.filter((p) => p.kind === 'ball' && !seen.has(p) && seen.add(p)).length); }
    assert.deepStrictEqual(got, [0, 0, 0, 1, 0, 0, 0, 1], '4번째마다 구체 ' + got);
    const b = S.pools.filter((p) => p.kind === 'ball').pop(); near(Math.hypot(b.vx, b.vy), 70, '초속 70'); assert(b.r === 46);
    const ang = Math.atan2(b.vx, -b.vy), want = Math.atan2(t.x - 250, 520 - 2 - 10 - t.y); near(ang, want, '표적 쪽으로');
    const pr = foe2(b.x, b.y); const h0 = took(pr); run(1, () => { pr.x = b.x; pr.y = b.y; }); near(took(pr) - h0, st.dmg * TS.ball * 1, '닿는 동안 초당 D x TS.ball');
    run(3.1); assert(!S.pools.includes(b), '4초 뒤 사라짐');
    const wb = Object.assign({}, b, { x: 30, y: 300, vx: -70, vy: 0, t: 1 }); S.pools.push(wb); run(0.5); assert(wb.vx > 0 && wb.x >= wb.r * 0.5, '벽에서 튕김'); }
  // 잔가지 번개 2: 구체가 TS.spCd 초마다 구체 밖 가까운 적 하나에게 D x TS.sp x 2 (작은 번개)
  const ball = (sk, o) => { const q = mk(sk), b = Object.assign({ kind: 'ball', wk: q.w, x: 250, y: 300, vx: 0, vy: 0, r: 46, r0: 46, t: 4, d: 4, dps: q.st.dmg * q.st.ball, st: q.st, c: '#fff', sd: 0, zt: TS.spCd, eN: 0 }, o); q.S.pools.push(b); q.S.dvN = 1; return Object.assign(q, { b }); };
  { const { S, st, b } = ball({ ballb: 3, spark: 2 }); const nearE = foe2(250 + b.r + 20, 300), farE = foe2(250 + b.r + TS.spR + 40, 300), seen = new WeakSet();
    const sp = []; run(2.02, () => { for (const f of newFx(S, seen, 'zap')) sp.push(f); }); assert.strictEqual(sp.length, Math.round(2 / TS.spCd), '잔가지 번개 ' + sp.length);
    near(took(nearE), st.dmg * TS.sp * 2 * sp.length, '가까운 적에게 D x sp x 2'); assert.strictEqual(took(farE), 0, '먼 적은 안 맞음'); }
  // 받아먹기: 닿은 채 쓰러진 적마다, 스파크의 번개가 지나갈 때마다 한 번. 피해 + et x 3, 반경 + etR, 시간 + etT, 최대 etN 번
  { const { S, w, st, b } = ball({ ballb: 3, eat: 3 }); for (let k = 0; k < 2; k++) foe2(250 + k * 3, 300, { hp: 1e-3, maxHp: 1 }); run(1 / 60); assert.strictEqual(b.eN, 2, '쓰러진 적 둘'); near(b.r, 46 * (1 + 2 * TS.etR), '반경'); near(b.t, 4 - 1 / 60 + 2 * TS.etT, '시간'); assert(b.gw > 0 && b.d >= b.t && S.fx.some((f) => f.k === 'dvr'));
    const e = foe2(250, 300); let h = took(e); run(1 / 60); near(took(e) - h, st.dmg * TS.ball * 3 * (1 + 2 * 3 * TS.et) / 60, '세짐'); fireOnce(w); assert.strictEqual(b.eN, 3, '번개를 먹음'); e.x = 120; e.y = 440; fireOnce(w); assert.strictEqual(b.eN, 3, '비껴간 번개');
    for (let k = 0; k < 30; k++) foe2(250, 300, { hp: 1e-3, maxHp: 1 }); run(0.1); assert.strictEqual(b.eN, TS.etN, '최대 횟수'); assert(!b.dv, '내리꽂기가 없으면 그대로 떠 있음'); }
  // 내리꽂기: 다 자라면 체력이 가장 많은 적에게 날아가 반경 dvR 에 D x dv. 덜 자라면 안 날아감
  { const { S, w, st, b } = ball({ ballb: 3, eat: 3, dive: 1 }, { eN: TS.etN - 1, dps: 0.1 }); assert.strictEqual(Core.skillInfo(w, 'twinball').reason, 'alt'); const t = foe2(80, 150, { hp: 5e12, maxHp: 5e12 }), by = foe2(80 + TS.dvR * 0.7, 150), far = foe2(420, 420), cr = foe2(400, 60, { hp: 9e12, maxHp: 9e12, cr: { t: 99, id: 'x' } });
    run(0.3); assert(!b.dv && !(t.maxHp - t.hp), '덜 자람'); foe2(250, 300, { hp: 1e-3, maxHp: 1 }); run(1.5); near(t.maxHp - t.hp, st.dmg * TS.dv, '내리꽂기'); near(took(by), st.dmg * TS.dv, '둘레'); assert(!took(far) && cr.hp === 9e12 && !S.pools.includes(b) && S.fx.length >= 0); }
  { const { S, b } = ball({ ballb: 3, eat: 3, dive: 1 }, { eN: TS.etN, dv: 1 }); run(1); assert(!S.pools.includes(b) || b.t > 0, '적이 없으면 떠 있다가 사라짐'); run(4); assert(!S.pools.includes(b)); }
  // 쌍구전: BALL_EV 번째 공격마다 둘이 좌우로 0.42 rad 씩, 하나의 피해 x tw, 터지지 않음
  { const { w, S, st } = mk({ ballb: 3, eat: 3, twinball: 1 }); foe2(250, 300); for (let k = 0; k < Core.BALL_EV; k++) fireOnce(w); const bs = pools(S, 'ball'); assert.strictEqual(bs.length, 2, '쌍구전'); bs.forEach((b) => near(b.dps, st.dmg * TS.ball * 3 * TS.tw, '하나의 피해 x tw'));
    near(Math.atan2(bs[1].vx, -bs[1].vy) - Math.atan2(bs[0].vx, -bs[0].vy), 0.84, '좌우로 0.42 rad 씩'); run(9); assert(!S.fx.some((f) => f.k === 'ballboom')); }
  // 이어진 구체: 구체 둘 사이의 줄에 닿은 적이 초당 D x lk x 3, 구체가 lkT 초 더. 하나면 줄 없음
  { const { S, st, w, b } = ball({ ballb: 3, linkb: 3 }, { x: 120, dps: 0 }); near(st.ballT, 4 + TS.lkT, '더 떠 있음'); const e = foe2(250, 300), off = foe2(250, 380); run(0.2); assert(!took(e), '하나면 줄 없음');
    S.pools.push(Object.assign({}, b, { x: 380 })); const h = took(e); run(0.5); near(took(e) - h, st.dmg * TS.lk * 3 * 0.5, '사이의 적'); assert(!took(off) && b.ln && !JSON.stringify(S.pools).includes('"ln"')); assert(w); }
  // 도형·구체가 떠 있는 채로 저장했다 이어도 오류 없음. 예전 저장(탐식 구체·쌍구전의 구체, 없어진 노드, 앞 노드가 안 찬 노드)
  { const { S, w } = mk({ loop: 3, widen: 2, cage: 1, snapc: 3, arcb: 3, ballb: 3, eat: 3, dive: 1, linkb: 3, spark: 2 }); for (let i = 0; i < 12; i++) foe2(40 + (i % 5) * 100, 200 + Math.floor(i / 5) * 90, { speed: 0.02 }); w.cd = 0; w.cl = 0.5;
    const seen = {}; run(9, () => { for (const p of S.pools) seen[p.kind] = 1; for (const f of S.fx) seen[f.k] = 1; }); for (const k of ['bolt', 'loop', 'cir', 'arc', 'ball']) assert(seen[k], '함께: ' + k); finite(num(Core.stats(w)), 'tesla combo');
    const T = JSON.parse(JSON.stringify(S)); for (const x of T.slots) if (x) delete x._s; Core.setState(T); for (const p of Core.S.pools) if (p.kind === 'ball') { delete p.eN; delete p.r0; p.boom = 5; p.add = 1; p.st = Object.assign({}, p.st, { eat: undefined, lnk: undefined, devour: 1, ballBoom: 1 }); } run(3); assert(Core.S.enemies.every((e) => Number.isFinite(e.hp))); }
  { const S = game(3), w = put('tesla', 2, 80); assert(Core.evolve(2, 1).ok); w.skp = 10; w.sk = { ballb: 3, spark: 2, twinball: 1, static: 1, devour: 1, rebound: 1 }; Core.setState(S); assert.deepStrictEqual(w.sk, { ballb: 3, spark: 2 }, '예전 떠돌이 번개'); assert.strictEqual(Core.skillPoints(w).left, 5, '포인트가 돌아옴'); }
  ok('스파크 나무 (T82b): 닫힌 회로·번지는 회로(택일 전기 우리/합선)·끊긴 회로·전류 사슬, 구전·받아먹기(택일 내리꽂기/쌍구전)·잔가지 번개·이어진 구체, 저장');
}
/* 7e. 저격포 나무 (T33k): 연쇄 처치(과잉 살상, 증폭 전달, 연속 사냥), 표적(조준 레이저와 이어받기, 표식, 균열), 쐐기탄, 이중 저격, 표지기, 잠든 탄 (T82h 다시 짬) */
{
  const RL = Core.RL;
  const mk = (sk) => { game(1); const w = put('rail', 2, 100, true); w.sk = Object.assign({}, sk); Core.dirty(w); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; w.cd = 99; const st = Core.stats(w); st.crit = 0; return { w, S, st, D: st.dmg }; };
  const shoot = (w) => { const n0 = w.n; w.cd = 0; Core.step(1 / 60); w.cd = 99; assert.strictEqual(w.n, n0 + 1, '한 번 조준'); for (let i = 0; i < 16; i++) Core.step(1 / 60); assert(!(w.aimT > 0), '발사함'); };
  const near = (a, b, what) => assert(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a} != ${b}`);
  const foeH = (x, y, hp, o) => foe2(x, y, Object.assign({ hp, maxHp: 1e12 }, o || {}));   // 최대 체력을 크게 두면 균열은 한 발 상한에 걸리고, 받은 피해 = 처음 체력 - 지금 체력 (죽어도 음수로 남는다)
  const wait = (n) => { for (let i = 0; i < n; i++) Core.step(1 / 60); };
  // 과잉 살상 2: 처치하고 남은 피해 (적어도 okM x 2)가 다음으로 체력이 많은 적에게, 처치할 때마다 이어서 (최대 2회)
  { const { w, S, D } = mk({ overkill: 2 }); const A = foeH(250, 300, 0.5 * D), B = foeH(150, 300, 0.4 * D), C = foeH(350, 300, 0.35 * D), E = foeH(50, 300, 0.2 * D);
    shoot(w); const m = RL.okM * 2, o1 = Math.max(0.5, m) * D;
    assert(A.dead && B.dead, '표적과 다음 적 처치'); near(0.4 * D - B.hp, o1, '첫 번째로 넘어간 피해'); near(0.35 * D - C.hp, Math.max(o1 - 0.4 * D, m * D), '두 번째 (적어도 okM x 랭크)');
    assert.strictEqual(E.hp, 0.2 * D, '최대 2회'); assert(S.fx.filter((f) => f.k === 'rail' && f.ri).length >= 2, '넘어가는 선'); }
  // 증폭 전달 2 (T82h): 쓰러진 적의 최대 체력 x ry x 2 가 함께 실려 넘어감 (이어서 쓰러질 때마다 그 적의 몫, 보스는 BOSS_PCT 배)
  { const { w, D } = mk({ overkill: 3, relay: 2 }); foeH(250, 300, 0.5 * D, { maxHp: 2 * D }); const B = foeH(150, 300, 0.4 * D, { maxHp: 5 * D }), C = foeH(350, 300, 0.1 * D, { maxHp: D }); shoot(w); const m = RL.okM * 3, a = Math.max(0.5, m) + 2 * RL.ry * 2;
    near((0.4 * D - B.hp) / D, a, '최대 체력 몫'); assert(B.dead); near((0.1 * D - C.hp) / D, Math.max(a - 0.4, m) + 2 * RL.ry * 5, '이어서 넘어갈 때는 그 적의 몫'); }
  { const { w, D } = mk({ overkill: 3, relay: 2 }); foeH(250, 300, 0.5 * D, { maxHp: 2 * D, boss: true, type: 'giant' }); const B = foeH(150, 300, 0.4 * D); shoot(w); near((0.4 * D - B.hp) / D, Math.max(0.5, RL.okM * 3) + 2 * RL.ry * 2 * Core.BOSS_PCT, '보스의 몫은 1/10'); }
  // 조준 레이저 1: 고정해 죽을 때까지 노림, 저격마다 겹 +1 (최대 5), 피해 x (1 + 겹 x mk). 죽으면 체력이 가장 많은 적으로 옮겨 가며 겹 x mx. 표적 참조는 저장되지 않는다
  { const { w, D } = mk({ laserm: 1 }); const A = foeH(250, 300, 1e11); const got = [];
    shoot(w); got.push(+((1e11 - A.hp) / D).toFixed(6)); const B = foeH(150, 300, 5e11);
    for (let k = 0; k < 5; k++) { const h = A.hp; shoot(w); got.push(+((h - A.hp) / D).toFixed(6)); }
    assert.deepStrictEqual(got, [1, 2, 3, 4, 5, 5].map((n) => +(1 + n * RL.mk).toFixed(6)), '겹마다 피해 ' + got); assert(w.mk === A && w.mkN === 5 && !Object.keys(w).includes('mk'));
    assert.strictEqual(B.hp, 5e11, '고정: 체력이 더 많은 적이 와도 고정한 적만');
    A.hp = 1; shoot(w); assert(A.dead && w.mk === B && Math.abs(w.mkN - 5 * RL.mx) < 1e-9 && w.mkX, '죽으면 체력이 가장 많은 적으로 옮겨 가며 겹 x mx');
    const h = B.hp; shoot(w); near((h - B.hp) / D, 1 + (5 * RL.mx + 1) * RL.mk, '이어받은 겹 + 1'); }
  // 표식 2: 고정한 적은 받는 피해 + 겹수 x mv x 2 (저격 자신도 받음)
  { const { w, D } = mk({ laserm: 3, markv: 2 }); const A = foeH(250, 300, 1e11); const got = [];
    for (let k = 0; k < 6; k++) { const h = A.hp; shoot(w); got.push(+((h - A.hp) / D).toFixed(6)); }
    assert.deepStrictEqual(got, [1, 2, 3, 4, 5, 5].map((n) => +((1 + n * 3 * RL.mk) * (1 + n * 2 * RL.mv)).toFixed(6)), '표식 ' + got);
    near(A.vulnPct, 5 * 2 * RL.mv, '받는 피해 +'); assert(A.vulnT > 0); }
  // 균열 (T82h): 겹이 다 찬 고정 표적은 저격 ckN 발마다 모서리가 부러지며 최대 체력의 ckP (보스 x BOSS_PCT) 를 잃는다. 한 번에 D x ckY 까지. 옮겨 갈 때 겹을 모두 이어받음
  { const { w, S, D } = mk({ laserm: 3, crack: 1 }); const P = RL.ckP, Y = RL.ckY, N = RL.ckN, m5 = 1 + 5 * 3 * RL.mk;
    const A = foe2(250, 300, { hp: 1e9 * D, maxHp: 3 * D }); let h = A.hp; const cut = () => { h = w.mk.hp; const t = w.mk; shoot(w); return (h - t.hp) / D - m5; };
    for (let k = 0; k < 4; k++) shoot(w);
    for (let k = 1; k < N; k++) near(cut(), 0, k + '발째는 아직');
    assert(!S.fx.some((f) => f.k === 'chip')); near(cut(), Math.min(P * 3, Y), '최대 체력의 ' + P * 100 + '%'); assert(S.fx.some((f) => f.k === 'chip') && A.ckB === 1, '모서리 하나');
    A.maxHp = 1e6 * D; for (let k = 1; k < N; k++) near(cut(), 0, '다시 셈'); near(cut(), Y, '한 번에 D x ' + Y + ' 까지'); assert.strictEqual(A.ckB, 2);
    const bo = foe2(150, 300, { hp: 1e9 * D, maxHp: 3 * D, boss: true, type: 'giant' }); w.ckC = 0; A.hp = 1; shoot(w); assert(w.mk === bo && w.mkN === 5, '균열: 겹을 모두 이어받음');
    for (let k = 1; k < N; k++) near(cut(), 0, '보스'); near(cut(), Math.min(P * 3 * Core.BOSS_PCT, Y), '보스는 BOSS_PCT 배'); assert(!Object.keys(A).includes('ckB')); }
  { const { w, S } = mk({ laserm: 3 }); foeH(250, 300, 1e11); for (let k = 0; k < 6; k++) shoot(w); assert(!S.fx.some((f) => f.k === 'chip'), '균열 없으면 조각 없음'); }
  // 연속 사냥: 한 발에 잡을 수 있는 적부터 노린다 (그중 체력이 가장 많은 적, 없으면 체력이 가장 많은 적)
  const SK = { overkill: 3, relay: 2, streak: 1 }, foeN = (x, y, hp) => foe2(x, y, { hp, maxHp: hp });   // 증폭 전달은 최대 체력을 보므로 최대 체력 = 체력
  { const { w, D } = mk(SK); const big = foeN(250, 300, 1e11), a = foeN(150, 300, 0.6 * D), b = foeN(350, 300, 0.9 * D), c = foeN(50, 300, 1.2 * D);
    w.cd = 0; Core.step(1 / 60); assert(w.aim === b, '한 발에 잡을 수 있는 적 중 체력이 가장 많은 적'); while (w.aimT > 0) Core.step(1 / 60); assert(b.dead && !big.dead && !c.dead, '그 적을 처치');
    const { w: w2 } = mk({ overkill: 3, relay: 2 }); const big2 = foeN(250, 300, 1e11); foeN(150, 300, 0.6 * Core.stats(w2).dmg); w2.cd = 0; Core.step(1 / 60); assert(w2.aim === big2, '연속 사냥이 없으면 체력이 가장 많은 적');
    const { w: w3 } = mk(SK); const big3 = foeN(250, 300, 1e11); w3.cd = 0; Core.step(1 / 60); assert(w3.aim === big3, '잡을 수 있는 적이 없으면 체력이 가장 많은 적'); }
  // 연속 사냥: 저격(넘어간 피해 포함)으로 처치하면 다음 대기 시간 -stk x stkF^(연속 처치 수) (저격 하나에 한 번). 처치하지 못하면 끊긴다
  { const { w, S, D, st } = mk(SK); const cut = RL.stk, F = RL.stkF;
    assert(cut > 0 && F > 0 && F < 1 && Math.abs(st.stk - cut) < 1e-12, '연속 사냥 수치');
    const A = foeN(250, 300, 0.5 * D), B = foeN(150, 300, 0.4 * D);
    w.cd = 0; Core.step(1 / 60); const cd0 = w.cd; let k = 0; S.snd.length = 0;
    while (w.aimT > 0) { Core.step(1 / 60); k++; }
    assert(A.dead && B.dead, '표적과 넘어간 피해로 처치'); assert(S.snd.includes('cycle'), '노리쇠 소리');
    const cdAfter = (c0, k) => { const v = c0 - k / 60 - cut * st.cd; return v > 0 ? v : 0.05; };
    near(w.cd, cdAfter(cd0, k), '다음 대기 시간 -' + cut * 100 + '%');
    assert.strictEqual(w.hs, 1, '연속 처치 1'); assert.strictEqual(S.fx.filter((f) => f.k === 'hkx').length, 2, '처치한 자리마다 ✕ 자국');
    const T = []; let n0 = w.n;
    for (let i = 0; i < 400 && T.length < 4; i++) { if (!S.enemies.some((e) => !e.dead)) foeN(250, 200, 0.3 * D); Core.step(1 / 60); if (w.n > n0) { n0 = w.n; T.push(S.t); } }
    while (w.aimT > 0) Core.step(1 / 60);
    const gaps = T.slice(1).map((t, i) => t - T[i]);
    assert(T.length === 4, '처치가 이어지면 잇달아 쏜다 ' + gaps.map((g) => g.toFixed(3)));
    gaps.forEach((g, i) => assert(Math.abs(g - Math.max(0.25, (1 - cut * Math.pow(F, i + 1)) * st.cd)) < 2.5 / 60, `연속 ${i + 2}번째 처치 뒤 간격 ${g.toFixed(3)} (줄어드는 폭이 F 배씩)`));
    assert(gaps[0] < gaps[1] && gaps[1] < gaps[2] && gaps[2] < st.cd, '이어질수록 간격이 늘지만 보통 대기보다는 짧다 ' + gaps.map((g) => g.toFixed(3)));
    const hs = w.hs; assert(hs >= 4, '연속 처치가 쌓인다 ' + hs);
    S.enemies.length = 0; const big = foeN(250, 300, 1e11); shoot(w); assert(!big.dead && w.hs === 0 && w.hsL === hs, '처치하지 못하면 연속이 끊긴다'); }
  { const { w, S, D } = mk({ overkill: 3, relay: 2 }); foeN(250, 300, 0.5 * D); shoot(w); assert(w.cd > 98 && !S.fx.some((f) => f.k === 'hkx') && !w.hs, '연속 사냥 없으면 그대로'); }
  // 쐐기탄 (T82h): 저격탄이 박혀 쌓이고(wgM 개까지), 다른 무기가 때릴 때마다 모두 한 단씩 하나에 D x wg x 랭크, 간격 wgI, wgN 단이면 사라짐. 피해 기록은 박은 스나이퍼
  { const { w, S, D } = mk({ wedgeb: 3 }); const o = put('laser', 1, 50), o2 = put('rail', 3, 50), N = RL.wgN, M = RL.wgM; o.cd = o2.cd = 1e9; const ls = Core.stats(o); ls.crit = -1; const A = foeH(250, 300, 1e11), B = foeH(150, 300, 1e10), nq = () => (A.wdg.length ? A.wdg[0].q.length : 0); shoot(w); assert(nq() === 1 && !B.wdg);
    const go = (e, st) => { const h = e.hp, d0 = w.dealt || 0; Core.hit(e, 0, st, true, true, true); const v = h - e.hp; assert(Math.abs((w.dealt || 0) - d0 - v) < 1e-3, '기록은 스나이퍼에'); return v / D; };
    near(go(A, ls), 3 * RL.wg, '파고듦'); assert.strictEqual(go(A, ls), 0, '간격 안'); wait(13); assert.strictEqual(go(B, ls), 0, '안 박힌 적'); assert.strictEqual(go(A, Core.stats(w)), 0, '자기 공격으로는 안 파고듦');
    let n = 1; for (let k = 0; k < 9; k++) { if (go(A, ls) > 0) n++; wait(13); } assert.strictEqual(n, N, '다 파고들면 사라짐'); shoot(w); shoot(w); near(go(A, ls), 2 * 3 * RL.wg, '쌓인 만큼'); for (let k = 0; k < M + 2; k++) shoot(w); assert.strictEqual(nq(), M, '최대 개수'); near(go(A, ls), M * 3 * RL.wg);
    // 두 스나이퍼의 쐐기가 서로를 밀지 않는다
    o2.evo = true; o2.sk = { wedgeb: 3 }; Core.dirty(o2); wait(13); for (let k = 0; k < N; k++) { go(A, ls); wait(13); } assert(!nq()); shoot(w); shoot(o2); assert(A.wdg.length === 2); wait(13); const h = A.hp; Core.hit(A, 0, ls, true, true, true); near(h - A.hp, 3 * RL.wg * (D + Core.stats(o2).dmg), '저마다 한 번'); }
  // 잠든 탄 (T82h): 저격에 버틴 적이 어느 무기에게든 쓰러지면 sbT 뒤 체력이 가장 많은 적에게 D x sb x 랭크. 다시 잠들지 않고, 적 하나에 하나
  { const { w, S, D } = mk({ overkill: 3, sleepb: 3 }); const o = put('laser', 1, 50); o.cd = 1e9; const A = foeH(250, 300, 3 * D), B = foeH(150, 300, 1.8 * D), C = foeH(350, 300, 1.5 * D); shoot(w); shoot(w); assert.deepStrictEqual([A.slp && A.slp.length, B.slp], [1, undefined], '적 하나에 하나');
    const x = foeH(50, 300, 1); Core.hit(x, 9, Core.stats(o), true, true); wait(20); assert(B.hp === 1.8 * D, '안 박힌 적');
    A.hp = 1; Core.hit(A, 9, Core.stats(o), true, true); assert(A.dead); wait(Math.floor(RL.sbT * 60) - 1); assert(B.hp === 1.8 * D, '아직'); wait(4); near((1.8 * D - B.hp) / D, 3 * RL.sb, '튀어나옴'); assert(!B.slp && C.hp === 1.5 * D, '다시 잠들지 않음'); assert(S.fx.some((f) => f.k === 'wakeb')); }
  // 잠든 탄이 처치하면 과잉 살상으로 이어지고, 증폭 전달의 몫은 쓰러진 적 하나에 한 번만
  { const { w, D } = mk({ overkill: 3, relay: 2, sleepb: 3 }); const o = put('laser', 1, 50); o.cd = 1e9; const A = foeH(250, 300, 3 * D, { maxHp: 3 * D }), B = foeH(150, 300, 0.1 * D, { maxHp: 0.1 * D }), C = foeH(350, 300, 0.05 * D, { maxHp: D }); shoot(w); A.hp = 1; Core.hit(A, 9, Core.stats(o), true, true); wait(14);
    const v = 3 * RL.sb + 2 * RL.ry * 3; assert(B.dead); near((0.1 * D - B.hp) / D, v, '최대 체력 몫도 실림'); near((0.05 * D - C.hp) / D, Math.max(v - 0.1, 3 * RL.okM) + 2 * RL.ry * 0.1, '과잉 살상으로 이어짐'); }
  { const { w, D } = mk({ laserm: 1, overkill: 3, relay: 2, sleepb: 3 }); const A = foeH(250, 300, 3 * D, { maxHp: 2 * D }), B = foeH(150, 300, 2.5 * D); shoot(w); assert(A.slp.length === 1); A.hp = 0.2 * D; shoot(w); assert(A.dead); wait(14);
    near((2.5 * D - B.hp) / D, 0.8 + 2 * RL.mk + 2 * RL.ry * 2 + 3 * RL.sb, '제 저격으로 쓰러뜨리면 몫은 과잉 살상에만'); }
  // 셋이 다 이어져도 끝없이 돌지 않는다: 적 60마리가 모두 탄을 품고 한 발에 죽는다
  { const { w, S, D } = mk({ overkill: 3, relay: 2, streak: 1, twinsn: 3, sleepb: 3 }); for (let i = 0; i < 60; i++) { const e = foeH(60 + (i % 10) * 40, 100 + Math.floor(i / 10) * 50, 0.1 * D, { maxHp: 0.1 * D }); Object.defineProperty(e, 'slp', { value: [w], writable: true, configurable: true, enumerable: false }); }
    const bo = foeH(250, 80, 1e12); S.enemies[0].hp = 1; Core.hit(S.enemies[0], 9, Core.stats(w), true, true); let k = 0; while (S.wakes.length && k++ < 600) Core.step(1 / 60); assert(k < 600 && !S.wakes.length, '끝남 ' + k); assert(1e12 - bo.hp <= 61 * 4 * D, '탄은 품은 만큼만'); JSON.stringify(S); }
  // 이중 저격 2: 체력이 두 번째로 많은 적도 tw x 2, 주 저격 TWIN_GAP 뒤. 처치하면 과잉 살상으로 이어진다 (T82h)
  { const { w, D } = mk({ twinsn: 2 }); const A = foeH(250, 300, 1e11), B = foeH(150, 300, 9e10); let ha = A.hp, hb = B.hp; const T = [], S = Core.S;
    w.cd = 0; Core.step(1 / 60); w.cd = 99;
    for (let i = 0; i < 40; i++) { Core.step(1 / 60); if (A.hp !== ha) { T.push(['a', S.t]); ha = A.hp; } if (B.hp !== hb) { T.push(['b', S.t]); hb = B.hp; } }
    assert.deepStrictEqual(T.map((x) => x[0]), ['a', 'b'], '주 저격 -> 이중 저격 ' + JSON.stringify(T));
    assert(Math.abs(T[1][1] - T[0][1] - Core.TWIN_GAP) < 1 / 60 + 1e-9, '이중 저격 간격'); near((9e10 - B.hp) / D, 2 * RL.tw, '이중 저격 피해'); }
  { const { w, D } = mk({ overkill: 3, twinsn: 3 }); const A = foeH(250, 300, 1e6 * D), B = foeH(150, 300, 0.2 * D), C = foeH(350, 300, 0.1 * D); C.hp = 0.1 * D; shoot(w); wait(8); assert(B.dead); near((1e6 * D - A.hp) / D, 1 + Math.max(3 * RL.tw - 0.2, 3 * RL.okM), '둘째 발의 과잉 살상 (체력이 가장 많은 적에게)'); assert(C.hp === 0.1 * D); }
  { const { w } = mk({ twinsn: 2 }); foeH(250, 300, 1e11); foeH(150, 300, 9e10); w.cd = 0; Core.step(1 / 60); const n1 = w.n;
    while (w.aimT > 0) Core.step(1 / 60);
    assert(w.tq === 1, '이중 저격 대기'); w.cd = -1; let g = 0;
    while (w.tq > 0 && g++ < 60) { assert.strictEqual(w.n, n1, '이중 저격 전에는 다음 조준 없음'); Core.step(1 / 60); }
    assert.strictEqual(w.n, n1 + 1, '이중 저격이 끝나면 조준'); }
  // 증강 이중 저격, 관통 저격: 설명대로 v% (T5c 에서 100 으로 두 번 나누던 버그를 고침)
  { game(1); const w = put('rail', 2, 50); w.augs[0] = { id: 'r_twin', g: 2 }; w.parts[0] = { id: 'pierce', g: 2 }; Core.dirty(w); Core.S.spawnAcc = -1e9; const st = Core.stats(w); st.crit = 0; w.cd = 99;
    foeH(250, 300, 1e11); const B = foeH(50, 100, 1e10), C = foeH(250, 200, 1e6); shoot(w); for (let i = 0; i < 10; i++) Core.step(1 / 60);   // 이중 저격은 TWIN_GAP 뒤
    near(1e10 - B.hp, st.dmg * Core.AUGS.r_twin.v[2] / 100, '이중 저격 v%'); assert(1e6 - C.hp >= st.dmg * (1 - Core.PARTS.pierce.w[2] / 100) * (1 - 1e-6), '관통 탄심 (저격포: 표적 뒤 일직선)'); }
  // 표지기 3: 처음 1초 뒤, bcCd 초마다 체력이 가장 많은 적보다 bcF 앞에. 원 안의 적은 치명타 확률·피해 +, 밖은 그대로
  { const { w, S } = mk({ beacon: 3 }); const T = foeH(250, 200, 1e11), N = foeH(250, 300, 1e6), O = foeH(450, 520, 1e6);
    for (let i = 0; i < 66; i++) Core.step(1 / 60);
    const p = S.pools.find((q) => q.kind === 'bcn'); assert(p && p.x === 250 && Math.abs(p.y - (200 + RL.bcF)) < 1e-9, '표적 앞에 박힘');
    assert(N.bcE > S.t && Math.abs(N.bcC - 3 * RL.bcC) < 1e-12 && Math.abs(N.bcD - 3 * RL.bcD) < 1e-12 && N.bcA === 1 && T.bcE > S.t, '원 안: 치명타 디버프 (3랭크 확정)'); assert(!(O.bcE > S.t), '원 밖: 없음');
    let n = 1; const seen = new Set([p]); for (let i = 0; i < 60 * (2 * RL.bcCd); i++) { Core.step(1 / 60); for (const q of S.pools) if (q.kind === 'bcn' && !seen.has(q)) { seen.add(q); n++; } }
    assert.strictEqual(n, 3, 'bcCd 초마다'); assert(T.hp === 1e11 && N.hp === 1e6, '표지기는 피해 없음'); }
  // 확정 치명타 (사용자 2026-12-10): 3랭크 원 안의 적은 무기 치명타 확률과 상관없이 모두 치명타 (확률이 깎여도). 2랭크는 확률 +
  { const { w, S } = mk({ beacon: 3 }); const N = foeH(250, 300, 1e11); for (let i = 0; i < 66; i++) Core.step(1 / 60);
    const b = put('blaster', 0, 1), sb = Core.stats(b); sb.crit = -5; assert.strictEqual(Core.critP(sb, N), 1, '확정 치명타');
    const O = foeH(450, 520, 1e11); assert(Core.critP(sb, O) < 0, '원 밖은 그대로');
    assert(/모두 치명타/.test(Core.skillText(w, 'beacon', 3)) && !/90%/.test(Core.skillText(w, 'beacon', 3)) && /\+60%p/.test(Core.skillText(w, 'beacon', 2)), '설명: 3랭크는 확정 치명타, 2랭크는 확률'); }
  // 예전 저장 (T82h): 점사 → 쐐기탄, 탄흔 → 잠든 탄. 과잉 살상이 덜 찍힌 이중 저격·잠든 탄은 포인트로
  { const go = (f, sk) => { const S = game(1), w = put('rail', 2, 95, true); w.form = f; w.skp = 10; w.sk = sk; w.bq = 1; Core.setState(JSON.parse(JSON.stringify(S))); const q = Core.S.slots[2]; Core.stats(q); for (let i = 0; i < 60; i++) Core.step(1 / 60); return [q.sk, Core.skillPoints(q).left]; };
    assert.deepStrictEqual(go(0, { laserm: 3, markv: 2, burst: 3, beacon: 2 }), [{ laserm: 3, markv: 2, wedgeb: 3, beacon: 2 }, 0]); assert.deepStrictEqual(go(1, { overkill: 3, trail: 3, twinsn: 3 }), [{ overkill: 3, sleepb: 3, twinsn: 3 }, 1]); assert.deepStrictEqual(go(1, { overkill: 1, trail: 3, twinsn: 3 }), [{ overkill: 1 }, 9]); }
  // 겹 이어받기는 쏠 수 있는 적에게만 (T82h2): 사거리 모양을 켜고. 밖의 적이 체력이 더 많아도 안의 적에게, 안에 없으면 풀림, 사거리 확장으로 닿게 되면 그 적에게
  { const z0 = WEAPONS.rail.zone; WEAPONS.rail.zone = ZONE0.rail;
    const go = (aug, inner) => { const S = game(1), w = put('rail', 0, 100, true); w.sk = { laserm: 3, markv: 2, crack: 1 }; if (aug) w.augs = [{ id: 'a_range', g: 3 }]; Core.dirty(w); S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; w.cd = 99; Core.stats(w).crit = 0;
      const A = foeH(50, 300, 1e11), rs = Core.stats(w).zone.hw; for (let k = 0; k < 6; k++) shoot(w); assert(w.mk === A && w.mkN === 5);
      const O = foeH(275, 300, 9e11), B = inner ? foeH(150, 300, 1e10) : null; assert(aug ? rs > 225 : rs < 215, '사거리 ' + rs); A.hp = 1; shoot(w); assert(A.dead); const r = [w.mk === O ? 'O' : w.mk === B && B ? 'B' : w.mk, w.mkN]; if (w.mk) { const t = w.mk; shoot(w); assert(w.mk === t && w.mkN === 5, '다음 저격에서도 겹 그대로'); } return r; };
    assert.deepStrictEqual(go(0, 1), ['B', 5], '사거리 안의 적에게'); assert.deepStrictEqual(go(0, 0), [null, 0], '안에 없으면 풀림'); assert.deepStrictEqual(go(1, 1), ['O', 5], '사거리가 늘면 닿는 적에게'); WEAPONS.rail.zone = z0; }
  ok('저격포 나무: 과잉 살상(넘어가는 피해, 증폭 전달, 연속 사냥), 조준 레이저(고정과 겹, 이어받기, 표식, 균열), 쐐기탄, 이중 저격, 잠든 탄(이어짐과 끝), 표지기(치명타 디버프), 예전 저장');
}
/* 7f. 애시드 나무 (T82k): 녹아내림(강한 산, 용해, 왕수, 뚫린 갑옷, 화학 반응), 살아 있는 산(점액 덩이, 번식, 대왕 점액, 터지는 점액, 점액 실) */
{
  const AC = Core.AC, CR = Core.CORR, CK = CR.k, DT = 1 / 60;
  const mk = (sk, sd) => { game(sd || 1); const w = put('acid', 2, 100, true); w.sk = Object.assign({}, sk); Core.dirty(w); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; w.cd = 99; w.rn = 99; w.wsT = 99; const st = Core.stats(w); st.crit = 0; return { w, S, st, D: st.dmg }; };
  const run = (sec, each) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { Core.step(DT); if (each) each(); } };
  const near = (a, b, what, tol) => assert(Math.abs(a - b) <= (tol || 1e-4) * Math.max(1, Math.abs(b)), `${what}: ${a} != ${b}`), lost = (e) => e.maxHp - e.hp;
  const land = (e, st) => { Core.acidLand(Core.acidThrow(250, 518, e, st)); Core.S.shells.length = 0; };   // 방울 하나가 바로 떨어진다
  const other = (t, k) => { const b = put(t, k, 1), bs = Core.stats(b); bs.crit = 0; b.cd = 1e9; return bs; };
  const L3 = { strongac: 3 }, M3 = CR.max + 3 * AC.sa;
  // 강한 산 3: 한도 +3 sa 겹, 겹당 값은 그대로. 겨냥도 새 한도까지. 한도가 낮은 다른 애시드는 깎지 않는다
  { const { st } = mk(L3); const e = foe2(250, 300), f = foe2(260, 100, { hp: 9e11 }); land(e, st); assert(Core.corrCap(st) === M3 && e.cor === CR.n + AC.saN, '방울 하나의 겹'); assert.strictEqual(Core.corrCap(Core.stats(put('acid', 3, 100))), CR.max); near(e.corV, CK, '겹당 값'); f.cor = CR.max; f.corH = 9; f.hp = 2e12; assert.strictEqual(Core.acidAim(250, st), f, '5겹은 아직 덜 참'); for (let i = 0; i < 3; i++) land(e, st); assert.strictEqual(e.cor, M3, '한도');
    const s2 = Core.stats(put('acid', 3, 100)); land(e, s2); assert.strictEqual(e.cor, M3, '한도가 낮은 산은 깎지 않음'); }
  // 용해 2: 부식이 한도까지 찬 적만, 체력 2 dsv 이하면 녹임. 둘레 dsR 안의 적에게 부식 dsN 겹. 보스는 문턱 x BOSS_PCT
  { const { S, st } = mk({ strongac: 3, dsvb: 2 }), dt = AC.dsv * 2; st.dmg = 0; near(dt, 0.12, '문턱 12%');
    const a = foe2(250, 300, { hp: dt * 1e4 - 1, maxHp: 1e4 }), b = foe2(250, 300 + AC.dsR + 24), far = foe2(250, 480); land(a, st); run(0.02); assert(!a.dead && a.cor === CR.n + AC.saN, '덜 찬 적은 안 녹음'); b.cor = 0; b.y = 300 + AC.dsR - 5; land(a, st); b.cor = 0; run(0.02); assert(a.dead && S.fx.some((f) => f.k === 'dsv'), '녹임');
    assert.strictEqual(b.cor, AC.dsN, '튄 산'); assert(!(far.cor > 0), '둘레 밖');
    const bo = foe2(60, 100, { hp: dt * 5e7, maxHp: 1e8, boss: true, type: 'giant' }), bo2 = foe2(440, 100, { hp: dt * 1e8 * Core.BOSS_PCT * 0.9, maxHp: 1e8, boss: true, type: 'giant' }); for (let i = 0; i < 3; i++) { land(bo, st); land(bo2, st); } run(0.02); assert(!bo.dead && bo2.dead, '보스는 문턱 x BOSS_PCT'); }
  // 뚫린 갑옷 3: 부식 5겹 이상인 적이 맞으면 어느 무기든 (취약·부식을 곱하기 전) 피해의 일부가 바로 뒤의 적 하나까지. 거기서 더 나가지 않는다. 기록은 때린 무기
  { const { S, st, w } = mk({ holearm: 3 }); const bs = other('blaster', 1), a = foe2(250, 400), b = foe2(255, 340), c = foe2(250, 280), side = foe2(400, 380), q = 3 * AC.ho; for (const e of [a, b]) { e.cor = CR.max - 1; e.corV = CK; e.corH = 9; }
    Core.corrAdd(a, 1, CK, st); Core.corrAdd(b, 1, CK, st); const d0 = w.dealt || 0; Core.hit(a, 1000, bs, true); const m = 1 + CR.max * CK; near(lost(a), 1000 * m, '맞은 적'); near(lost(b), 1000 * q * m, '바로 뒤의 적'); assert(!lost(c) && !lost(side), '이어지지 않음, 옆은 아님'); assert((w.dealt || 0) === d0 && bs.w.dealt > 0, '기록은 때린 무기');
    { const l = lost(b); Core.hit(a, 1000, st, true); assert.strictEqual(lost(b), l, '애시드 자신의 피해는 안 나감'); }
    a.cor = CR.max - 1; const l = lost(b); Core.hit(a, 1000, bs, true); assert.strictEqual(lost(b), l, '5겹보다 얕으면 안 나감'); }
  // 화학 반응 3: 화상·얼림·기절이 걸리는 순간. 피해 = 건 무기의 공격력 x 겹 x rx r, 거는 무기가 하나 더 있을 때마다 + rxM (T82k2), 둘레는 rxO. 같은 적은 rxI 초에 한 번. 겹은 그대로. 기지와 애시드가 건 것은 아님
  { const { S, st, w } = mk({ react: 3 }); const bs = other('blaster', 1), a = foe2(250, 300), b = foe2(250 + AC.rxR - 6, 300), dry = foe2(60, 100), srcK = (k, s) => (k + 1) * 32 + s; Core.corrAdd(a, 4, CK, st);
    const m = 1 + 4 * CK, n1 = 1, R = bs.dmg * 3 * AC.rx * 4 * n1; Core.stunE(a, 0.5, false, srcK(1, 4)); near(lost(a), R * m, '기절'); near(lost(b), R * AC.rxO, '둘레'); assert(a.cor === 4 && bs.w.dealt > 0 && !(w.dealt > 0), '겹은 그대로, 기록은 건 무기');
    const l = lost(a); Core.stunE(a, 0.9, true, srcK(1, 5)); assert.strictEqual(lost(a), l, '간격 안에는 한 번'); Core.stunE(dry, 1, true, srcK(1, 5)); assert(!lost(dry), '부식이 없으면'); run(AC.rxI + 0.1); a.stunT = 0; a.sn = []; const l2 = lost(a); Core.stunE(a, 1.5, true, srcK(-1, 21)); assert.strictEqual(lost(a), l2, '기지의 얼림은 아님'); Core.stunE(a, 0.5, true, srcK(1, 5)); assert(lost(a) > l2, '얼림');
    { const { st: s3 } = mk({ react: 3 }); const x = put('blaster', 1, 1); x.parts[0] = { kind: 'p', id: 'ember', g: 2 }; Core.dirty(x); const xs = Core.stats(x); xs.crit = 0; x.cd = 1e9; const e = foe2(250, 300); Core.corrAdd(e, 5, CK, s3); Core.hit(e, 10, xs, true); near(lost(e), (10 + xs.dmg * 15 * AC.rx * n1) * (1 + 5 * CK), '화상');
      // 거는 무기 수: 파츠 셋과 스킬(핵탄두·대지진·천둥). 애시드는 세지도 터뜨리지도 않는다
      const S3 = Core.S, acid = S3.slots.find((q) => q && q.type === 'acid'); acid.parts[0] = { kind: 'p', id: 'ember', g: 2 }; Core.dirty(acid); const n = () => { const f = foe2(250, 300), v = 1 + 5 * CK; Core.corrAdd(f, 5, CK, s3); Core.stunE(f, 0.1, false, srcK(1, 4)); f.dead = true; return (lost(f) / v / (xs.dmg * 15 * AC.rx) - 1) / AC.rxM + 1; };
      near(n(), 1, '한 자루'); const fr = Core.S.slots.map((q, k) => k).filter((k) => !S3.slots[k]), set = (k, t, o) => { const q = put(t, k, 1); Object.assign(q, o); q.cd = 1e9; Core.dirty(q); };
      set(fr[0], 'mortar', { evo: true, form: 0, lv: 95, skp: 10, sk: { nukeb: 1 } }); near(n(), 2, '핵탄두'); set(fr[0], 'mortar', { evo: true, form: 1, lv: 95, skp: 10, sk: { crackb: 3, aftersh: 2, bigquake: 1 } }); near(n(), 2, '대지진');
      set(fr[1], 'cloud', { evo: true, form: 0, lv: 95, skp: 10, sk: { thunderb: 3, clap: 1 } }); near(n(), 3, '천둥'); set(fr[2], 'pulse', {}); near(n(), 3, '안 거는 무기'); S3.slots[fr[2]].parts[0] = { kind: 'p', id: 'stun', g: 0 }; Core.dirty(S3.slots[fr[2]]); near(n(), 4, '충격 장치'); S3.slots[fr[2]].parts[0] = { kind: 'p', id: 'frost', g: 0 }; Core.dirty(S3.slots[fr[2]]); near(n(), 4, '냉각탄');
      const f = foe2(250, 300); Core.corrAdd(f, 5, CK, s3); Core.stunE(f, 0.1, false, srcK(S3.slots.indexOf(acid), 4)); assert(!lost(f), '애시드가 건 것은 아님'); } }
  // 왕수: 터치한 곳에 구덩이. 직접 피해 없음, wsN 마리까지, wsH 초 (보스 절반), 부식이 끝까지, 같은 적은 한 번만, 상자와 날아가는 적은 안 빠짐, 범위 증강으로 안 커짐
  { const { w, S, st } = mk({ strongac: 3, dsvb: 2, wangsu: 1 }); w.augs[0] = { id: 'a_range', g: 3 }; Core.dirty(w);
    const L = []; for (let i = 0; i < AC.wsN + 3; i++) L.push(foe2(235 + (i % 4) * 10, 262 - i * 2)); const bo = foe2(250, 292, { boss: true, type: 'giant', r: 40 }), cr = foe2(255, 270, { cr: { t: 99, id: 'x' } }), fly = foe2(245, 270, { pyD: 1e6 }), out = foe2(250 + AC.wsR + 4, 280);
    w.wsT = 0; assert(Core.wsAt(250, 280, 2)); near(w.wsT, AC.wsCd, '쿨타임'); assert(S.shells.some((q) => q.ws)); run(AC.wsT + 0.04); const p = S.pools.find((q) => q.kind === 'pit'); assert(p && p.r === AC.wsR, '구덩이'); fly.dead = true;
    const inn = [bo, ...L].filter((e) => e.pitT > 0); assert.strictEqual(inn.length, AC.wsN, '찬 수 ' + inn.length); assert(bo.pitT > 0 && !(cr.pitT > 0) && !(out.pitT > 0), '기지에 가까운 적부터, 상자는 아님'); near(bo.pitT, AC.wsH / 2, '보스 절반', 0.05); for (const e of S.enemies) e.speed = 0.02;
    run(1.8); assert(inn.filter((e) => e !== bo).every((e) => e.cor === M3 && !lost(e)), '부식 끝까지, 피해 없음'); const y0 = inn[1].y; run(AC.wsH / 2 - 1.6); assert(Math.abs(inn[1].y - y0) < 0.1, '못 나옴'); assert(!(bo.pitT > 0), '보스가 먼저 나옴'); run(AC.wsH); assert(inn.every((e) => !(e.pitT > 0)) && inn[1].y > y0, '나옴, 다시 안 빠짐'); run(4); assert(!S.pools.length, '사라짐'); }
  { const { w, S } = mk({ strongac: 3, dsvb: 2, wangsu: 1 }); const a = foe2(100, 200); w.wsT = 0; Core.wsAt(100, 200, 2); run(AC.wsT + 0.1); assert(a.pitT > 0); Core.wsAt(400, 200, 2); run(AC.wsT + 0.1); assert(S.pools.filter((p) => p.kind === 'pit').length === 1 && !(a.pitT > 0), '구덩이는 한 번에 하나');
    const b = foe2(400, 200); run(0.05); assert(b.pitT > 0); b.kkM = { done: false }; Core.step(DT); assert(!(b.pitT > 0), '띄우면 나옴'); }
  { const { w, S } = mk({ strongac: 3, dsvb: 2, wangsu: 1 }); const a = foe2(120, 200, { speed: 0.05 }), c = foe2(420, 200, { hp: 1e6, maxHp: 1e6, speed: 0.05 }); w.wsT = 0; run(3); assert(a.pitT > 0 && !(c.pitT > 0) && w.wsT > 0, '도구는 스스로 고름 (체력이 많은 쪽)');
    const T = JSON.parse(JSON.stringify(S)); for (const x of T.slots) if (x) delete x._s; T.shells = [{ ws: 1, x0: 1, y0: 1, tx: 2, ty: 2, a: 0, L: 9, p: 0, dur: 0.8, st: {} }]; Core.setState(T); assert(!Core.S.pools.length && !Core.S.shells.length); const e = Core.S.enemies[0], y0 = e.y; run(1); assert(!(e.pitT > 0) && e.y > y0, '이어하면 구덩이에서 나와 걷는다'); }
  // 연결 모드: 웨이브 중에만, 두 번 누르기(act) → 터치를 기다림 → 쿨타임. 안 터치하면 짧은 쿨타임
  { Core.seed(2); Core.newGame(520, 'pipe', ['laser', 'pulse', 'acid', 'rail', 'blade']); const S = Core.S, w = S.slots[2]; w.evo = true; w.form = 0; w.lv = 95; w.skp = 10; w.sk = { strongac: 3, dsvb: 2, wangsu: 1 }; Core.dirty(w); assert(!Core.actReady(2), '정비 때는 못 씀'); Core.step(DT); S.prep.rdy = 0; S.wave.bq = []; for (let r = 0; r < 4; r++) S.m3.g[r * S.m3.C + 2].s = 'acid'; Core.step(DT); S.enemies.length = 0; foe2(250, 200);
    assert(Core.actList(2).join() === 'ws' && Core.act(2) && S.br && S.br.ws && !Core.wsReady(2), '터치를 기다림'); Core.wsAt(250, 260); assert(!S.br && S.shells.some((q) => q.ws && q.ty === 260)); near(w.wsT, AC.wsCd, '쿨타임'); w.wsT = 0; assert(Core.act(2)); Core.brushEnd(); near(w.wsT, Core.BLD.brRe, '안 던지면'); w.wsT = 0; assert(Core.act(2) && Core.brushTool(2) && !S.br, '도구'); near(w.wsT, AC.wsCd, '도구 쿨타임'); }
  // 점액 덩이 3: 방울 bN 개마다 맞은 적에게 바로 붙음 (맞을 적이 없으면 기어감) → 부식 가득, 둔화, 초당 D x bD r. 쓰러지면 bJ 안의 가까운 적에게 뜀. 무기마다 bMax 개
  { const { w, S, st, D } = mk({ blob: 3 }); const e = foe2(250, 200, { hp: 1e9, maxHp: 1e12 });
    const fall = (n) => { for (let k = 0; k < n; k++) Core.acidLand({ st, tx: 250, ty: 400 }); };
    fall(AC.bN - 1); land(e, st); assert(S.blobs.length === 1 && S.blobs[0].on && S.blobs[0].e === e, '방울 ' + AC.bN + '개마다 맞은 적에게'); S.blobs.length = 0; w.blc = 0; e.cor = 0; fall(AC.bN); assert(S.blobs.length === 1 && !S.blobs[0].on, '맞을 적이 없으면 그 자리에');
    run(200 / AC.bSpd + 0.3); const b = S.blobs[0]; assert(b.on, '기어가 붙음'); assert.strictEqual(e.cor, 5); near(e.slowPct, AC.bSl, '둔화');
    let h = e.hp; run(1); near(h - e.hp, D * AC.bD * 3 * (1 + 5 * CK), '초당 D x bD r (부식 5겹)', 1e-3);
    const n = foe2(250, 330, { hp: 1e9, maxHp: 1e12 }), far = foe2(450, 100, { hp: 1e9, maxHp: 1e12 }); e.hp = 1; run(0.05); assert(e.dead);
    run(AC.bHop + 0.1); assert(b.on && b.x === n.x, '가까운 적에게 뜀'); assert(!(far.cor > 0));
    fall(AC.bN * (AC.bMax + 2)); assert.strictEqual(S.blobs.length, AC.bMax, '최대 bMax 개');
    run(AC.bT + 0.1); assert.strictEqual(S.blobs.length, 0, 'bT 초 뒤 사라짐'); }
  // 대왕 점액: 덩이 kN 개가 모이면 합쳐져 체력이 가장 많은 적을 덮침. 받는 피해 +kV, 1초마다 둘레 kR 안 kD. 끝나면 kS 개로 갈라지고, 갈라진 것끼리는 다시 합쳐지지 않음
  { const { w, S, st, D } = mk({ blob: 3, breed: 2, kingb: 1 }); const big = foe2(150, 200, { hp: 5e9, maxHp: 1e12 }), sm = foe2(250, 380, { hp: 1e9, maxHp: 1e12 }), nb = foe2(170, 230, { hp: 1e9, maxHp: 1e12 });
    for (let k = 0; k < AC.bN * AC.kN; k++) Core.acidLand({ st, tx: 250, ty: 450 });
    const live = S.blobs.filter((b) => !b.dead); assert(live.length === 1 && live[0].k === 1, '덩이 kN 개 → 대왕 하나'); run(3); const kb = live[0];
    assert(kb.on && kb.e === big, '체력이 가장 많은 적을 덮침'); near(big.vulnPct, AC.kV, '받는 피해 +kV'); assert(nb.hp < 1e9, '둘레 피해');
    run(AC.kT - 3 + 0.05); assert(S.blobs.length === AC.kS && S.blobs.every((b) => !b.k && b.c), '갈라짐 ' + S.blobs.length); for (let k = 0; k < AC.bN * (AC.kN - 1); k++) Core.acidLand({ st, tx: 250, ty: 450 }); assert(S.blobs.filter((b) => !b.dead).every((b) => !b.k), '갈라진 덩이는 안 셈'); run(3); assert.strictEqual(new Set(S.blobs.map((b) => b.e)).size, 3, '저마다 다른 적'); }
  // 점액 실 3: 붙은 적 하나가 맞으면 나머지도. 나눠 받은 피해는 다시 안 나뉨. 뚫린 갑옷과 서로 이어지지 않음. 기록은 때린 무기
  { const { w, S, st, D } = mk({ blob: 3, slimeth: 3 }); const bs = other('blaster', 1), E = [foe2(100, 300), foe2(250, 200), foe2(400, 300)], out = foe2(250, 420); E.forEach((e) => { land(e, st); }); S.blobs.length = 0; E.forEach((e) => { const b = { wk: w, x: e.x, y: e.y, t: 9, k: 0, on: 1, sd: 0, ht: 0, hx: 0, hy: 0 }; Object.defineProperty(b, 'e', { value: e, writable: true, configurable: true, enumerable: false }); S.blobs.push(b); });
    Core.step(DT); const h = E.map((e) => e.hp), m = 1 + CR.max * CK; Core.hit(E[0], 1e6, bs, true); near(h[0] - E[0].hp, 1e6 * m, '맞은 적'); for (const i of [1, 2]) near(h[i] - E[i].hp, 1e6 * 3 * AC.th * m, '실'); assert(!lost(out) && bs.w.dealt > 0); S.blobs.length = 0; run(0.1); const h1 = E[1].hp; Core.hit(E[0], 1e6, bs, true); assert.strictEqual(E[1].hp, h1, '덩이가 없으면 끊김'); }
  // 예전 저장: 빠진 노드는 자리를 이은 노드로, 앞 노드가 덜 찍힌 것은 포인트로. 웨이브 중의 점액 덩이·대왕도 오류 없이 이어진다
  { const go = (f, sk) => { const S = game(3), w = put('acid', 2, 95); assert(Core.evolve(2, f).ok); w.skp = 10; w.sk = sk; Core.setState(S); return [w.sk, Core.skillPoints(w).left]; };
    assert.deepStrictEqual(go(0, { strongac: 3, dsvb: 2, expose: 3, vital: 2 }), [{ strongac: 3, dsvb: 2, holearm: 3, react: 2 }, 0]); assert.deepStrictEqual(go(1, { blob: 3, breed: 2, kingb: 1, stickac: 2 }), [{ blob: 3, breed: 2, kingb: 1, slimeth: 2 }, 0]); assert.deepStrictEqual(go(1, { blob: 1, stickac: 3 }), [{ blob: 1 }, 9]); }
  { const { S, st, w } = mk({ blob: 3, breed: 2, kingb: 1, blobpop: 3, slimeth: 3 }); for (let i = 0; i < 9; i++) foe2(60 + i * 45, 200 + (i % 3) * 60, { hp: 1e6, maxHp: 1e6 }); w.cd = 0; run(12); assert(S.blobs.length); const T = JSON.parse(JSON.stringify(S)); for (const x of T.slots) if (x) delete x._s; Core.setState(T); run(3); assert(Core.S.enemies.every((e) => Number.isFinite(e.hp) && Number.isFinite(e.y)) && Core.S.blobs.every((b) => Core.S.slots.includes(b.wk)), '저장'); }
  ok('애시드 나무 (T82k): 강한 산(한도), 용해(가득 찬 적만), 뚫린 갑옷, 화학 반응, 왕수(구덩이, 도구, 이어하기), 점액 덩이, 대왕 점액(갈라짐), 점액 실, 예전 저장');
}
/* 7g. 산성 방울과 부식 겹 (T82j): 부식이 덜 찬 적 가운데 체력이 가장 많은 적에게. 맞은 적 CORR.n 겹, 튄 적 CORR.sn 겹과 피해 CORR.sd 배, 최대 CORR.max 겹,
   겹당 받는 모든 피해 +CORR.k. 마지막으로 쌓인 뒤 CORR.hold 초 유지, 그 뒤 CORR.drop 초마다 1겹씩. 산성 무기가 둘이어도 겹은 하나 */
{
  const R = Core.CORR, run = (sec, each) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { Core.step(1 / 60); if (each) each(i); } };
  const mk = () => { game(1); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; const w = put('acid', 2, 100); w.cd = 99; const st = Core.stats(w); st.crit = 0; return { S, w, st }; };
  const near = (a, b, what, tol) => assert(Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b)), `${what}: ${a} != ${b}`), shot = (w) => { w.cd = 0; Core.step(1 / 60); w.cd = 99; };
  // 겨냥: 체력이 가장 많은 적 → 날아가는 방울이 채울 겹까지 세어 다 찬 적은 넘어감 → 모두 찼으면 가장 먼저 풀릴 적
  { const { S, w, st } = mk(), a = foe2(100, 300, { hp: 9e9, maxHp: 9e12 }), b = foe2(400, 200, { hp: 5e9, maxHp: 9e12 }), n = Math.ceil(R.max / R.n), got = [];
    for (let i = 0; i < n * 2 + 1; i++) { shot(w); got.push(S.shells[S.shells.length - 1].to); }
    assert(got.slice(0, n).every((e) => e === a) && got.slice(n, 2 * n).every((e) => e === b), '체력이 많은 적부터 찰 만큼만'); assert(!JSON.stringify(S.shells.map((q) => Object.assign({}, q, { st: 0 }))).includes('"to"'), '적 참조는 저장되지 않음');
    a.x = 130; run(R.fly + 0.1); assert(!S.shells.length && a.cor === R.max && b.cor === R.max, '따라가 맞음, 가득');
    a.corH = 1; b.corH = 0.5; assert.strictEqual(Core.acidAim(250, st), b, '모두 찼으면 먼저 풀릴 적'); b.cor--; a.hp = 9.5e9; assert.strictEqual(Core.acidAim(250, st), b, '덜 찬 적 먼저'); }
  // 맞은 적과 튄 적: 겹과 피해, 넓이, 최대 타격 수
  { const { st } = mk(), a = foe2(250, 300, { hp: 9e5, maxHp: 9e5 }), b = foe2(250 + st.blast - 4, 300, { hp: 1e5, maxHp: 1e5 }), c = foe2(250, 300 - st.blast - 40);
    Core.acidLand(Core.acidThrow(250, 518, a, st)); assert(a.cor === R.n && b.cor === R.sn && !(c.cor > 0), '겹');
    near(a.maxHp - a.hp, st.dmg * (1 + R.n * R.k), '맞은 적'); near(b.maxHp - b.hp, st.dmg * R.sd * (1 + R.sn * R.k), '튄 적'); assert(c.hp === c.maxHp, '밖');
    const { st: s2 } = mk(), L = []; for (let i = 0; i < 12; i++) L.push(foe2(240 + i * 2, 300)); Core.acidLand(Core.acidThrow(250, 518, L[0], s2)); assert(L[0].cor === R.n && L.filter((e) => e.cor > 0).length === s2.cap, '최대 타격 수 ' + s2.cap); }
  // 범위 +%, 맞을 적이 쓰러지면 그 자리에서 튀기만
  { const { w, st, S } = mk(), r0 = st.blast; w.augs[0] = { id: 'a_range', g: 2 }; Core.dirty(w); near(Core.stats(w).blast, r0 * (1 + Core.AUGS.a_range.v[2] / 100), '튀는 반경');
    const a = foe2(250, 300, { hp: 9e5, maxHp: 9e5 }), b = foe2(270, 300, { hp: 1e5, maxHp: 1e5 }); shot(w); a.dead = true; run(R.fly + 0.1); assert(b.cor === R.sn && !S.shells.length, '튀기만'); }
  // 유지와 빠짐
  { const { st } = mk(), e = foe2(250, 300), tl = []; for (let i = 0; i < 3; i++) Core.acidLand(Core.acidThrow(250, 518, e, st)); Core.S.shells.length = 0; assert.strictEqual(e.cor, R.max, '최대');
    run(R.hold + R.drop * R.max + 0.2, () => tl.push(e.cor)); const at = (sec) => tl[Math.round(sec * 60) - 1];
    assert.strictEqual(at(R.hold - 2 / 60), R.max, 'hold 초 유지'); assert.strictEqual(at(R.hold + 2 / 60), R.max - 1, '한 겹 빠짐'); assert.strictEqual(at(R.hold + R.drop * (R.max - 1) + 2 / 60), 0, '0'); assert.strictEqual(e.corV, 0, '겹이 없으면 값도 0'); }
  // 다른 무기의 탄 x (1 + 겹 x k), 두 자루는 큰 값, 망령 블록과 이어진 무기는 부식 없음
  { const { S, st } = mk(), e = foe2(250, 300, { hp: 1e6, maxHp: 1e6 }); for (let i = 0; i < 3; i++) Core.acidLand(Core.acidThrow(250, 518, e, st)); S.shells.length = 0;
    S.slots[2] = null; const b = put('blaster', 2, 1), bs = Core.stats(b); bs.crit = 0; b.cd = 0; const h = e.hp; let d = 0; for (let i = 0; i < 120 && !d; i++) { Core.step(1 / 60); d = h - e.hp; } near(d, bs.dmg * (1 + R.max * R.k), '다른 무기의 탄'); }
  { const { S, st, w } = mk(), w2 = put('acid', 4, 100); w2.augs[0] = { id: 'c_corrode', g: 2 }; Core.dirty(w2); w2.cd = 99; const e = foe2(250, 300); Core.acidLand(Core.acidThrow(0, 0, e, st)); Core.acidLand(Core.acidThrow(0, 0, e, Core.stats(w2))); S.shells.length = 0;
    assert.strictEqual(e.cor, Math.min(R.max, 2 * R.n), '두 자루의 겹은 하나로'); near(e.corV, R.k + Core.AUGS.c_corrode.v[2] / 100, '겹당 값은 큰 쪽');
    const g = foe2(100, 300, { hp: 10, maxHp: 1e9 }); w.gz = 1; Core.dirty(w); Core.acidLand(Core.acidThrow(0, 0, g, Core.stats(w))); assert(!(g.cor > 0) && g.hp > 10, '망령 블록: 회복만'); w.gz = 0; }
  // 파츠: 냉각탄·발화 장치·주사위·분열 탄창은 보통 적중처럼
  { const { S, w } = mk(); w.parts = [{ id: 'frost', g: 3 }, { id: 'ember', g: 2 }, { id: 'smag', g: 3 }]; Core.dirty(w); const st = Core.stats(w); st.freeze = 1; st.crit = 0; const e = foe2(250, 300, { hp: 1e9, maxHp: 1e9 }); foe2(100, 100, { hp: 1e6, maxHp: 1e6 }); shot(w); run(R.fly + 0.05); assert(e.ice && e.burnT > 0 && S.bullets.some((b) => b.smg === 1), '얼림·화상·분열'); }
  // 예전 저장: 웅덩이와 웅덩이가 될 산은 버린다
  { const { S } = mk(); const T = JSON.parse(JSON.stringify(S)); for (const x of T.slots) if (x) delete x._s; T.pools = [{ acid: 1, x: 1, y: 1, r: 75, t: 3 }, { x: 1, y: 1, r: 9, t: 0.1, dps: 0, st: {} }]; T.shells = [{ acid: 1, p: 0, dur: 0.5, x0: 0, y0: 0, tx: 9, ty: 9, st: { dmg: 1 } }]; Core.setState(T); assert(Core.S.pools.length === 1 && !Core.S.shells.length); Core.S.pools.length = 0; run(1); }
  ok('산성 방울(T82j): 겨냥, 튐, 최대 타격 수, 넓이, 부식 겹의 유지와 빠짐, 받는 모든 피해, 두 자루, 망령 블록, 파츠, 예전 저장');
}
/* 6c. 증강 정리 (2026-11): 진화 스킬과 겹치는 증강을 빼고 집광을 넣었다 */
{
  const GONE = ['b_pierce', 'l_exec', 'l_wide', 'b_rico', 'm_barrage', 'm_nuke', 't_storm', 'r_carry', 'c_melt'];   // m_nuke: 박격포 핵탄두 줄로 옮김 (T5a), t_storm: 전격기 낙뢰 줄로 옮김 (T5b)
  for (const t of WEAPON_IDS) for (const id of GONE) assert(!Core.AUG_POOL[t].includes(id), '증강 목록에서 빠짐 ' + id);
  for (const t of WEAPON_IDS) assert(Core.AUG_POOL[t].length === 15 && Core.AUG_POOL[t].every((id) => Core.AUGS[id].for === 'all'), 'T33c: 무기 증강은 공용 15종만 ' + t);
  // 예전 저장에 달린 빠진 증강은 불러올 때 지운다 (칸, 인벤토리, 고르던 증강)
  const S = game(), w = put('blaster', 0, 10), iw = Core.newWeapon('mortar');
  w.augs = [{ id: 'b_pierce', g: 2 }, { id: 'a_dmg', g: 1 }, { id: 'b_rico', g: 3 }]; iw.augs = [{ id: 'm_barrage', g: 3 }, { id: 'm_nuke', g: 3 }, null]; S.inv[0] = iw;
  const tw = Core.newWeapon('tesla'); tw.augs = [{ id: 't_storm', g: 3 }, { id: 'a_rate', g: 1 }, null]; tw.parts = [{ id: 'sniper', g: 2 }, { id: 'hunt', g: 1 }, null]; S.inv[1] = tw; w.parts = [null, { id: 'boss', g: 3 }, { id: 'core', g: 3 }]; S.inv[2] = { kind: 'p', id: 'exec', g: 1 };
  S.pendingAug = { slot: 0, lv: 10, options: [{ id: 'b_pierce', g: 1 }, { id: 'a_crit', g: 0 }] };
  Core.setState(JSON.parse(JSON.stringify(S)));
  const S2 = Core.S; assert.deepStrictEqual(S2.slots[0].augs.map((a) => a && a.id), [null, 'a_dmg', null]); assert.deepStrictEqual(S2.inv[0].augs, [null, null, null]);
  assert.deepStrictEqual(S2.pendingAug.options.map((a) => a.id), ['a_crit']); Core.stats(S2.slots[0]);
  assert.deepStrictEqual(S2.inv[1].augs.map((a) => a && a.id), [null, 'a_rate', null], '번개 폭풍 지움'); Core.stats(S2.inv[1]);
  assert.deepStrictEqual(S2.inv[1].parts.map((p) => p && p.id), [null, 'hunt', null]); assert.deepStrictEqual(S2.slots[0].parts.map((p) => p && p.id), [null, null, 'core']); assert.strictEqual(S2.inv[2], null, 'T33c: 없어진 파츠 지움');
  assert(!Core.AUGS.m_barrage && !Core.AUGS.m_nuke && !Core.AUGS.t_storm && !Core.AUGS.r_carry && !Core.AUGS.c_melt, '옮긴 증강은 정의에서도 지웠다');
  ok('증강 정리: 빠진 증강 9개, 예전 저장 정리');
}

/* 6d. 최대 타격 수 (T4): 범위 공격은 한 번에 cap 명까지, 기지에 가까운 적부터. 다중 타격기 +v명 (T47k: 제한 해제기는 지움) */
{
  const hitN = (foes) => foes.filter((e) => e.hp < e.maxHp).length;
  const nearest = (foes, k) => foes.slice().sort((a, b) => b.y - a.y).slice(0, k);
  const fresh = (type, lv, evo) => { game(1); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; return put(type, 2, lv, evo); };
  const lane = (x, n, y0, dy) => Array.from({ length: n }, (_, i) => foe2(x, y0 + i * dy));
  const clump = (x, y, n) => Array.from({ length: n }, (_, i) => foe2(x + (i % 5 - 2) * 8, y + (Math.floor(i / 5) - 2) * 8));
  const C = { laser: 6, pulse: 8, mortar: 8, acid: 6, shotgun: 6, tesla: 6, blade: 8, drone: 6, cloud: 8 };
  for (const t of WEAPON_IDS) assert.strictEqual(Core.stats(Core.newWeapon(t)).cap, C[t] || Core.CAP_NONE, t + ' 기본 최대 타격 수');
  // 레이저: 한 레인의 적 20명 중 기지에 가까운 6명만. 빔은 6번째 적에서 멈춘다
  let w = fresh('laser', 50), foes = lane(250, 20, 100, 20); w.cd = 0; Core.step(1 / 60);
  assert.strictEqual(hitN(foes), 6, '레이저 6명');
  assert.deepStrictEqual(foes.filter((e) => e.hp < e.maxHp), nearest(foes, 6).sort((a, b) => a.y - b.y), '기지에 가까운 적부터');
  const bf = Core.S.fx.filter((f) => f.k === 'beam').pop();
  assert(bf.ab === 1 && Math.abs(bf.y0 - (380 - 19 * 0.3)) < 1e-9, '빔이 6번째 적에서 멈춤');
  assert(Math.abs(Core.beamStop(2, Core.stats(w)) - bf.y0) < 1e-9, '화면용 멈춤 높이 (beamStop)');
  // 다중 타격기 +v명, 범위 무기가 아니면 쓸모없음
  const base = Core.stats(w).dmg;
  const SV = Core.PARTS.spread.v;   // 수치는 정의에서 읽는다
  for (const [id, g, want] of [['spread', 0, 6 + SV[0]], ['spread', 3, Math.min(20, 6 + SV[3])]]) {
    w = fresh('laser', 50); w.parts[0] = { id, g }; Core.dirty(w); foes = lane(250, 20, 100, 20); w.cd = 0; Core.step(1 / 60);
    assert.strictEqual(hitN(foes), want, `${id} ${g}: ${want}명`);
  }
  assert(!Core.PARTS.nolimit, '제한 해제기는 지움 (T47k)');
  // 다중 타격기 (T47k): 한 번에 맞힌 적 하나마다 피해 +x% (GRP.n 명까지). 같은 판을 옵션 없이 돌린 것과 피해 비교
  { const X = Core.PARTS.spread.x, x3 = X[3], run = () => { w = fresh('laser', 50); w.parts[0] = { id: 'spread', g: 3 }; Core.dirty(w); const fs_ = lane(250, 20, 100, 20); w.cd = 0; Core.step(1 / 60); const e = nearest(fs_, 1)[0]; return [e.maxHp - e.hp, hitN(fs_)]; };
    const [d1, n1] = run(); X[3] = 0; const [d0] = run(); X[3] = x3;
    assert(Math.abs(d1 / d0 - (1 + x3 / 100 * Math.min(n1, Core.GRP.n))) < 1e-6, `다중 타격기 옵션: ${n1}명 맞힘, 피해 x${(d1 / d0).toFixed(3)}`); }
  // 측면 포신 레이저 (사용자 2026-12-16): 노린 레인 하나만. 가운데에 적이 있으면 옆 레인은 안 맞고, 옆에만 있으면 그 레인만
  { w = fresh('laser', 50); w.parts[0] = { id: 'lanes', g: 3 }; Core.dirty(w); const mid = lane(250, 2, 300, 30), sl = lane(150, 2, 300, 30), sr = lane(350, 2, 300, 30); w.cd = 0; Core.step(1 / 60);
    assert(hitN(mid) === 2 && hitN(sl) + hitN(sr) === 0, '측면 포신: 가운데만');
    w = fresh('laser', 50); w.parts[0] = { id: 'lanes', g: 3 }; Core.dirty(w); const l2 = lane(150, 2, 300, 30), r2 = lane(350, 2, 250, 30); w.cd = 0; Core.step(1 / 60);
    assert(hitN(l2) === 2 && hitN(r2) === 0, '측면 포신: 기지에 가까운 적의 옆 레인 하나만'); }
  const bw = Core.newWeapon('blaster'); bw.parts[0] = { id: 'spread', g: 3 }; assert.strictEqual(Core.stats(bw).cap, Core.CAP_NONE, '블래스터는 제한 없음 (다중 타격기 쓸모없음)');
  // 펄스 파동, 박격포 폭발: 8명
  w = fresh('pulse', 50); foes = clump(250, 470, 20); w.cd = 0; Core.step(1 / 60); assert.strictEqual(hitN(foes), 8, '펄스 8명');
  w = fresh('mortar', 50); foes = clump(250, 300, 20); w.cd = 0; for (let i = 0; i < 45; i++) Core.step(1 / 60); assert.strictEqual(hitN(foes), 8, '박격포 8명');
  // 웅덩이와 바닥 효과: 한 틱에 그 무기의 최대 타격 수까지
  const pool = (type, mk, foesOf, want, what) => {
    const ww = fresh(type, 50); ww.cd = 99; const st = Core.stats(ww), ff = foesOf();
    Core.S.pools.push(Object.assign({ t: 2, dps: st.dmg, st, wk: ww, key: 0, c: '#fff', sd: 0 }, mk(st))); Core.step(1 / 60);
    assert.strictEqual(hitN(ff), want, what);
  };
  pool('mortar', () => ({ x: 250, y: 300, r: 62 }), () => clump(250, 300, 20), 8, '박격포 웅덩이 8명');
  pool('tesla', () => ({ kind: 'efield', x: 250, y: 300, r: 45 }), () => clump(250, 300, 20), 6, '전기장 6명');
  pool('cloud', () => ({ kind: 'efield', x: 250, y: 300, r: 45 }), () => clump(250, 300, 20), 8, '스콜 전기장 8명');
  pool('tesla', () => ({ kind: 'arc', x0: 250, y0: 100, x1: 250, y1: 500, hw: 7 }), () => lane(250, 20, 100, 20), 6, '전기 줄 6명');
  pool('tesla', () => ({ kind: 'ball', x: 250, y: 300, vx: 0, vy: 0, r: 69 }), () => clump(250, 300, 20), 6, '구전 6명');
  pool('tesla', (st) => { st.cage = 1; return { kind: 'cir', x: 250, y: 300, d: 2, pt: [170, 380, 330, 380, 250, 200] }; }, () => clump(250, 300, 20), 6, '전기 우리 6명');
  { const ww = fresh('tesla', 50); ww.cd = 99; const st = Core.stats(ww), ff = clump(250, 300, 25); st.dvB = 1;
    Core.S.pools.push({ kind: 'ball', x: 250, y: 300, vx: 0, vy: 0, r: 5, r0: 5, t: 1, dps: 0, st, wk: ww, c: '#fff', sd: 0, eN: 6, dv: 1 }); for (let i = 0; i < 20; i++) Core.step(1 / 60);
    assert.strictEqual(hitN(ff), 6 * Core.BIG_CAP, '내리꽂기 18명 (큰 한 방, T10c)'); }
  // 진화 스킬: 지속 빔 틱, 상시 빔, 붕괴, 프리즘 갈래, 궤도 거울
  w = fresh('laser', 100, true); skLine(w, 0, [1, 0, 0]); Core.dirty(w); w.cd = 99; foes = lane(250, 20, 100, 20);
  Core.S.beams.push({ k: 2, t: 0.25, tick: 0.1, st: Core.stats(w) }); for (let i = 0; i < 8; i++) Core.step(1 / 60);
  assert.strictEqual(hitN(foes), 6, '지속 빔 틱 6명');
  w = fresh('laser', 100, true); skLine(w, 0, [5, 5, 1]); Core.dirty(w); w.cd = 99; foes = lane(250, 20, 100, 20); for (let i = 0; i < 8; i++) Core.step(1 / 60);
  assert.strictEqual(hitN(foes), 6, '상시 빔 6명');
  const cl = (n, hp) => { w = fresh('pulse', 100, true); w.sk = { fieldb: 3, well: 2, collapse: 1 }; Core.dirty(w); w.cd = 1e9; w.clc = 1e-6; w.cly = 450; foes = clump(250, 450, n); if (hp) foes.forEach((e) => { e.hp = hp; e.maxHp = 1e6; }); };
  cl(30); const hb = foes.map((e) => e.hp); Core.step(1 / 60);
  assert(Core.S.fx.some((f) => f.k === 'ring' && f.cl === 1) && foes.filter((e, i) => hb[i] - e.hp > Core.stats(w).dmg).length === 8 * Core.BIG_CAP, '붕괴 24명 (큰 한 방, T10c)');
  // 핵탄두: 24명 (큰 한 방)
  w = fresh('mortar', 100, true); skLine(w, 0, [1, 0, 0]); Core.dirty(w); w.nkT = 0; w.cd = 99; foes = clump(250, 300, 30); for (let i = 0; i < 45; i++) { Core.step(1 / 60); w.cd = 99; }
  assert.strictEqual(hitN(foes), 8 * Core.BIG_CAP, '핵탄두 24명 (큰 한 방, T10c)');
  // 큰 한 방에 죽은 일반 적은 'fling' (바깥으로 날아가며 쓰러짐), 보통 공격에 죽은 적은 'pop'
  cl(10, 100); const nf0 = Core.S.fx.length; Core.step(1 / 60);
  const fl = Core.S.fx.slice(nf0).filter((f) => f.k === 'fling');
  assert(foes.every((e) => e.dead) && fl.length === 10 && !Core.S.fx.slice(nf0).some((f) => f.k === 'pop'), '붕괴에 죽은 적은 날아가며 쓰러짐 (fling)');
  assert(fl.every((f) => Math.abs(Math.hypot(f.ax, f.ay) - 1) < 1e-9 && f.b === 'nova'), '붕괴: 터진 자리에서 바깥으로');
  w = fresh('pulse', 50); w.cd = 0; foes = clump(250, 470, 3); foes.forEach((e) => { e.hp = 1; }); const nf1 = Core.S.fx.length; Core.step(1 / 60);
  assert(Core.S.fx.slice(nf1).filter((f) => f.k === 'pop').length === 3 && !Core.S.fx.slice(nf1).some((f) => f.k === 'fling'), '보통 파동에 죽은 적은 그대로 (pop)');
  w = fresh('laser', 100, true); skLine(w, 1, [1, 0, 0]); Core.dirty(w); foe2(250, 480); const side = lane(150, 20, 100, 18).concat(lane(350, 20, 100, 18)); w.cd = 0; Core.step(1 / 60);
  assert.strictEqual(hitN(side), 12, '프리즘 갈래마다 6명');
  w = fresh('laser', 100, true); w.sk = { prismb: 3, mirror: 2 }; Core.dirty(w); foe2(250, 480); foes = lane(50, 20, 100, 20); w.cd = 0; Core.step(1 / 60);
  assert.strictEqual(hitN(foes), 6, '궤도 거울 6명');
  ok('최대 타격 수: 레이저 6, 펄스 8, 박격포 8, 산성 6, 전격기 스킬 6, 바닥 효과, 다중 타격기(맞힌 적 수 옵션), 진화 스킬. 큰 한 방 x3 (붕괴, 핵탄두, 쌍구전 터짐, 산성비)과 쓰러지는 연출');
}

/* 12. 웨이브와 보스 (T11) */
{
  const DT = 1 / 30, WT = CFG.waveT;
  const run = (S, T, each, stop) => { while (stop ? !stop() : S.t < T) { Core.step(DT); S.hp = S.maxHp; if (S.pendingAug) Core.skipAug(true); if (S.pendingPact) Core.skipPact(); if (each) each(); } };
  // (a) 20초마다 웨이브, 1웨이브는 평소, 같은 종류가 연달아 오지 않음, 3웨이브마다 보스 웨이브, 7번째 보스는 천칭, 첫 보스는 무작위
  const firsts = new Set();
  for (let sd = 1; sd <= 12; sd++) {
    const S = game(sd); S.hp = S.maxHp = 1e9;
    const log = [], bosses = []; let wn = 0;
    run(S, 0, () => {   // 웨이브 31(웨이브 시계 600초)까지. 시계체가 웨이브 시계를 빠르게 하므로 실제 시간이 아니라 웨이브 번호로 끊는다
      if (S.wn !== wn) { wn = S.wn; log.push({ n: wn, t: S.wt, v: S.wave.v, boss: S.wave.boss }); if (S.wave.boss) bosses.push(S.pendingBoss && S.pendingBoss.type); }
    }, () => S.wn >= 31);
    assert.strictEqual(log[0].v, 'mix');
    for (const w of log) {
      assert(Math.abs(w.t - (w.n - 1) * WT) < DT * 1.5, '웨이브 시각 ' + w.n + ' ' + w.t);
      assert.strictEqual(w.boss, w.n > 1 && (w.n - 1) % CFG.bossWaves === 0, '보스 웨이브 ' + w.n);
    }
    const nb = log.filter((w) => !w.boss);
    for (let i = 1; i < nb.length; i++) if (nb[i].v !== 'gold') assert.notStrictEqual(nb[i].v, nb[i - 1].v, '같은 종류 연속');   // 황금 웨이브는 티켓이나 미룬 것이 이어지면 연달아 올 수 있다
    assert.strictEqual(bosses.length, 10); assert.strictEqual(bosses[6], 'scale', '7번째는 천칭'); assert.strictEqual(bosses.filter((x) => x === 'scale').length, 1);
    for (let i = 1; i < 6; i++) assert.notStrictEqual(bosses[i], bosses[i - 1], '같은 보스 연속');
    for (let i = 8; i < 10; i++) assert.notStrictEqual(bosses[i], bosses[i - 1], '같은 보스 연속');
    for (const b of bosses) assert(b === 'scale' || Core.BOSS_IDS.includes(b));
    firsts.add(bosses[0]);
  }
  assert(firsts.size >= 4, '첫 보스가 무작위: ' + [...firsts]);
  // (b) 세기와 재화: 보스 없이 600초, 웨이브의 일반 적 재화 합 = 예전 연속 등장 (±10%), 체력 합은 세기 배수 x 종류 배수 평균쯤
  const tally = (waves, sd) => {
    CFG.waves = waves; const S = game(sd); S.hp = S.maxHp = 1e9; S.nextBoss = 1e9; const p0 = Core.GOLD.p; Core.GOLD.p = 0;   // 황금 웨이브는 따로 본다 (h)
    const seen = new Set(); let g = 0, hp = 0;
    run(S, 600, () => { for (const e of S.enemies) if (!seen.has(e)) { seen.add(e); g += e.gold; hp += e.maxHp; } });
    CFG.waves = true; Core.GOLD.p = p0; return { g, hp };
  };
  let G = 0, Hr = 0;
  for (let sd = 1; sd <= 6; sd++) { const a = tally(true, sd), b = tally(false, sd); G += a.g / b.g / 6; Hr += a.hp / b.hp / 6; }
  assert(G > 0.9 && G < 1.1, '재화 비 ' + G.toFixed(3));
  assert(Hr > 0.95 && Hr < 1.25, '체력 비 ' + Hr.toFixed(3));
  console.log(`    웨이브/연속 600초: 재화 ${G.toFixed(3)}, 체력 ${Hr.toFixed(3)}`);
  // (c) 도구의 관례: S.spawnAcc = -1e9 이면 웨이브가 와도 적이 나오지 않고 알리지도 않는다
  { const S = game(3); S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; const w0 = S.slots[2]; S.slots[2] = null;
    run(S, 70); assert.strictEqual(S.enemies.length, 0); assert(S.wn >= 4); assert(!S.fx.some((f) => f.k === 'wave')); assert(!S.snd.includes('tick')); S.slots[2] = w0; }
  // (d) 종류: 정예는 체력 x3, 일렬은 다섯 레인에 같은 높이로, 몰림은 고른 레인에만
  const only = (v, fn) => {
    const keep = Core.WAVE_IDS.slice(); Core.WAVE_IDS.length = 0; Core.WAVE_IDS.push(v);
    const S = game(5); S.hp = S.maxHp = 1e9; S.nextBoss = 1e9; S.slots[2] = null;
    run(S, WT + 0.01); const t0 = S.t; run(S, WT + 6);
    const es = S.enemies.filter((e) => e.born >= t0 - 1e-9);
    assert(es.length > 0 && S.wave.v === v); fn(es, S);
    Core.WAVE_IDS.length = 0; Core.WAVE_IDS.push(...keep);
  };
  only('elite', (es) => { for (const e of es) { assert(e.elite); assert(Math.abs(e.maxHp / (Core.ENEMIES[e.type].hp * BAL.hpMul(e.born)) - Core.ELITE_HP) < 1e-6, '정예 체력'); } });
  only('line', (es) => {
    const rows = {}; for (const e of es) (rows[e.born.toFixed(4)] = rows[e.born.toFixed(4)] || []).push(e);
    for (const k in rows) { const r = rows[k]; assert.strictEqual(r.length, 5, '한 줄 다섯'); assert.deepStrictEqual(r.map((e) => e.lane).sort(), [0, 1, 2, 3, 4]); assert(r.every((e) => e.type === r[0].type && Math.abs(e.x - (e.lane + 0.5) * Core.LW) < 1e-9)); }
  });
  only('focus', (es, S) => { const L = S.wave.lanes; assert(L.length >= 1 && L.length <= 2 && (L.length < 2 || Math.abs(L[0] - L[1]) === 1)); for (const e of es) assert(L.includes(e.lane), '몰림 레인'); });
  only('heavy', (es) => { assert(es.filter((e) => e.type === 'heavy').length > es.length * 0.5); });
  // (e) 사냥철: 2웨이브마다
  { const S = game(2); S.pacts = ['hunt']; S.hp = S.maxHp = 1e9; const bw = []; let wn = 0;
    run(S, 7 * WT + 5, () => { if (S.wn !== wn) { wn = S.wn; if (S.wave.boss) bw.push(wn); } });
    assert.deepStrictEqual(bw, [4, 6, 8], '사냥철 보스 웨이브 ' + bw); }
  // (f) 교란체·석화체 (T12 O2), 망령체 (T13a): 판이 없는 예전 방식에서는 능력이 없는 보스다 (웨이브 시계는 보통 빠르기)
  for (const bt of ['jumble', 'stone', 'ghost']) {
    const S = game(4); S.hp = S.maxHp = 1e9; S.slots[2] = null; S.bossOnly = bt; S.nextBoss = WT;
    run(S, WT + Core.WARN_T + 1);
    const c = S.enemies.find((e) => e.type === bt); assert(c && c.y > 0, bt + ' 등장');
    const a0 = S.wt, t0 = S.t; run(S, t0 + 12); assert(Math.abs((S.wt - a0) / (S.t - t0) - 1) < 0.02, bt + ' 시계 보통');
    assert(!S.m3 && c.abT == null, bt + ' 능력 없음');
  }
  // (g) 돌격체: 걷다가 멈춰 다른 레인을 예고하고, 그 레인으로 옮겨 가며 빠르게 내려온다
  {
    const S = game(6); S.hp = S.maxHp = 1e9; S.slots[2] = null; S.bossOnly = 'charge'; S.nextBoss = WT; S.spawnAcc = -1e9;
    run(S, WT + Core.WARN_T + 0.05);
    const CHG_T0 = 6;   // CHG_FIRST (S2)
    const c = S.enemies.find((e) => e.type === 'charge'); assert(c);
    const lane0 = c.lane; let ph1 = null, ph2 = null, y1 = 0, yw = 0;
    run(S, S.t + CHG_T0 + Core.CHG_WARN + 2, () => {
      if (c.ch && c.ch.ph === 1 && !ph1) { ph1 = { t: S.t, y: c.y, to: c.ch.to }; }
      if (ph1 && !ph2 && c.ch.ph === 1) yw = c.y;
      if (c.ch && c.ch.ph === 2 && !ph2) { ph2 = { t: S.t, y: c.y }; }
      if (ph2 && c.ch.ph === 2) y1 = c.y;
    });
    assert(ph1 && ph2, '예고와 돌진'); assert.notStrictEqual(ph1.to, lane0, '다른 레인');
    assert(Math.abs(yw - ph1.y) < 1e-6, '예고 동안 멈춤');
    assert(Math.abs(ph2.t - ph1.t - Core.CHG_WARN) < 0.05, '예고 시간');
    assert.strictEqual(c.lane, ph1.to); assert(Math.abs(c.x - (ph1.to + 0.5) * Core.LW) < 1e-6, '목표 레인 가운데');
    assert(y1 - ph2.y > Core.H * 0.1, '빠르게 돌진 ' + (y1 - ph2.y));
  }
  ok('웨이브와 보스 (20초 웨이브, 3웨이브마다 보스, 무작위 보스, 재화 고정, 종류, 사냥철, 교란체·석화체·망령체는 판 없이 능력 없음, 돌격체)');
}

/* 13. 황금체와 티켓 (T11②, 사용자 수정: 보스 중 하나) */
{
  const DT = 1 / 30, G = Core.GOLD, WT = CFG.waveT;
  const run = (S, T, each) => { while (S.t < T) { Core.step(DT); S.hp = S.maxHp; if (S.pendingAug) Core.skipAug(true); if (S.pendingPact) Core.skipPact(); if (each) each(); } };
  const gold = (S) => S.enemies.find((e) => e.gd);
  // (a) 보스 무작위 뽑기에 황금체가 다른 보스처럼 섞인다 (천칭 차례 빼고 약 1/10: 보스 10종, 같은 보스 연속 없음)
  let nG = 0, nB = 0;
  for (let sd = 1; sd <= 24; sd++) {
    const S = game(sd); S.spawnAcc = -1e9; S.hp = S.maxHp = 1e9; S.slots[2] = null; let last = null;
    run(S, 9 * 60 * 3 + 1, () => { const p = S.pendingBoss; if (p && p !== last) { last = p; if (p.type !== 'scale') { nB++; if (p.type === 'gold') nG++; } } });
  }
  assert(nG / nB > 0.06 && nG / nB < 0.18, '황금체 비율 ' + nG + '/' + nB);
  console.log(`    황금체 ${nG}/${nB} (천칭을 뺀 보스)`);
  // (b) 티켓을 쓰면 다음 보스가 황금체. 보스 웨이브라 일반 적도 나온다. 체력 거대체 x1.5, 나타난 뒤 15초에 기지, 레인을 옮기지 않는다 (T12 O2)
  {
    const S = game(21); S.hp = S.maxHp = 1e9; S.slots[2] = null; S.cheat = {};
    run(S, 5); assert(Core.useTicket(Core.test.ticket()).ok); delete S.cheat; assert.strictEqual(S.gT, 1);
    let p = null; run(S, 3 * WT + 0.5, () => { if (S.pendingBoss) p = S.pendingBoss; });
    assert(p && p.type === 'gold' && S.gT === 0, '티켓 다음 보스 ' + (p && p.type));
    assert(S.fx.some((f) => f.k === 'warn' && f.ty === 'gold'));
    run(S, 3 * WT + Core.WARN_T + 0.1);
    const e = gold(S); assert(e && e.boss && e.type === 'gold', '황금체 등장');
    assert(Math.abs(e.maxHp / (Core.ENEMIES.giant.hp * BAL.hpMul(e.born) * BAL.bossHp) - G.hp) < 1e-9, '체력 거대체 x1.5');
    assert(Math.abs(e.gd.G / Core.waveGold(e.born) - G.old) < 1e-9);
    const t0 = e.born, lane = e.lane, x0 = e.x; let moved = false, tHit = null, others = 0;
    run(S, t0 + 90, () => {
      if (S.enemies.some((o) => !o.boss)) others++;
      if (!e.dead && (e.lane !== lane || Math.abs(e.x - x0) > 1e-6)) moved = true;
      if (e.dead && tHit == null) tHit = S.t;
    });
    assert(others > 0, '보스 웨이브의 일반 적');
    assert(!moved, '레인을 옮기지 않음');
    assert(tHit != null && Math.abs(e.speed - Core.ENEMIES.giant.speed * Core.BAL.enemySpd * Core.BAL.bossSpd) < 1e-9, '다른 보스와 같은 속도로 기지에 닿음 ' + (tHit - t0));
    assert(!S.inv.some(Boolean) && S.bossKills === 0, '닿으면 보상 없음');
  }
  { // 기지 피해는 거대체와 같은 식 (leak x 기지 피해 배수)
    const S = game(22); S.slots[2] = null; S.t = 400; S.hp = S.maxHp = 1e6; S.spawnAcc = -1e9; S.cheat = {}; assert(Core.test.gold()); delete S.cheat;
    run(S, S.t + Core.WARN_T + 0.1); S.hp = S.maxHp = 1e6;
    const e = gold(S); let lost = 0, at = 0;
    while (!e.dead) { const h = S.hp; Core.step(DT); if (S.hp < h) { lost += h - S.hp; at = S.t; } }
    assert(Math.abs(lost - Math.round(Core.ENEMIES.giant.leak * BAL.leakMul(at) * 10) / 10) < 1e-6, '기지 피해 ' + lost);
  }
  // (c) 보상: 깎은 체력만큼 재화 (다 깎으면 보통 웨이브 5개치), 동전은 받은 재화만큼 (한 개 = 1/GOLD.coin), 절반 보상은 없다, 처치하면 전설 파츠 (사냥철도 하나, T47g)
  const prep = (sd, pacts) => {
    const S = game(sd); S.t = 300; S.hp = S.maxHp = 1e9; S.spawnAcc = -1e9; S.slots[2] = null; if (pacts) S.pacts = pacts;
    S.cheat = {}; assert(Core.test.gold()); delete S.cheat; run(S, S.t + Core.WARN_T + 0.05); return S;
  };
  {
    const S = prep(23), e = gold(S), H = 15 * WEAPONS.rail.dmg, H2 = H * 7 / 18; e.maxHp = e.hp = H; const g0 = S.gold;   // 저격포 0강 15발어치
    for (let k = 0; k < 5; k++) put('rail', k, 0);
    const cs = new Set(); run(S, e.born + 6, () => { if (e.hp < H2) for (let k = 0; k < 5; k++) S.slots[k] = null; for (const f of S.fx) if (f.k === 'coin') cs.add(f); });
    assert(!e.dead && e.hp < H2, '절반 넘게 ' + e.hp);
    const got = S.gold - g0, exp = (H - e.hp) / H * e.gd.G * (1 + Core.bstats().goldAll);
    assert(Math.abs(got / exp - 1) < 1e-6, '깎은 만큼 재화 ' + got + ' ' + exp);
    const nc = [...cs].reduce((a, f) => a + f.n, 0), unit = e.gd.G / G.coin;
    assert(Math.abs(nc - Math.floor(got / unit)) <= 1, '동전 수 ' + nc + ' ' + got / unit);
    assert([...cs].some((f) => f.n >= 5), '저격 한 방은 한꺼번에 여러 개');
    assert(!S.inv.some(Boolean), '절반 보상 없음');
  }
  {
    const S = prep(24), e = gold(S), g0 = S.gold; for (let k = 0; k < 5; k++) put('rail', k, 100);
    run(S, e.born + 6);
    assert(e.dead && e.y < Core.H, '처치');
    const got = S.gold - g0; assert(Math.abs(got / (e.gd.G * (1 + Core.bstats().goldAll)) - 1) < 1e-6, '다 깎으면 웨이브 5개치 ' + got);
    const ps = S.inv.filter(Boolean); assert(ps.length === 1 && ps[0].kind === 'p' && ps[0].g === 3, '전설 파츠 하나');
    assert.strictEqual(S.bossKills, 1, '보스 처치');
  }
  { const S = prep(25, ['hunt']), e = gold(S); for (let k = 0; k < 5; k++) put('rail', k, 100); run(S, e.born + 6);
    const ps = S.inv.filter(Boolean); assert(e.dead && ps.length === 1 && ps.every((p) => p.g === 3), '사냥철 (T47g): 보상 2배는 뺌, 황금체 하나에 전설 하나'); }
  // (d) 사용자 2026-12-16: 다음 보스를 정하는 것은 연속으로 못 쓰고(티켓 두 장도), 다음 보스가 천칭이면 못 쓴다
  {
    const S = game(26); S.spawnAcc = -1e9; S.hp = S.maxHp = 1e9; S.slots[2] = null; S.bossN = 6; S.cheat = {};
    run(S, 5);
    let r = Core.useTicket(Core.test.ticket()); assert(!r.ok && r.reason === 'scale' && !S.gT, '천칭 차례에는 못 씀');
    S.bossN = 4; r = Core.useTicket(Core.test.ticket()); assert(r.ok && S.gT === 1, '보통 차례에는 씀');
    r = Core.useTicket(Core.test.ticket()); assert(!r.ok && r.reason === 'set' && S.gT === 1, '연속은 못 씀'); delete S.cheat;
    const seq = []; let last = null; run(S, 5 * 3 * WT, () => { const p = S.pendingBoss; if (p && p !== last) { last = p; seq.push(p.type); } });
    assert(seq[0] === 'gold' && seq[1] !== 'gold' && S.gT === 0, '차례 ' + seq);
  }
  ok('황금체 (보스 중 하나, 티켓, 체력 거대체 x1.5, 레인 고정, 15초, 맞힌 만큼 재화와 동전, 처치하면 전설 파츠)');
}

/* 14. 보급 상자 (T11③) */
{
  const DT = 1 / 30, C = Core.CRATE, H = Core.H, W = Core.W;
  const run = (S, T, each) => { while (S.t < T) { Core.step(DT); S.hp = S.maxHp; if (S.pendingAug) Core.skipAug(true); if (S.pendingPact) Core.skipPact(); if (each) each(); } };
  const crate = (S) => S.enemies.find((e) => e.cr && !e.dead);
  const call = (S) => { S.cheat = {}; assert(Core.test.crate()); delete S.cheat; return S.crate; };
  const land = (S, x, y) => { const c = call(S); c.x = x; c.y = y; assert(Core.dropCrate().ok); assert(!Core.dropCrate().ok, '두 번 떨구지 않음'); run(S, S.t + C.fall + DT * 2); const e = crate(S); assert(e, '떨어짐'); return e; };
  // (a) 1분 전에는 없고, 보스 웨이브에는 없다. 등장 시간 안에 날아오고, 기대값 약 2분에 하나. 안 누르면 날아가 버린다 (보상 없음)
  let nC = 0, nE = 0, T = 0;
  for (let sd = 1; sd <= 8; sd++) {
    const S = game(sd); S.hp = S.maxHp = 1e9; S.slots[2] = null; let wn = 0, prev = null, path = null;
    run(S, 1200, () => {
      if (S.wn !== wn) { wn = S.wn; if (!S.wave.boss && S.wave.t0 >= C.from) nE++; }
      const c = S.crate;
      if (c && !prev) {
        nC++; path = [];
        assert(S.t >= C.from, '1분 전 상자'); assert(!S.wave.boss, '보스 웨이브에 상자 ' + S.wave.v);
        const a = S.wt - S.wave.t0; assert(a >= 0.5 - 1e-6 && a <= CFG.waveSpawnT - C.fly + DT, '등장 시간 안 ' + a);
        assert(c.dir > 0 ? c.x < 0 : c.x > W, '옆 바깥에서 들어옴');
      }
      if (c) { path.push(c); assert(c.y >= H * 0.13 && c.y <= H * 0.79, '높이 ' + c.y / H); assert(!S.enemies.some((e) => e.cr), '나는 동안 맞지 않음'); }
      if (!c && prev) { assert(prev.dir > 0 ? prev.x > W : prev.x < 0, '반대쪽 바깥으로 나감'); assert(Math.abs(prev.t - C.fly) < DT * 1.5, '5초 ' + prev.t); assert(S.fx.some((f) => f.k === 'craway')); }
      prev = c;
    });
    T += S.t;
  }
  const per = nC / nE;
  assert(per > 0.18 && per < 0.38, '웨이브당 ' + nC + '/' + nE);
  assert(Math.abs(T / nC / 120 - 1) < 0.35, '평균 간격 ' + (T / nC));
  console.log(`    보급 상자 ${nC}개 / 받을 수 있는 웨이브 ${nE}개, 평균 간격 ${(T / nC).toFixed(0)}초`);
  // (b) 떨구면 0.35초 뒤 그 자리에 놓인다. 체력은 거대체 x 0.5. 움직이지 않고 (밀치기·기절·끌기 없음), 10초 뒤 보상 없이 사라진다
  {
    const S = game(21); S.slots[2] = null; S.t = 200; S.hp = S.maxHp = 1e9; S.spawnAcc = -1e9; Core.step(DT);
    const c = call(S); run(S, S.t + 2); c.y = H * 0.7; const x = c.x, y = c.y; assert(x > 0 && x < W); assert(Core.dropCrate().ok);
    run(S, S.t + C.fall - DT * 1.5); assert(!crate(S) && S.crate, '떨어지는 중');
    run(S, S.t + DT * 3); const e = crate(S); assert(e && !S.crate && Math.abs(e.x - x) < 1e-9 && Math.abs(e.y - y) < 1e-9, '그 자리');
    assert(Math.abs(e.maxHp / (Core.ENEMIES.giant.hp * BAL.hpMul(e.born) * BAL.bossHp) - C.hp) < 1e-9, '체력 거대체 x' + C.hp);
    const t0 = S.t, g0 = S.gold;
    const w = put('shotgun', e.lane, 0); w.augs[0] = { id: 's_knock', g: 2 }; Core.dirty(w); assert(Core.stats(w).knock > 0);
    let hits = 0; const hp0 = e.hp;
    let gone = null; run(S, t0 + C.stay + 0.5, () => { if (!gone && !crate(S)) gone = S.t; if (crate(S)) { assert(e.x === x && e.y === y, '움직이지 않음'); if (e.hp < hp0) hits++; e.hp = e.maxHp; } });
    assert(hits > 5, '밀치는 무기에 맞음 ' + hits);
    assert(gone && Math.abs(gone - t0 - C.stay) < 0.1, '10초 뒤 사라짐 ' + (gone - t0));
    assert(S.gold === g0 && !S.inv.some(Boolean) && !S.drops.length, '못 깨면 보상 없음');
    assert(S.fx.some((f) => f.k === 'crfade'));
  }
  // (c) 깨면 셋 중 하나: 재화(보통 웨이브 3개치), 보급형 파츠 금고, 파츠(최소 희귀). 처치로 치지 않는다
  {
    const got = [0, 0, 0];
    for (let sd = 30; sd < 60; sd++) {
      const S = game(sd); S.slots[2] = null; S.t = 300 + sd; S.hp = S.maxHp = 1e9; S.spawnAcc = -1e9; Core.step(DT);
      const e = land(S, 250, H * 0.4); const g0 = S.gold, k0 = S.kills;
      for (let k = 0; k < 5; k++) put('rail', k, 100);
      let f = null, wg = 0; run(S, S.t + 3, () => { if (!f && (f = S.fx.find((o) => o.k === 'cropen'))) wg = Core.waveGold(); }); assert(e.dead && !crate(S), '깨짐');
      assert(f, '깨짐 표시');
      assert.strictEqual(S.kills, k0, '처치 아님'); assert.strictEqual(S.bossKills, 0); assert.strictEqual(S.crN, 1);
      got[f.c]++;
      if (f.c === 0) { assert(Math.abs((S.gold - g0) / (wg * C.old * (1 + Core.bstats().goldAll)) - 1) < 1e-6, '재화 ' + (S.gold - g0)); assert(!S.inv.some(Boolean)); }
      if (f.c === 1) { const it = S.inv.filter(Boolean); assert(it.length === 1 && it[0].id === 'pbox' && it[0].n === Core.ITEM.pbox && f.v === it[0].n, '파츠 금고'); assert.strictEqual(S.gold, g0); assert(S.rewq.some((q) => q.crate)); }
      if (f.c === 2) { const ps = S.inv.filter(Boolean); assert(ps.length === 1 && ps[0].kind === 'p' && ps[0].g >= 1, '파츠'); assert.strictEqual(S.gold, g0); assert(S.rewq.some((q) => q.crate)); }
    }
    assert(got.every((v) => v >= 5), '셋 다 나옴 ' + got);
  }
  // 연결 모드: 황금체 재화 2개치, 상자 재화 0.5개치, 파츠 금고 값도 그쯤 (T53b2)
  {
    const got = [0, 0, 0];
    for (let sd = 1; sd < 25; sd++) {
      Core.seed(sd); Core.test.newGame({ god: true }, 520, 'pipe'); const S = Core.S; for (let i = 0; i < 400 && (S.prep.phase !== 'wave' || S.prep.rdy > 0); i++) Core.step(DT);
      S.wn = 10; const wg = Core.waveGold();
      const e = Core.spawn('crate', 2, 250, 300); e.cr = { t: 9, id: 1 }; e.hp = 1; Core.hit(e, 1e9, Core.stats(S.slots[0]), true, true, true);
      const f = S.fx.find((o) => o.k === 'cropen'); assert(f, '깨짐'); got[f.c]++;
      if (f.c === 0) assert(Math.abs(f.v / wg - 0.5) < 1e-6, '상자 재화 ' + f.v / wg);
      if (f.c === 1) assert(Math.abs(f.v * Core.SHOP.item.pbox / (0.5 * wg) - 1) < 0.15, '상자 파츠 금고 ' + f.v);
      if (sd === 1) { assert(Core.test.gold()); for (let i = 0; i < 300 && !S.enemies.some((o) => o.gd); i++) Core.step(DT); const b = S.enemies.find((o) => o.gd); assert(b && Math.abs(b.gd.G / Core.waveGold() - 2) < 1e-6, '황금체 재화'); }
    }
    assert(got[0] && got[1]);
  }
  // (d) 떨어진 상자는 황금체(보스)가 나와도 남는다
  {
    const S = game(61); S.slots[2] = null; S.t = 300; S.hp = S.maxHp = 1e9; S.nextBoss = 1e9; Core.step(DT);
    const e = land(S, 120, H * 0.5);
    S.cheat = {}; assert(Core.test.gold()); delete S.cheat; run(S, S.t + Core.WARN_T + 0.1);
    assert(!e.dead && S.enemies.includes(e) && S.enemies.some((o) => o.gd), '황금체가 나와도 상자는 남음');
  }
  // (e) 도구의 관례: 등장을 끈 장면(spawnAcc -1e9)과 연속 등장(waves false)에서는 상자가 오지 않는다
  { const S = game(64); S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; S.slots[2] = null; let seen = 0; run(S, 600, () => { if (S.crate) seen++; }); assert(!seen); }
  { CFG.waves = false; const S = game(65); S.hp = S.maxHp = 1e9; let seen = 0; run(S, 400, () => { if (S.crate) seen++; }); CFG.waves = true; assert(!seen); }
  ok('보급 상자 (1분 뒤, 보스 웨이브 없음, 약 2분에 하나, 5초 비행, 떨구면 그 자리 10초, 체력 거대체 x0.3, 재화·조각·파츠, 처치 아님)');
}

/* 15. 연결 모드 (T12): 웨이브 단위 난이도(O1), 교란체·석화체·황금 블록(O2) */
{
  const DT = 1 / 30, P = Core.PREP, AW = Core.AB_WARN;
  const pipe = (sd, flags) => { Core.seed(sd); Core.test.newGame(Object.assign({ god: true }, flags || {}), 520, 'pipe'); return Core.S; };
  const run = (S, T, each) => { const t1 = S.t + T; while (S.t < t1) { Core.step(DT); if (S.pendingAug) Core.skipAug(true); if (S.pendingPact) Core.skipPact(); if (each && each() === false) break; } };
  // (a) 웨이브 n 의 난이도 시간 = 90n - 45 (웨이브 안에서 고정), 적은 60초 동안 나오고 (T53b1), 정비는 시간 제한 없음, 보스는 웨이브마다 30초에 (예고는 WARN_T 앞), 사냥철이면 10·30·50초에
  {
    const S = pipe(31), seen = new Set(), bw = [], bt = {}; let wn = 0, lastSpawn = 0, rest = null, lastPB = null;
    run(S, 1500, () => {
      if (S.wn !== wn) { wn = S.wn; if (S.wave.boss) bw.push(wn); assert(Math.abs(Core.tD() - (P.span * wn - P.span / 2)) < 1e-9, '난이도 시간 ' + wn); }
      if (S.pendingBoss && S.pendingBoss !== lastPB) { (bt[S.wn] = bt[S.wn] || []).push(S.wt - S.wave.t0); } lastPB = S.pendingBoss;
      for (const e of S.enemies) {
        if (seen.has(e)) continue; seen.add(e);
        if (e.boss || e.cr || e.elite) continue;
        assert(Math.abs(e.maxHp / (Core.ENEMIES[e.type].hp * BAL.hpMul(P.span * S.wn - P.span / 2)) - 1) < 1e-9, '체력은 웨이브 난이도 시간');
        lastSpawn = Math.max(lastSpawn, S.wt - S.wave.t0);
      }
      if (S.prep.phase === 'wave' && S.wt - S.wave.t0 > 2) { for (const e of S.enemies) e.dead = true; S.enemies = []; }   // 바로 잡는다 (등장이 끝날 때까지 웨이브는 이어진다)
      if (S.prep.phase === 'rest') { if (rest == null) { rest = S.prep.rest; for (let i = 0; i < 120 * 30; i++) Core.step(DT); assert(S.prep.phase === 'rest' && S.prep.rest > 119, '정비는 시간 제한 없음 (2분 지나도 정비)'); } Core.prepGo(); }
      return S.wn < 11;
    });
    assert(lastSpawn > P.spawnT - 1 && lastSpawn <= P.spawnT + 1e-6, '60초 동안 나온다 ' + lastSpawn);
    assert(rest < DT * 1.5 && P.T === undefined && P.spawnT === 60 && P.span === 90, '정비 시간 제한 없음');
    assert.deepStrictEqual(bw, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].slice(0, bw.length), '웨이브마다 보스 ' + bw); assert(bw.length >= 10);
    for (let n = 1; n <= 10; n++) { assert(bt[n] && bt[n].length === 1 && Math.abs(bt[n][0] + Core.WARN_T - P.bossAt) < DT * 1.5 && P.bossAt === 30, '보스 30초 ' + n + ' ' + bt[n]); }
    const H = pipe(32); H.pacts = ['hunt']; const ht = {}; let hn = 0, hp_ = null;
    run(H, 1500, () => { if (H.pendingBoss && H.pendingBoss !== hp_) (ht[H.wn] = ht[H.wn] || []).push(H.wt - H.wave.t0); hp_ = H.pendingBoss; for (const e of H.enemies) e.dead = true; H.enemies = []; if (H.prep.phase === 'rest') Core.prepGo(); return H.wn < 5; });
    for (let n = 1; n <= 3; n++) assert(ht[n] && ht[n].length === 3 && Core.PACT.huntAt.every((x, i) => Math.abs(ht[n][i] + Core.WARN_T - x) < DT * 1.5), '사냥철 (T47g: 셋) ' + n + ' ' + ht[n]);
    // 테스트 모드의 시간 건너뛰기는 웨이브 번호를 올린다
    const T = pipe(33); run(T, 1); const w0 = T.wn; assert(Core.test.addTime(60)); assert.strictEqual(T.wn, w0 + 1);
  }
  // 보스를 불러 나타나게 한다 (체력을 크게 해 쓰러지지 않게)
  const summon = (S, type) => {
    S.bossOnly = type; S.spawnAcc = -1e9; run(S, 0.2); assert(Core.test.boss()); run(S, Core.WARN_T + 0.1);
    const e = S.enemies.find((o) => o.type === type); assert(e, type + ' 등장'); e.hp = e.maxHp = 1e15; return e;
  };
  // (b) 교란체: 화면에 들어온 뒤 JUMBLE.first 초에 판의 한 줄을 예고, AB_WARN 초 뒤 그 줄 블록이 모두 새 블록. 다른 줄은 그대로. 쓰러지면 예고가 사라진다
  {
    const S = pipe(41), b = S.m3, J = Core.JUMBLE, e = summon(S, 'jumble');
    let jw = null; run(S, J.first + 0.5, () => { if (b.jw) { jw = b.jw; return false; } });
    assert(jw && jw.rows.length + jw.cols.length === 1 && !jw.rows.includes(0) && Math.abs(jw.t - AW) < 0.1, '한 줄 예고 (가로면 0행은 빼고)');
    const ids = b.g.map((o) => o.id); b.ev.length = 0;
    run(S, AW + 0.1, () => { if (!b.jw) return false; });
    for (let i = 0; i < b.g.length; i++) { if (jw.rows.includes(Math.floor(i / b.C)) || jw.cols.includes(i % b.C)) assert(b.g[i].id !== ids[i], '바뀐 줄'); else assert.strictEqual(b.g[i].id, ids[i], '그대로인 줄'); }
    assert(b.ev.some((v) => v.k === 'jumble' && v.old.length === 5), '판 사건');
    { let R = 0, K = 0; for (let k = 0; k < 40; k++) { b.jw = null; e.abT = 0; run(S, 0.05); if (b.jw.rows.length) { R++; assert(!b.jw.rows.includes(0)); } else K++; } assert(R > 8 && K > 8, '가로와 세로 ' + R + ' ' + K); b.jw = null; }
    run(S, J.every, () => { if (b.jw) return false; }); assert(b.jw, '다시 예고');
    e.dead = true; S.enemies = S.enemies.filter((o) => !o.dead); run(S, 0.1); assert(!b.jw, '쓰러지면 예고 끝');
  }
  // (c) 석화체: 칸 하나(0행은 빼고) 예고 -> 그 칸에 그때 있는 블록이 굳는다. 굳은 칸은 옮길 수 없고 연결에 들지 않으며 그 너머로 이어지지 않는다. 쌓이고, 새 웨이브(새 판)에서 풀린다
  {
    const S = pipe(42), b = S.m3, ST = Core.STONE, e = summon(S, 'stone');
    let sw = null; run(S, ST.first + 0.5, () => { if (b.sw) { sw = b.sw.map((w) => w.i); return false; } });
    assert(sw && sw.length === 1 && sw[0] >= b.C, '한 칸 예고 (0행 아님)');
    const i0 = sw[0], N = b.C, nb = [i0 - N, i0 + N, i0 % N ? i0 - 1 : -1, i0 % N < N - 1 ? i0 + 1 : -1].find((j) => j >= 0 && j < b.g.length && !sw.includes(j) && b.g[j].s !== b.g[i0].s);
    if (nb != null) { const inId = b.g[nb].id; assert(Core.m3Swap(i0, nb).ok); run(S, AW + 0.1); assert(b.g[i0].id === inId && b.g[i0].st, '들어온 블록이 굳는다'); assert(!b.g[nb].st, '빠져나간 블록은 그대로'); }
    else run(S, AW + 0.1);
    for (const i of sw) assert(b.g[i].st, '굳음');
    const j = [i0 - N, i0 + N, i0 % N ? i0 - 1 : -1, i0 % N < N - 1 ? i0 + 1 : -1].find((q) => q >= 0 && q < b.g.length && !b.g[q].st && b.g[q].s !== b.g[i0].s);
    if (j != null) { const r = Core.m3Swap(i0, j); assert(!r.ok && r.stone, '굳은 칸은 옮길 수 없다'); }
    run(S, ST.every + 0.5); assert.strictEqual(b.g.filter((o) => o.st).length, 2, '쌓인다');
    // 연결: 0번 무기 열을 그 무기 블록으로 채우고 2행을 굳히면 연결 수는 2 (0, 1행)
    const t0 = S.slots[0].type; for (let r = 0; r < b.R; r++) b.g[r * N] = { s: t0, id: 9000 + r };
    for (let r = 0; r < b.R; r++) for (let c = 1; c < N; c++) if (b.g[r * N + c].s === t0) b.g[r * N + c].s = S.slots[1].type === t0 ? S.slots[2].type : S.slots[1].type;
    assert.strictEqual(Core.pipeLinks()[0][0], 5); b.g[2 * N].st = 1; assert.strictEqual(Core.pipeLinks()[0][0], 2, '굳은 칸 너머로 안 이어짐');
    b.g[0].st = 1; assert.strictEqual(Core.pipeLinks()[0][0], 0, '0행이 굳으면 꺼짐');
    assert.deepStrictEqual([0, 1, 2, 3, 4, 9].map(Core.pipeRate), [0, 0.5, 0.75, 1, 1.25, 2.5], '연결 공속: 1개 50%, 하나마다 +25%');
    e.dead = true; S.enemies = S.enemies.filter((o) => !o.dead); S.spawnAcc = 0; run(S, P.spawnT + 1, () => { for (const o of S.enemies) o.dead = true; S.enemies = []; if (S.prep.phase === 'rest') return false; });
    assert.strictEqual(S.prep.phase, 'rest'); assert(b.g.some((o) => o.st), '정비 중에도 그대로'); Core.prepGo(); assert(!b.g.some((o) => o.st) && !b.sw, '새 판에서 풀림');
  }
  // (d) 황금 블록: 황금체가 있는 동안 GOLD.blk0 초, 그 뒤 GOLD.blk 초마다 블록 하나가 황금. 어느 무기 줄에나 이어지고, 이어진 황금 블록 하나마다 황금체에게 주는 피해 +blkDmg
  {
    const G = Core.GOLD, S = pipe(43), b = S.m3;
    S.spawnAcc = -1e9; run(S, 0.2); assert(Core.test.gold()); run(S, Core.WARN_T + 0.05);
    const e = S.enemies.find((o) => o.gd); assert(e); const lane = e.lane, x0 = e.x;
    const nG = () => b.g.filter((o) => o.s === 'gold').length;
    run(S, G.blk0 + 0.1); assert.strictEqual(nG(), 1, '첫 황금 블록');
    run(S, G.blk * 2); assert.strictEqual(nG(), 3, '2.5초마다');
    assert(e.lane === lane && Math.abs(e.x - x0) < 1e-9, '레인을 옮기지 않음');
    // 만능: 무기 칸 아래가 황금이어도 이어진다
    const N = b.C, ty = S.slots[1].type, other = S.slots[3].type;
    for (let i = 0; i < b.g.length; i++) b.g[i] = { s: other, id: 8000 + i };
    b.g[1] = { s: 'gold', id: 8100 }; b.g[1 + N] = { s: ty, id: 8101 }; b.g[1 + 2 * N] = { s: 'gold', id: 8102 };
    let L = Core.pipeLinks(); assert.deepStrictEqual([L[1][0], L[1][2]], [3, 2], '황금은 어느 줄에나');
    assert.deepStrictEqual([L[3][0], L[3][2]], [24, 2], '같은 황금을 다른 무기 줄도 쓴다'); assert.strictEqual(L[0][0], 0);
  }
  // (e) 황금 블록 피해: 같은 시드, 같은 연결 수(3)에서 황금 둘이 이어진 저격포는 황금체에게 1 + 2 x blkDmg 배
  {
    const G = Core.GOLD, got = [];
    for (const au of [0, 2]) {
      const S = pipe(44), b = S.m3, N = b.C;
      for (let k = 0; k < 5; k++) S.slots[k] = null; put('rail', 2, 30);
      S.spawnAcc = -1e9; run(S, 0.2); assert(Core.test.gold()); run(S, Core.WARN_T + 0.05);
      const e = S.enemies.find((o) => o.gd); e.hp = e.maxHp = 1e12; e.gd.bt = 1e9; const g0 = e.gd.got;
      for (let i = 0; i < b.g.length; i++) b.g[i] = { s: 'pulse', id: 7000 + i };
      for (let r = 0; r < 3; r++) b.g[2 + r * N] = { s: r >= 1 && au ? 'gold' : 'rail', id: 7100 + r };
      run(S, 4); const L = Core.pipeLinks(); assert.deepStrictEqual([L[2][0], L[2][2]], [3, au]);
      got.push(e.gd.got - g0);
    }
    assert(got[0] > 0 && Math.abs(got[1] / got[0] - (1 + 2 * G.blkDmg)) < 1e-6, '황금 피해 ' + got[1] / got[0]);
  }
  // (f) 부식 블록 (부식체, T30): 예고 뒤 무기와 이어진 블록 하나(0행 아님)가 부식. 이어진 무기는 공격력 -cut(여럿이어도 같다). spread 초마다 닿은 같은 종류로 번지고
  //     (돌·황금 빼고), 떼어 두면 dur 초 뒤 사라진다. 블록과 함께 옮겨지고, 다시 걸 때는 부식된 종류와 다른 종류. 쓰러지면 모두 사라진다
  {
    const RU = Core.RUST, S = pipe(45), b = S.m3, N = b.C, nR = () => b.g.filter((o) => o.ru > 0).length;
    for (let k = 0; k < 5; k++) S.slots[k] = null; S.gold = 1e9;
    const w0 = put('rail', 0, 40), w1 = put('pulse', 1, 100, true); w1.lv = 20; Core.dirty(w1);
    for (let i = 0; i < b.g.length; i++) b.g[i] = { s: ['shotgun', 'mortar'][(i + Math.floor(i / N)) % 2], id: 6000 + i };
    for (const i of [0, N, 2 * N, 3 * N]) b.g[i] = { s: 'rail', id: 6100 + i };
    for (const i of [1, 1 + N]) b.g[i] = { s: 'pulse', id: 6200 + i };
    run(S, 0.1); const d0 = Core.stats(w0).dmg, d1 = Core.stats(w1).dmg;
    const e = summon(S, 'corrode'); e.speed = 0;
    const t0 = S.t; run(S, 8, () => Core.rustWarnAt(b) < 0); const rw = Core.rustWarnAt(b), rwid = b.g[rw].id;
    assert(rw >= 0 && Core.rustAt(b) < 0 && Math.abs(b.g[rw].ruw - RU.warn) < 0.1, '부식 예고 ' + rw);
    run(S, 8, () => Core.rustAt(b) < 0); const ri = Core.rustAt(b), t1 = S.t, s1 = b.g[ri].s;
    assert(ri === rw && b.g[ri].id === rwid && Math.abs(S.t - t0 - RU.first - RU.warn) < 0.15, '예고한 블록이 부식 블록으로 ' + ri);
    assert([N, 2 * N, 3 * N, 1 + N].includes(ri) && Math.abs(b.g[ri].ru - RU.dur) < 0.1, '이어진 블록 (0행 아님) ' + ri);
    for (const o of b.g) { delete o.ru; delete o.rs; }
    b.g[2 * N].ru = 5; b.g[2 * N].rs = 1; b.g[3 * N].st = 1; run(S, 0.05);
    assert(w0.rz === 1 && !w1.rz && Math.abs(Core.stats(w0).dmg / d0 - (1 - RU.cut)) < 1e-9 && Core.stats(w1).dmg === d1, '이어진 무기만 공격력 감소');
    run(S, 1); assert(b.g[N].ru > 0 && !(b.g[3 * N].ru > 0) && nR() === 2, '닿은 같은 종류로 번짐 (돌은 빼고) ' + nR());
    run(S, 0.05); assert(Math.abs(Core.stats(w0).dmg / d0 - (1 - RU.cut)) < 1e-9, '여럿이어도 같은 감소');
    for (const o of b.g) { delete o.ru; delete o.rs; } b.g[N].ru = 2; b.g[N].rs = 3; run(S, 0.05);
    assert(Core.m3Swap(N, N + 1).ok); run(S, 0.05); assert(b.g[N + 1].ru > 0 && !w0.rz && Core.stats(w0).dmg === d0, '떼면 풀림');
    b.ev.length = 0; run(S, 2.1, () => Core.rustAt(b) >= 0); assert(!nR() && b.ev.some((v) => v.k === 'rustEnd'), '시간이 다 되면 사라짐');
    Core.m3Swap(N, N + 1); for (const o of b.g) if (o.s === s1) { o.ru = 99; o.rs = 99; }
    run(S, RU.every, () => Core.rustWarnAt(b) < 0); const q = Core.rustWarnAt(b);
    assert(q >= 0 && b.g[q].s !== s1 && Math.abs(S.t - (t1 - RU.warn) - RU.every) < 0.2, '다시 걸 때는 다른 종류 ' + (S.t - t1));
    e.dead = true; S.enemies = S.enemies.filter((o) => !o.dead); run(S, 0.1); assert(!nR() && Core.rustWarnAt(b) < 0 && !w0.rz && !w1.rz, '쓰러지면 사라짐');
  }
  ok('부식 블록 (부식체, 연결 판): 이어진 무기 공격력 감소, 닿은 같은 종류로 번짐, 떼면 사라짐, 다음은 다른 종류');
  // (f2) 초창기 보스 (T30): 거대체, 분열체, 소환체, 방패체
  {
    const S = pipe(61), G = Core.GIANT; for (let k = 0; k < 5; k++) S.slots[k] = null;
    S.bossOnly = 'giant'; S.spawnAcc = -1e9; run(S, 0.2); assert(Core.test.boss()); run(S, Core.WARN_T + 0.1); const e = S.enemies.find((o) => o.type === 'giant');
    assert(e.r === G.r && Math.abs(e.maxHp / (Core.ENEMIES.giant.hp * BAL.hpMul(Core.tD()) * BAL.bossHp) - G.hp) < 1e-9, '거대체 크기와 체력');
    const wl = put('blaster', e.lane - 1, 1), wr = put('laser', e.lane + 1, 1); e.speed = 0; e.y = 350; e.hp = e.maxHp = 1e15;
    for (const i of [e.lane - 1, e.lane + 1]) S.m3.g[i] = { s: S.slots[i].type, id: 7000 + i };
    run(S, 5); assert(wl.dealt > 0 && wr.dealt > 0, '옆 레인의 한 레인 무기도 거대체를 맞힘');
  }
  {
    const S = pipe(62); for (let k = 0; k < 5; k++) S.slots[k] = null;
    const e = summon(S, 'split'); e.x = 250; e.lane = 2; Core.kill(e); run(S, 1.2); const L = (n) => S.enemies.filter((o) => o.sp === n);
    assert(L(1).length === 2 && L(1).map((o) => Math.round(o.x)).sort().join() === '150,350', '둘로 갈라져 옆 레인으로 ' + L(1).map((o) => o.x));
    for (const o of L(1)) Core.kill(o); run(S, 0.1); assert(L(2).length === 4, '또 둘로'); for (const o of L(2)) Core.kill(o); run(S, 0.1); assert(!S.enemies.some((o) => o.sp), '작은 것은 안 갈라짐');
  }
  {
    const S = pipe(63), M = Core.SUMN; for (let k = 0; k < 5; k++) S.slots[k] = null;
    const e = summon(S, 'summon'), seen = new Set(); e.speed = 0; e.y = 200; let last = null;
    for (let k = 0; k < 8; k++) {
      const n0 = new Set(S.enemies); e.abT = 0; run(S, 0.04); const add = S.enemies.filter((o) => !n0.has(o)); seen.add(e.sk); assert(e.sk !== last); last = e.sk;
      assert(add.length >= M.n && add.every((o) => o.by === 'summon' && o.type === 'swarm' && o.x >= 12 && o.x <= 488), '졸개 ' + add.length);
      if (e.sk === 2) { run(S, 1); assert(add.every((o) => o.orb && Math.hypot(o.x - e.x, o.y - e.y) < e.r + 40), '보스 둘레를 돈다'); run(S, M.orb); assert(add.every((o) => !o.orb && o.spdMul === M.dash), '흩어져 달린다'); }
      S.enemies = [e];
    }
    assert(seen.size === 3, '대형 셋');
  }
  {
    const S = pipe(64), H = Core.SHLD; for (let k = 0; k < 5; k++) S.slots[k] = null;
    const a = put('rail', 0, 1), c = put('mortar', 4, 1), e = summon(S, 'shield'); e.speed = 0; a.cd = c.cd = 1e9;
    Core.hit(e, 100, Core.stats(a), true); Core.hit(e, 1000, Core.stats(c), true); assert(Core.shTop(e) === c);
    run(S, H.open + 0.1, () => !e.sh.up); assert(e.sh.up, '방패를 듦');
    const h0 = e.hp; Core.hit(e, 1e13, Core.stats(c), true); assert(e.hp === h0, '막힌 무기는 피해 없음'); Core.hit(e, 1e13, Core.stats(a), true); assert(e.hp < h0, '다른 무기는 그대로');
    run(S, H.up + 0.1, () => !!e.sh.up); const h1 = e.hp; assert(!e.sh.up); Core.hit(e, 1e13, Core.stats(c), true); assert(e.hp < h1, '다시 무방비');
  }
  {
    const S = pipe(65), H = Core.CHASE; for (let k = 0; k < 5; k++) S.slots[k] = null;
    const W = ['rail', 'mortar', 'blaster', 'laser', 'tesla'].map((t, k) => put(t, k, 1)), e = summon(S, 'charge');
    assert(Math.abs(e.speed / (Core.ENEMIES.summon.speed * BAL.enemySpd * BAL.bossSpd) - H.spd) < 1e-9, '다른 보스보다 20% 빠름');
    const hitAll = (low) => W.forEach((w, k) => Core.hit(e, k === low ? 10 : 1e4, Core.stats(w), true)); for (const w of W) w.cd = 1e9; for (const o of S.m3.g) o.s = 'pulse';
    e.speed = 0; for (const low of [4, 4, 0, 2]) {
      e.ch.t = 1; hitAll(low); assert(Core.chaseTo(e) === low, '예고 레인 ' + low);
      run(S, 0.8); assert(e.lane !== low || e.ch.ph === 0); run(S, 1.5); assert(e.lane === low && Math.abs(e.x - (low + 0.5) * 100) < 1 && e.ch.ph === 0, '가장 적게 때린 무기의 레인 ' + low + ' ' + e.x);
    }
  }
  {   // 부식: 붙여 두면 계속 남고, 떼어 두면 사라진다
    const S = pipe(66), b = S.m3, N = b.C; for (let k = 0; k < 5; k++) S.slots[k] = null;
    for (let i = 0; i < b.g.length; i++) b.g[i] = { s: ['shotgun', 'mortar'][(i + Math.floor(i / N)) % 2], id: 8000 + i }; b.g[6].s = b.g[7].s = 'rail';
    const e = summon(S, 'corrode'); e.speed = 0; S.wave.bq = []; const on = () => b.g.filter((o) => o.s === 'rail' && o.ru > 0).length;
    for (const o of b.g) delete o.ruw; e.abT = 1e9; b.g[6].ru = Core.RUST.dur; b.g[6].rs = Core.RUST.spread;
    let off = 0; run(S, 40, () => { if (!on()) off++; }); assert(!off && on() > 0, '붙은 부식은 계속 남음 ' + off);
    b.g[7].s = 'shotgun'; delete b.g[7].ru; run(S, Core.RUST.dur + 0.2); assert(!on(), '떼면 사라짐');
  }
  ok('초창기 보스 (T30): 거대체 세 레인, 분열체 둘씩 두 번, 소환체 대형 셋, 방패체는 가장 많이 때린 무기를 막음, 돌격체는 가장 적게 때린 무기의 레인으로');
  // (g) 봉쇄 블록 (봉쇄체): 부식 블록과 같은 방식. 봉쇄 블록과 이어진 무기만 쏘지 않는다(재장전 시계도 멈춤). 떼면 다시 쏜다. 예전 방식의 칸 잠금은 그대로(위 검사)
  {
    const SL = Core.SEAL, S = pipe(46), b = S.m3, N = b.C;
    for (let k = 0; k < 5; k++) S.slots[k] = null;
    const w0 = put('rail', 0, 40), w1 = put('pulse', 1, 20);
    for (let i = 0; i < b.g.length; i++) b.g[i] = { s: 'shotgun', id: 5000 + i };
    for (const i of [0, N, 2 * N]) b.g[i] = { s: 'rail', id: 5100 + i };
    for (const i of [1, 1 + N]) b.g[i] = { s: 'pulse', id: 5200 + i };
    const e = summon(S, 'jammer'); e.speed = 0;
    run(S, 8, () => Core.sealAt(b) < 0); const si = Core.sealAt(b);
    assert([N, 2 * N, 1 + N].includes(si), '이어진 블록 (0행 아님) ' + si);
    assert(Math.abs(b.g[si].sl - SL.dur) < 0.1 && b.ev.some((v) => v.k === 'seal' && v.i === si) && !Object.keys(S.locks).length, '봉쇄 블록 (칸 잠금 없음)');
    delete b.g[si].sl; b.g[2 * N].sl = 5; run(S, 0.05);
    assert(w0.sz === 1 && !w1.sz, '이어진 무기만');
    w0.cd = 0.5; w1.cd = 0.5; run(S, 0.3); assert(w0.cd === 0.5 && w1.cd < 0.5, '봉쇄된 무기는 쏘지 않는다');
    assert(Core.m3Swap(2 * N, 2 * N + 1).ok); run(S, 0.3);
    assert.strictEqual(Core.sealAt(b), 2 * N + 1, '블록과 함께 옮겨짐'); assert(!w0.sz && w0.cd < 0.5, '떼면 다시 쏜다');
    b.ev.length = 0; run(S, 5, () => Core.sealAt(b) >= 0); assert(Core.sealAt(b) < 0 && b.ev.some((v) => v.k === 'sealEnd'), '시간이 다 되면 사라짐');
    const t0 = S.t; run(S, SL.gap + 1, () => Core.sealAt(b) < 0); assert(Core.sealAt(b) >= 0 && Math.abs(S.t - t0 - SL.gap) < 0.1, '쉬었다 다시 ' + (S.t - t0));
    e.dead = true; S.enemies = S.enemies.filter((o) => !o.dead); run(S, 0.1); assert(Core.sealAt(b) < 0 && !w0.sz && !w1.sz, '쓰러지면 사라짐');
  }
  ok('봉쇄 블록 (봉쇄체, 연결 판): 이어진 무기는 쏘지 않음, 블록과 함께 옮겨짐, 시간이 되면 사라졌다 다시');
  // (h) 망령 블록 (망령체, T13a): 부식·봉쇄 블록과 같은 방식. 망령 블록과 이어진 무기의 공격은 피해 대신 같은 양만큼 회복(최대 체력까지).
  //     회복은 피해 기록·처치에 들지 않고 부가 효과도 없다. 떼면 바로 피해로 돌아온다. dur 초 뒤 사라지고 gap 초 뒤 다시. 쓰러지면 사라진다
  {
    const GH = Core.GHOST, S = pipe(47), b = S.m3, N = b.C;
    for (let k = 0; k < 5; k++) S.slots[k] = null;
    const w0 = put('blaster', 0, 40), w1 = put('pulse', 1, 20);
    for (let i = 0; i < b.g.length; i++) b.g[i] = { s: 'shotgun', id: 4000 + i };
    for (const i of [0, N, 2 * N]) b.g[i] = { s: 'blaster', id: 4100 + i };
    for (const i of [1, 1 + N]) b.g[i] = { s: 'pulse', id: 4200 + i };
    const e = summon(S, 'ghost'); e.speed = 0; e.x = 450; e.lane = 4;
    // 예고 (T17c): 블록에 먼저 예고가 걸리고, 그동안은 효과가 없으며 블록과 함께 옮겨진다. warn 초 뒤 그 블록이 망령 블록이 된다
    run(S, 4, () => Core.ghostWarnAt(b) < 0); const wi = Core.ghostWarnAt(b);
    assert([N, 2 * N, 1 + N].includes(wi) && Math.abs(b.g[wi].ghw - GH.warn) < 0.1 && Core.ghostAt(b) < 0, '예고 ' + wi);
    run(S, 1); assert(!w0.gz && !w1.gz && Core.ghostAt(b) < 0, '예고 중에는 효과 없음');
    const wid = b.g[wi].id, ta = S.t;
    run(S, GH.warn, () => Core.ghostAt(b) < 0); const gi = Core.ghostAt(b);
    assert(gi === wi && b.g[gi].id === wid && Core.ghostWarnAt(b) < 0 && Math.abs(S.t - ta - (GH.warn - 1)) < 0.1, '예고한 블록이 망령 블록으로 ' + gi);
    assert([N, 2 * N, 1 + N].includes(gi), '이어진 블록 (0행 아님) ' + gi);
    assert(Math.abs(b.g[gi].gh - GH.dur) < 0.1 && b.ev.some((v) => v.k === 'ghost' && v.i === gi), '망령 블록 ' + b.g[gi].gh);
    assert(Core.rustAt(b) < 0 && Core.sealAt(b) < 0, '다른 블록 능력은 없음');
    delete b.g[gi].gh; b.g[2 * N].gh = 5; run(S, 0.05);
    assert(w0.gz === 1 && !w1.gz, '이어진 무기만');
    assert(Core.stats(w0).color === GH.col && Core.stats(w1).color !== GH.col, '창백한 탄');
    const st0 = Core.stats(w0); st0.slow = 0.5; st0.knock = 30; st0.splash = 1;   // 부가 효과가 붙지 않는지 보려고 (사본을 버리면 사라진다)
    const clean = () => { for (const o of S.enemies) if (o !== e && o !== f) o.dead = true; S.enemies = S.enemies.filter((o) => !o.dead); };
    const f = foe(50, 400, 1e9); f.hp = 4e8; f.maxHp = 1e9; f.r = 19;
    const k0 = S.kills, dl0 = S.dealt || 0, wd0 = w0.dealt || 0; let y0 = f.y, hp0 = f.hp;
    run(S, 2, () => { clean(); });
    assert(f.hp > hp0 && f.hp <= f.maxHp, '회복 ' + (f.hp - hp0));
    assert(S.kills === k0 && (S.dealt || 0) === dl0 && (w0.dealt || 0) === wd0, '피해 기록·처치에 들지 않음');
    assert(f.slowT === 0 && f.y === y0 && f.hl > 0, '부가 효과 없음, 회복 빛');
    assert(S.fx.some((x) => x.k === 'num' && x.c === 4), '+숫자');
    f.hp = f.maxHp - 1; run(S, 1, () => { clean(); }); assert(f.hp <= f.maxHp, '최대 체력까지');
    assert(Core.m3Swap(2 * N, 2 * N + 1).ok); run(S, 0.05);
    assert.strictEqual(Core.ghostAt(b), 2 * N + 1, '블록과 함께 옮겨짐'); assert(!w0.gz && Core.stats(w0).color !== GH.col && !Core.stats(w0).slow, '떼면 풀림');
    hp0 = f.hp; run(S, 1.5, () => { clean(); }); assert(f.hp < hp0, '떼면 바로 피해 ' + (hp0 - f.hp));
    b.ev.length = 0; run(S, 5, () => Core.ghostAt(b) >= 0); assert(Core.ghostAt(b) < 0 && b.ev.some((v) => v.k === 'ghostEnd'), '시간이 다 되면 사라짐');
    const t0 = S.t; run(S, GH.gap + 1, () => Core.ghostWarnAt(b) < 0); const wj = Core.ghostWarnAt(b);
    assert(wj >= 0 && Math.abs(S.t - t0 - GH.gap) < 0.1, '쉬었다 다시 예고 ' + (S.t - t0));
    const nb = wj % N < N - 1 ? wj + 1 : wj - 1; assert(Core.m3Swap(wj, nb).ok);   // 예고는 블록과 함께 옮겨진다
    assert(Core.ghostWarnAt(b) === nb, '예고가 블록과 함께 옮겨짐');
    run(S, GH.warn + 1, () => Core.ghostAt(b) < 0); assert(Core.ghostAt(b) === nb && Math.abs(S.t - t0 - GH.gap - GH.warn) < 0.1, '옮긴 자리에서 망령 ' + (S.t - t0));
    // 부식·봉쇄 블록은 망령 블록을 고르지 않는다 (사냥철에 둘이 함께): 망령 블록만 남은 판에서 부식체는 걸 블록이 없다
    const gj = Core.ghostAt(b); b.g[gj].gh = 1e6;
    for (let i = b.C; i < b.g.length; i++) if (i !== gj) b.g[i].st = 1;
    const rc = summon(S, 'corrode'); rc.speed = 0; rc.x = 350; rc.lane = 3; run(S, 3);
    assert(Core.rustAt(b) < 0 && Core.ghostAt(b) === gj, '부식은 망령 블록에 걸리지 않음');
    rc.dead = true; e.dead = true; S.enemies = S.enemies.filter((o) => !o.dead); run(S, 0.1); assert(Core.ghostAt(b) < 0 && !w0.gz && !w1.gz, '쓰러지면 사라짐');
    b.g[b.C + 2].st = 0; b.g[b.C + 2].ghw = 2; run(S, 0.1); assert(Core.ghostWarnAt(b) < 0 && Core.ghostAt(b) < 0, '쓰러지면 예고도 사라짐');
  }
  // (i) 황금체 + 망령체: 망령 블록으로 채운 체력을 다시 깎아도 재화는 한 번 (지금까지 깎인 가장 낮은 체력 아래로 깎은 몫만)
  {
    const S = pipe(48), b = S.m3, N = b.C;
    for (let k = 0; k < 5; k++) S.slots[k] = null;
    const wa = put('rail', 0, 40), wb = put('rail', 2, 40);
    for (let i = 0; i < b.g.length; i++) b.g[i] = { s: 'shotgun', id: 3000 + i };
    for (const i of [0, N, 2 * N]) b.g[i] = { s: 'rail', id: 3100 + i };
    for (const i of [2, 2 + N]) b.g[i] = { s: 'rail', id: 3200 + i };
    const gh = summon(S, 'ghost'); gh.speed = 0; gh.y = -400;   // 화면 밖: 능력은 쓰지 않고 살아만 있다
    for (const o of b.g) delete o.gh; b.g[2 * N].gh = 1e6;
    S.bossOnly = null; assert(Core.test.gold()); run(S, Core.WARN_T + 0.1);
    const g = S.enemies.find((o) => o.gd); assert(g, '황금체'); g.speed = 0; g.gd.bt = 1e9; g.hp = g.maxHp = 2e5; g.gd.lo = null;
    const got0 = g.gd.got, d0 = wb.dealt || 0;
    run(S, 30, () => { for (const o of S.enemies) if (o !== g && o !== gh) o.dead = true; S.enemies = S.enemies.filter((o) => !o.dead); });
    assert(wa.gz === 1 && !wb.gz && !g.dead, '한 자루만 망령');
    const deep = g.maxHp - g.gd.lo, dealt = (wb.dealt || 0) - d0, got = g.gd.got - got0;
    assert(dealt > deep * 1.5, '채운 체력을 다시 깎음 ' + dealt + ' ' + deep);
    assert(Math.abs(got - deep / g.maxHp * g.gd.G) < 1e-6 * g.gd.G, '재화는 깎인 가장 낮은 체력까지 ' + got + ' ' + deep / g.maxHp * g.gd.G);
  }
  ok('망령 블록 (망령체, 연결 판): 이어진 무기는 회복(부가 효과·처치·재화 없음), 떼면 피해, 시간이 되면 사라졌다 다시, 황금체 재화 한 번');
  // (i) 배속 알려 주기 (T80): 기지 피해 없이 마지막 보스를 SPD_TIP.boss 초 안에 쓰러뜨리고 wait 초 뒤. 기지가 맞거나, 늦게 잡거나, 보스가 남았거나, 정비 중이면 안 뜬다.
  //     예전 방식(판 없음, 도구)은 보스 시각도 처치 기록도 남기지 않고 늘 안 뜬다
  {
    const T = Core.SPD_TIP, S = pipe(2), boss = () => S.enemies.filter((e) => e.boss && !e.dead && !e.cr); S.cheat = { god: true };
    run(S, 60, () => { assert(!Core.spdTip(), '보스 전에는 안 뜸'); return !(S.wave && S.wave.bA >= 0); });
    assert(boss().length === 1 && S.wave.bK == null, '보스가 나타난 때');
    for (const e of S.enemies) if (!e.boss) e.dead = true;
    S.lkW = null; for (let i = 0; i < 9 && boss().length; i++) for (const e of boss()) Core.kill(e);
    const wv = S.wave; assert(wv.bK === S.wt && !Core.spdTip(), '잡은 직후는 아직');
    run(S, T.wait + 0.1); assert(Core.spdTip(), '잡고 조금 뒤 뜸');
    S.lkW = S.wt; assert(!Core.spdTip(), '기지가 맞으면 안 뜸'); S.lkW = wv.t0 - 1; assert(Core.spdTip(), '지난 웨이브에 맞은 것은 상관없음');
    const bA = wv.bA; wv.bA = wv.bK - T.boss - 1; assert(!Core.spdTip(), '늦게 잡으면 안 뜸'); wv.bA = bA;
    wv.bq = [50]; assert(!Core.spdTip(), '보스가 더 남았으면 안 뜸'); wv.bq = [];
    S.prep.phase = 'rest'; assert(!Core.spdTip(), '정비 중에는 안 뜸'); S.prep.phase = 'wave'; assert(Core.spdTip());
    Core.seed(3); Core.test.newGame({ god: true }, 520); const S2 = Core.S; Core.test.maxAll();
    run(S2, 60, () => { assert(!Core.spdTip(), '예전 방식은 안 뜸'); });
    assert(S2.kills > 0 && !S2.kl && S2.lkW == null, '예전 방식은 기록 없음');
  }
  ok('배속 알려 주기 (T80): 피해 없이 보스를 빨리 잡으면 뜸, 기지 피해·늦은 처치·남은 보스·정비 중이면 안 뜸, 예전 방식은 없음');
  // (j) 무기 교체 (T13f): 진화 전·30강 이상·정비 때만, 비용 재화 500 고정. 무기 종류만 바뀌고 강화·파츠·증강은 그대로, 기록만 0부터
  {
    const SW = Core.SWAP, S = pipe(5); Core.step(DT); Core.test.addTime(450);
    const toRest = (S) => { S.wt = S.wave.t0 + P.spawnT; S.wave.bq = []; S.pendingBoss = null; S.enemies = []; Core.step(DT); assert.strictEqual(S.prep.phase, 'rest'); };
    const w = S.slots[0], to = WEAPON_IDS.find((t) => t !== w.type);
    assert.deepStrictEqual([SW.lv, SW.cost], [30, 500]);
    w.lv = 29; Core.dirty(w); assert.strictEqual(Core.canSwap(0, to).reason, 'lv', '29강은 안 됨');
    w.lv = 33; w.hi = 35; Core.dirty(w); assert.strictEqual(Core.canSwap(0, to).reason, 'busy', '웨이브 중에는 안 됨');
    toRest(S); S.gold = 1e9;
    const cost = Core.canSwap(0, to).cost;
    assert(cost === 500 && Core.swapCost() === 500, '비용 500 고정 ' + cost);
    assert(Core.canSwap(0, to).ok && Core.canSwap(0).ok, '정비 때 33강');
    assert.strictEqual(Core.canSwap(0, w.type).reason, 'type', '같은 종류는 안 됨'); assert.strictEqual(Core.canSwap(0, 'nope').reason, 'type');
    assert.strictEqual(Core.swapWeapon(0).reason, 'type', '종류를 골라야 함'); assert.strictEqual(Core.canSwap(4 + 1, to).reason, 'none');
    const dup = S.slots[1].type; assert(Core.canSwap(0, dup).ok, '이미 장착한 종류도 됨');
    S.gold = 1e9; S.slots[2].lv = 100; Core.dirty(S.slots[2]); assert(Core.evolve(2, 0).ok); assert.strictEqual(Core.canSwap(2, to).reason, 'evo', '진화한 무기는 안 됨');
    S.gold = cost - 1; assert.strictEqual(Core.canSwap(0, to).reason, 'gold', '재화가 모자라면 안 됨');
    S.gold = cost + 7; w.parts = [{ id: 'dmg', g: 2 }, null, { id: 'crit', g: 1 }]; w.augs = [{ id: 'a_dmg', g: 3 }, null, null]; w.kills = 9; Core.dirty(w);
    const parts = JSON.stringify(w.parts), augs = JSON.stringify(w.augs), r = Core.swapWeapon(0, to), v = S.slots[0];
    assert(r.ok && r.lv === 33 && r.from === w.type && r.type === to, JSON.stringify(r));
    assert.strictEqual(S.gold, 7, '재화가 빠짐');
    assert(v !== w && v.type === to && v.lv === 33 && v.hi === 35 && !v.evo && !v.kills && !v.dealt, '종류만 바뀜, 기록은 0부터');
    assert.strictEqual(JSON.stringify(v.parts), parts, '파츠는 그대로');
    assert.strictEqual(JSON.stringify(v.augs), augs, '증강은 그대로');
    assert(!S.pendingAug, '증강을 다시 고르지 않음');
    // 예전 방식(정비 없음, 도구)에서는 교체 없음
    Core.seed(3); Core.newGame(520); const S3 = Core.S; S3.slots[2].lv = 50; S3.gold = 1e9; assert.strictEqual(Core.canSwap(2, 'laser').reason, 'busy', '예전 방식은 교체 없음');
  }
  ok('무기 교체 (T13f): 진화 전·30강·정비 때만, 비용 500, 무기 종류만 바뀜 (강화·파츠·증강 그대로)');
  // (k) 연결 모드는 보스 보상에서 무기가 나오지 않는다 (교체로만). 보스 보상은 황금 티켓 4% · 파츠 96%. 예전 방식(도구)은 그대로 무기가 나온다
  {
    const count = (S, f, N) => { const c = {}; for (let i = 0; i < N; i++) { const k = f(); c[k] = (c[k] || 0) + 1; } return c; };
    const S = pipe(8), d = count(S, () => Core.bossDrop().kind, 4000);
    assert(!d.w, '연결 모드: 무기 없음 ' + JSON.stringify(d));
    assert(Math.abs(d.t / 4000 - Core.GOLD.ticket) < 0.012 && d.p + d.t === 4000, '보스 보상 티켓 4% · 파츠 ' + JSON.stringify(d));
    Core.seed(8); Core.newGame(520); const S2 = Core.S, d2 = count(S2, () => Core.bossDrop().kind, 2000);
    assert(d2.w > 100, '예전 방식은 무기가 나옴 ' + JSON.stringify(d2));
  }
  ok('연결 모드 보스 보상에 무기 없음 (티켓 4% · 파츠 96%), 예전 방식은 그대로');
  // (l) 연결 모드: 무기는 인벤토리에 들어가지 않는다. 장착 해제 없음, 무기는 녹이지 않음, 집중 거래는 5번 칸 무기가 사라지고 파츠만 인벤토리로,
  //     예전 저장의 인벤토리 무기는 빈 칸에 장착하고 남는 것은 게이지로, 테스트의 무기 받기는 고른 칸을 바꾼다. 예전 방식(도구)은 그대로
  {
    const S = pipe(9), w0 = S.slots[0], nw = (S) => S.inv.filter((x) => x && x.kind === 'w').length;
    assert(!Core.unequipWeapon(0) && S.slots[0] === w0 && !nw(S), '장착 해제 없음');
    const x = Core.newWeapon('rail'); S.inv[3] = x;
    assert(!Core.meltable(x) && Core.meltPart(3) === 0 && S.inv[3] === x, '무기는 녹이지 않음');
    assert(Core.meltable({ kind: 'p', id: 'dmg', g: 0 }), '파츠는 녹임');
    S.inv[4] = { kind: 'p', id: 'dmg', g: 0 }; const m0 = S.melt || 0, ma = Core.meltAll();
    assert(ma.n === 1 && S.inv[3] === x && !S.inv[4] && S.melt > m0, '모두 분해도 무기는 빼고');
    assert(Core.meltList([3]).n === 0 && S.inv[3] === x, '골라도 무기는 안 녹음');
    assert(!Core.equipWeapon(3, 1) && S.inv[3] === x, '장착한 칸에 넣으면 원래 무기가 인벤토리로 가니 안 됨');
    S.slots[1] = null; assert(Core.equipWeapon(3, 1) && S.slots[1] === x && !nw(S), '빈 칸에는 장착');
    // 집중 거래: 5번 칸 무기는 사라지고 파츠는 인벤토리로 (자리가 없으면 게이지)
    const w4 = S.slots[4]; w4.parts = [{ id: 'crit', g: 2 }, null, { id: 'rate', g: 1 }]; S.inv.fill(null);
    S.pendingPact = ['focus']; const r = Core.choosePact(0);
    assert(r.ok && r.pick && S.fcP && S.slots[4] === w4, '집중 (T47g): 거래 뒤 사라질 무기를 고른다');
    const f0 = S.slots[0], w1 = S.slots[1], sh0 = S.gold; w4.lv = 30; f0.lv = 30; f0.parts = [{ id: 'crit', g: 2 }, null, { id: 'rate', g: 1 }];
    const fp = Core.focusPick(0);
    assert(fp.ok && fp.np === 2 && !S.fcP && S.slots[0] === w1 && S.slots[3] === w4 && !S.slots[4] && !nw(S) && S.inv.filter(Boolean).length === 2 && S.gold - sh0 === Core.upSpent(f0) && fp.back === Core.upSpent(f0), '집중: 고른 무기는 사라지고 오른쪽이 당겨지며 파츠·재화는 돌려받음');
    { let v = 0; for (let L = 1; L <= 30; L++) v += Core.CFG.upCost / Core.BAL.success(L); const q = Core.PACT.focusBack;   // T53d4: 돌려받는 몫은 focusBack 하나 (글도 같은 수)
      assert.strictEqual(fp.back, Math.round(v * q), '집중: 강화에 쓴 재화의 focusBack 몫'); assert(Core.PACTS.focus.dn.includes(`강화에 쓴 재화의 ${q * 100}%`), '집중: 글의 몫'); }
    // 예전 저장: 인벤토리 무기는 빈 칸(닫힌 칸 빼고)에, 남는 것은 게이지로
    const cp = JSON.parse(JSON.stringify(S)); cp.slots[2] = null; cp.inv[7] = Core.newWeapon('acid'); cp.inv[8] = Core.newWeapon('tesla'); const g0 = cp.melt || 0;
    Core.setState(cp); const T = Core.S;
    assert(T.slots[2] && T.slots[2].type === 'acid' && !T.slots[4] && !nw(T) && T.melt > g0, '예전 저장 정리 ' + T.melt);
    // 테스트 모드의 무기 받기: 고른 칸의 무기를 새 0강 무기로
    T.slots[0].lv = 40; assert(Core.test.give('pulse', 0) === 0 && T.slots[0].type === 'pulse' && T.slots[0].lv === 0 && !nw(T), '테스트: 칸을 바꿈');
    assert(Core.test.give('pulse', 4) === -1 && Core.test.give('pulse') === -1, '테스트: 닫힌 칸·칸 없음은 안 됨');
    // 예전 방식(도구): 장착 해제·무기 녹이기·집중 거래의 인벤토리 이동은 그대로
    Core.seed(4); Core.newGame(520); const O = Core.S;
    assert(Core.unequipWeapon(2) && nw(O) === 1, '예전 방식은 장착 해제');
    const oi = O.inv.findIndex((q) => q && q.kind === 'w'); assert(Core.meltable(O.inv[oi]) && Core.meltPart(oi) > 0, '예전 방식은 무기도 녹임');
    O.slots[4] = Core.newWeapon('laser'); O.pendingPact = ['focus']; assert(Core.choosePact(0).moved === 'inv' && nw(O) === 1, '예전 방식 집중은 인벤토리로');
  }
  ok('연결 모드: 무기는 인벤토리에 안 들어감 (장착 해제 없음, 녹이지 않음, 집중 거래는 무기가 사라지고 파츠만, 예전 저장 정리, 테스트 무기 바꾸기), 예전 방식은 그대로');
  ok('연결 모드 (웨이브 n = 난이도 30n-15초, 30초 등장·30초 정비, 보스 4·7·10과 사냥철, 테스트 시간 건너뛰기, 교란체, 석화체, 황금 블록과 피해)');
}

/* 16. 파츠 추천 표 (T13g): 무기 파츠만, 아는 무기만, 겹침 없음, 범위 무기 전용 파츠는 범위 무기만. 표가 계산과 같은지는 node tools/part_fit.js --check */
{
  const F = Core.PART_FIT, AREA = WEAPON_IDS.filter((t) => WEAPONS[t].cap && !WEAPONS[t].capSk);
  assert(Object.keys(F).length > 0, '추천 표가 비었다');
  for (const id in F) {
    const D = Core.PARTS[id];
    assert(D && !D.base, id + ': 무기 파츠가 아니다');
    assert(F[id].length > 0 && new Set(F[id]).size === F[id].length, id + ': 비었거나 겹친다');
    for (const t of F[id]) { assert(WEAPONS[t], id + ': 모르는 무기 ' + t); if (D.area) assert(AREA.includes(t), id + ': 범위 무기가 아닌 ' + t); }
    assert(F[id].length < (D.area ? AREA : WEAPON_IDS).length, id + ': 모든 무기를 추천');
  }
  assert(Core.partFits('stun', 'pulse') && !Core.partFits('stun', 'rail') && !Core.partFits('gamble', 'blaster') && !Core.partFits('wire', 'blaster'));
  for (const id in F) if (Core.PARTS[id].ws) for (const t of F[id]) assert(Core.PARTS[id].ws.includes(t), id + ': 듣지 않는 무기를 추천 ' + t);
  // T71: 무기를 정해 두고 고르는 창의 따봉 (증강 AUG_FIT, 대장간 파츠 PART_PICK)
  for (const [nm, T, TB] of [['AUG_FIT', Core.AUG_FIT, Core.AUGS], ['PART_PICK', Core.PART_PICK, Core.PARTS]]) {
    assert(Object.keys(T).length > 0, nm + ' 이 비었다');
    for (const id in T) { const D = TB[id]; assert(D && !D.base && !D.sp && D.for !== 'base', nm + ': ' + id);
      for (const x of T[id]) { const [t, gs] = x.split(':'); assert(gs == null || /^[0-3]{1,3}$/.test(gs), nm + ': 등급 ' + x); assert(WEAPONS[t] && (nm === 'AUG_FIT' || Core.partOn(id, t)), nm + ': ' + id + ' ' + t); } } }
  for (const t of WEAPON_IDS) assert(Core.augFits('a_dmg', t) && Core.partPicks('link', t), '어디나 좋은 것은 모든 무기에서 따봉 ' + t);
  assert(Core.augFits('a_boss', 'rail') && !Core.augFits('a_far', 'pulse') && !Core.partPicks('lone', 'acid'));
  assert(Core.augFits('a_range', 'mortar', 3) && !Core.augFits('a_range', 'mortar', 1), '캐논의 사거리 확장은 전설에서만 (사용자 2026-12-25)');
  ok(`파츠 추천 표: 파츠 ${Object.keys(F).length}종, 무기 파츠만, 아는 무기만, 범위 전용은 범위 무기만`);
}

/* 10. 스트레스: 무기 종류마다 다섯 자루를 모두 진화시키고 20분 */
{
  const DT = 1 / 30, T = QUICK ? 120 : 1200;
  for (const type of WEAPON_IDS) {
    const rr = mulberry32(WEAPON_IDS.indexOf(type) + 100);
    const S = game(WEAPON_IDS.indexOf(type) + 1);
    const NEW4 = false;   // (T33h 부터 없음) 예전 줄 모양이 남은 무기: 줄 셋을 섞어 20점을 모두 쓴다 (선행 조건 지킴)
    const VAR = [[[5, 5, 1], [5, 1, 0], [1, 0, 0]], [[5, 0, 0], [5, 5, 1], [2, 0, 0]], [[2, 0, 0], [5, 0, 0], [5, 5, 1]], [[5, 5, 1], [5, 2, 0], [0, 0, 0]], [[5, 5, 1], [1, 0, 0], [5, 1, 0]]];   // 각각 20점 (궁극은 3점)
    let vi = WEAPON_IDS.indexOf(type);
    const mixedSkills = (w, k) => { w.skp = 20; w.sk = {}; Core.dirty(w); const v = VAR[vi++ % VAR.length]; for (let l = 0; l < 3; l++) for (let t = 0; t < 3; t++) for (let i = 0; i < v[l][t]; i++) assert(UP(k, l, t).ok, '섞은 줄 ' + type + ' ' + l + t); assert.strictEqual(Core.skillPoints(w).left, 0); };
    const randomSkills = (w, k) => { if (NEW4) return mixedSkills(w, k); w.skp = 20; w.sk = {}; Core.dirty(w); const ns = SKILLS[type].all; for (let g = 0; g < 400 && Core.skillPoints(w).left > 0; g++) Core.skillUp(k, ns[Math.floor(rr() * ns.length)].id); };   // 나무 무기(T33e~): 무작위 노드 (규칙은 skillUp 이 지킴)
    for (let k = 0; k < 5; k++) { const w = put(type, k, 100, true); randomSkills(w, k); if (rr() < 0.5) w.augs[0] = { id: Core.AUG_POOL[type][Math.floor(rr() * Core.AUG_POOL[type].length)], g: 3 }; if (rr() < 0.5) w.parts[0] = { id: 'dmg', g: 3 }; Core.dirty(w); }
    let steps = 0, loss = 0;
    while (S.t < T) {
      S.hp = S.maxHp; Core.step(DT); steps++;
      if (S.crate && S.crate.t > 1) Core.dropCrate();   // 보급 상자도 스킬에 맞게 떨군다
      if (S.pendingAug) Core.chooseAug(0, 0) || Core.skipAug(true);
      if (S.pendingPact) Core.skipPact();
      if (steps % 150 === 0) {   // 5초마다: 점검, 가끔 강화/손실/재진화
        for (const w of S.slots) { finite(num(Core.stats(w)), type + ' stats'); assert(Number.isFinite(w.lv)); }
        assert(Number.isFinite(S.dealt) && Number.isFinite(S.gold) && Number.isFinite(S.hp), type + ' 상태 NaN');
        for (const e of S.enemies) assert(Number.isFinite(e.hp) && Number.isFinite(e.x) && Number.isFinite(e.y), type + ' 적 NaN');
        const k = Math.floor(rr() * 5), w = S.slots[k];
        if (rr() < 0.5 && w.evo) Core.upgrade(k);
        if (rr() < 0.08) { loss += Core.evoLose(w, 1 + Math.floor(rr() * 12)); }
        S.notes.length = 0; S.snd.length = 0;
      }
    }
    assert(S.kills > 0, type + ' 처치 0');
    console.log(`    ${type}: ${T}s, 처치 ${S.kills}, 잃은 단계 ${loss}`);
  }
  ok(`스트레스 ${QUICK ? 2 : 20}분 x 무기 ${WEAPON_IDS.length}종 (다섯 자루 진화, 무작위 스킬, 가끔 강화/손실/재진화)`);
}
/* T15b. 일반 적 추가 피해 (소탕 모듈, 제압 사격): 일반 적·정예에는 들고 보스·대형·황금체·보급 상자에는 안 든다 */
{
  const KINDS = { 일반: {}, 정예: { elite: 1 }, 대형: { type: 'heavy' }, 보스: { type: 'giant', boss: true }, 황금체: { type: 'gold', boss: true }, 상자: { type: 'crate', boss: true, cr: { t: 99, id: 1 } } };
  const dealt = (wt, kind, mob) => {   // 같은 시드로 적 하나를 3초 때린 피해
    const S = game(11), w = put(wt, 2, 20);
    if (mob && mob.p != null) w.parts[0] = { id: 'mob', g: mob.p };
    if (mob && mob.a != null) w.augs[0] = { id: 'a_mob', g: mob.a };
    Core.dirty(w); S.hp = S.maxHp = 1e9; S.spawnAcc = -1e9; S.nextBoss = 1e9;
    const e = foe2(250, 330, Object.assign({ hp: 1e9, maxHp: 1e9 }, KINDS[kind]));
    for (let i = 0; i < 180; i++) { S.hp = S.maxHp; Core.step(1 / 60); }
    return 1e9 - e.hp;
  };
  assert(Core.PARTS.mob && Core.AUGS.a_mob && Core.AUGS.a_mob.for === 'all', '소탕 모듈, 제압 사격');
  for (const wt of ['blaster', 'acid']) {
    const pm = Core.PARTS.mob.v[2] / 100, am = Core.AUGS.a_mob.v[1] / 100, aw = 1 + Core.AUGS.a_mob.w[1] / 100;   // aw: 둘째 옵션 공격력은 모든 적에게
    for (const kind in KINDS) {
      const d0 = dealt(wt, kind), d1 = dealt(wt, kind, { p: 2 }), d2 = dealt(wt, kind, { a: 1 });
      assert(d0 > 0, `${wt} ${kind}: 피해 0`);
      const mob = kind === '일반' || kind === '정예', x1 = mob ? 1 + pm : 1, x2 = (mob ? 1 + am : 1) * aw;
      assert(Math.abs(d1 / d0 - x1) < 1e-6, `${wt} ${kind} 소탕 모듈: x${(d1 / d0).toFixed(4)} != x${x1}`);
      assert(Math.abs(d2 / d0 - x2) < 1e-6, `${wt} ${kind} 제압 사격: x${(d2 / d0).toFixed(4)} != x${x2}`);
    }
  }
  game(12); const wl = put('laser', 0, 0); wl.parts[0] = { id: 'mob', g: 3 }; wl.augs[0] = { id: 'a_mob', g: 3 }; Core.dirty(wl);
  assert(Math.abs(Core.stats(wl).mobPct - (Core.PARTS.mob.v[3] + Core.AUGS.a_mob.v[3]) / 100) < 1e-9, '파츠와 증강이 더해진다');
  ok('일반 적 추가 피해(소탕 모듈, 제압 사격): 일반 적·정예 x(1+v), 보스·대형·황금체·보급 상자 그대로 (블래스터 탄, 산성 방울)');
}
/* T15c. 천칭 전투 거래 8개 (장기전, 거인 사냥꾼, 소탕전, 벼랑 끝, 외길, 비만화, 불굴, 예열) */
{
  const P = Core.PACT, near = (a, b, m) => assert(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} != ${b}`);
  const take = (id) => { Core.S.pendingPact = [id]; assert(Core.choosePact(0).ok, id); };
  for (const id of ['long', 'giant', 'sweep', 'brink', 'path', 'fat', 'grit', 'warm']) assert(Core.PACTS[id] && Core.PACT_IDS.indexOf(id) >= 0, id);
  assert(Core.PACT_IDS.length >= 20); assert.strictEqual(Core.PACTS.glass.name, '배수진');
  // 장기전: x0.75, 웨이브를 막을 때마다 +3% (연결 모드), 예전 방식은 PREP.span 초마다
  {
    let S = game(21); const w = put('blaster', 0, 10), d0 = Core.stats(w).dmg; take('long');
    near(Core.stats(w).dmg, d0 * P.longBase, '장기전 받는 순간');
    S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9;
    for (let t = 0; t < Core.PREP.span * 3 + 1; t += 1 / 30) { Core.step(1 / 30); S.hp = S.maxHp; }
    near(Core.stats(w).dmg, d0 * (P.longBase + P.longStep * 3), '장기전 예전 방식 270초 = 3');
    Core.seed(22); Core.test.newGame({ god: true }, 520, 'pipe'); S = Core.S; const wp = S.slots[0], dp = Core.stats(wp).dmg; take('long');
    let cleared = 0; const t1 = S.t + 2000;
    while (cleared < 2 && S.t < t1) { const was = S.prep.phase; Core.step(1 / 30); if (S.pendingAug) Core.skipAug(true); if (S.pendingPact) Core.skipPact(); if (was === 'wave' && S.prep.phase === 'rest') { cleared++; Core.prepGo(); } }
    assert.strictEqual(S.longK, 2, '막은 웨이브 2'); near(Core.stats(wp).dmg, dp * (P.longBase + 2 * P.longStep), '장기전 2웨이브');
    near(Core.longMul(), P.longBase + 2 * P.longStep, 'longMul');
  }
  // 거인 사냥꾼 / 소탕전: 적 종류별 피해 (T15b 와 같은 장면)
  {
    const KINDS = { 일반: {}, 정예: { elite: 1 }, 대형: { type: 'heavy' }, 보스: { type: 'giant', boss: true }, 황금체: { type: 'gold', boss: true }, 상자: { type: 'crate', boss: true, cr: { t: 99, id: 1 } } };
    const dealt = (wt, kind, pacts) => {
      const S = game(11), w = put(wt, 2, 20); S.pacts = pacts.slice(); Core.dirty(w);
      S.hp = S.maxHp = 1e9; S.spawnAcc = -1e9; S.nextBoss = 1e9;
      const e = foe2(250, 330, Object.assign({ hp: 1e9, maxHp: 1e9 }, KINDS[kind]));
      for (let i = 0; i < 180; i++) { S.hp = S.maxHp; Core.step(1 / 60); }
      return 1e9 - e.hp;
    };
    for (const wt of ['blaster', 'acid']) for (const kind in KINDS) {
      const mob = kind === '일반' || kind === '정예', d0 = dealt(wt, kind, []);
      near(dealt(wt, kind, ['giant']) / d0, mob ? P.giantMob : P.giantBoss, `${wt} ${kind} 거인 사냥꾼`);
      near(dealt(wt, kind, ['sweep']) / d0, mob ? P.sweepMob : 1, `${wt} ${kind} 소탕전`);
    }
    const S = game(12), hp = (type, pacts) => { S.pacts = pacts; const e = Core.spawn(type, 2); S.enemies.pop(); return e.maxHp; };
    for (const type of ['basic', 'heavy', 'giant', 'gold', 'scale', 'crate']) {
      const boss = !!Core.ENEMIES[type].boss && type !== 'crate';
      near(hp(type, ['sweep']) / hp(type, []), boss ? P.sweepHp : 1, `소탕전 ${type} 체력`);
    }
  }
  // 벼랑 끝: 체력 40% 아래에서 x(brinkDmg), 회복 절반
  {
    const S = game(23), w = put('blaster', 0, 10), d0 = Core.stats(w).dmg; S.spawnAcc = -1e9; S.nextBoss = 1e9; take('brink');
    S.hp = S.maxHp * (P.brinkHp + 0.1); Core.step(1 / 60); near(Core.stats(w).dmg, d0, '벼랑 끝 문턱 위');
    S.hp = S.maxHp * (P.brinkHp - 0.01); Core.step(1 / 60); near(Core.stats(w).dmg, d0 * P.brinkDmg, '벼랑 끝 문턱 아래');
    const regen = (pacts) => { const T = game(24); T.spawnAcc = -1e9; T.nextBoss = 1e9; T.slots[2] = null; T.base.augs[0] = { id: 'h_repair', g: 3 }; Core.setState(T); T.pacts = pacts; Core.dirty(T.base); T.base._s = null; T.hp = T.maxHp * 0.2; const h0 = T.hp; for (let i = 0; i < 60; i++) Core.step(1 / 60); return T.hp - h0; };
    const r0 = regen([]), r1 = regen(['brink']); assert(r0 > 0); near(r1 / r0, P.brinkHeal, '벼랑 끝 초당 회복');
  }
  // 외길: 강화가 가장 높은 무기 x(pathTop), 나머지 x(pathRest), 같으면 왼쪽, 강화가 바뀌면 따라 바뀜
  {
    const S = game(25); S.slots[2] = null; S.spawnAcc = -1e9; S.nextBoss = 1e9;
    const a = put('blaster', 0, 30), b = put('laser', 1, 30), c = put('rail', 3, 10), base = [a, b, c].map(w => Core.stats(w).dmg);
    take('path'); Core.step(1 / 60);
    assert.strictEqual(Core.pathW(), a, '같으면 왼쪽');
    near(Core.stats(a).dmg, base[0] * P.pathTop, '외길 대상'); near(Core.stats(b).dmg, base[1] * P.pathRest, '외길 나머지'); near(Core.stats(c).dmg, base[2] * P.pathRest, '외길 나머지 2');
    b.lv = 31; Core.dirty(b); Core.step(1 / 60); assert.strictEqual(Core.pathW(), b, '강화가 바뀌면 대상도');
    near(Core.stats(a).dmg, base[0] * P.pathRest, '옛 대상은 나머지');
    c.lv = 60; Core.evolve(3, 0); Core.step(1 / 60); assert.strictEqual(Core.pathW(), c, '진화한 무기도 단계로 견줌');
  }
  // 비만화: 이후 등장하는 적 이동 속도 x0.8, 체력 x1.25 (보스 포함, 속전속결과 같은 범위)
  {
    const S = game(26), one = (type, pacts) => { S.pacts = pacts; const e = Core.spawn(type, 2); S.enemies.pop(); return e; };
    for (const type of ['basic', 'runner', 'heavy', 'giant']) {
      const e0 = one(type, []), e1 = one(type, ['fat']);
      near(e1.speed / e0.speed, P.fatSpd, `비만화 ${type} 속도`); near(e1.maxHp / e0.maxHp, P.fatHp, `비만화 ${type} 체력`);
    }
  }
  // 불굴: 실패마다 +3%p, 성공하면 0, 무기·기지가 함께, 비용 +25% (올림)
  {
    const S = game(27); const w = put('blaster', 0, 45); S.gold = 1e12;
    const r0 = Core.upgradeInfo(w).rate, c0 = Core.upgradeInfo(w).cost; take('grit');
    assert.strictEqual(Core.upgradeInfo(w).cost, Math.round(c0 * P.gritCost), '불굴 비용');
    let fails = 0, sawReset = false, lv = w.lv;
    for (let i = 0; i < 400 && !sawReset; i++) {
      const before = S.grit || 0, r = Core.upgrade(0); if (S.pendingAug) Core.skipAug(true);
      if (r.success) { assert.strictEqual(S.grit, 0, '성공하면 0'); if (before > 0) sawReset = true; w.lv = lv; Core.dirty(w); }
      else { assert.strictEqual(S.grit, before + 1, '실패마다 +1'); fails++; near(Core.upgradeInfo(w).rate, Math.min(1, r0 + P.gritSucc * S.grit), '쌓인 성공률'); }
    }
    assert(fails > 0 && sawReset, '실패와 성공을 모두 봄');
    S.grit = 2; S.base.lv = 90; const rb = Core.upgradeInfo(S.base).rate; S.pacts = []; near(rb - Core.upgradeInfo(S.base).rate, 2 * P.gritSucc, '기지 강화도 같은 값');
  }
  // 예열: 공속 x1.4, 웨이브 시작 15초(예전 방식은 웨이브 길이의 1/6) 동안 쏘지 않음
  {
    let S = game(28); const w = put('blaster', 0, 10), cd0 = Core.stats(w).cd; take('warm'); near(Core.stats(w).cd, cd0 / P.warmRate, '예열 공속');
    Core.seed(29); Core.test.newGame({ god: true }, 520, 'pipe'); S = Core.S; take('warm');
    const shots = []; let t0 = null;
    for (let i = 0; i < 30 * 40; i++) {
      Core.step(1 / 30); if (S.pendingAug) Core.skipAug(true);
      if (t0 == null && S.wave) t0 = S.wave.t0;
      const on = S.warmOn; shots.push([S.wt - (S.wave ? S.wave.t0 : 0), on]);
    }
    assert(shots.some(([t, on]) => on && t < 15) && !shots.some(([t, on]) => on && t >= 15 + 1e-6), '연결 모드 15초 동안 꺼짐');
    // 꺼진 동안 무기 쿨다운이 줄지 않는다
    Core.seed(30); Core.test.newGame({ god: true }, 520, 'pipe'); S = Core.S; take('warm'); Core.step(1 / 30); for (const x of S.slots) x.cd = 0.5;
    for (let i = 0; i < 30 * 5; i++) Core.step(1 / 30);
    assert(S.warmOn && S.slots.every(x => x.cd === 0.5), '예열 중에는 쏘지 않음');
    let S2 = game(31); take('warm'); S2.spawnAcc = -1e9; let seenOff = false;
    for (let i = 0; i < 30 * 45; i++) { Core.step(1 / 30); if (S2.wave && S2.wt - S2.wave.t0 < Core.CFG.waveT * P.warmOld - 0.05) assert(S2.warmOn || S2.wt - S2.wave.t0 < 0.05, '예전 방식 1/6'); if (S2.wave && S2.wt - S2.wave.t0 > Core.CFG.waveT * P.warmOld + 0.05) { assert(!S2.warmOn, '예전 방식 1/6 뒤 켜짐'); seenOff = true; } }
    assert(seenOff);
  }
  ok('천칭 전투 거래 8개: 장기전(x0.75 + 3%/막은 웨이브), 거인 사냥꾼, 소탕전(보스 체력, 상자 제외), 벼랑 끝(40%, 회복 절반), 외길(대상·나머지·따라 바뀜), 비만화, 불굴(쌓임·초기화·비용), 예열(공속, 15초·1/6 꺼짐)');
}
/* T15d. 천칭 재화·보상 거래 4개 (이자, 대출, 보급 독점, 행운의 동전) */
{
  const P = Core.PACT, near = (a, b, m) => assert(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} != ${b}`);
  const take = (id) => { Core.S.pendingPact = [id]; const r = Core.choosePact(0); assert(r.ok, id); return r; };
  for (const id of ['interest', 'loan', 'supply', 'coin']) assert(Core.PACTS[id] && Core.PACT_IDS.indexOf(id) >= 0, id);
  assert(Core.PACT_IDS.length >= 24);
  const pipe = (seed) => { Core.seed(seed); Core.test.newGame({ god: true }, 520, 'pipe'); return Core.S; };
  // 처치 재화: 이자 x0.9, 대출 x0.7 (같이면 곱)
  const killGold = (pacts) => { const S = game(41); S.pacts = pacts; S.spawnAcc = -1e9; const e = Core.spawn('basic', 2); const g0 = S.gold; Core.kill(e); return S.gold - g0; };
  const k0 = killGold([]); assert(k0 > 0);
  near(killGold(['interest']) / k0, P.intrKill, '이자 처치 재화'); near(killGold(['loan']) / k0, P.loanKill, '대출 처치 재화');
  near(killGold(['interest', 'loan']) / k0, P.intrKill * P.loanKill, '이자+대출');
  // 이자: 웨이브를 막으면 가진 재화의 10%, 한 번에 waveGold() x0.5 까지
  {
    const clear = (G, pact) => {
      const S = pipe(42); if (pact) take('interest'); Core.step(1 / 30);
      S.wave.bq = []; S.pendingBoss = null; S.wt = S.wave.t0 + Core.PREP.spawnT + 1; S.enemies = []; S.gold = 999; S.bank = G;   // 원금은 통장 재화 (T48): 지갑의 999 는 안 셈, 이자는 통장에 붙음
      const cap = Core.waveGold() * P.intrCap; Core.step(1 / 30);
      assert.strictEqual(S.prep.phase, 'rest');
      return { got: S.intr ? S.intr.v : S.bank - G, gold: S.gold, cap, S };
    };
    const iv = Math.floor(500 * P.intrRate);
    const a = clear(500, true); assert(a.S.bank === 500 + iv && a.S.intr.g === 0, '이자는 통장에'); assert(a.cap > iv, '상한이 500의 이자보다 크다: ' + a.cap); near(a.got, iv, '이자'); assert(a.S.intr && a.S.intr.v === iv && a.S.intr.n === a.S.wn, '알림 값');
    const b = clear(1e7, true); near(b.got, Math.floor(b.cap), '이자 상한');
    const c = clear(1000, false); assert(c.got === 0 && !c.S.intr, '거래가 없으면 이자 없음');
    assert(a.gold === 999, '이자는 지갑에 안 붙음');
    // 통장 넣기·빼기 (T48): 정비 때만, 가진 만큼만
    const S = clear(500, true).S, g0 = S.gold, b0 = S.bank;
    assert(Core.bankOk(), '정비 때 됨');
    let r = Core.bankMove(1e9); assert(r.ok && S.gold === 0 && S.bank === b0 + g0, '넣기는 가진 만큼');
    r = Core.bankMove(-100); assert(r.ok && S.gold === 100 && S.bank === b0 + g0 - 100, '빼기');
    r = Core.bankMove(-1e12); assert(r.ok && S.bank === 0 && S.gold === g0 + b0, '빼기는 통장만큼');
    assert(!Core.bankMove(-5).ok, '빈 통장');
    // 통장은 최대 이자가 나오는 재화(full)까지만 차고 넘친 이자는 바로 재화로 (T73b)
    const F = Core.intrNext().full, CP = Core.intrNext().cap; assert(F === 4000 && CP === 1200, `통장의 끝 ${F} ${CP}`);
    S.gold = 9000; S.bank = 0; r = Core.bankMove(1e9); assert(r.ok && r.v === F && S.bank === F && S.gold === 9000 - F, '넣기는 가득까지');
    r = Core.bankMove(10); assert(!r.ok && r.reason === 'full' && S.bank === F, '가득이면 더 못 넣음'); assert(Core.intrNext().over === CP, '가득이면 이자가 모두 재화로');
    const pay = (G) => { const x = clear(G, true).S; return [x.bank, x.gold - 999, x.intr.v, x.intr.g].join(); };
    assert.strictEqual(pay(F), [F, CP, CP, CP].join(), '가득: 이자는 모두 재화로');
    assert.strictEqual(pay(3500), [F, 550, 1050, 550].join(), '넘침: 가득 채우고 나머지는 재화로');
    {   // 지난 이자 기록 (T73b-그림): 마지막 네 번, 기록을 남기기 전의 저장은 마지막 한 번부터
      const x = clear(500, true).S; assert.deepStrictEqual(Core.intrLog(), [x.intr], '한 번'); delete x.intrL; assert.deepStrictEqual(Core.intrLog(), [x.intr], '예전 저장');
      for (let i = 0; i < 6; i++) { Core.prepGo(); x.chOff = null; x.bank = 3500; if (x.prep.phase === 'rest') Core.prepGo(); x.prep.rdy = 0; Core.step(1 / 30); x.wave.bq = []; x.pendingBoss = null; x.wt = x.wave.t0 + Core.PREP.spawnT + 1; x.enemies = []; Core.step(1 / 30); x.chOff = null; }
      const L = Core.intrLog(); assert(L.length === Core.INTR_N && L[L.length - 1] === x.intr && L.every((r, i) => (!i || r.n > L[i - 1].n) && r.v === 1050 && r.g === 550), '네 번까지 ' + JSON.stringify(L));
    }
    assert.strictEqual(pay(3000), [3900, 0, 900, 0].join(), '안 넘침'); assert.strictEqual(pay(0), '0,0,0,0', '빈 통장');
    {   // 예전 저장: 끝보다 많이 든 통장은 그대로 이어지고, 빼는 것은 되고 넣는 것은 안 되며, 다음 이자 때 넘친 몫이 재화로
      const O = clear(500, true).S, J = JSON.parse(JSON.stringify(O)); J.bank = 4420; J.gold = 100; delete J.intr; Core.setState(J); const T = Core.S;
      assert(T.bank === 4420 && T.gold === 100 && Core.intrNext().v === CP, '예전 저장의 통장 그대로'); assert(!Core.bankMove(50).ok && T.bank === 4420, '넣기 안 됨');
      const q = Core.intrNext(); assert(q.over === CP, '미리 보기'); assert.strictEqual(pay(4420), [F, CP + 420, CP, CP + 420].join(), '예전 저장의 넘친 원금도 재화로');
    }
    Core.setState(S); S.gold = 300; S.bank = 0;
    Core.bankMove(300); Core.prepGo(); assert(!Core.bankOk() && !Core.bankMove(-10).ok && S.bank === 300, '웨이브 중에는 못 함');
  }
  // 대출: 받는 순간 재화 loanG
  {
    const S = pipe(44); S.gold = 0; const want = P.loanG;
    const r = take('loan'); near(S.gold, Math.round(want), '대출 재화'); assert.strictEqual(r.gold, S.gold); assert.strictEqual(S.loanG, S.gold);
  }
  // 보스 보상: 황금 티켓 4% / 동전 15%, 보급 독점은 파츠 대신 조각 (티켓 그대로), 동전은 한 번 뽑기 (최소 희귀)
  {
    const roll = (pacts, N) => { const S = pipe(45); S.pacts = pacts; const c = { t: 0, s: 0, p: 0, r: 0, sn: 0 }; for (let i = 0; i < N; i++) { const d = Core.bossDrop(); if (d.kind === 't') c.t++; else if (d.kind === 's') { c.s++; c.sn += d.n; } else { c.p++; assert(d.g >= 1, '최소 희귀'); if (d.g === 1) c.r++; } } return c; };
    const N = 6000, c0 = roll([], N), cc = roll(['coin'], N), cs = roll(['supply'], N), cb = roll(['supply', 'coin'], N);
    assert(Math.abs(c0.t / N - 0.04) < 0.012 && Math.abs(cc.t / N - P.coinTicket) < 0.02, `티켓 ${c0.t / N} ${cc.t / N}`);
    assert(c0.r / c0.p < 0.8 && cc.r / cc.p > 0.86, `희귀 비율 ${c0.r / c0.p} ${cc.r / cc.p}`);
    assert(cs.s === 0 && cs.p > 0 && Math.abs(cs.t / N - 0.04) < 0.012, '보급 독점 (T47g): 보스 보상은 그대로');
    assert(cb.s === 0 && Math.abs(cb.t / N - P.coinTicket) < 0.02, '보급 독점 + 동전: 동전 티켓 확률');
  }
  // 보급 독점: 등장 가능한 웨이브마다 상자 (거래가 없으면 25%)
  {
    const cnt = (pacts) => { const S = pipe(47); S.pacts = pacts; let n = 0, m = 0, k = 0; for (let i = 0; i < 40; i++) { Core.startWave(); if (S.wn >= 2) { m++; const c = S.crF ? S.crF.length : S.crQ > 0 ? 1 : 0; if (c) n++; k += c; } } return [n, m, k]; };
    const [a, m, ak] = cnt(['supply']), [b] = cnt([]); assert(a === m && ak === m * P.supplyN && b < m * 0.5, `상자 ${a}/${m} (${ak}) ${b}`);
    { const S = pipe(49); Core.shopRoll(true); const c0 = Core.shopPrice(0); S.pacts = ['supply']; assert.strictEqual(Core.shopPrice(0), Math.round(c0 * P.supplyCost), '보급 독점: 상점 가격'); }
    const S = game(48); S.pacts = ['supply']; S.t = 600; S.wEnd = 600; S.nextBoss = 600; S.wn = 5; Core.startWave(); assert(S.wave.boss && S.crQ > 0, '예전 방식 보스 웨이브에도');
  }
  ok('천칭 재화·보상 거래 4개: 이자(30%, 웨이브 재화 x1.2 상한, 처치 x0.9), 대출(재화 4500, 처치 x0.7), 보급 독점(웨이브마다 상자 둘, 상점 가격 +, T47g), 행운의 동전(티켓, 한 번 뽑기)');
}
/* T15e. 천칭 판 거래 2개 (굵은 물길, 병주고 약주고) */
{
  const take = (id) => { Core.S.pendingPact = [id]; const r = Core.choosePact(0); assert(r.ok, id); return r; };
  for (const id of ['thick', 'mixed']) assert(Core.PACTS[id] && Core.PACT_IDS.indexOf(id) >= 0, id);
  assert.strictEqual(Core.PACT_IDS.length, 28);   // T17l 에서 판 거래 2개 더
  const pipe = (seed) => { Core.seed(seed); Core.test.newGame({ god: true }, 520, 'pipe'); return Core.S; };
  const clearWave = (S) => { Core.step(1 / 30); S.wave.bq = []; S.pendingBoss = null; S.wt = S.wave.t0 + Core.PREP.spawnT + 1; S.enemies = []; Core.step(1 / 30); assert.strictEqual(S.prep.phase, 'rest'); S.chOff = null; assert(Core.prepGo()); };
  // 굵은 물길: 3개부터 쏘고 3개 보통, 하나마다 +40% (거래가 없으면 1개 50%, 하나마다 +25%)
  {
    const S = pipe(51);
    assert.deepStrictEqual([0, 1, 2, 3, 4, 5].map(Core.pipeRate), [0, 0.5, 0.75, 1, 1.25, 1.5]); assert.strictEqual(Core.pipeP().need, 1);
    take('thick');
    assert.strictEqual(Core.pipeP().need, 3);
    const r = [0, 1, 2, 3, 4, 5].map(Core.pipeRate), st = Core.PIPE_THICK.step; [0, 0, 0, 1, 1 + st, 1 + 2 * st].forEach((v, i) => assert(Math.abs(r[i] - v) < 1e-9, `굵은 물길 ${i}개: ${r[i]}`));
    // 실제로 2개면 안 쏘고 3개면 쏜다: 0번 무기 열의 위 칸들만 그 무기 블록, 나머지는 장착하지 않은 무기 블록
    const b = S.m3, N = b.C, t0 = S.slots[0].type;
    for (let i = 1; i < N; i++) S.slots[i] = null;
    const oth = Core.WEAPON_IDS.find((t) => t !== t0);
    for (let i = 0; i < b.g.length; i++) b.g[i] = { s: oth, id: 7000 + i };
    b.g[0] = { s: t0, id: 7100 }; b.g[N] = { s: t0, id: 7101 };
    Core.step(1 / 30); S.spawnAcc = -1e9; S.wave.bq = []; S.pendingBoss = null; S.enemies = [];
    const w = S.slots[0], shots = () => w.n || 0;
    const run = (sec) => { for (let i = 0; i < 30 * sec; i++) { if (!S.enemies.some((e) => !e.dead)) { const e = Core.spawn('basic', 0); e.y = 300; e.hp = e.maxHp = 1e12; } Core.step(1 / 30); } };
    assert.strictEqual(Core.pipeLinks()[0][0], 2);
    const n0 = shots(); run(4); assert.strictEqual(shots(), n0, '2개면 쏘지 않는다');
    b.g[2 * N] = { s: t0, id: 7102 }; assert.strictEqual(Core.pipeLinks()[0][0], 3);
    run(4); assert(shots() > n0, '3개면 쏜다');
  }
  // 병주고 약주고: 다음 웨이브의 새 판에 만능(황금) 2개, 돌 2개 (돌은 0행이 아니고 황금과 겹치지 않음). 웨이브 동안 남고 정비 뒤 새 판에 다시
  {
    const S = pipe(52); take('mixed');
    for (let k = 0; k < 6; k++) {
      clearWave(S);
      const b = S.m3, gold = b.g.filter((o) => o.s === 'gold'), st = b.g.map((o, i) => o.st ? i : -1).filter((i) => i >= 0);
      assert.strictEqual(gold.length, Core.PACT.mixGold, '만능'); assert.strictEqual(st.length, Core.PACT.mixStone, '돌');
      assert(st.every((i) => i >= b.C && b.g[i].s !== 'gold'), '돌은 0행 밖, 황금과 겹치지 않음');
      for (let i = 0; i < 30 * 3; i++) Core.step(1 / 30);
      assert(b.g.filter((o) => o.st).length >= Core.PACT.mixStone && b.g.filter((o) => o.s === 'gold').length >= Core.PACT.mixGold, '웨이브 동안 남음');
    }
    // 만능 블록은 어느 무기 줄에나 이어진다
    const b = S.m3, N = b.C, t0 = S.slots[0].type, oth = Core.WEAPON_IDS.find((t) => S.slots.every((w) => !w || w.type !== t));
    for (let i = 0; i < b.g.length; i++) b.g[i] = { s: oth, id: 7200 + i };
    b.g[0] = { s: 'gold', id: 7300 }; b.g[N] = { s: t0, id: 7301 }; assert.strictEqual(Core.pipeLinks()[0][0], 2, '만능 블록으로 이어짐');
    // 거래가 없으면 새 판에 없다
    const S2 = pipe(53); clearWave(S2);
    assert(!S2.m3.g.some((o) => o.st || o.s === 'gold'), '거래 없으면 없음');
  }
  ok('천칭 판 거래 2개: 굵은 물길(2개 이하 안 쏨, 3개 보통, 하나마다 +PIPE_THICK.step), 병주고 약주고(웨이브 시작 때 만능·돌 PACT 수, 0행에 돌 없음)');
}
/* T17l. 판 옵션: 기지 파츠 연장관·만능 주형·정화 필터, 기지 증강 수맥, 거래 급류·고집 불통 */
{
  const near = (a, b, m) => assert(Math.abs(a - b) < 1e-9, `${m}: ${a} / ${b}`);
  const take = (id) => { Core.S.pendingPact = [id]; assert(Core.choosePact(0).ok, id); };
  const pipe = (seed) => { Core.seed(seed); Core.test.newGame({ god: true }, 520, 'pipe'); return Core.S; };
  const setB = (S, parts, augs) => { S.base.parts = [null, null, null, null].map((_, i) => parts[i] || null); S.base.augs = [null, null, null].map((_, i) => augs[i] || null); Core.bdirty(); };
  const clearWave = (S) => { S.wave.bq = []; S.pendingBoss = null; S.prep.rdy = 0; S.wt = S.wave.t0 + Core.PREP.spawnT + 1; S.enemies = []; Core.step(1 / 30); assert.strictEqual(S.prep.phase, 'rest'); assert(Core.prepGo()); };
  for (const id of ['rapid', 'gate', 'thick', 'mixed']) assert(Core.PACTS[id].board, id);
  // 판 항목은 연결 모드에서만 나온다 (예전 방식: 거래 제안, 보스 보상 파츠, 증강)
  {
    Core.seed(61); Core.newGame(520); const S = Core.S; const board = (id) => (Core.PARTS[id] || Core.AUGS[id] || Core.PACTS[id]).board;
    for (let k = 0; k < 300; k++) { const it = Core.bossDrop(); if (it.kind === 'p') assert(!board(it.id), '예전 방식 파츠 ' + it.id); }
    for (let k = 0; k < 200; k++) { S.pacts = []; S.pendingPact = null; Core.offerPact(); assert(S.pendingPact.every((id) => !board(id)), '예전 방식 거래'); }
    const S2 = pipe(62); let seen = new Set();
    for (let k = 0; k < 400; k++) { S2.pacts = []; S2.pendingPact = null; Core.offerPact(); S2.pendingPact.forEach((id) => seen.add(id)); const it = Core.bossDrop(); if (it.kind === 'p') seen.add(it.id); }
    for (const id of ['rapid', 'gate', 'ext', 'mold', 'filter']) assert(seen.has(id), '연결 모드에는 나옴 ' + id);
  }
  // 연장관·정화 필터 (2026-12-20): 일반·희귀. 일반 2개, 희귀 1개부터 감소 없음 · 블록 지속 -50% / 희귀는 안 생김 · 물길 잔류 2/8초
  {
    const S = pipe(63); setB(S, [{ id: 'ext', g: 3 }, { id: 'filter', g: 0 }], []);
    const st = 0.25 + Core.PARTS.ext.v[3] / 100, r = [1, 2, 3, 4].map(Core.pipeRate);
    near(r[0], 0.5, '1개'); near(r[1], Math.max(1, 0.5 + st), '2개 감소 없음'); near(r[2], 0.5 + 2 * st, '3개'); near(r[3], 0.5 + 3 * st, '4개');
    near(Core.bstats().blkCut, 0.5, '일반 지속 -50%');
    setB(S, [{ id: 'filter', g: 1 }], []); near(Core.pipeRate(1), 1, '희귀: 1개 보통'); near(Core.pipeRate(2), 1, '희귀: 2개 보통'); near(Core.pipeRate(4), 1.25, '4개 그대로'); near(Core.bstats().blkCut, 1, '희귀: 안 생김');
    assert(Core.PARTS.filter.one && Core.PARTS.filter.max === 1, '하나만, 일반·희귀');
    const T = Core.PARTS.filter.x[1], w = S.slots[0];
    near(Core.linkRate(w, 5, 0.1), 1.5, '잔류: 5개'); near(Core.linkRate(w, 0, T - 0.2), 1.5, '잔류: 끊겨도 유지'); near(Core.linkRate(w, 0, 0.3), 0, '잔류: 시간이 다 되면 0');
    setB(S, [{ id: 'filter', g: 1 }], []);
    take('thick'); assert.strictEqual(Core.pipeRate(2), 0, '굵은 물길: 3개 미만은 그대로 안 쏨'); near(Core.pipeRate(3), 1, '굵은 물길: 효과 없음');
    const S2 = pipe(64); setB(S2, [{ id: 'filter', g: 0 }], []);
    Core.step(1 / 30); S2.prep.rdy = 0; S2.wave.bq = []; Core.test.boss('corrode'); let t = 0;
    while (Core.rustAt(S2.m3) < 0 && t < 20) { Core.step(1 / 30); t += 1 / 30; }
    const i = Core.rustAt(S2.m3); assert(i >= 0, '부식 블록'); assert(Math.abs(S2.m3.g[i].ru - Core.RUST.dur * 0.5) < 0.05, '지속 x0.5 ' + S2.m3.g[i].ru);
    const S3 = pipe(66); setB(S3, [{ id: 'filter', g: 1 }], []);
    Core.step(1 / 30); S3.prep.rdy = 0; S3.wave.bq = []; Core.test.boss('corrode'); t = 0;
    while (t < 25) { Core.step(1 / 30); t += 1 / 30; assert(Core.rustAt(S3.m3) < 0 && Core.rustWarnAt(S3.m3) < 0, '희귀: 부식 블록 안 생김'); }
  }
  // 만능 주형: 새 판에 황금 블록 (전설 3개), 병주고 약주고와 함께면 합
  {
    const S = pipe(65); setB(S, [{ id: 'mold', g: 3 }], []); Core.step(1 / 30);
    clearWave(S); assert.strictEqual(S.m3.g.filter((o) => o.s === 'gold').length, Core.PARTS.mold.v[3], '전설 블록 수');
    take('mixed'); clearWave(S); assert.strictEqual(S.m3.g.filter((o) => o.s === 'gold').length, Core.PACT.mixGold + Core.PARTS.mold.v[3], '병주고 약주고 + 전설');
  }
  // 수맥(T33m 기지 파츠): 웨이브 중 켜진 무기들이 이은 블록 합 하나마다 공격력 +v% (영웅), 정비 때는 0
  {
    const S = pipe(66); const w = S.slots[0]; const d0 = Core.stats(w).dmg; setB(S, [{ id: 'bvein', g: 2 }], []);
    Core.step(1 / 30); Core.step(1 / 30);
    const L = Core.pipeLinks(); let n = 0; for (const q of L) if (q[0] >= 1) n += q[0];
    assert(n > 0 && S.veinN === n, '합 ' + n + ' / ' + S.veinN); near(Core.stats(w).dmg, d0 * (1 + Core.PARTS.bvein.v[2] / 100 * n), '공격력');
    clearWave(S); S.prep.phase = 'rest'; Core.step(1 / 30); assert.strictEqual(S.veinN, 0, '정비 때 0');
  }
  // 고집 불통: 준비 시간 +30초, 더하는 몫 x2 (굵은 물길과 함께면 +80%p), 준비 뒤 판을 못 옮김
  {
    const S = pipe(67), r0 = Core.PREP.ready; Core.PREP.ready = Core.PREP.ready0 = 3; take('gate');
    Core.step(1 / 60); assert(S.prep.rdy > 32.9, '준비 33초 ' + S.prep.rdy);
    near(Core.pipeRate(3), 0.5 + 2 * 0.5, '3개 150%');
    const b = S.m3; assert(Core.m3Swap(5, 10).ok && !Core.gateLock(), '준비 중에는 옮김');
    S.prep.rdy = 0.001; Core.step(1 / 60); assert(Core.gateLock(), '잠김');
    const r = Core.m3Swap(5, 10); assert(!r.ok && r.gate, '준비 뒤에는 못 옮김');
    take('thick'); near(Core.pipeRate(4), 1 + Core.PIPE_THICK.step * Core.PACT.gateStep, '굵은 물길과 함께 4개');
    S.prep.rdy = 0; S.wave.bq = []; S.pendingBoss = null; S.wt = S.wave.t0 + Core.PREP.spawnT + 1; S.enemies = []; Core.step(1 / 30); assert(Core.prepGo());
    assert(!Core.gateLock() && S.prep.rdy > 32.9, '다음 웨이브도 준비 33초'); Core.PREP.ready = Core.PREP.ready0 = r0;
  }
  // 급류: 피해 x1.25, 웨이브 중(준비 뒤) rapidEvery 초마다 한 줄 예고, 4초 뒤 새 블록. 보스와 상관없다
  {
    const S = pipe(68); const w = S.slots[1]; const d0 = Core.stats(w).dmg; take('rapid'); near(Core.stats(w).dmg, d0 * Core.PACT.rapidDmg, '피해 x rapidDmg');
    Core.step(1 / 30); S.prep.rdy = 0; S.spawnAcc = -1e9; S.wave.bq = []; S.pendingBoss = null;
    const b = S.m3; let t = 0, at = -1, done = -1; b.ev.length = 0;
    while (t < 15) { Core.step(1 / 30); t += 1 / 30; S.spawnAcc = -1e9; S.enemies = S.enemies.filter((e) => e.cr); if (at < 0 && b.jw) { at = t; assert(b.jw.rp && b.jw.rows.length === 1, '한 줄'); } if (done < 0 && b.ev.some((e) => e.k === 'jumble')) done = t; }
    assert(Math.abs(at - Core.PACT.rapidEvery) < 0.1 && Math.abs(done - Core.PACT.rapidEvery - Core.AB_WARN) < 0.1, `예고 ${at.toFixed(2)}, 바뀜 ${done.toFixed(2)}`);
  }
}
ok('판 옵션 (T17l): 연결 모드에서만 나옴, 연장관·정화 필터 연결 수치와 보스 블록 지속, 만능 주형 황금 블록, 수맥 공격력, 고집 불통 준비 33초·x2·잠금, 급류 피해 x1.25·8초마다 한 줄');
// T79: 정화 필터가 보스 블록을 씻는 화면 사건. 희귀는 판에 아무것도 안 걸고 필터가 없을 때와 같은 간격으로 cast(w)만, 일반은 시간이 다 돼 풀릴 때만 w
{
  const run = (boss, g, T, kill) => {
    Core.seed(91); Core.test.newGame({ god: true }, 520, 'pipe'); const S = Core.S; S.base.parts = [g == null ? null : { id: 'filter', g }, null, null, null]; Core.bdirty();
    Core.step(1 / 30); S.prep.rdy = 0; S.wave.bq = []; S.spawnAcc = -1e9; S.pendingBoss = null; S.enemies = [];
    S.inv[0] = { kind: 'i', id: 'doll', g: 2, n: 1, u: 3, out: g === 1 ? 1 : 0 };   // 희귀 필터가 짚 인형보다 먼저: 인형이 안 닳는다
    const e = Core.spawn(boss, 2, 250, 60), b = S.m3, ids = b.g.map((o) => o.id).join(), out = { cast: [], end: [], hit: 0 }; e.hp = e.maxHp = 1e15; e.speed = 0; b.ev.length = 0;
    for (let t = 0; t < T; t += 1 / 30) {
      if (kill && b.g.some((o) => o.ru > 0 || o.sl > 0 || o.gh > 0)) { e.dead = true; S.enemies = []; S.wt = S.wave.t0; }
      S.spawnAcc = -1e9; Core.step(1 / 30);
      for (const v of b.ev) if (v.k === 'cast') out.cast.push([t, v.w || 0]); else if (/End$/.test(v.k)) out.end.push(v.w || 0);
      b.ev.length = 0; if (b.g.some((o) => o.ru != null || o.ruw != null || o.sl != null || o.gh != null || o.ghw != null)) out.hit++;
      if (kill && out.end.length) break;
    }
    assert.strictEqual(b.g.map((o) => o.id).join(), ids, '판은 그대로'); out.doll = S.inv[0] && S.inv[0].u; return out;
  };
  for (const boss of ['corrode', 'jammer', 'ghost']) {
    const a = run(boss, null, 40), r = run(boss, 1, 40), c = run(boss, 0, 40), k = run(boss, 0, 20, true), gap = (q) => q.cast[2][0] - q.cast[1][0];
    assert(a.cast.length >= 3 && a.cast.every((q) => !q[1]) && a.end.length && a.end.every((w) => !w), boss + ' 필터 없음: w 없음');
    assert(!r.hit && r.cast.every((q) => q[1] === 1) && !r.end.length && r.doll === 3, boss + ' 희귀: 안 걸리고 사건만, 인형 그대로');
    assert.strictEqual(r.cast.length, a.cast.length, boss + ' 희귀: 횟수'); assert(Math.abs(gap(r) - gap(a)) < 0.15, `${boss} 희귀 간격 ${gap(r)} / ${gap(a)}`);
    assert(c.hit && c.cast.every((q) => !q[1]) && c.end.length && c.end.every((w) => w === 1), boss + ' 일반: 풀릴 때 w');
    assert(k.end.length === 1 && !k.end[0], boss + ' 일반: 보스가 없어져 풀리면 w 없음');
  }
}
ok('정화 필터의 씻는 연출 사건 (T79): 희귀는 판을 안 건드리고 필터가 없을 때와 같은 간격, 짚 인형보다 먼저, 일반은 시간이 다 될 때만');
// T17d: 테스트 수치 조절. 바꾼 값이 실제로 먹고, 일반 게임은 기본값으로 돌아간다
{
  const T = Core.test;
  assert(Core.JUMBLE.every === 14 && Core.STONE.every === 11, '교란 14초, 석화 11초');
  Core.seed(71); T.newGame({ god: true }, 520, 'pipe'); const S = Core.S;
  assert(T.tune('SUMN.n', 6) === 6 && T.tune('WARN_T', 1) === 1 && T.tune('AB_FIRST', 2.2) === 2 && T.tune('GHOST.warn', 99) === 10, '간격에 맞춤, 범위 안');
  assert(Core.WARN_T === 1 && Core.JUMBLE.first === 2 && Core.GHOST.first === 2, '첫 능력은 모든 보스에');
  S.spawnAcc = -1e9; T.clear(); assert(T.boss('summon'), '소환체 부르기');
  const sw = () => S.enemies.filter((e) => e.type === 'swarm').length;
  let t = 0; while (!S.enemies.some((e) => e.type === 'summon' && e.y > 0) && t < 5) { Core.step(1 / 30); t += 1 / 30; }
  assert(Math.abs(t - 1) < 0.2, '등장 예고 1초 ' + t.toFixed(2));
  const t1 = S.t; while (!sw() && S.t - t1 < 5) Core.step(1 / 30);
  assert(sw() === 6 && Math.abs(S.t - t1 - 2) < 0.2, '첫 능력 2초 뒤 졸개 6 ' + sw() + ' ' + (S.t - t1).toFixed(2));
  T.tune('BAL.bossHp', 1); const hp1 = T.boss('giant') && S.pendingBoss; assert(hp1, '거대체');
  T.tuneReset(); assert(Core.WARN_T === 3 && Core.AB_WARN === 4 && Core.JUMBLE.first === 1.5 && Core.BAL.bossHp === 2.431, '모두 기본값으로');
  T.tune('JUMBLE.every', 20); T.tune('BAL.hpK', 200);
  Core.newGame(520); assert(Core.JUMBLE.every === 14 && Core.BAL.hpK === 520 && Core.test.tune('JUMBLE.every', 5) === null, '일반 게임은 기본값, 바꿀 수 없음');
}
ok('테스트 수치 조절: 간격·범위, 첫 능력·등장 예고·졸개 수가 실제로 먹음, 기본값 되돌리기, 일반 게임은 기본값');
{
  const P = Core.PREP, DT = 1 / 60; P.ready = P.ready0 = 3;
  for (const id of Core.WAVE_IDS) assert(Core.WAVES[id].desc, '웨이브 설명 ' + id);
  Core.seed(72); Core.test.newGame({ god: true }, 520, 'pipe'); const S = Core.S;
  Core.step(DT); assert(S.wave && S.prep.phase === 'wave' && S.prep.rdy > 2.9, '첫 웨이브도 준비 시간부터');
  for (let i = 0; i < 170; i++) Core.step(DT);
  assert(S.wt === 0 && !S.enemies.some((e) => !e.cr) && Core.playT() < 1e-9 && S.prep.rdy > 0, '준비 중: 적 없음, 웨이브 시계·플레이 시간 멈춤');
  for (let i = 0; i < 15; i++) Core.step(DT);
  assert(!(S.prep.rdy > 0) && S.wt > 0, '3초 뒤 시작');
  const clear = () => { S.wave.bq = []; S.pendingBoss = null; S.wt = S.wave.t0 + P.spawnT + 1; S.enemies = []; Core.step(DT); assert.strictEqual(S.prep.phase, 'rest'); };
  clear(); const pt = Core.playT(); S.snd = [];
  assert(Core.prepGo() && Math.abs(S.prep.rdy - 3) < 1e-9, '다음 웨이브: 준비 3초');
  assert(Core.readyGo() && !(S.prep.rdy > 0) && S.snd.includes('wave') && !Core.readyGo(), '바로 시작은 한 번');
  Core.step(DT); assert(S.wt > 0 && Math.abs(Core.playT() - pt - DT) < 1e-9, '바로 시작하면 곧장 웨이브 시계');
  clear(); Core.prepGo(); Core.readyScale(0.5); S.snd = [];   // 2배속: 게임 시간 6초 = 실제 3초
  const t0 = S.t; while (S.prep.rdy > 0) Core.step(DT);
  assert(Math.abs(S.t - t0 - 6) < DT * 1.5 && S.snd.filter((x) => x === 'tick').length === 2 && S.snd.includes('wave'), '배속과 상관없이 실제 3초, 초읽기 2번 ' + (S.t - t0).toFixed(2));
  Core.readyScale(1); const w0 = S.wave.t0; let bt = null;
  while (bt == null && S.wt - w0 < 60) { Core.step(1 / 30); if (S.pendingBoss) bt = S.wt - w0; for (const e of S.enemies) e.dead = true; }
  assert(Math.abs(bt + Core.WARN_T - P.bossAt) < 0.05, '보스 시각은 준비 뒤부터 45초 ' + bt);
}
ok('웨이브 앞 준비 시간 (T17e): 3초 실제 시간, 적·웨이브 시계·플레이 시간 멈춤, 바로 시작, 초읽기, 웨이브 설명');
{
  game(3); const S = Core.S; S.spawnAcc = -1e9;
  const a = put('blaster', 0, 1), b = put('pulse', 1, 1), l = put('laser', 2, 1), r = put('rail', 3, 1), r2 = put('rail', 4, 1);
  a.augs[0] = { id: 'b_frost', g: 0 }; b.augs[0] = { id: 'p_frost', g: 3 }; l.augs[0] = { id: 'l_burn', g: 3 }; r.augs[0] = { id: 'r_mark', g: 0 }; r2.augs[0] = { id: 'r_mark', g: 1 };
  for (const w of [a, b, l, r, r2]) { w.cd = 1e9; Core.dirty(w); }
  const sa = Core.stats(a), sb = Core.stats(b), sl = Core.stats(l), sr = Core.stats(r), sr2 = Core.stats(r2);
  for (const s of [sa, sb, sl, sr, sr2]) s.crit = 0;
  const e = foe2(250, 300), near = (x, y, what) => assert(Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y)), `${what}: ${x} != ${y}`);
  Core.hit(e, 1, sa); Core.hit(e, 1, sb);
  assert(Math.abs(e.slowPct - (1 - (1 - 0.62) * (1 - Core.AUGS.p_frost.v[3] / 100))) < 1e-9 && e.slowT === 1.5, '둔화: 무기끼리 곱 ' + e.slowPct);
  Core.hit(e, 1, sa); assert(Math.abs(e.slowPct - (1 - 0.38 * (1 - Core.AUGS.p_frost.v[3] / 100))) < 1e-9, '같은 무기는 겹치지 않음');
  const lb = Object.assign({}, sl, { w: a });   // 다른 무기에서 온 잔열 (가짜)
  Core.hit(e, 100, sl); Core.hit(e, 100, lb); assert(e.bn.length === 2 && Math.abs(e.burnDps - 2 * sl.dmg * sl.ign) < 1e-9, '화상: 무기마다 따로 더함');
  S.shells.push({ x0: 250, y0: 500, tx: e.x, ty: e.y, p: 0.99, dur: 0.01, st: Object.assign({}, sl, { nkB: 0.1 }), dmg: 1, R: 40, nuke: 1 }); Core.step(1 / 60); assert(e.bn.length === 3 && Math.abs(e.burnDps - sl.dmg * (2 * sl.ign + 0.1)) < 1e-9, '화상: 같은 무기라도 출처(핵탄두·발화 장치)마다 더함 (T39)');
  Core.hit(e, 1, sr); Core.hit(e, 1, sr2); assert(Math.abs(e.vulnPct - (Core.AUGS.r_mark.v[0] / 100 + Core.AUGS.r_mark.v[1] / 100)) < 1e-9, '취약: 무기마다 따로 더함 ' + e.vulnPct);
  { const z = foe2(150, 200), k1 = 33, k2 = 34; Core.stunE(z, 1, false, k1); Core.stunE(z, 1, true, k2); near(z.stunT, 1 + Math.exp(-((1 / Core.CC.C) ** 2)), '기절·얼림: 다른 출처는 시간을 더함 (내성은 그대로)', 1e-9); assert(z.ice, '얼림 기록이 있으면 언 상태');
    const t0 = z.stunT; Core.stunE(z, 0.5, false, k1); near(z.stunT, t0, '같은 출처는 더하지 않음 (남은 시간이 더 길면 그대로)', 1e-9);
    Core.step(1.2); assert(z.stunT > 0 && z.stunT < t0 - 1.1 && z.sn.length === 1 && z.ice, '앞 기록부터 흐름 ' + z.stunT); Core.step(1); assert(!(z.stunT > 0) && !z.ice, '다 흐르면 풀림'); }
  for (let i = 0; i < 300; i++) Core.step(1 / 60); assert(e.slowT === 0 && e.slowPct === 0 && e.vulnT === 0 && !e.bn.length && e.burnT === 0, '시간이 지나면 모두 풀림');
  a.parts = [{ id: 'frost', g: 3 }, { id: 'ramp', g: 3 }, { id: 'ramp', g: 2 }]; Core.dirty(a); const sa2 = Core.stats(a); sa2.crit = 0;
  assert(Math.abs(sa2.ramp - (Core.PARTS.ramp.v[3] + Core.PARTS.ramp.v[2]) / 100) < 1e-9, '과열 엔진은 더함');
  assert(!Core.PARTS.chill, '냉각수 탱크는 없음 (T39)');
  { const F = Core.PARTS.frost, b0 = Core.newWeapon('blaster'); b0.parts = [{ id: 'frost', g: 2 }, { id: 'frost', g: 3 }, null]; const s0 = Core.stats(b0);
    assert(Math.abs(s0.freeze - (1 - (1 - F.v[2] / 100) * (1 - F.v[3] / 100))) < 1e-9 && Math.abs(s0.frzAmp - (F.w[2] + F.w[3]) / 100) < 1e-9 && s0.slow === 0, '냉각탄: 얼림 확률은 따로 굴림, 얼림 시간은 더함, 둔화 없음');
    const fz = Object.assign({}, s0, { freeze: 1, crit: 0 }), z = foe2(350, 200); Core.hit(z, 1, fz); near(z.stunT, Core.FRZ_T * (1 + s0.frzAmp), '냉각탄: 얼림 시간 x(1+w)', 1e-9); assert(z.ice, '언 상태'); z.dead = true; }
  { const E = Core.PARTS.ember; l.parts = [{ id: 'ember', g: 3 }, null, null]; Core.dirty(l); const s1 = Core.stats(l); s1.crit = 0;
    assert(Math.abs(s1.ign - (Core.AUGS.l_burn.v[3] + E.v[3]) / 100) < 1e-9 && Math.abs(s1.burnAmp - E.w[3] / 100) < 1e-9, '발화 장치: 화상을 걸고 키움');
    const z = foe2(350, 250); Core.hit(z, 1, s1); near(z.burnDps, s1.dmg * s1.ign * (1 + s1.burnAmp), '발화 장치: 화상 피해 x(1+w)', 1e-9); near(z.burnT, 3 * (1 + s1.burnAmp), '발화 장치: 화상 시간 x(1+w)', 1e-9); z.dead = true; }
  S.inv[0] = { kind: 'p', id: 'gamble', g: 2 }; S.inv[1] = { kind: 'p', id: 'gamble', g: 3 };
  b.parts = [null, null, null]; Core.dirty(b);
  assert(Core.attachPart(0, 1).ok && Core.attachPart(1, 1).reason === 'one' && !Core.putPart(1, 1, 2) && Core.putPart(1, 1, 0) && b.parts[0].g === 3, '주사위: 한 무기에 하나 (같은 칸 맞바꿈은 됨)');
  S.base.parts = [{ id: 'wire', g: 3 }, { id: 'wire', g: 3 }, null, null]; S.base.augs = [{ id: 'h_shield', g: 3 }, { id: 'h_shield', g: 3 }, null]; Core.bdirty(); const bs = Core.bstats();   // T33m: 방패 발생기는 기지 증강
  { const HS = Core.AUGS.h_shield, WR = Core.PARTS.wire, a1 = 1 - HS.v[3] / 100, w1 = 1 - WR.v[3] / 100;   // 수치는 정의에서 (T47j 다음)
    assert(Math.abs(bs.shield - Math.min(0.6, 1 - a1 * a1)) < 1e-9 && Math.abs(bs.nearSlow - (1 - w1 * w1)) < 1e-9 && Math.abs(bs.hpPct - 2 * HS.w[3] / 100) < 1e-9, '방패 발생기·감속 철조망: 곱으로 겹침'); }
  S.base.parts = [null, null, null, null]; S.base.augs = [{ id: 'h_shield', g: 3 }, { id: 'h_shield', g: 3 }, { id: 'h_shield', g: 3 }]; Core.bdirty(); assert(Core.bstats().shield === 0.6, '방패 상한 60%');
}
ok('상태이상·겹침 (T17q, T39): 둔화 곱, 화상·취약 출처마다 더함, 기절·얼림 출처마다 시간 더함, 냉각탄 얼림·발화 장치 화상, 과열 엔진 합, 주사위 하나, 방패·철조망 곱');
/* 17. 도전 웨이브 (T11④ ①): 제안 규칙(연속 수·간격·30%), 난이도 n+2 와 웨이브 번호 n+3, 장기전·이자, 카드 10장, 조건 7개, 수치 조절 */
{
  const DT = 1 / 30, P = Core.PREP, C = Core.CHAL, T = Core.test, BAL_ = Core.BAL; P.ready = P.ready0 = 0;
  const pipe = (sd) => { Core.seed(sd); T.newGame({ god: true }, 520, 'pipe'); const S = Core.S; S.bossOnly = 'giant'; return S; };
  const toRest = (S, dmg) => {   // 이번 웨이브를 바로 막는다 (dmg: 받은 피해로 기록)
    if (!S.wave) Core.step(DT);
    assert.strictEqual(S.prep.phase, 'wave');
    if (dmg) S.wr.d += dmg;
    S.wave.bq = []; S.pendingBoss = null; S.wt = S.wave.t0 + (S.wave.sT || P.spawnT) + 1; S.enemies = []; Core.step(DT);
    assert.strictEqual(S.prep.phase, 'rest', '웨이브를 막음');
  };
  const cycle = (S, dmg) => { toRest(S, dmg); return S.chOff && !S.chOff.t ? S.chOff.c.slice() : null; };
  const next = () => { const r = Core.prepGo(); Core.chalAnswer(false); return r; };   // 제안이 있으면 물리고 다음 웨이브   // 막고, 제안이 떴으면 그 조건
  // (a) 제안 규칙: 피해 없이 막은 웨이브 3개 이상 이어지면 p, 바로 다음 정비에는 없음, 피해가 있으면 연속 수 0
  {
    C.p = 1; const S = pipe(101); const seq = [];
    const go = (dmg) => { const off = cycle(S, dmg); seq.push([S.chS, !!off]); if (off) { assert.strictEqual(off.length, 2); assert(off.every((id) => Core.CHAL_C[id]) && off[0] !== off[1]); } next(); };
    go(0); go(0); go(0); go(0); go(5); go(0); go(0); go(0); go(0); go(0);
    assert.deepStrictEqual(seq, [[1, false], [2, false], [3, true], [4, false], [0, false], [1, false], [2, false], [3, true], [4, false], [5, true]], '연속 수와 제안: ' + JSON.stringify(seq));
    assert(!S.chOff && !S.ch, '받지 않은 제안은 다음 웨이브에서 사라진다');
    C.p = 0; const S0 = pipe(102); for (let i = 0; i < 8; i++) { assert(!cycle(S0, 0)); next(); } assert(S0.chS === 8, '확률 0 이면 제안 없음');
    C.p = 0.3; const S1 = pipe(104); let off = 0, rolls = 0; const N = 1500;
    for (let i = 0; i < N; i++) { const before = S1.chLast; const o = cycle(S1, 0); if (!before && S1.chS >= C.streak) rolls++; if (o) off++; next(); }
    assert(Math.abs(off / rolls - 0.3) < 0.04 && off / N < 0.3 / 1.3 + 0.04, '제안 확률 30% (굴린 정비 ' + rolls + ' 중 ' + off + ')');
    C.p = 1;
    // 천칭 차례(다음 보스가 7번째)에도 제안은 온다
    const sc = (bossN, pacts) => { const X = pipe(104); X.pacts = pacts; X.chS = 5; X.chLast = false; X.bossN = bossN; return !!cycle(X, 0); };
    assert(sc(5, []) && sc(6, []) && sc(7, []), '천칭 차례에도 제안이 온다 (사용자 2026-12-16)');
    // 테스트 모드: 조건을 줄 수 있다, 시간 묶음 규칙, 7개 모두 나온다
    const X = pipe(105); assert.strictEqual(T.chal(), null, '웨이브 중엔 안 됨'); toRest(X);
    const seen = new Set();
    for (let i = 0; i < 300; i++) { const o = T.chal(); assert(o && o.c.length === 2 && o.c[0] !== o.c[1]); assert(o.c.filter((id) => Core.CHAL_C[id].g === 'time').length <= 1, '시간 묶음은 하나만'); o.c.forEach((id) => seen.add(id)); }
    assert.strictEqual(seen.size, 7, '조건 7개');
    assert.deepStrictEqual(T.chal(['regen', 'guard']).c, ['regen', 'guard']);
    { const o = T.chal(['raid', 'tide']); assert(o.c.length === 2 && o.c[0] === 'raid' && Core.CHAL_C[o.c[1]].g !== 'time', '급습·밀물은 함께 안 걸린다'); }
    assert(T.chal(['van']).c[0] === 'van' && T.chal(['nope']).c.length === 2);
    assert(Core.chalOpen() && !Core.prepGo(), '묻는 동안에는 시작하지 않는다');
    { const n = X.wn; let t = 0; while (X.prep.phase === 'rest' && t < 60) { Core.step(DT); t += DT; } assert(Math.abs(t - C.wait) < 0.1 && X.wn === n + 1 && !X.ch && !X.chOff && X.prep.rdy > P.ready - 0.1, '15초 안에 안 고르면 보통 웨이브 ' + t); }
    toRest(X); X.chOff = { c: ['regen', 'guard'], t: 0 }; assert(!Core.chalAnswer(true), '묻기 전에는 답할 수 없다'); assert(Core.prepGo() && X.prep.phase === 'rest' && Core.chalOpen(), '다음 웨이브를 누르면 묻는다');
    assert(Core.chalAnswer(true) && X.ch && X.prep.phase === 'wave' && Math.abs(X.prep.rdy - C.rdyUp) < 1e-9, '받으면 도전 웨이브, 준비 시간 +2초');
    const Y = pipe(106); assert(!Core.chalAnswer(true), '제안이 없으면 답할 수 없다');
    for (const id of Core.CHAL_IDS) assert(Core.CHAL_C[id].name && typeof Core.CHAL_C[id].desc === 'string' && Core.CHAL_C[id].desc.length > 0, '조건 설명 ' + id);
  }
  // 웨이브 n0(기본 2)번 막은 뒤 한 번 더 막고 도전 웨이브(웨이브 n0 + 2)를 연다. tn: 수치 조절 { 코드 이름: 값 } (게임을 만든 직후에 넣는다)
  const chalGame = (sd, conds, pacts, n0, tn) => {
    const S = pipe(sd); if (pacts) S.pacts = pacts.slice(); for (const k in tn || {}) T.tune(k, tn[k]);
    for (let i = 0; i < (n0 || 2); i++) { toRest(S); next(); } toRest(S);
    assert(T.chal(conds) && Core.chalAnswer(true), '도전 받기'); S.prep.rdy = 0;
    return S;
  };
  // (b) 난이도 수치는 n+chalUp(n) (T74), 번호는 n, 막으면 n+3, 장기전 +3, 이자 한 번(T47g), 연속 수는 한 웨이브로
  {
    const S = chalGame(111, ['regen', 'guard'], ['long', 'interest']), n = S.wn, up = Core.chalUp(n);
    assert(up > 0.8 && up < 1.2 && Core.chalUp(10) > up && Core.chalUp(40) > 1.95 && Core.chalUp(40) < 2, '초반 도전은 조금만, 뒤로 갈수록 2웨이브만큼 앞섬');
    assert.strictEqual(n, 4); assert.deepStrictEqual(S.ch.c, ['regen', 'guard']); assert(S.ch.n === 4 && S.wave.n === 4 && S.chOff === null, '번호 표시는 그대로 n');
    assert(Math.abs(Core.tD() - P.span * (n + up - 0.5)) < 1e-9, '난이도 시간은 n+up 의 것 ' + Core.tD());
    const hm = BAL_.hpMul(P.span * (n + up - 0.5)), wg = Core.waveGold();
    const e0 = Core.spawn('basic', 1); assert(Math.abs(e0.maxHp / (Core.ENEMIES.basic.hp * hm) - 1) < 1e-9, '적 체력은 n+up 웨이브 값'); e0.dead = true;
    assert(Math.abs(e0.gold / (Core.ENEMIES.basic.gold * BAL_.goldMul(P.span * (n + up - 0.5))) - 1) < 1e-9, '처치 재화도 n+up');
    S.spawnAcc = -1e9; S.longK = 0; S.bank = 1e9; const lk0 = S.longK, chS0 = S.chS;
    toRest(S);
    assert.strictEqual(S.wn, n + 2, '막으면 S.wn += 2'); assert(S.ch === null && S.wr.n === n && S.wr.ch === 1, '표시 번호 n 기록'); assert(Math.abs(Core.waveGold() - wg) < 1e-6, '넘긴 뒤 waveGold 는 n+2 수준 그대로');
    assert.strictEqual(S.longK - lk0, 3, '장기전은 3웨이브');
    const w3 = Math.floor(wg * Core.PACT.intrCap); assert(S.intr && S.intr.n === n && S.intr.v === w3, '이자 한 번 (T47g) ' + S.intr.v + ' ' + w3);
    assert.strictEqual(S.chS, chS0 + 1, '도전 웨이브도 한 웨이브로 센다');
    assert(!S.chOff, '도전을 막은 정비에는 제안이 없다 (제안 바로 다음)');
    assert(!Core.prepGo() && S.prep.phase === 'rest', '카드를 고르기 전에는 시작할 수 없다'); assert(!T.nextWave());
    for (const i of [0, 1, 2]) assert(Core.chalPick(i).ok); assert(S.chRw.done && !Core.chalPick(3).ok, '3장까지');
    assert(Core.prepGo() && S.wn === n + 3 && S.chRw === null && S.ch === null, '다음 웨이브는 n+3');
    assert(Math.abs(Core.tD() - P.span * (n + 3 - 0.5)) < 1e-9, '다음 웨이브 난이도 n+3');
    // 보통 웨이브의 이자·장기전은 1번
    const lk1 = S.longK; S.bank = 1e9; toRest(S); assert(S.longK - lk1 === 1 && S.intr.v === Math.floor(Core.waveGold() * Core.PACT.intrCap) && S.intr.n === n + 3, '보통 웨이브는 1번');
    // 도전 웨이브에서 기지가 맞으면 연속 수 0
    const S2 = chalGame(112, ['resist', 'regen']); S2.spawnAcc = -1e9; toRest(S2, 3); assert.strictEqual(S2.chS, 0, '도전 웨이브에서 피해를 받으면 연속 0');
  }
  // (c) 보상 카드 (T25): 10장(일반 4·희귀 3·영웅 2·전설 1), 섞음, 재화 = 웨이브 0.4/0.8개치, 고른 3장만 받는다
  {
    const orders = new Set(), kinds = new Set();
    for (let sd = 121; sd < 151; sd++) {
      const S = chalGame(sd, ['regen', 'guard']); S.spawnAcc = -1e9; S.gold = 12345; toRest(S);
      const R = S.chRw, wg = Core.waveGold();
      assert(R && R.cards.length === 10 && R.picked.length === 0 && !R.done);
      const cnt = [0, 0, 0, 0]; for (const c of R.cards) cnt[c.q]++; assert.deepStrictEqual(cnt, [4, 3, 2, 1], '카드 등급');
      orders.add(R.cards.map((c) => c.q).join(''));
      for (const c of R.cards) {
        const cv = c.q ? C.card1 : C.card0;
        if (c.k === 'g') assert(c.q < 2 && c.v === Math.round(cv * wg), '재화 카드');
        else if (c.k === 'p') assert(c.q === 3 && c.items.length === 1 && c.items[0].g === 3 && Core.PARTS[c.items[0].id].sp === 'chal', '파츠 카드 = 도전 파츠');
        else { const it = c.items[0], id = it.kind === 't' ? 'gold' : it.id; kinds.add(c.q + id); assert(c.k === 'i' && Core.CARD_POOL[c.q].includes(id), '아이템 카드 ' + id); if (id === 'stone') assert.strictEqual(it.n, [2, 4, 8, 16][c.q], '승급석 수'); if (id === 'pbox' || id === 'sbox') assert(it.n === Core.ITEM[id] && c.q === (id === 'pbox' ? 0 : 1), '파츠 금고 수'); }
      }
      assert(S.gold === 12345 && Core.shopNo() === 'busy', '카드를 고르기 전에는 받지 않고 상점도 못 쓴다');
      assert(!Core.chalPick(-1).ok && !Core.chalPick(10).ok);
      const gi = R.cards.findIndex((c) => c.k === 'g'), si = R.cards.findIndex((c) => c.k === 'i' && c.items[0].id === 'pbox'), pi = R.cards.findIndex((c) => c.q === 3);
      const inv0 = S.inv.filter(Boolean).length;
      assert(Core.chalPick(gi).ok && S.gold === 12345 + R.cards[gi].v && !Core.chalPick(gi).ok, '같은 카드는 한 번');
      assert(Core.chalPick(si).ok);
      assert(!Core.prepGo(), '아직 한 장 남음'); assert(Core.chalPick(pi).ok && R.done);
      Core.step(DT);
      assert(S.inv.filter(Boolean).length === inv0 + 2 && S.inv.some((o) => o && o.id === 'pbox'), '파츠 금고와 전설 카드의 물건이 인벤토리로 (보스 보상처럼 S.drops)');
      assert(S.gold === 12345 + R.cards[gi].v, '고르지 않은 카드는 받지 않는다');
    }
    assert(orders.size > 1, '카드 순서는 섞인다'); assert(kinds.size >= 11, '여러 아이템 ' + [...kinds]);
    // 저장과 불러오기
    const S3 = chalGame(131, ['regen', 'guard']); S3.spawnAcc = -1e9; toRest(S3); Core.setState(JSON.parse(JSON.stringify(S3)));
    assert(Core.S.chRw.cards.length === 10 && Core.chalPick(0).ok && !Core.prepGo(), '저장·불러오기 뒤에도 카드가 이어진다');
  }
  // (d) 조건. 같은 시드의 웨이브(같은 종류·같은 양)에서 시간 조건만 다르다. 적은 한 종류(basic)로 한 번에 하나씩만 나오게 해서 센다
  const sim = (S, sec, opt) => {
    opt = opt || {}; S.wave.ws = [1, 0, 0, 0]; S.wave.v = 'mix'; S.wave.lanes = null; const rec = [], seen = new Set(); let boss = null;
    for (let i = 0, n = Math.round(sec / DT); i < n; i++) {
      Core.step(DT); const el = S.wt - S.wave.t0;
      for (const e of S.enemies) { if (seen.has(e)) continue; seen.add(e); if (e.boss && !e.cr) boss = { el, lane: e.lane, hp: e.maxHp }; else rec.push({ el, type: e.type, lane: e.lane, hp: e.maxHp }); }
      if (!opt.keep) { for (const e of S.enemies) e.dead = true; S.enemies = []; }
      if (opt.until && opt.until(S, el)) break;
    }
    return { rec, boss };
  };
  {
    const A = chalGame(141, ['regen', 'guard']), wa = A.wave, tot = wa.rate * wa.sT;
    assert(wa.sT === P.spawnT && wa.bt.length === 1 && wa.bt[0] === P.bossAt && !wa.tide, '시간 조건이 없으면 보통 웨이브');
    // 급습 (T47f): CHAL.rush 초 동안 같은 양, 일반 적 이동 속도 x rushSpd, 보스 시각도 같은 비율(bossAt x rush/spawnT, 사냥철도)
    const RS = Core.CHAL.rush, RB = P.bossAt * RS / P.spawnT;
    const B = chalGame(141, ['raid', 'regen']), wb = B.wave;
    assert(wb.v === wa.v && wb.sT === RS && Math.abs(wb.rate * wb.sT - tot) < 1e-9 && Math.abs(wb.bt[0] - RB) < 1e-9, '급습: 시간, 같은 양, 보스 시각 ' + wb.sT + ' ' + wb.bt);
    const rb = sim(B, RS + 4); const last = Math.max(...rb.rec.map((r) => r.el));
    assert(last <= RS + DT * 1.5 && last > RS - 2, '적은 급습 시간에 다 나온다 ' + last.toFixed(2)); assert(Math.abs(rb.rec.length - tot) <= 1.5, '양은 그대로 ' + rb.rec.length + ' / ' + tot.toFixed(2));
    assert(rb.boss && Math.abs(rb.boss.el - RB) < DT * 2, '급습 보스 시각 ' + (rb.boss && rb.boss.el));
    { const C2 = chalGame(141, ['raid', 'regen']); sim(C2, 3, { keep: true }); const e = C2.enemies.find((x) => !x.boss), A2 = chalGame(141, ['regen', 'guard']); sim(A2, 3, { keep: true }); const f = A2.enemies.find((x) => !x.boss && x.type === e.type);
      assert(e && f && Math.abs(e.speed / f.speed - Core.CHAL.rushSpd) < 1e-9, '급습: 일반 적 이동 속도 x rushSpd'); }
    assert.deepStrictEqual(chalGame(142, ['raid', 'guard'], ['hunt']).wave.bt.map((x) => +x.toFixed(6)), Core.PACT.huntAt.map((x) => +(x * RS / P.spawnT).toFixed(6)), '급습 + 사냥철: 같은 비율로 당김');
    // 선봉: 보스 -van 초(최소 vanMin). 보스 체력 x vanHp (T47f)
    const V = chalGame(143, ['van', 'regen']); const VB = Math.max(Core.CHAL.vanMin, P.bossAt - Core.CHAL.van); assert(V.wave.bt[0] === VB && VB < P.bossAt && V.wave.sT === P.spawnT, '선봉');
    const rv = sim(V, VB + 3); assert(rv.boss && Math.abs(rv.boss.el - VB) < DT * 2, '선봉 보스 시각 ' + (rv.boss && rv.boss.el));
    { const W = chalGame(143, ['regen', 'guard']), rw = sim(W, P.bossAt + 3); assert(rw.boss && rv.boss && Math.abs(rv.boss.hp / rw.boss.hp - Core.CHAL.vanHp) < 1e-9, '선봉 보스 체력 x vanHp ' + (rv.boss.hp / rw.boss.hp)); }
    assert.deepStrictEqual(chalGame(144, ['van', 'guard'], ['hunt']).wave.bt, Core.PACT.huntAt.map((x) => Math.max(Core.CHAL.vanMin, x - Core.CHAL.van)), '선봉 + 사냥철 (최소 vanMin)');
    // 밀물: 절반이 마지막 tide 초, 나머지 절반이 그 앞
    const D = chalGame(141, ['tide', 'regen']), wd = D.wave, TT = Core.CHAL.tide, TA = P.spawnT - TT;
    assert(wd.v === wa.v && wd.sT === P.spawnT && wd.tide && wd.tide.at === TA && Math.abs(wd.rate * TA + wd.tide.rate * TT - tot) < 1e-9 && Math.abs(wd.tide.rate * TT - tot / 2) < 1e-9, '밀물 표');
    const rd = sim(D, P.spawnT + 1), c2 = rd.rec.filter((r) => r.el > TA + DT).length, c1 = rd.rec.filter((r) => r.el <= TA + DT).length;
    assert(Math.abs(c2 - tot / 2) <= 1.5 && Math.abs(c1 + c2 - tot) <= 1.5 && c1 > 0, '앞 ' + c1 + ' / 마지막 ' + c2 + ' (총 ' + tot.toFixed(1) + ')');
    assert(Math.max(...rd.rec.map((r) => r.el)) <= P.spawnT + DT * 1.5, '밀물도 등장 시간 안');
    // 호위대: 보스가 나올 때 대형 적 4마리 (보스 레인과 양옆), 그 웨이브(n+up) 체력. 조건이 없으면 없다
    const G = chalGame(145, ['guard', 'regen']); sim(G, 50, { keep: true, until: (S) => S.enemies.some((e) => e.boss && !e.cr) });
    const hv = G.enemies.filter((e) => e.type === 'heavy'); assert.strictEqual(hv.length, 4, '호위대 4마리');
    const bl = G.enemies.find((e) => e.boss).lane; assert(hv.every((e) => Math.abs(e.lane - bl) <= 1), '보스 레인과 양옆');
    assert(hv.every((e) => Math.abs(e.maxHp / (Core.ENEMIES.heavy.hp * BAL_.hpMul(P.span * (G.wn + Core.chalUp(G.wn) - 0.5))) - 1) < 1e-9), '대형 적 체력은 그 웨이브 수치');
    assert(rb.rec.filter((r) => r.type === 'heavy').length === 0 && rv.rec.filter((r) => r.type === 'heavy').length === 0, '호위대 아니면 대형 적 없음');
    const G2 = chalGame(145, ['guard', 'regen'], null, 2, { 'CHAL.guard': 2 }); sim(G2, 50, { keep: true, until: (S) => S.enemies.some((e) => e.boss && !e.cr) });
    assert(G2.enemies.filter((e) => e.type === 'heavy').length === 2, '호위대 수는 수치 조절을 따른다'); T.tuneReset();
  }
  // 재생: 3초 안 맞으면 초당 5%, 맞으면 다시 기다림. 보스·상자는 안 한다. 걸리지 않은 웨이브는 안 한다
  {
    const R = chalGame(151, ['regen', 'rubble']); R.spawnAcc = -1e9; R.wave.bq = [];
    const e = Core.spawn('basic', 2, 250, -300); e.speed = 0; e.hp = e.maxHp * 0.5; e.dmT = R.t;
    const bo = Core.spawn('giant', 3, 250, -300); bo.speed = 0; bo.hp = bo.maxHp * 0.5;
    const cr = Core.spawn('crate', 1, 150, -300); cr.cr = { t: 1e9, id: 1 }; cr.hp = cr.maxHp * 0.5;
    const run = (sec) => { for (let i = 0; i < Math.round(sec / DT); i++) Core.step(DT); };
    run(2.8); assert(Math.abs(e.hp / e.maxHp - 0.5) < 1e-9, '3초 전에는 회복 없음');
    run(2.2); assert(Math.abs(e.hp / e.maxHp - 0.6) < 0.02, '3초 뒤 초당 5%: 2초에 +10% ' + (e.hp / e.maxHp).toFixed(3));
    assert(bo.hp === bo.maxHp * 0.5 && cr.hp === cr.maxHp * 0.5, '보스·상자는 회복하지 않는다');
    const st = Object.assign({}, Core.stats(R.slots[0]), { crit: 0 }), h0 = e.hp; Core.hit(e, 1, st); assert(e.hp < h0 && e.dmT === R.t, '맞으면 기록');
    const h1 = e.hp; run(2.8); assert(Math.abs(e.hp - h1) < 1e-9, '맞은 뒤 다시 3초 기다린다'); run(1.2); assert(e.hp > h1, '그 뒤 회복');
    const Q = chalGame(152, ['resist', 'rubble']); Q.spawnAcc = -1e9; Q.wave.bq = []; const q = Core.spawn('basic', 2, 250, -300); q.speed = 0; q.hp = q.maxHp * 0.5; q.dmT = Q.t;
    run(6); assert(q.hp === q.maxHp * 0.5, '재생이 없는 웨이브에서는 회복 없음');
  }
  // 저항: 둔화 세기·얼림 시간·기절 시간·밀치기 거리가 절반. 걸리지 않은 웨이브는 그대로
  {
    const S = chalGame(161, ['resist', 'regen']); S.spawnAcc = -1e9; S.wave.bq = [];
    const base = Object.assign({}, Core.stats(S.slots[0]), { crit: 0, slow: 0, knock: 0, stun: 0, freeze: 0, burn: 0, vuln: 0, splash: 0 });
    const hitE = (o) => { const e = Core.spawn('basic', 2, 250, 300); e.speed = 0; Core.hit(e, 1, Object.assign({}, base, o)); return e; };
    const res = (fn) => { const a = fn(); const ch = S.ch; S.ch = null; const b = fn(); S.ch = ch; return [a, b]; };   // [저항 걸림, 안 걸림]
    let [r1, r0] = res(() => hitE({ slow: 0.6 })); assert(Math.abs(r1.slowPct - 0.3) < 1e-9 && Math.abs(r0.slowPct - 0.6) < 1e-9, '둔화 세기 절반 ' + r1.slowPct);
    [r1, r0] = res(() => hitE({ knock: 40 })); assert(Math.abs(r1.y - 280) < 1e-9 && Math.abs(r0.y - 260) < 1e-9, '밀치기 거리 절반 ' + r1.y);
    [r1, r0] = res(() => hitE({ freeze: 1 })); assert(Math.abs(r1.stunT - 0.5) < 1e-9 && Math.abs(r0.stunT - 1) < 1e-9, '얼림 시간 절반 ' + r1.stunT);
    [r1, r0] = res(() => hitE({ stun: 1 })); assert(Math.abs(r1.stunT - 0.4) < 1e-9 && Math.abs(r0.stunT - 0.8) < 1e-9, '기절 시간 절반 ' + r1.stunT);
    T.tune('CHAL.resist', 0.25); assert(Math.abs(hitE({ slow: 0.6 }).slowPct - 0.15) < 1e-9, '수치 조절'); T.tuneReset();
    const N = chalGame(162, ['regen', 'guard']); const e = Core.spawn('basic', 2, 250, 300); e.speed = 0; Core.hit(e, 1, Object.assign({}, base, { slow: 0.6, knock: 40 }));
    assert(Math.abs(e.slowPct - 0.6) < 1e-9 && Math.abs(e.y - 260) < 1e-9 && N.ch.c.indexOf('resist') < 0, '저항이 아니면 그대로');
  }
  // 잡석: 웨이브 시작 판에 4개(0행·황금·돌 자리 제외), 어느 무기와도 이어지지 않고 너머로도 안 이어진다, 옮길 수 있다, 새 줄이 되면 일반 블록, 다음 웨이브 판에는 없다
  {
    const S = chalGame(171, ['rubble', 'regen'], ['mixed']), b = S.m3, N = b.C;
    assert.strictEqual(b.g.filter((o) => o.rb).length, Core.CHAL.rubble, '잡석 CHAL.rubble 개'); assert(b.g.every((o, i) => !o.rb || (i >= N && !o.st && o.s !== 'gold')), '0행·돌·황금 자리 아님');
    assert(b.g.filter((o) => o.s === 'gold').length === Core.PACT.mixGold && b.g.filter((o) => o.st).length === Core.PACT.mixStone, '병주고 약주고의 황금 2·돌 2는 그대로');
    const t0 = S.slots[0].type; b.g.forEach((o) => { delete o.rb; delete o.st; if (o.s === 'gold') o.s = 'x'; });
    for (let r = 0; r < b.R; r++) { b.g[r * N] = { s: t0, id: 9000 + r }; for (let c = 1; c < N; c++) if (b.g[r * N + c].s === t0) b.g[r * N + c].s = S.slots[1].type === t0 ? S.slots[2].type : S.slots[1].type; }
    assert.strictEqual(Core.pipeLinks()[0][0], 5); b.g[2 * N].rb = 1; assert.strictEqual(Core.pipeLinks()[0][0], 2, '잡석 너머로 안 이어짐');
    delete b.g[2 * N].rb; b.g[1 * N].s = 'gold'; b.g[2 * N].rb = 1; assert.strictEqual(Core.pipeLinks()[0][0], 2, '황금 블록도 잡석을 지나지 못한다'); b.g[1 * N].s = t0; delete b.g[2 * N].rb;
    b.g[0].rb = 1; assert.strictEqual(Core.pipeLinks()[0][0], 0, '0행이 잡석이면 꺼짐'); delete b.g[0].rb;
    // 옮길 수 있다: 맞바꾸면 잡석이 따라간다
    b.g[2 * N].rb = 1; const id = b.g[2 * N].id; assert(Core.m3Swap(2 * N, 2 * N + 1).ok && b.g[2 * N + 1].id === id && b.g[2 * N + 1].rb && !b.g[2 * N].rb, '잡석도 옮길 수 있다'); delete b.g[2 * N + 1].rb;
    // 교란·급류로 줄이 바뀌면 새 블록은 일반
    b.g[3 * N + 1].rb = 1; b.jw = { rows: [3], t: 0.01, rp: 1 }; S.spawnAcc = -1e9; S.wave.bq = []; Core.step(DT); assert(!b.jw && b.g.slice(3 * N, 4 * N).every((o) => !o.rb && o.jz), '새 줄은 일반 블록');
    // 황금 블록을 놓을 때 잡석은 고르지 않는다 (남은 칸이 둘뿐인 판)
    const keep = [0, 7]; b.g.forEach((o, i) => { delete o.st; if (o.s === 'gold') o.s = t0; if (keep.indexOf(i) < 0) o.rb = 1; else delete o.rb; });
    Core.boardPut(b, 2, 0); assert(keep.every((i) => b.g[i].s === 'gold') && b.g.every((o, i) => keep.indexOf(i) >= 0 || (o.rb && o.s !== 'gold')), '황금은 잡석 자리를 고르지 않는다');
    // 다음 웨이브의 판에는 잡석이 없다
    S.wave.bq = []; S.pendingBoss = null; S.wt = S.wave.t0 + 95; S.enemies = []; Core.step(DT); for (const i of [0, 1, 2]) Core.chalPick(i);
    assert(Core.prepGo() && !S.m3.g.some((o) => o.rb) && !S.ch, '다음 웨이브 판에는 잡석 없음');
    const Pz = chalGame(172, ['rubble', 'regen'], null, 2, { 'CHAL.rubble': 7 }); assert.strictEqual(Pz.m3.g.filter((o) => o.rb).length, 7, '잡석 수는 수치 조절을 따른다'); T.tuneReset();
  }
  // 수치 조절: '도전' 묶음 13개, 바꾼 값이 먹고 일반 게임은 기본값으로 돌아간다. 예전 방식(mode 없음)은 도전과 무관하다
  {
    const rows = T.TUNE.filter((t) => t.g === '도전'); assert.strictEqual(rows.length, 20, '수치 조절 20개 (T74: 앞서는 웨이브 둘)');
    pipe(181); assert(T.tune('CHAL.rush', 40) === 40 && C.rush === 40 && T.tune('CHAL.p', 0.55) === 0.55 && T.tune('CHAL.resist', 9) === 1, '바꾸기'); T.tuneReset(); assert(C.rush === 20 && C.p === 0.3 && C.resist === 0.5, '되돌리기');
    T.tune('CHAL.rush', 40); Core.newGame(520); assert(C.rush === 20, '일반 게임은 기본값');
    Core.seed(190); const Z = Core.newGame(520); assert(Z.chS === undefined && !Z.ch && Core.tD() === Z.t, '예전 방식에는 도전 상태가 없다');
  }
  C.p = 0.3;
}
ok('도전 웨이브 (T11④ ①): 제안(연속 3·간격·확률), 난이도 n+2·번호 n+3, 장기전 +3·이자 한 번, 카드 10장(4/4/2)·고른 3장, 급습·밀물·선봉·재생·저항·호위대·잡석, 수치 조절');
/* T18. 특별 파츠: 보스 전리품·도전 훈장 */
{
  const near = (a, b, what, tol) => assert(Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b)), `${what}: ${a} != ${b}`);
  const P = Core.PARTS, sp = Core.SP_IDS;
  assert.deepStrictEqual(sp.slice().sort(), ['bugle', 'clutch', 'coil', 'cryst', 'heart', 'medal', 'mimic', 'quick', 'rally', 'reso', 'roam', 'sigil', 'slab', 'smag', 'soul', 'wall'].sort(), '특별 파츠 목록');
  for (const id of sp) { assert(P[id].one && P[id].min === 3, id + ' 전설·하나만'); assert(Core.WEAPON_PART_IDS.indexOf(id) < 0 && Core.BASE_PART_IDS.indexOf(id) < 0, id + ' 보통 뽑기에 없음'); assert(Core.partTag(id), id + ' 출처'); }
  const pipe = (seed) => { Core.seed(seed); Core.test.newGame({ god: true }, 520, 'pipe'); Core.step(1 / 30); return Core.S; };
  const toRest = (S) => { S.wave.bq = []; S.pendingBoss = null; S.wt = S.wave.t0 + Core.PREP.spawnT + 1; S.enemies = []; Core.step(1 / 30); assert.strictEqual(S.prep.phase, 'rest'); };
  // 보상: 연결 모드에서 전설이면 40% 그 보스의 전리품, 도전 카드 전설 파츠도 40% 훈장
  {
    const S = pipe(81); let L = 0, T = 0, bad = 0;
    for (let i = 0; i < 20000; i++) { const d = Core.bossDrop('ghost'); if (d.kind !== 'p') continue; if (d.g === 3) { L++; if (d.id === 'soul') T++; else if (P[d.id].sp) bad++; } }
    assert(!bad && L > 0 && T === L, `전리품: 보스 보상의 전설은 늘 ${T}/${L}`);
    let X = 0; for (let i = 0; i < 3000; i++) { const d = Core.bossDrop('scale'); if (d.kind === 'p' && P[d.id].sp) X++; } assert(!X, '전리품 없는 보스');
    S.pipe = false; let Y = 0; for (let i = 0; i < 3000; i++) { const d = Core.bossDrop('ghost'); if (d.kind === 'p' && P[d.id].sp) Y++; } assert(!Y, '예전 방식은 없음'); S.pipe = true;
  }
  // 흡혼 장치: 처치마다 기지 회복, 망령 블록 영향 없음
  {
    const S = pipe(82), w = S.slots[0]; w.parts[0] = { id: 'soul', g: 3 }; Core.dirty(w); S.hp = S.maxHp * 0.5;
    const e = Core.spawn('basic', 0); const h0 = S.hp; Core.kill(e, Core.stats(w)); near(S.hp - h0, S.maxHp * P.soul.v[3] / 100, '흡혼 회복');
    assert(Core.stats(w).noGhost);
  }
  // 강화 공명기 (T32a 부터 도전 파츠): 무기 칸 중 가장 높은 강화로. 다른 무기 강화가 오르면 따라감. 부식은 그대로 받음
  {
    const S = pipe(83), a = S.slots[0], b = S.slots[1]; a.lv = 0; b.lv = 30; for (const k of [2, 3, 4]) S.slots[k].lv = 10;   // 10: 공명·화음이 안 걸리게
    const d0 = Core.stats(a).dmg; a.parts[0] = { id: 'reso', g: 3 }; Core.dirty(a);
    near(Core.stats(a).dmg / d0, Math.pow(1.05, 30), '공명 30강'); b.lv = 40; near(Core.stats(a).dmg / d0, Math.pow(1.05, 40), '공명 따라감');
    a.rz = 1; Core.dirty(a); near(Core.stats(a).dmg / d0, Math.pow(1.05, 40) * (1 - Core.RUST.cut), '부식은 받음');
    assert(P.reso.sp === 'chal' && !P.reso.boss, '공명기는 도전 파츠');
    // T62: 다른 무기 하나마다 단계가 같으면 공명, 차이가 RESO.gap 이하면 화음 (공격력 합). 다른 무기의 단계가 바뀌면 따라감
    a.rz = 0; const L = (x, ...r) => { a.lv = x; r.forEach((v, i) => { S.slots[i + 1].lv = v; }); return Core.stats(a).dmg / d0; }, G = Core.RESO.gap, V = P.reso.v[3] / 100, W2 = P.reso.w[3] / 100, lv = (n) => Math.pow(1.05, n);
    near(L(40, 40, 40, 40, 40), lv(40) * (1 + 4 * V), '공명 넷'); near(L(40, 40, 40 - G, 40 - G - 1, 0), lv(40) * (1 + V + W2), '공명 하나, 화음 하나');
    near(L(40, 40 + G, 30, 30, 30), lv(40 + G) * (1 + W2), '낮아도 화음, 단계는 따라감'); near(L(40, 40 + G + 1, 30, 30, 30), lv(40 + G + 1), '멀면 따라가기만'); near(L(40, 0, 0, 0, 0), lv(40), '혼자 높으면 없음');
    assert.deepStrictEqual(Core.resoN(a), [0, 0]);
    b.evo = true; near(L(40, 80, 0, 0, 0), lv(80), '진화 전 무기도 진화한 무기의 단계를 그대로 따라감 (T64)'); b.evo = false;
  }
  // 모방 칩: 왼쪽 칸의 첫째 파츠 + 공격력 (v). 왼쪽이 바뀌면 따라감
  {
    const S = pipe(84), L = S.slots[0], w = S.slots[1]; L.parts = [null, null, null]; w.parts = [null, null, null]; Core.dirty(w);
    const d0 = Core.stats(w).dmg; w.parts[0] = { id: 'mimic', g: 3 }; Core.dirty(w); const mm = 1 + P.mimic.v[3] / 100; near(Core.stats(w).dmg / d0, mm, '모방 칩 공격력');
    L.parts[0] = { id: 'dmg', g: 3 }; Core.dirty(L); near(Core.stats(w).dmg / d0, mm + P.dmg.v[3] / 100, '왼쪽 파츠 따라함');
    Core.swapSlots(0, 2); near(Core.stats(w).dmg / d0, mm, '왼쪽 칸이 바뀜');
  }
  // 석판 각인기: 새 판에 그 종류 돌 3개(0행 제외, 옮길 수 없음), 그 종류에만 이어지고 3개로 셈
  {
    const S = pipe(85), w = S.slots[2]; w.parts[0] = { id: 'slab', g: 3 }; Core.dirty(w); toRest(S); assert(Core.prepGo());
    const b = S.m3, st = []; for (let i = 0; i < b.g.length; i++) if (b.g[i].sv) st.push(i);
    assert(st.length === 3 && st.every((i) => i >= b.C && b.g[i].sv === w.type && b.g[i].st), '돌 3개 ' + st);
    const j = st[0], nb = j % b.C > 0 ? j - 1 : j + 1; assert(!Core.m3Swap(j, nb).ok, '못 옮김');
    // 0행부터 이어 붙여 센다: 무기 2 칸 바로 아래부터 돌까지 같은 종류로 칠한다
    for (let i = 0; i < b.g.length; i++) if (!b.g[i].st) b.g[i].s = 'x';
    const r = Math.floor(st[0] / b.C), c = st[0] % b.C; for (let y = 0; y < r; y++) b.g[y * b.C + 2].s = w.type; for (let x = Math.min(2, c); x <= Math.max(2, c); x++) if (!b.g[r * b.C + x].st) b.g[r * b.C + x].s = w.type;
    const pl = Core.pipeLinks()[2], ns = pl[1].filter((i) => b.g[i].sv).length; assert(ns >= 1 && pl[0] === pl[1].length + (Core.SLAB_N - 1) * ns, `돌은 SLAB_N 개로: ${pl[0]} ${pl[1].length} ${ns}`);
    // 망치: 돌마다 하나, 돌 둘레 8칸 밖. 망치를 돌 쪽으로 밀면 옮길 수 있는 석판 블록(sv 남음, 여전히 SLAB_N 개로 셈)
    {
      const S2 = pipe(185), w2 = S2.slots[2]; w2.parts[0] = { id: 'slab', g: 3 }; Core.dirty(w2); toRest(S2); assert(Core.prepGo());
      const b2 = S2.m3, N = b2.C, sv = [], hm = []; for (let i = 0; i < b2.g.length; i++) { if (b2.g[i].sv) sv.push(i); if (b2.g[i].hm) hm.push(i); }
      assert(sv.length === 3 && hm.length === 3, `돌 3 망치 3: ${sv} ${hm}`);
      const s0 = sv[0], h0 = hm[0], r0 = Math.floor(s0 / N), c0 = s0 % N, nb = [s0 - N, s0 + N, c0 > 0 ? s0 - 1 : -1, c0 < N - 1 ? s0 + 1 : -1].filter((i) => i >= 0 && i < b2.g.length && !b2.g[i].st)[0];
      assert(nb != null, '돌 옆 빈 칸');
      const hb = b2.g[h0], ob = b2.g[nb]; b2.g[nb] = hb; b2.g[h0] = ob;   // 망치를 돌 옆으로 옮겨 놓고
      const r = Core.m3Swap(nb, s0); assert(r.smash && !b2.g[s0].st && b2.g[s0].sv === w2.type && !b2.g[nb].hm, '석판이 깨짐');
      const m = c0 > 0 ? s0 - 1 : s0 + 1; assert(Core.m3Swap(s0, m).ok, '깬 석판은 옮길 수 있음');
      for (let i = 0; i < b2.g.length; i++) if (!b2.g[i].sv) { b2.g[i].s = 'x'; delete b2.g[i].st; delete b2.g[i].hm; }
      for (let i = 0; i < b2.g.length; i++) if (b2.g[i].sv) { b2.g[i] = { s: 'x', id: 900 + i }; }
      b2.g[2].s = w2.type; b2.g[2 + N] = { s: w2.type, sv: w2.type, id: 999 };   // 무기 바로 아래 + 깬 석판
      near(Core.pipeLinks()[2][0], 1 + Core.SLAB_N, '깬 석판도 SLAB_N 개로');
    }
    S.slots[2] = Core.newWeapon(w.type === 'blaster' ? 'laser' : 'blaster'); assert(Core.pipeLinks()[2][1].every((i) => !b.g[i].sv), '다른 종류에는 안 이어짐');
  }
  // 충전 코일: 끊긴 시간 x2 를 모았다가 다시 쏠 때 공속 x2. 순발 회로: 물길 모양이 바뀌면 4초
  {
    const S = pipe(86), w = S.slots[0]; w.parts[0] = { id: 'coil', g: 3 }; Core.dirty(w); toRest(S); Core.prepGo(); Core.step(1 / 30);
    const b = S.m3; b.g[0].s = 'zz'; for (let i = 0; i < 60; i++) Core.step(1 / 60); near(w.chg, 2, '1초 끊김 = 2초 충전', 0.1);
    const c0 = w.chg; b.g[0].s = w.type; Core.step(1 / 60); assert(w.chg < c0, '쓰기 시작');
    const S2 = pipe(87), q = S2.slots[0]; q.parts[0] = { id: 'quick', g: 3 }; Core.dirty(q); toRest(S2); Core.prepGo(); Core.step(1 / 30); Core.step(1 / 30);
    const b2 = S2.m3; b2.g[0].s = q.type; b2.g[b2.C].s = q.type; Core.step(1 / 30); q.qT = 0; Core.step(1 / 30); assert(!(q.qT > 0), '모양 그대로면 없음');
    b2.g[b2.C].s = 'zz'; Core.step(1 / 30); assert(q.qT > 3.9, '모양 바뀜 ' + q.qT);
    q.qT = 0; const x = b2.g[0]; b2.g[0] = Object.assign({}, x); Core.step(1 / 30); assert(!(q.qT > 0), '같은 블록끼리 바꿈은 없음');
  }
  // 철벽 문장: 웨이브마다 처음 v 마리 막음. 거인의 심장: 체력 90% 이상이면 공격력. 무결점 훈장: 연속 수 x v% (최대 w)
  {
    const S = pipe(88); S.cheat.god = false; S.base.parts[0] = { id: 'wall', g: 3 }; Core.bdirty(); toRest(S); Core.prepGo(); Core.step(1 / 30);
    const WN = P.wall.v[3]; assert.strictEqual(S.wallN, WN); const h0 = S.hp; for (let k = 0; k < WN; k++) { const e = Core.spawn('basic', 1); e.y = 1e6; Core.step(1 / 60); } assert(S.hp === h0 && S.wallN === 0, 'v 마리 막음');
    const e = Core.spawn('basic', 1); e.y = 1e6; Core.step(1 / 60); assert(S.hp < h0, '6번째는 맞음');
    const S2 = pipe(89); const w = S2.slots[0], d0 = Core.stats(w).dmg; S2.base.parts[0] = { id: 'heart', g: 3 }; Core.bdirty(); S2.hp = S2.maxHp; Core.step(1 / 60);
    near(Core.stats(w).dmg / d0, 1 + P.heart.w[3] / 100, '심장: 가득'); S2.hp = S2.maxHp * 0.5; Core.step(1 / 60); near(Core.stats(w).dmg / d0, 1, '심장: 아님');
    const S3 = pipe(90), w3 = S3.slots[0], e0 = Core.stats(w3).dmg; S3.base.parts[0] = { id: 'medal', g: 3 }; S3.chS = 3; Core.bdirty(); near(Core.stats(w3).dmg / e0, 1 + 3 * P.medal.v[3] / 100, '훈장 3연속');
    S3.chS = 20; Core.bdirty(); near(Core.stats(w3).dmg / e0, 1 + P.medal.w[3] / 100, '훈장 최대'); S3.wr.d = 5; Core.bdirty(); near(Core.stats(w3).dmg / e0, 1, '맞으면 0');
  }
  // 사신의 서약: 평소 -44% (공격력·공속 곱), 웨이브 중 한 번 4초 x5.44, 다시는 안 켜짐, 다음 웨이브에 다시
  {
    const S = pipe(92), w = S.slots[0]; w.parts = [null, null, null]; Core.dirty(w); const a = Core.stats(w), d0 = a.dmg, c0 = a.cd;
    w.parts[0] = { id: 'clutch', g: 3 }; Core.dirty(w); near(Core.stats(w).dmg / d0, 0.56, '평소 공격력'); near(c0 / Core.stats(w).cd, 1, '평소 공속은 그대로 (2026-12-18)');
    assert(Core.clutchReady(0) && Core.clutch(0)); near(Core.stats(w).dmg / d0, 5.44, '켜짐 공격력'); near(c0 / Core.stats(w).cd, 5.44, '켜짐 공속');
    assert(!Core.clutch(0), '한 번만'); for (let i = 0; i < Math.ceil(Core.CLUTCH.t * 30) + 3; i++) Core.step(1 / 30); near(Core.stats(w).dmg / d0, 0.56, 'CLUTCH.t 초 뒤');
    toRest(S); assert(!Core.clutchReady(0), '정비 때 안 됨'); Core.prepGo(); S.m3.g[0].s = w.type; Core.step(1 / 30); assert(Core.clutchReady(0), '다음 웨이브');
  }
  // 사신의 서약·이중 장전기 + 저격포: 발사 간격이 조준 시간보다 짧아도 조준한 만큼 쏜다 (다시 조준하느라 사라지지 않음), 켜면 남은 대기 시간도 줄어 바로 쏜다
  for (const [id, sec] of [['clutch', 4], ['dbl', 40]]) {
    const S = pipe(96), w = S.slots[0] = Core.newWeapon('rail'); for (let k = 1; k < 5; k++) S.slots[k] = null;
    if (id === 'dbl') w.augs[0] = { id: 'a_dbl', g: 2 }; else w.parts[0] = { id, g: 3 }; if (id === 'clutch') w.parts[1] = { id: 'rate', g: 3 }; Core.dirty(w); toRest(S); Core.prepGo();   // T33c: 이중 장전은 증강
    const go = () => { const b = S.m3; for (const o of b.g) o.s = 'zz'; for (let y = 0; y < b.R; y++) b.g[y * b.C].s = 'rail';
      if (!S.enemies.some((e) => e.maxHp > 1e14)) { const e = Core.spawn('basic', 0); e.hp = e.maxHp = 1e15; e.speed = 0; e.y = 200; } Core.step(1 / 60); };
    for (let i = 0; i < 600 && !(w.cd > 1); i++) go(); assert(w.cd > 1, '한 번 쏨');
    const n0 = w.n; let seen = w.sT, sh = 0, ft = null; if (id === 'clutch') assert(Core.clutch(0));
    for (let i = 0; i < sec * 60; i++) { go(); if (w.sT !== seen) { seen = w.sT; sh++; if (ft == null) ft = i / 60; } }
    assert(sh > 8 && sh >= w.n - n0 - 1, `${id}: 조준 ${w.n - n0} 저격 ${sh}`); if (id === 'clutch') assert(ft < 1, '바로 쏨 ' + ft);
  }
  // 유격 동력기: 물길이 없어도 공속 100%, 부식·봉쇄·망령과 무관, 칸을 옮기면 3초 +v% (제자리는 없음), 떼면 다시 꺼짐
  {
    const S = pipe(93), w = S.slots[0], b = S.m3; for (const o of b.g) o.s = S.slots[1].type === w.type ? 'zz' : S.slots[1].type;
    const used = (sec) => { w.cd = 100; for (let i = 0; i < sec * 60; i++) Core.step(1 / 60); return 100 - w.cd; };
    S.spawnAcc = -1e9; near(used(1), 0, '파츠 없으면 꺼짐', 1e-6);
    w.parts[0] = { id: 'roam', g: 3 }; Core.dirty(w); near(used(1), 1, '늘 공속 100%', 0.001); assert(Core.pipeLinks()[0][0] === 0 && Core.pipeLinks()[0][3] === 1);
    for (const o of b.g) { o.s = w.type; } b.g[b.C].ru = b.g[b.C].sl = b.g[b.C].gh = 99; near(used(1), 1, '블록을 이어도 그대로', 0.001); assert(!w.rz && !w.sz && !w.gz, '보스 블록 무관');
    Core.swapSlots(0, 0); assert(!(w.mvT > 0), '제자리 바꾸기는 없음');
    Core.swapSlots(0, 3); assert(S.slots[3] === w); near(used(1), 1 + P.roam.v[3] / 100, '옮긴 뒤 +v%', 0.001); used(2.1); near(used(1), 1, '3초 뒤 보통', 0.001);
    w.parts[0] = null; Core.dirty(w); for (const o of b.g) o.s = 'zz'; near(used(1), 0, '떼면 꺼짐', 1e-6);
  }
  // 결정 배양기 (T32a): 0행부터 3초마다 닿은 같은 종류로 모두 번짐 (부식과 같은 방식), 결정 하나마다 이어진 같은 종류 무기 +20%, 부식이 이김, 떼면 사라짐
  {
    const S = pipe(97), b = S.m3, w = S.slots[1], T = w.type; S.slots[3] = Core.newWeapon(T);   // 1번·3번 칸이 같은 종류 (3번은 파츠 없음)
    for (const k of [0, 2, 4]) S.slots[k] = Core.newWeapon(T === 'laser' ? 'blaster' : 'laser');
    w.parts = [{ id: 'cryst', g: 3 }, null, null]; Core.dirty(w); toRest(S); Core.prepGo();
    const O = S.slots[0].type;
    const lay = () => { for (let i = 0; i < b.g.length; i++) { const o = b.g[i]; for (const k of ['cy', 'cs', 'ru', 'rs', 'ruw', 'sl', 'gh', 'ghw', 'st', 'sv', 'rb']) delete o[k]; o.s = O; }
      for (const i of [1, 6, 11, 12, 13, 8, 3]) b.g[i].s = T; };   // 1번 칸 아래 → 둘째 줄 → 셋째 줄 가로 → 3번 칸으로 이어진 U 자
    lay(); S.prep.rdy = 0; S.spawnAcc = -1e9; S.wave.bq = []; S.pendingBoss = null; S.enemies = []; b.cyT = null;
    const run = (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) Core.step(1 / 60); };
    run(2.9); assert(!b.g.some((o) => o.cy > 0), '3초 전에는 없음');
    run(0.2); assert(b.g[1].cy > 0 && b.g.filter((o) => o.cy > 0).length === 1, '0행에 먼저');
    run(3); assert(b.g[6].cy > 0 && b.g.filter((o) => o.cy > 0).length === 2, '3초 뒤 이웃으로');
    run(3); assert(b.g[11].cy > 0 && !(b.g[12].cy > 0), '한 칸씩 (길이 하나라)');
    run(13); const n = b.g.filter((o) => o.cy > 0).length; assert(n === 7, '모두 번짐 ' + n);
    assert(b.g.every((o, i) => !(o.cy > 0) || o.s === T), '같은 종류만');
    near(Core.stats(w).dmg / Core.stats(S.slots[3]).dmg, 1, '파츠 없는 같은 종류 무기도 같이');
    assert.strictEqual(w.cz, 7); assert.strictEqual(S.slots[3].cz, 7);
    run(10); assert(b.g.filter((o) => o.cy > 0).length === 7, '붙어 있으면 계속 남음');
    const e = Core.spawn('corrode', 0); e.boss = true; e.y = 100; e.hp = e.maxHp = 1e15; e.speed = 0; e.abT = 1e9;   // 부식체가 있어야 부식이 남는다
    b.g[12].ru = 5; b.g[12].rs = 9; run(1 / 60); assert(!(b.g[12].cy > 0), '부식이 이김'); delete b.g[12].ru; delete b.g[12].rs; e.dead = true; S.enemies = [];
    b.g[11].st = 1; run(1 / 60); assert(!(b.g[11].cy > 0), '굳으면 사라짐'); delete b.g[11].st;
    // 떼어 놓은 결정은 6초 뒤 사라짐: 3번(0행 아래 둘째 줄 8) 칸을 다른 종류 사이로 옮긴다
    const sep = 18; b.g[sep].s = T; b.g[sep].cy = 5; b.g[sep].cs = 1; for (const j of [13, 17, 19, 23]) if (b.g[j].s === T && j !== 13) b.g[j].s = O; b.g[13].s = O; delete b.g[13].cy;
    run(6.5); assert(!(b.g[sep].cy > 0), '떼면 사라짐');
    // 효과: 결정 하나마다 +20%
    const st0 = Core.stats(w).dmg, cz = w.cz; w.cz = 0; Core.dirty(w); near(st0 / Core.stats(w).dmg, 1 + Core.CRYST.d * cz, '결정마다 +CRYST.d'); w.cz = cz; Core.dirty(w);
    // 파츠를 떼면 모두 사라짐
    w.parts = [null, null, null]; Core.dirty(w); run(0.5); assert(!b.g.some((o) => o.cy > 0), '파츠가 없으면 사라짐');
  }
  // 분열 탄창 (T32a): 공격 한 번에 처음 맞은 적에서 2발 → 맞으면 2발씩, 모두 6발, 같은 적은 다시 안 노림
  {
    Core.seed(98); Core.test.newGame({ god: true }, 520); const S = Core.S;
    for (let k = 0; k < 5; k++) S.slots[k] = null; const w = S.slots[2] = Core.newWeapon('blaster'); w.parts[0] = { id: 'smag', g: 3 }; Core.dirty(w);
    S.spawnAcc = -1e9; S.nextBoss = 1e9; S.enemies = [];
    const es = []; for (let i = 0; i < 10; i++) { const e = Core.spawn('basic', i % 5); e.x = 40 + 35 * i; e.y = 300 + (i % 3) * 20; e.hp = e.maxHp = 1e9; e.speed = 0; es.push(e); }
    w.cd = 1e9; const st = Core.stats(w); w.smB = 1; Core.hit(es[0], 1, st);
    assert.strictEqual(S.bullets.filter((b) => b.smg === 1).length, 2, '1차 2발'); assert(!(w.smB > 0), '공격 한 번에 한 번');
    Core.hit(es[0], 1, st); assert.strictEqual(S.bullets.filter((b) => b.smg).length, 2, '두 번째 적중은 분열 없음');
    for (let i = 0; i < 120; i++) Core.step(1 / 60);
    const got = es.filter((e) => e.hp < e.maxHp).length; assert(got === 7, '맞은 적 = 처음 1 + 1차 2 + 2차 4: ' + got);
  }
  // 사령 나팔 (T32a, T32e 레인 맨 아래에서): 처치하면 확률로 아군 탄 (그 적의 최대 체력), 닿은 적에게 min(남은, 적 체력), 아군이 쓰러뜨린 적은 다시 안 나옴
  {
    Core.seed(99); Core.test.newGame({ god: true }, 520); const S = Core.S;
    for (let k = 0; k < 5; k++) S.slots[k] = null; const w = S.slots[2] = Core.newWeapon('blaster'); w.parts[0] = { id: 'bugle', g: 3 }; Core.dirty(w);
    S.spawnAcc = -1e9; S.nextBoss = 1e9; S.enemies = []; w.cd = 1e9; const st = Object.assign({}, Core.stats(w), { bugle: 1 }); w.alN = 0;
    const d = Core.spawn('basic', 2); d.x = 210; d.y = 150; d.maxHp = 100; d.hp = 1; d.speed = 0; Core.kill(d, st);
    const al = S.bullets.filter((b) => b.al); assert(al.length === 1 && Math.abs(al[0].al.hp - 100) < 1e-9 && !al[0].al.big, '아군 하나, 체력 100');
    assert(al[0].x === 250 && al[0].y === Core.H - Core.BUGLE.y0, '쓰러진 레인의 맨 아래에서 나옴 (T32e): ' + al[0].x + ',' + al[0].y); assert(S.fx.some((f) => f.k === 'als' && f.ex === 210), '소환 연출');
    const a = Core.spawn('basic', 2); a.x = 250; a.y = 420; a.hp = a.maxHp = 30; a.speed = 0;
    const c = Core.spawn('basic', 2); c.x = 250; c.y = 340; c.hp = c.maxHp = 500; c.speed = 0;
    S.bullets = al.map((b) => Object.assign(b, { st })); for (let i = 0; i < 120; i++) Core.step(1 / 60);
    assert(a.dead, '첫 적 쓰러짐'); assert(Math.abs(c.maxHp - c.hp - (100 - 30)) < 1e-6, '남은 체력만큼: ' + (c.maxHp - c.hp));
    assert(!S.bullets.some((b) => b.al), '체력이 다하면 사라짐 (쓰러뜨린 적은 다시 안 나옴)');
    w.alN = Core.BUGLE.bigN - 1; const d2 = Core.spawn('basic', 2); d2.maxHp = 100; d2.hp = 1; Core.kill(d2, st); const g = S.bullets.find((b) => b.al);
    assert(g && g.al.big && Math.abs(g.al.hp - 100 * Core.BUGLE.bigHp) < 1e-9, '4번째 소환은 강한 아군, 체력 x bigHp'); assert.strictEqual(Core.PARTS.bugle.v[3], 44);
    // T47k: 강한 아군이 쓰러뜨린 적은 다시 아군이 될 수 있다 (보통 아군은 안 됨)
    S.enemies = []; S.bullets = [g]; g.wt = 0; g.x = 250; g.y = 500; const e3 = Core.spawn('basic', 2); e3.x = 250; e3.y = 470; e3.maxHp = e3.hp = 20; e3.speed = 0;
    const st1 = Object.assign({}, st); g.st = st1; for (let i = 0; i < 60 && !e3.dead; i++) Core.step(1 / 60);
    assert(e3.dead && S.bullets.filter((b) => b.al && b !== g).length === 1, '강한 아군의 처치로 다시 소환');
  }
  // 도전자의 인장: 카드 한 장 더
  {
    const S = pipe(91); S.base.parts[0] = { id: 'sigil', g: 3 }; Core.bdirty(); S.chRw = { cards: Array.from({ length: 10 }, () => ({ k: 'g', v: 1 })), picked: [], done: false };
    for (let i = 0; i < 3; i++) Core.chalPick(i); assert(!S.chRw.done, '3장으로 안 끝남'); Core.chalPick(3); assert(S.chRw.done, '4장');
  }
}
ok('특별 파츠 (T18): 보스 전설은 전리품·도전 카드는 훈장, 흡혼·공명·모방·석판·충전·순발·철벽 문장·심장·훈장·인장·사신의 서약·유격 동력기·결정 배양기·분열 탄창·사령 나팔');
Core.seed(null);
/* T25. 아이템: 거래 티켓·보스 수배서·금고 둘·보급 신호탄·증강 재선택권·황금 블록 주머니·승급석 */
{
  const pipe = (sd) => { Core.seed(sd); Core.test.newGame({ god: true }, 520, 'pipe'); Core.step(1 / 30); return Core.S; };
  const rest = (S) => { S.prep.phase = 'rest'; S.prep.rdy = 0; S.enemies = []; S.pendingBoss = null; S.wave.bq = []; S.inv.fill(null); S.chOff = null; S.drops = []; };
  const go = (S) => { assert(Core.prepGo(), '다음 웨이브'); S.prep.rdy = 0; };
  const boss = (S) => { for (let i = 0; i < 30 * 60 && !S.pendingBoss; i++) { for (const e of S.enemies) if (!e.cr) e.dead = true; Core.step(1 / 30); } return S.pendingBoss; };
  // 거래 티켓: 다음 웨이브 보스가 천칭, 원래 천칭 차례에는 못 쓴다 (도전 제안은 그대로). 다음 것은 보통 보스
  { const S = pipe(201); rest(S); S.inv[0] = Core.mkItem('deal'); S.inv[1] = Core.mkItem('deal'); S.bossN = 6; assert.strictEqual(Core.itemBlock(0), 'scale', '원래 천칭 차례');
    S.bossN = 4; S.chOff = { c: ['regen', 'guard'], t: 0 }; assert(Core.useItem(0).ok && !S.inv[0] && S.chOff); assert.strictEqual(Core.useItem(1).reason, 'set', '한 번에 하나');
    S.gT = 1; go(S); assert.strictEqual(boss(S).type, 'scale'); assert(S.gT === 1 && !S.dT, '황금 티켓은 그다음'); rest(S); go(S); assert.strictEqual(boss(S).type, 'gold'); }
  // 보스 수배서: 고른 보스가 나오고 처치하면 그 보스 파츠
  for (const t of Core.WANTED) { const S = pipe(202); rest(S); S.inv[0] = Core.mkItem('wanted'); assert.strictEqual(Core.useItem(0).reason, 'target'); assert(!Core.useItem(0, 'gold').ok && Core.useItem(0, t).ok);
    go(S); assert.strictEqual(boss(S).type, t); let e = null; for (let i = 0; i < 200 && !e; i++) { Core.step(1 / 30); e = S.enemies.find((o) => o.boss && o.type === t && !o.dead); }
    S.rewq = []; Core.kill(e); const d = S.rewq[0].item; assert(d.kind === 'p' && d.g === 3 && Core.PARTS[d.id].boss === t, '보스 파츠 ' + t); }
  // 보급 신호탄: 상자가 정확히 2번 (보통 확률 없음)
  for (let sd = 203; sd < 209; sd++) { const S = pipe(sd); rest(S); S.wn = 8; S.inv[0] = Core.mkItem('flare'); assert(Core.useItem(0).ok); go(S); const k0 = S.crK || 0;
    for (let i = 0; i < 30 * 89; i++) { for (const e of S.enemies) if (e.y > 40) e.dead = true; Core.step(1 / 30); } assert.strictEqual((S.crK || 0) - k0, 2, '상자 2번'); }
  // 황금 블록 주머니: 일반 4, 희귀 8, 그 웨이브만
  for (const [q, n] of [[0, 4], [1, 8]]) { const S = pipe(210); rest(S); S.inv[0] = Core.mkItem('pouch', q); assert.strictEqual(S.inv[0].n, n); assert(Core.useItem(0, n).ok); assert.strictEqual(S.inv[0], null); const G = () => S.m3.g.filter((o) => o.s === 'gold').length; go(S); assert.strictEqual(G(), n); rest(S); go(S); assert.strictEqual(G(), 0); }
  { const S = pipe(210); rest(S); S.inv[0] = Core.mkItem('pouch', 1); S.inv[1] = { kind: 'i', id: 'pouch', g: 1, n: 1 }; S.inv[2] = { kind: 'i', id: 'pouch', g: 2, n: 1 };   // 주머니는 한 칸에 쌓인다: 예전 저장(g 1 = 3개, g 2 = 5개, blk 없음)은 합쳐진다
    Core.setState(S); assert.strictEqual(S.inv.filter((o) => o && o.id === 'pouch').length, 1); assert.strictEqual(S.inv[0].n, 16);
    assert.strictEqual(Core.pouchMax(0), 16); assert(Core.useItem(0, 4).ok); assert.strictEqual(S.inv[0].n, 12); assert.strictEqual(S.pch, 4); assert.strictEqual(Core.pouchMax(0), 12);
    assert(Core.useItem(0, 99).ok); assert.strictEqual(S.pch, 16); assert.strictEqual(S.inv[0], null); }
  // 증강 재선택권: 47강 → 40강, 50강·진화 무기는 50강 선택(첫째 전설), 10강 아래는 안 됨
  { const S = pipe(211); rest(S); const w = S.slots[1]; S.inv[0] = Core.mkItem('reaug'); w.lv = 9; assert.strictEqual(Core.useItem(0, 1).reason, 'lv'); w.lv = 47; assert(Core.useItem(0, 1).ok && S.pendingAug.lv === 40 && S.pendingAug.slot === 1 && !S.inv[0]);
    assert(Core.chooseAug(0).ok); for (const evo of [0, 1]) { w.evo = evo; w.lv = evo ? 87 : 50; Core.dirty(w); S.inv[0] = Core.mkItem('reaug'); assert(Core.useItem(0, 1).ok && S.pendingAug.lv === 50 && S.pendingAug.options[0].g === 3, '50강 선택'); Core.skipAug(true); } }
  // 승급석: 1·2·6개, 특별 파츠·전설은 안 됨, 한 칸에 쌓인다
  { const S = pipe(212); rest(S); S.inv[0] = { kind: 'p', id: 'dmg', g: 0 }; S.inv[1] = { kind: 'i', id: 'stone', g: 0, n: 8 }; const st = () => (S.inv[1] ? S.inv[1].n : 0);
    for (const left of [7, 5]) { assert(Core.promote(0).ok); assert.strictEqual(st(), left); } assert(!Core.promote(0).ok, '6개 필요'); S.drops.push(Core.mkItem('stone', 1)); Core.step(1 / 30); assert.strictEqual(st(), 9, '쌓임'); assert(Core.promote(0).ok && S.inv[0].g === 3 && st() === 3); assert(!Core.promoteInfo(0), '전설');
    const w = S.slots[1]; w.parts[2] = { id: 'dmg', g: 0 }; Core.dirty(w); const d0 = Core.stats(w).dmg, at = { k: 1, p: 2 };   // 장착한 파츠와 기지 파츠
    assert(Core.promoteInfo(at).need === 1 && Core.promote(at).ok && w.parts[2].g === 1 && Core.stats(w).dmg > d0 && st() === 2, '장착 파츠 승급');
    S.base.parts[0] = { id: 'wire', g: 1 }; Core.bdirty(); assert(Core.promote({ k: 'base', p: 0 }).ok && S.base.parts[0].g === 2 && !S.inv[1], '기지 파츠 승급'); assert(!Core.promoteInfo({ k: 1, p: 0 }), '빈 칸'); }
  // 준비 시간: 웨이브 1 은 12초, 10 부터 5초, 그 사이는 고르게. 도전은 +2초
  { const P = Core.PREP, r = [P.ready0, P.ready]; P.ready0 = 12; P.ready = 5; const S = pipe(214), at = (n) => { S.wn = n; return Core.readyT(); };
    assert(at(1) === 12 && at(10) === 5 && at(40) === 5 && Math.abs(at(4) - (12 - 7 / 3)) < 1e-9); S.ch = { c: [], n: 10 }; assert(at(10) === 7); [P.ready0, P.ready] = r; }
  // 금고: 파츠 금고는 안 가진 보스 파츠부터, 꾸러미 금고는 60/30/10
  { const S = pipe(213); rest(S); const got = new Set(); for (let k = 0; k < Core.WANTED.length; k++) { S.inv[14] = Core.mkItem('vault'); const o = Core.useItem(14); assert(o.ok && Core.PARTS[o.item.id].sp === 'boss'); got.add(o.item.id); S.inv[k] = o.item; S.inv[14] = null; } assert.strictEqual(got.size, Core.WANTED.length, '겹치지 않음');
    const c = [0, 0, 0, 0]; for (let k = 0; k < 4000; k++) { S.inv.fill(null); S.inv[0] = Core.mkItem('safe'); const o = Core.useItem(0); assert(o.ok && S.inv[0] === o.got[0].item); c[o.q]++; } assert(Math.abs(c[1] / 4000 - 0.92) < 0.02 && Math.abs(c[3] / 4000 - 0.02) < 0.01, '확률 ' + c); }
  // 웨이브 중에는 못 쓴다. 저장·불러오기 뒤에도 예약이 남는다
  { const S = pipe(214); S.inv[0] = Core.mkItem('flare'); assert.strictEqual(Core.itemBlock(0), 'busy'); rest(S); S.inv[0] = Core.mkItem('wanted'); Core.useItem(0, 'giant'); Core.setState(JSON.parse(JSON.stringify(S))); assert.strictEqual(Core.S.wd, 'giant'); }
  ok('아이템 (T25): 거래 티켓, 보스 수배서, 금고 둘, 보급 신호탄 2번, 황금 블록 주머니 3·5, 증강 재선택권, 승급석 1·2·6');
}

/* T33c. 증강·파츠 개편: 공용 증강 15종, 묶음 파츠는 듣는 무기에만, 새 기구 (코어 증폭기 공명형, 사냥 본능, 연결 증폭, 전투 열기, 난전, 각개 격파, 과충전 공통, 다연장 총열 산탄포) */
{
  const near = (a, b, what, tol) => assert(Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b)), `${what}: ${a} != ${b}`);
  const P = Core.PARTS, A = Core.AUGS;
  for (const id of Core.WEAPON_PART_IDS) { if (P[id].ws) for (const t of P[id].ws) assert(WEAPONS[t], id + ' ws'); }
  assert(Object.keys(A).filter((id) => A[id].for !== 'base' && A[id].pool !== false).every((id) => A[id].for === 'all'), '무기 전용 증강 없음');
  for (const id of Object.keys(A)) if (A[id].for === 'all' && A[id].pool !== false) for (let g = A[id].min; g <= (A[id].max != null ? A[id].max : 3); g++) { game(2); const w = put('blaster', 0, 10); w.augs[0] = { id, g }; Core.dirty(w); finite(num(Core.stats(w)), id); assert(Core.augDesc({ id, g }).length > 3); }
  // 듣지 않는 무기에는 못 단다
  { const S = game(3); put('laser', 0, 10); S.inv[0] = { kind: 'p', id: 'multi', g: 2 }; assert.strictEqual(Core.attachPart(0, 0).reason, 'type'); assert(!Core.putPart(0, 0, 1)); S.inv[0] = { kind: 'p', id: 'lanes', g: 3 }; assert(Core.attachPart(0, 0).ok, '측면 포신은 레이저에'); }
  // 코어 증폭기: 양옆 칸 공격력 +v%, 자기 +w%. 떼면 되돌아감
  { const S = game(4); for (let k = 0; k < 5; k++) put('blaster', k, 10); const d = S.slots.map((w) => Core.stats(w).dmg);
    S.slots[2].parts[0] = { id: 'core', g: 3 }; Core.dirty(S.slots[2]); const v = P.core.v[3] / 100, wv = P.core.w[3] / 100;
    near(Core.stats(S.slots[1]).dmg / d[1], 1 + v, '왼쪽'); near(Core.stats(S.slots[3]).dmg / d[3], 1 + v, '오른쪽'); near(Core.stats(S.slots[2]).dmg / d[2], 1 + wv, '자기'); near(Core.stats(S.slots[0]).dmg, d[0], '두 칸 옆은 그대로');
    S.slots[2].parts[0] = null; Core.dirty(S.slots[2]); near(Core.stats(S.slots[1]).dmg, d[1], '떼면 되돌아감'); }
  // 과충전: 어느 무기나 3번째 공격마다 (펄스로 확인)
  { game(5); const w = put('pulse', 2, 10); w.augs[0] = { id: 'a_third', g: 2 }; Core.dirty(w); Core.S.spawnAcc = -1e9; Core.S.nextBoss = 1e9; const st = Core.stats(w); st.crit = 0;
    const e = foe2(250, Core.H - 40); const got = []; for (let k = 0; k < 3; k++) { const h0 = e.hp; w.cd = 0; Core.step(1 / 60); got.push(h0 - e.hp); w.cd = 99; }
    near(got[2] / got[0], 1 + A.a_third.v[2] / 100, '3번째', 1e-3); near(got[1], got[0], '2번째는 그대로', 1e-3); }
  // 사냥 본능: 처치마다 한 겹 (최대 n), 시간이 지나면 처음부터
  { game(6); const w = put('blaster', 2, 10); w.parts[0] = { id: 'hunt', g: 3 }; Core.dirty(w); const st = Core.stats(w);
    for (let k = 0; k < 7; k++) Core.kill(foe2(250, 300, { hp: 1, maxHp: 1 }), st); assert.strictEqual(w.hnN, Core.HUNT.n, '최대 겹'); assert(w.hnT > Core.S.t);
    Core.S.t += Core.HUNT.t + 0.1; Core.kill(foe2(250, 300, { hp: 1, maxHp: 1 }), st); assert.strictEqual(w.hnN, 1, '시간이 지나면 처음부터'); }
  // 전투 열기·난전·각개 격파 (피해 배수)
  { game(7); const w = put('blaster', 2, 10); w.parts = [{ id: 'heat', g: 2 }, { id: 'crowd', g: 2 }, { id: 'lone', g: 2 }]; Core.dirty(w); const st = Core.stats(w); st.crit = 0;
    const e = foe2(250, 300); Core.S.t = 30; const ft = Core.fightT(); w.crN = 4; const h0 = e.hp; Core.hit(e, 100, st);
    near(h0 - e.hp, 100 * (1 + P.heat.v[2] / 100 * Math.min(1, ft / Core.HEAT.t)) * (1 + P.crowd.v[2] / 100 * 4) * (1 + P.lone.v[2] / 100 * (Core.CROWD.n - 4)), '세 배수', 1e-6);
    w.crN = 12; Core.S.t += 1; const h1 = e.hp; Core.hit(e, 100, st); near(h1 - e.hp, 100 * (1 + P.heat.v[2] / 100 * Math.min(1, Core.fightT() / Core.HEAT.t)) * (1 + P.crowd.v[2] / 100 * Core.CROWD.n), '10명 넘으면 난전 최대, 각개 격파 없음', 1e-6); }
  // 사거리 모양 (T42): 저격포 가로 반폭 2레인, 박격포 반지름 2.5레인 원, 산성 한 변 5레인 정사각형
  { game(7); const H = 520; Object.assign(WEAPONS.rail, { zone: ZONE0.rail }); WEAPONS.mortar.zone = ZONE0.mortar; WEAPONS.acid.zone = ZONE0.acid; for (const [t, x, y, ok] of [['rail', 250 + 190, 20, 1], ['rail', 250 + 230, 300, 0], ['mortar', 250 + 150, H - 180, 1], ['mortar', 250 + 200, H - 200, 0], ['acid', 250 + 240, H - 490, 1], ['acid', 250, H - 505, 0]]) {
      const w = put(t, 2, 10); Core.dirty(w); const st = Core.stats(w), e = foe2(x, y, { r: 1 }); assert.strictEqual(Core.inReach(e, 250, st), !!ok, `${t} ${x},${y}`); e.dead = true; } for (const t in ZONE0) WEAPONS[t].zone = null; }
  // 연결 증폭: 이은 블록 하나마다
  { Core.seed(8); Core.test.newGame({ god: true }, 520, 'pipe'); Core.step(1 / 30); const S = Core.S, w = S.slots[0]; const b = S.m3;
    for (const o of b.g) o.s = 'zz'; for (let y = 0; y < 3; y++) b.g[y * b.C].s = w.type; Core.step(1 / 60); const d0 = Core.stats(w).dmg; assert.strictEqual(w.lkN, 3);
    w.parts[0] = { id: 'link', g: 2 }; Core.dirty(w); near(Core.stats(w).dmg / d0, 1 + 3 * P.link.v[2] / 100, '3개 이음'); }
  // 다연장 총열 (산탄포: 레인마다 추가 탄)
  { game(9); const w = put('shotgun', 2, 10); w.parts[0] = { id: 'multi', g: 2 }; Core.dirty(w); foe2(250, 400); Core.S.spawnAcc = -1e9; w.cd = 0; const n0 = Core.S.bullets.length; Core.step(1 / 60);
    assert.strictEqual(Core.S.bullets.length - n0, 3 * 2, '3레인 x 2발'); }
  ok('T33c 증강·파츠 개편: 공용 증강만, 묶음 파츠는 듣는 무기에만, 코어 증폭기(양옆), 과충전 공통, 사냥 본능, 전투 열기·난전·각개 격파, 연결 증폭, 다연장 총열');
  // T33c2 누적 제어 내성: 처음은 그대로, 묶인 만큼 다음 제어가 exp(-(c/C)^2) 배, 시간이 지나면 풀림. 밀치기도 (거리 / 이동 속도) 만큼 쌓임
  { game(10); const C = Core.CC.C, tau = Core.CC.tau; const e = foe2(250, 300, { speed: 0.05 });
    Core.stunE(e, 1); near(e.stunT, 1, '처음 기절 그대로', 1e-9); e.stunT = 0; e.sn = null; Core.stunE(e, 1); near(e.stunT, Math.exp(-((1 / C) ** 2)), '두 번째는 줄어듦', 1e-9);
    const c1 = e.cc; Core.S.t += tau; e.stunT = 0; e.sn = null; Core.stunE(e, 0.5); near(e.stunT, 0.5 * Math.exp(-(((c1 * Math.exp(-1)) / C) ** 2)), '시간 상수 tau 로 풀림', 1e-9);
    Core.stunE(e, 0.1); near(e.stunT, 0.5 * Math.exp(-(((c1 * Math.exp(-1)) / C) ** 2)), '짧은 기절은 늘리지 않음(내성도 안 쌓임)', 1e-9);
    const k = foe2(250, 300, { speed: 0.05 }); Core.knockE(k, 30); near(300 - k.y, 30, '처음 밀치기 그대로', 1e-9); near(k.cc, 30 / (0.05 * Core.H), '밀린 거리 / 속도', 1e-9);
    const y1 = k.y; Core.knockE(k, 30); near(y1 - k.y, 30 * Math.exp(-(((k.cc - (y1 - k.y) / (0.05 * Core.H)) / C) ** 2)), '두 번째 밀치기는 줄어듦', 1e-6);
    const b = foe2(250, 300, { boss: true, type: 'giant' }), w = put('pulse', 2, 10); w.parts[0] = { id: 'stun', g: 3 }; Core.dirty(w); const st = Core.stats(w); st.stun = 1; Core.hit(b, 1, st); near(b.stunT, 0.8 * 0.5, '보스는 기절 절반 (BOSS_CC)', 1e-9); }
  // T33c2 산성 방울도 적중 보정 (근접 사격). 체력이 너무 크면 작은 피해가 반올림에 묻혀 1e4
  { game(11); const w = put('acid', 2, 10); w.augs[0] = { id: 'a_close', g: 2 }; Core.dirty(w); const st = Core.stats(w); Core.S.spawnAcc = -1e9; Core.S.nextBoss = 1e9;
    const ef = foe2(200, Core.H * 0.4, { hp: 1e4, maxHp: 1e4 }), en = foe2(300, Core.H * 0.8, { hp: 1e4, maxHp: 1e4 }); st.crit = 0; const f0 = ef.hp, n0 = en.hp; for (const e of [ef, en]) Core.acidLand(Core.acidThrow(0, 0, e, st)); near((n0 - en.hp) / (f0 - ef.hp), 1 + A.a_close.v[2] / 100, '가까운 적만 +근접', 1e-6); }
  ok('T33c2 누적 제어 내성(기절·얼림·밀치기), 산성 방울 적중 보정');
}


/* T33m. 기지 파츠·증강 개편: 건물로 옮긴 것(설계 도면·재련 숙련·정렬 장치, T84), 급탄 장치, 새 기지 파츠(반격 경보·상자 유도등·전리품 감정기·교란 전파), 결전의 북, 예전 저장 */
{
  const near = (a, b, what, tol) => assert(Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b)), `${what}: ${a} != ${b}`);
  const A = Core.AUGS, P = Core.PARTS;
  const pipe = (sd) => { Core.seed(sd); Core.test.newGame({ god: true }, 520, 'pipe'); Core.step(1 / 30); return Core.S; };
  const setB = (S, parts, augs, bld) => { S.base.parts = [0, 1, 2, 3].map((i) => parts[i] || null); S.base.augs = [0, 1, 2].map((i) => augs[i] || null); S.base.bld = bld || {}; Core.bdirty(); }, SM = Core.BUILDS.smelt;
  // 분류: 기지 증강 10, 기지 파츠 14 (T84: 증강 셋과 방어 포탑은 건물로), 지운 것
  assert.strictEqual(Object.keys(A).filter((k) => A[k].for === 'base').length, 10, '기지 증강 10종');
  assert.strictEqual(Core.BASE_PART_IDS.length, 14, '기지 파츠 14종');
  for (const id of ['armor', 'drone', 'luck', 'depot', 'shield', 'save', 'magnet', 'command', 'radar']) assert(!P[id], id + ' 기지 파츠 아님');
  // 단골 장부·밀수: 상점 가격 (남는 몫을 곱함), 새로고침 비용은 그대로
  { const S = pipe(301); Core.shopRoll(true); const c0 = S.shop.it[0].price; setB(S, [], [{ id: 'h_gen', g: 3 }]); assert.strictEqual(Core.shopPrice(0), Math.round(c0 * (1 - A.h_gen.v[3] / 100)), '단골 장부');
    S.pacts.push('smuggle'); assert.strictEqual(Core.shopPrice(0), Math.round(c0 * Core.PACT.smuggleCost * (1 - A.h_gen.v[3] / 100)), '밀수 + 단골 장부'); assert.strictEqual(Core.shopRrCost(), Core.SHOP.rr);
    S.prep.phase = 'rest'; let out = 0, n = 0; for (let i = 0; i < 1500; i++) { S.gold = 1e9; S.inv.fill(null); S.shop.hold = -1; Core.shopRoll(true);   // 밀수 (T69): 칸마다 입고 안 됨, 산 물건은 늘 들어옴
      S.shop.it.forEach((o, k) => { n++; if (o.out) { out++; assert(o.n === 0 && Core.shopBlock(k) === 'out' && Core.shopBuy(k).reason === 'out' && !Core.shopHold(k) && Core.shopMax(k) === 0, '입고 안 된 칸은 못 삼'); } });
      const k = S.shop.it.findIndex((o) => !o.out); if (k >= 0) { const r = Core.shopBuy(k); assert(r.ok && !r.miss && S.gold === 1e9 - r.cost && S.inv.some(Boolean), '산 물건은 들어옴'); } }
    assert(Math.abs(out / n - Core.PACT.smuggleOut) < 0.025, '밀수 입고 안 됨 ' + out / n);
    for (let i = 0; i < 300; i++) { Core.shopRoll(true); const k = S.shop.it.findIndex((o) => !o.out); if (k < 0) continue; assert(Core.shopHold(k)); const keep = S.shop.it[k]; S.gold = 1e9; Core.shopReroll(); assert(S.shop.it[k] === keep && S.shop.hold === k, '찜한 칸은 그대로'); Core.shopHold(k); }
    const roll2 = (sm) => { S.pacts = S.pacts.filter((x) => x !== 'smuggle'); if (sm) S.pacts.push('smuggle'); S.shop = null; Core.seed(777); Core.shopRoll(true); const a = S.shop.it; Core.shopRoll(true); return [a, S.shop.it]; };   // 밀수가 없으면 굴림 순서 그대로, 있어도 들어온 칸의 상품과 다음 굴림은 같음
    const p0 = roll2(false), p1 = roll2(true); assert(p0.every((r, j) => r.every((o) => !o.out) && r.every((o, k) => p1[j][k].out || JSON.stringify(o) === JSON.stringify(p1[j][k]))), '밀수는 상품 굴림 순서를 안 바꿈');
    const PO = Core.PACT.smuggleOut; Core.PACT.smuggleOut = 1; const rg = () => 0.5;   // 암시장용 (T68b): 적어도 keep 칸은 들어옴
    assert(Core.stockOut(2, rg, 1).filter(Boolean).length === 1 && Core.stockOut(5, rg).every(Boolean) && Core.stockOut(1, rg, 3).filter(Boolean).length === 0, 'stockOut keep');
    Core.shopRoll(true); assert(S.shop.it.every((o) => o.out), '모두 빈칸'); const J = JSON.parse(JSON.stringify(S)); Core.setState(J); assert(Core.S.shop.it.every((o, k) => o.out && Core.shopBlock(k) === 'out'), '이어하기에도 빈칸 그대로');
    Core.PACT.smuggleOut = PO; Core.S.pacts = Core.S.pacts.filter((x) => x !== 'smuggle'); assert(Core.stockOut(5, () => { throw new Error('rg'); }).every((x) => !x), '밀수 없으면 rg 안 씀'); }
  // 장인의 제련소 2층: 게이지 +%, 제조 하나 더(같은 등급 다른 종류), 전설 +%p
  { const S = pipe(302); const raw = Core.meltValue({ kind: 'p', id: 'wire', g: 1 }); setB(S, [], [], { smelt: 2 }); Core.BUILDS.smelt.pick = 0; Core.bdirty();
    assert.strictEqual(Core.meltValue({ kind: 'p', id: 'wire', g: 1 }), Math.round(raw * (1 + SM.melt / 100)), '게이지 +%');
    let L = 0, X = 0, N = 3000;
    for (let k = 0; k < N; k++) { S.inv.fill(null); S.crafts = 0; S.melt = 1e9; const r = Core.craftPart(); assert(r.ok); if (r.item.g === 3) L++;
      if (r.item2) { X++; assert(r.item2.g === r.item.g && r.item2.id !== r.item.id && S.inv[r.i2] === r.item2, '같은 등급 다른 종류'); } }
    const F = Core.CFG.craftW, p3 = F[3] / F.reduce((a, b) => a + b, 0);
    near(L / N, p3 + SM.leg / 100, '전설 확률 +%p', 0.15); near(X / N, SM.twin / 100, '하나 더 확률', 0.15); SM.pick = 3; }
  // 장인의 제련소 1층 (예전 설계 도면 T62): 같은 등급의 서로 다른 후보에서 골라 만든다. 고르는 동안 다시 제조·다음 웨이브 안 됨, 이어하기, 자리가 없으면 기다림, 재련 숙련과 같이
  { let S = pipe(312); S.prep.phase = 'rest'; S.inv.fill(null);
    for (const g of [1, 2]) { setB(S, [], [], { smelt: g }); let X = 0;
      for (let k = 0; k < 400; k++) { S.inv.fill(null); S.crafts = 0; S.melt = 1e9; const m0 = S.melt, r = Core.craftPart(); assert(r.ok && r.pick && S.melt < m0 && !S.inv.some(Boolean));
        const c = S.crP; assert(c.ids.length === SM.pick && new Set(c.ids).size === c.ids.length && c.g >= 1 && !c.ids.some((id) => P[id].sp), '후보');
        assert(!Core.craftPart().ok && !Core.prepGo() && !Core.craftPick(9).ok, '고르는 중');
        const id = c.ids[k % c.ids.length], q = Core.craftPick(k % c.ids.length); assert(q.ok && !S.crP && q.item.id === id && q.item.g === c.g && S.inv[q.i] === q.item); if (q.item2) { X++; assert(q.item2.id !== id && q.item2.g === c.g); } }
      assert(g > 1 ? X > 0 : !X, '하나 더는 2층만'); }
    S.melt = 1e9; S.inv.fill(null); assert(Core.craftPart().pick); const ids = S.crP.ids.slice(); Core.setState(JSON.parse(JSON.stringify(S))); S = Core.S; assert.deepStrictEqual(S.crP.ids, ids, '이어하기');
    S.inv = S.inv.map(() => ({ kind: 'p', id: 'wire', g: 0 })); const q = Core.craftPick(1); assert(q.ok && q.i === -1 && S.drops.some((o) => o.id === ids[1]), '자리가 없으면 기다림');
    setB(S, [], []); S.inv.fill(null); S.drops = []; const r = Core.craftPart(); assert(r.ok && !r.pick && S.inv[r.i] === r.item, '없으면 바로'); }
  // 보물 탐지기: 보스 보상의 전설(보스 파츠) 확률 +%p (표 BOSS_PG)
  { const S = pipe(303), leg = () => { let l = 0, n = 0; for (let k = 0; k < 6000; k++) { const p = Core.bossDrop('giant'); if (p.kind === 'p') { n++; assert(p.g >= 1, '최소 희귀'); if (p.g === 3) l++; } } return l / n; };
    const l0 = leg(); setB(S, [{ id: 'loot', g: 3 }], []); const l1 = leg();
    near(l0, 0.044, '보통 4.4%', 0.25); near(l1, 0.044 + P.loot.w[3] / 100, '전설 +%p', 0.2); }
  // 보물 탐지기·반격 경보·교란 전파·급탄 장치 수치
  { const S = pipe(304); setB(S, [{ id: 'loot', g: 2 }, { id: 'alarm', g: 2 }, { id: 'jam', g: 3 }], [{ id: 'h_rate', g: 2 }]); const bs = Core.bstats();
    near(bs.lure, P.loot.v[2] / 100, '상자 확률'); near(bs.loot, P.loot.w[2], '보스 파츠 +%p'); near(bs.jam, P.jam.v[3] / 100, '능력 간격 +v%');
    const w = S.slots[0], r0 = Core.stats(w).cd; setB(S, [], []); near(r0 * (1 + A.h_rate.v[2] / 100), Core.stats(w).cd, '급탄 장치: 모든 무기 공격 속도'); }
  // 반격 경보: 기지가 맞으면 ALARM.t 초 동안 공격 속도 배수
  { const S = pipe(305); setB(S, [{ id: 'alarm', g: 3 }], []); for (let i = 0; i < 400 && S.prep.rdy > 0; i++) Core.step(1 / 30);
    S.spawnAcc = -1e9; S.wave.bq = []; S.nextBoss = 1e9; S.enemies = []; Core.step(1 / 60); const sp = S.slots.map((w) => w.spd);
    S.alT = S.t + Core.ALARM.t; Core.step(1 / 60); S.slots.forEach((w, k) => { if (sp[k]) near(w.spd / sp[k], 1 + P.alarm.v[3] / 100, '경보 중 공속'); }); }
  // 교란 전파: 보스 능력 시계가 1 / (1 + jam) 빠르기로
  { const S = pipe(306); for (let i = 0; i < 400 && S.prep.rdy > 0; i++) Core.step(1 / 30);
    const run = (jam) => { setB(S, jam ? [{ id: 'jam', g: 3 }] : [], []); S.enemies = []; S.pendingBoss = null; assert(Core.test.boss('summon')); S.pendingBoss.t = 0; Core.step(1 / 60);
      const e = S.enemies.find((q) => q.boss); e.speed = 0; e.y = 100; e.abT = 5; Core.step(1 / 60); return 5 - e.abT; };
    const d0 = run(false), d1 = run(true); near(d1 / d0, 1 / (1 + Core.PARTS.jam.v[3] / 100), '능력 시계', 1e-6); }
  // 결전의 북: 보스가 나타나면 rallyT 초 동안 모든 무기 공격력 +v
  { const S = pipe(307); for (let i = 0; i < 400 && S.prep.rdy > 0; i++) Core.step(1 / 30); S.spawnAcc = -1e9;
    setB(S, [{ id: 'rally', g: 3 }], []); const w = S.slots[0], d0 = Core.stats(w).dmg; S.pendingBoss = null; assert(Core.test.boss('giant')); S.pendingBoss.t = 0; Core.step(1 / 60); Core.step(1 / 60);
    near(Core.stats(w).dmg / d0, 1 + P.rally.v[3] / 100, '북 켜짐'); S.t = S.rlT + 0.01; Core.step(1 / 60); near(Core.stats(w).dmg, d0, '북 꺼짐'); }
  // 정렬 장치: 새 판이 잘 이어짐 (무작위 판보다 이음 합이 큼, 대부분 25 중 24 이상)
  { let a = 0, z = 0;
    for (let sd = 310; sd < 320; sd++) { const S = pipe(sd); const clear = () => { S.wave.bq = []; S.pendingBoss = null; S.prep.rdy = 0; S.wt = S.wave.t0 + Core.PREP.spawnT + 1; S.enemies = []; Core.step(1 / 30); };
      clear(); assert(Core.prepGo()); z += Core.pipeLinks().reduce((s, q) => s + q[0], 0);
      clear(); setB(S, [], [], { bell: 1 }); assert(Core.prepGo()); a += Core.pipeLinks().reduce((s, q) => s + q[0], 0); }
    assert(a >= 10 * 24 && a > z * 2, `정렬 ${a / 10} / 무작위 ${z / 10}`); }
  // 예전 저장: 없어진 기지 증강은 비우고 다시 고름, 없어진 기지 파츠는 버림
  { const S = pipe(308); S.base.augs = [{ id: 'h_turret', g: 2 }, { id: 'h_supply', g: 1 }, { id: 'h_vein', g: 0 }]; S.base.parts = [{ id: 'armor', g: 2 }, { id: 'wire', g: 1 }, null, null];
    S.pendingAug = null; Core.setState(S); assert(!S.base.augs[0] && S.base.augs[1].id === 'h_supply' && !S.base.augs[2] && !S.base.parts[0] && S.base.parts[1].id === 'wire', '정리');
    assert(S.pendingAug && S.pendingAug.base && S.bAugN === 1, '다시 고르기 2번 중 첫째'); Core.skipAug(true); assert(S.pendingAug && S.pendingAug.base && S.bAugN === 0, '둘째'); Core.skipAug(true); assert(!S.pendingAug); }
  ok('T33m 기지 파츠·증강: 분류, 제련소(제조 고르기·재련), 전리품 감정기, 상자 유도등·반격 경보·교란 전파·급탄 장치, 결전의 북, 정렬 장치, 예전 저장');
}

/* 기지 증축 (T84): 증강과 번갈아, 건물 여섯과 층, 예전 저장 */
{
  const near = (a, b, what, tol) => assert(Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b)), `${what}: ${a} != ${b}`);
  const B = Core.BUILDS, ids = Core.BUILD_IDS, WS = ['blaster', 'shotgun', 'laser', 'pulse', 'tesla'], DT = 1 / 30;
  const pipe = (sd, bld) => { Core.seed(sd); Core.test.newGame({ god: true, gold: true, succ: true }, 520, 'pipe', WS); Core.S.slots.forEach((w, k) => { if (w.type !== WS[k]) Core.S.slots[k] = Core.newWeapon(WS[k]); }); if (bld) { Core.S.base.bld = bld; Core.bdirty(); } Core.step(DT); return Core.S; };
  const rest = (S) => { S.wave.bq = []; S.pendingBoss = null; S.prep.rdy = 0; S.wt = S.wave.t0 + Core.PREP.spawnT + 1; S.enemies = []; Core.step(DT); S.mc = null; S.chOff = null; assert.strictEqual(S.prep.phase, 'rest'); };
  // 10강마다 번갈아: 증강 10·30·50·70·90, 증축 20·40·60·80·100. 다섯 번째 증강(90강)만 전설 확정
  { let top = 0, low = 0;
    for (let sd = 1; sd <= 60; sd++) { const S = pipe(sd); rest(S); const seq = [];
      while (S.base.lv < 100) { const r = Core.upgradeBase(); assert(r.ok && r.success); const pa = S.pendingAug; if (!pa) continue;
        seq.push((pa.bld ? 'b' : 'a') + pa.lv);
        if (pa.bld) { assert(pa.options.every((o) => !!B[o.id].top === (pa.lv === 100))); assert(pa.options.length === 3 && new Set(pa.options.map((o) => o.id)).size === 3 && pa.options.every((o) => o.f === Core.bldF(o.id) + 1 && o.f <= 2), '카드 셋'); assert(!Core.skipAug() && !Core.upgradeBase().ok);
          const i = sd % 3, o = pa.options[i], at = Core.armsAt()[0]; if (o.id === 'arms') assert(Core.chooseAug(i).need === 'slot' && S.pendingAug === pa, '무기를 골라야 함'); assert(Core.chooseAug(i, at).ok && Core.bldF(o.id) === o.f); }
        else { if (pa.lv === 90) { assert(pa.options[0].g === 3 && pa.options.every((o) => o.g >= 2)); top++; } else if (pa.lv === 50) low += pa.options.some((o) => o.g === 3) ? 0 : 1; Core.chooseAug(0, 0); } }
      assert.strictEqual(seq.join(), 'a10,b20,a30,b40,a50,b60,a70,b80,a90,b100');
      assert(ids.reduce((n, id) => n + Core.bldF(id), 0) === 4 && Core.GRAND_IDS.filter((id) => Core.bldF(id)).length === 1, '네 번 + 큰 건물 하나'); assert.strictEqual(S.slots.filter(Core.armsOn).length, Core.bldF('arms')); }
    assert(top === 60 && low > 20, '50강은 전설 확정이 아님 ' + low); }
  assert.deepStrictEqual([10, 30, 50, 70, 90, 110].map(Core.baseAugLv), [10, 20, 30, 40, 50, 50]);
  // 조율의 종탑: 1층 이음마다 +step%p, 2층은 BELL.t 초마다 이은 블록 수만큼 쌓이고 웨이브마다 처음부터
  { const S = pipe(5, { bell: 2 }), P0 = Core.PIPE.step; near(Core.pipeP().step, P0 + B.bell.step / 100, '이음마다'); rest(S); assert(Core.prepGo()); S.prep.rdy = 0; S.spawnAcc = -1e9; S.wave.bq = []; S.nextBoss = 1e9;
    const L = Core.pipeLinks().map((q) => q[0]); Core.step(DT); const sp = S.slots.map((w) => w.spd); assert(S.slots.every((w) => !w.blN));
    const to = (t) => { while (S.wt - S.wave.t0 < t) { S.enemies = []; S.spawnAcc = -1e9; Core.step(DT); } };
    to(Core.BELL.t + 0.1); S.slots.forEach((w, k) => { assert.strictEqual(w.blN, L[k]); if (sp[k]) near(w.spd / sp[k], 1 + Core.BELL.v * L[k], '한 번 울림'); });
    to(3 * Core.BELL.t + 0.1); S.slots.forEach((w, k) => assert.strictEqual(w.blN, 3 * L[k], '쌓임'));
    Core.setState(JSON.parse(JSON.stringify(S))); assert.strictEqual(Core.S.slots[0].blN, 3 * L[0], '이어하기'); Core.step(DT); assert.strictEqual(Core.S.slots[0].blN, 3 * L[0]);
    rest(Core.S); assert(Core.prepGo() && Core.S.slots.every((w) => !w.blN), '새 웨이브는 처음부터'); }
  // 파수 포대: 1층 하나, 2층 둘 (둘째는 다음으로 가까운 적), 화력은 층마다의 v
  { for (const f of [1, 2]) { const S = pipe(7, { turret: f }); S.prep.rdy = 0; S.spawnAcc = -1e9; S.wave.bq = []; S.nextBoss = 1e9; S.slots.forEach((w) => { w.cd = 99; }); S.bullets = [];
      for (const [x, y] of [[60, 300], [400, 200], [240, 100]]) { const e = Core.spawn('basic', x); if (e) { e.x = x; e.y = y; e.speed = 0; e.hp = e.maxHp = 1e9; } } S.enemies.forEach((e, i) => { [e.x, e.y] = [[60, 300], [400, 200], [240, 100]][i % 3]; });
      S.base.tt = 0; Core.step(1 / 60); const q = S.bullets.filter((b) => b.st && b.st.type === 'base'); assert.strictEqual(q.length, f, '포탑 수'); near(Core.bstats().turret, B.turret.v[f - 1] / 100, '화력'); assert(q[0].vx < 0 && (f < 2 || q[1].vx > 0), '가까운 순서로 따로'); } }
  // 비밀 병기창: 고른 무기만 네 칸, 2층은 다른 무기. 교체해도 남고, 집중으로 사라지면 다시 고른다
  { let S = pipe(9); rest(S); const pick = (f, k) => { S.pendingAug = { base: true, bld: 1, slot: -1, lv: 20 * f, options: [{ id: 'arms', f }] }; return Core.chooseAug(0, k); };
    assert(pick(1, 1).ok && S.slots[1].parts.length === 4 && S.slots[0].parts.length === 3); assert(pick(2, 1).need === 'slot'); assert(Core.chooseAug(0, 3).ok && S.slots[3].parts.length === 4);
    S.inv.fill(null); for (let i = 0; i < 4; i++) { S.inv[0] = { kind: 'p', id: ['heat', 'link', 'crowd', 'lone'][i], g: 1 }; assert(Core.attachPart(0, 1).ok, '네 번째도'); } S.inv[0] = { kind: 'p', id: 'heat', g: 1 }; assert.strictEqual(Core.attachPart(0, 1).reason, 'full'); near(Core.stats(S.slots[1]).lone, Core.PARTS.lone.v[1] / 100, '네 번째 칸도 들음');
    S.slots[1].lv = 30; assert(Core.swapWeapon(1, 'acid').ok && S.slots[1].parts.length === 4, '무기 교체'); Core.setState(JSON.parse(JSON.stringify(S))); S = Core.S; assert(!S.pendingAug && S.slots[1].parts.length === 4, '이어하기');
    S.pacts.push('focus'); S.fcP = 1; assert(Core.focusPick(1).ok && S.pendingAug && S.pendingAug.mv && S.pendingAug.options.length === 1, '집중: 다시 고르기'); assert(Core.chooseAug(0, 0).ok && S.slots.filter(Core.armsOn).length === 2 && Core.bldF('arms') === 2 && !S.pendingAug); }
  // 황금 교역소: 칸 하나 더(지금 상점에도), 반값은 웨이브마다 하나·새로고침으로는 안 생김·찜하면 남음, 암시장에 팔아도 이득이 없음
  { const S = pipe(11); rest(S); assert.strictEqual(S.shop.it.length, 5); const old = S.shop.it.slice(), go = (f) => { S.pendingAug = { base: true, bld: 1, slot: -1, lv: 20, options: [{ id: 'trade', f }] }; assert(Core.chooseAug(0).ok); };
    go(1); assert(S.shop.it.length === 6 && old.every((o, i) => S.shop.it[i] === o) && S.shop.it.every((o) => !o.hf)); go(2); assert.strictEqual(S.shop.it.filter((o) => o.hf).length, 1, '바로 하나');
    for (let i = 0; i < 400; i++) { S.shop.hold = -1; Core.shopRoll(true); const h = S.shop.it.filter((o) => o.hf); assert(S.shop.it.length === 6 && h.length === 1 && h[0].n === 1); const k = S.shop.it.indexOf(h[0]); assert.strictEqual(Core.shopPrice(k), Math.round(h[0].price / 2));
      const it = h[0].k === 'p' ? { kind: 'p', id: h[0].id, g: h[0].g } : null; if (it) assert(Core.blackVal(it, 1) <= Core.shopPrice(k) + 1, '되팔기 이득 없음');
      if (i % 2) { Core.shopHold(k); Core.shopReroll(); assert(S.shop.it[k] === h[0] && S.shop.it.filter((o) => o.hf).length === 1, '찜하면 남음'); } else { Core.shopReroll(); assert(!S.shop.it.some((o) => o.hf), '새로고침으로는 안 생김'); } } }
  // 천칭 신전: 제안 셋, 맺은 거래마다 공격력
  { const S = pipe(13, { shrine: 1 }); Core.offerPact(); assert(S.pendingPact.length === 3 && new Set(S.pendingPact).size === 3); S.pendingPact = null; const w = S.slots[0], d0 = Core.stats(w).dmg;
    S.base.bld.shrine = 2; S.pacts = ['loan', 'hunt']; Core.bdirty(); const p = Core.bstats().dmgAll; near(p, 2 * B.shrine.dmg / 100, '거래 둘'); assert(Core.stats(w).dmg > d0); S.base.bld = {}; S.pacts = []; Core.bdirty(); Core.offerPact(); assert.strictEqual(S.pendingPact.length, 2); }
  // 예전 저장: 옮긴 증강은 비우고 다시 고르고, 넘은 증축 단계만큼 고른다. 방어 포탑 파츠는 사라짐
  { const S = pipe(15); S.base.lv = 64; delete S.base.bld; S.base.augs = [{ id: 'h_align', g: 3 }, { id: 'h_rate', g: 2 }, { id: 'h_draft', g: 2 }]; S.base.parts[0] = { id: 'bturret', g: 3 }; S.pendingAug = null;
    Core.setState(JSON.parse(JSON.stringify(S))); const T = Core.S; let a = 0, b = 0; assert(!T.base.parts[0]);
    for (let i = 0; T.pendingAug && i < 20; i++) { if (T.pendingAug.bld) { b++; assert(Core.chooseAug(0, Core.armsAt()[0]).ok); } else { a++; assert.strictEqual(T.pendingAug.lv, 50); assert(Core.chooseAug(0, 0).ok); } }
    assert(a === 2 && b === 3, `증강 ${a} 증축 ${b}`); Core.setState(JSON.parse(JSON.stringify(T))); assert(!Core.S.pendingAug, '한 번만'); }
  for (const id of ids) for (const f of [1, 2]) assert(Core.bldDesc(id, f).length > 5);
  // T84b 100강 큰 건물. 개선문: 이미 잡은 보스까지, 잡을 때마다 바로
  { const S = pipe(17); S.bossKills = 37; S.pendingAug = { base: true, bld: 1, top: 1, slot: -1, lv: 100, options: [{ id: 'arch', f: 1 }] }; const w = S.slots[0], d0 = Core.stats(w).dmg; assert(Core.chooseAug(0).ok); near(Core.stats(w).dmg / d0, 1 + 37 * B.arch.k / 100, '개선문'); assert(/55\.5%/.test(Core.bldDesc('arch', 1)));
    S.pendingBoss = null; assert(Core.test.boss('giant')); S.pendingBoss.t = 0; S.prep.rdy = 0; Core.step(1 / 60); Core.kill(S.enemies.find((e) => e.boss), Core.stats(w)); assert.strictEqual(S.bossKills, 38); near(Core.stats(w).dmg / d0, 1 + 38 * B.arch.k / 100, '하나 더'); }
  // 대서고: 진화한 무기마다 +2, 나중에 진화한 무기도, 이어하기에도 한 번만
  { const S = pipe(18), w = S.slots[0], v = S.slots[1]; w.lv = v.lv = 95; assert(Core.evolve(0, 0).ok && Core.skillPoints(w).left === 10); S.base.bld.archive = 1; Core.bdirty(); assert(Core.skillPoints(w).left === 12 && Core.skillPoints(v).left === 0); S.pendingAug = null; assert(Core.evolve(1, 1).ok && Core.skillPoints(v).left === 12);
    Core.setState(JSON.parse(JSON.stringify(S))); assert.strictEqual(Core.skillPoints(Core.S.slots[0]).left, 12);
    let n = 0; for (let any = true; any;) { any = false; for (const id of Core.formOf(Core.S.slots[0]).ids) if (Core.skillUp(0, id).ok) { any = true; n++; } } assert(Core.skillPoints(Core.S.slots[0]).spent > 10, '10점 넘게 찍음'); }
  // 수호 거상: 맞아서 절반 아래면 모든 적이 맨 위로(보스 절반), 웨이브마다 한 번, 절반 위에서는 안 깨어남
  { const S = pipe(19, { giant: 1 }); S.cheat.god = false; S.prep.rdy = 0; S.spawnAcc = -1e9; S.wave.bq = []; S.nextBoss = 1e9; S.slots.forEach((w) => { w.cd = 1e9; }); const H = Core.H;
    const foe = (y, boss) => { const e = Core.spawn(boss ? 'giant' : 'basic', 200); e.x = 60; e.y = y; e.speed = 1e-9; e.hp = e.maxHp = 1e12; e.abT = 1e9; return e; }, leak = () => { const e = foe(H, false); e.leak = 1; Core.step(1 / 60); }, run = () => { for (let i = 0; i < 90; i++) { S.slots.forEach((w) => { w.cd = 1e9; }); Core.step(1 / 60); } };
    S.enemies = []; const a = foe(400), b = foe(400, true); S.enemies = [a, b]; S.hp = S.maxHp; leak(); run(); assert(!S.giN && a.y === 400 || Math.abs(a.y - 400) < 1, '절반 위에서는 그대로');
    S.hp = S.maxHp * 0.4; run(); assert(!S.giN, '맞아야 깨어남'); leak(); assert.strictEqual(S.giN, 1); run(); assert(a.y < 20, '맨 위로 ' + a.y); near(b.y, 400 - (400 + b.r * 0.5) / 2, '보스는 절반', 0.02);
    a.y = 300; leak(); run(); assert(Math.abs(a.y - 300) < 1, '웨이브마다 한 번'); S.enemies = []; rest(S); assert(Core.prepGo() && !S.giN, '새 웨이브'); }
  // 예전 저장: 100강이면 네 번은 보통, 마지막이 큰 건물. T84a 때 100강을 넘은 저장은 큰 건물만
  { for (const old of [1, 0]) { const S = pipe(21); S.cheat = null; S.base.lv = 100; if (old) delete S.base.bld; else S.base.bld = { bell: 2, trade: 2, smelt: 1 }; S.pendingAug = null; Core.setState(JSON.parse(JSON.stringify(S))); const T = Core.S, L = [];
      while (T.pendingAug) { L.push((T.pendingAug.top ? 't' : 'b') + T.pendingAug.lv); assert(Core.chooseAug(0, Core.armsAt()[0]).ok); }
      assert.strictEqual(L.join(), old ? 'b20,b40,b60,b80,t100' : 't100'); Core.setState(JSON.parse(JSON.stringify(T))); assert(!Core.S.pendingAug); } }
  ok('T84 기지 증축: 증강과 번갈아(90강 전설 확정), 종탑·제련소·포대·병기창·교역소·신전, 100강 개선문·대서고·거상, 예전 저장');
}

/* 템포 (T53b1): 웨이브 60초, 적 2/3, 웨이브당 재화 그대로 · 증강 10강마다, 등급 확률 */
{
  const P = Core.PREP, DT = 1 / 30, near = (a, b, e, m) => assert(Math.abs(a - b) <= e, m + ' ' + a + ' / ' + b);
  // 웨이브 하나에 나오는 적의 재화 합 = waveGold (적 수가 줄어도 그대로), 초당 등장 수는 90초일 때와 같다
  for (const wn of [5, 12, 20]) {
    let g = 0, wg = 0;
    for (let sd = 1; sd <= 12; sd++) {
      Core.seed(sd); Core.test.newGame({ god: true }, 520, 'pipe'); const S = Core.S, seen = new Set(); S.wn = wn - 1; S.bossOnly = 'giant';
      Core.step(DT); S.prep.rdy = 0; S.crQ = 0; S.crF = null; wg += Core.waveGold(); assert.strictEqual(S.wave.sT, 60);
      while (S.prep.phase === 'wave') { Core.step(DT); for (const e of S.enemies) { if (!seen.has(e)) { seen.add(e); if (!e.boss) g += e.gold; } e.dead = true; } S.enemies = []; }
    }
    near(g / wg, 1, 0.06, '웨이브 ' + wn + ' 재화');
  }
  near(P.fill, P.spawnT / P.span, 1e-9, '초당 적의 양은 그대로');
  // 무기·기지 증강은 10강마다, 진화한 무기의 스킬 포인트는 5강마다
  { Core.seed(5); Core.test.newGame({ gold: true, succ: true, god: true }, 520, 'pipe'); const S = Core.S, at = [], bt = [];
    for (let i = 0; i < 50; i++) { Core.upgrade(0); if (S.pendingAug) { at.push(S.pendingAug.lv); Core.skipAug(true); } Core.upgradeBase(); if (S.pendingAug) { bt.push(S.pendingAug.lv); Core.skipAug(true); } }
    assert.deepStrictEqual(at, [10, 20, 30, 40, 50]); assert.deepStrictEqual(bt, at); }
  // 등급 확률: 60/30/9/1 … 15/36/36/13, 50강부터는 첫째 전설 + 나머지 영웅 이상
  { const want = { 10: [60, 30.2, 9, 0.8], 20: [45, 33.8, 18, 3.2], 30: [30, 35.8, 27, 7.2], 40: [15, 36.2, 36, 12.8] };
    Core.seed(9); Core.test.newGame({ god: true }, 520, 'pipe'); const S = Core.S, w = S.slots[0];
    const roll = (lv) => { S.pendingAug = null; S.pendingPact = null; w.lv = lv; w.augs = [null, null, null]; w.hi = lv; Core.dirty(w); S.prep.phase = 'rest'; S.inv[0] = Core.mkItem('reaug'); assert(Core.useItem(0, 0).ok); const o = S.pendingAug.options; S.pendingAug = null; return o; };
    for (const lv of [10, 20, 30, 40]) { const c = [0, 0, 0, 0], N = 6000; for (let i = 0; i < N; i++) c[roll(lv)[0].g]++; c.forEach((x, g) => near(x / N * 100, want[lv][g], 2.2, lv + '강 등급 ' + g)); }
    for (const lv of [50, 70, 100]) for (let i = 0; i < 200; i++) { const o = roll(lv); assert(o[0].g === 3 && o.slice(1).every((a) => a.g >= 2), lv + '강: 전설 하나 + 영웅 이상'); } }
  ok('템포 (T53b1): 웨이브 60초, 초당 적 그대로, 웨이브당 재화 그대로, 증강 10강마다와 등급 확률');
}
/* 재화 고정과 상점 (T53b2) */
{
  const DT = 1 / 30, SH = Core.SHOP, near = (a, b, e, m) => assert(Math.abs(a - b) <= e, m + ' ' + a + ' / ' + b);
  const rest = (sd) => { Core.seed(sd); Core.newGame(520, 'pipe'); const S = Core.S; Core.step(DT); S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = -1; S.enemies = []; S.crQ = 0; Core.step(DT); assert.strictEqual(S.prep.phase, 'rest'); S.chOff = null; return S; };
  for (const wn of [1, 10, 30]) { const S = rest(1); S.wn = wn; assert.strictEqual(Core.waveGold(), BAL.waveG); const e = Core.spawn('giant', 2); assert.strictEqual(e.gold, Core.ENEMIES.giant.gold * BAL.bossG, '보스 재화 고정'); }
  // 웨이브를 막으면 새 상품 5칸 (파츠 3 + 금고·아이템 2), 겹치지 않음. 새로고침 20 40 80…, 찜은 남음, 다음 웨이브에 처음으로
  { const S = rest(2); S.gold = 1e6; let B = S.shop; assert(B && B.it.length === 5 && B.it.slice(0, 3).every((o) => o.k === 'p' && !Core.PARTS[o.id].sp && o.price === SH.price[o.g]) && B.it.slice(3).every((o) => o.k === 'i' && o.price === SH.item[o.id]));
    assert(Core.shopHold(4)); const keep = B.it[4]; let sum = 0; for (let k = 0; k < 5; k++) { const r = Core.shopReroll(); assert.strictEqual(r.cost, 20 * Math.pow(2, k)); sum += r.cost; assert(S.shop.it[4] === keep && S.shop.hold === 4); }
    assert.strictEqual(S.gold, 1e6 - sum); assert(Core.shopHold(4) && S.shop.hold === -1, '찜 풀기'); Core.shopHold(4);
    assert(Core.prepGo()); assert.strictEqual(Core.shopBuy(0).reason, 'busy', '웨이브 중에는 못 삼'); S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = -1; S.enemies = []; S.crQ = 0; Core.step(DT);
    assert(S.shop.it[4] === keep && S.shop.hold === 4 && Core.shopRrCost() === 20, '찜은 다음 웨이브에도'); S.chOff = null; while (S.shop.it[4].n) assert(Core.shopBuy(4).ok); assert(S.shop.hold === -1 && Core.shopBuy(4).reason === 'sold'); }
  // 사기: 재화 부족, 인벤토리 가득 (쌓이는 것은 됨)
  { const S = rest(3); S.gold = 10; assert.strictEqual(Core.shopBuy(0).reason, 'gold'); S.gold = 1e6; S.inv.fill({ kind: 'p', id: 'heat', g: 0 }); assert.strictEqual(Core.shopBuy(0).reason, 'full');
    S.shop.it[3] = { k: 'i', id: 'pbox', price: 150, n: 3 }; assert.strictEqual(Core.shopBuy(3).reason, 'full'); S.inv[0] = Core.mkItem('pbox'); assert(Core.shopBuy(3).ok && S.inv[0].n === Core.ITEM.pbox + 1 && S.shop.it[3].n === 2, '있는 무더기에 쌓임'); }
  // 금고 여러 개: 빈 칸까지, 다 열면 그 칸도. 등급 확률
  { const S = rest(4); S.inv.fill({ kind: 'p', id: 'heat', g: 0 }); S.inv[0] = Core.mkItem('sbox'); S.inv[0].n = 3; assert.strictEqual(Core.boxMax(0), 0); S.inv[1] = null; assert.strictEqual(Core.boxMax(0), 1); S.inv[2] = null; assert.strictEqual(Core.boxMax(0), 3);
    const r = Core.useItem(0, 3); assert(r.ok && r.got.length === 3 && r.got.every((o) => S.inv[o.at] === o.item && o.item.g === o.q && o.q >= 1) && r.q === Math.max(...r.got.map((o) => o.q)) && r.item.g === r.q);
    // 이어 열기 (T73d): 분해해서 빈 칸이 생긴 만큼 다시 열 수 있음
    S.inv.fill({ kind: 'p', id: 'heat', g: 1 }); S.inv[0] = Core.mkItem('pbox'); S.inv[0].n = 7; S.inv[1] = S.inv[2] = null;
    { const a = Core.useItem(0, Core.boxMax(0)); assert(a.got.length === 2 && S.inv[0].n === 5 && Core.boxMax(0) === 0 && Core.useItem(0, 1).reason === 'full'); Core.meltList([a.got[0].at]); assert.strictEqual(Core.boxMax(0), 1); const b = Core.useItem(0, 9); assert(b.got.length === 1 && b.at === a.got[0].at && S.inv[0].n === 4); }
    // 등급으로 고르기: 그 등급까지의 파츠만. 복제품·흠집·보스 파츠·도전 파츠·무기·아이템은 안 골라짐 (파츠는 복제품만 빼고 직접 고르면 녹음)
    { const P = (g, x) => Object.assign({ kind: 'p', id: 'heat', g }, x), sp = Object.keys(Core.PARTS).filter((id) => Core.PARTS[id].sp); assert(sp.length > 10);
      for (let g = 0; g < 4; g++) for (let q = 0; q < 4; q++) assert.strictEqual(Core.meltPick(P(q), g), q <= g);
      for (const x of [null, P(0, { cp: 1 }), P(3, { fl: 9 }), { kind: 'i', id: 'pbox', g: 0, n: 1 }, { kind: 't' }, S.slots[0], ...sp.map((id) => ({ kind: 'p', id, g: 3 }))]) assert(!Core.meltPick(x, 3), JSON.stringify(x));
      S.inv[5] = { kind: 'p', id: sp[0], g: 3 }; assert(Core.meltable(S.inv[5]) && Core.meltList([5]).n === 1, '보스 파츠도 직접 고르면 녹음'); }
    for (const id of ['pbox', 'sbox']) { const c = [0, 0, 0, 0], N = 8000; for (let i = 0; i < N; i++) { S.inv.fill(null); S.inv[0] = Core.mkItem(id); S.inv[0].n = 1; c[Core.useItem(0, 1).q]++; } c.forEach((x, g) => near(x / N * 100, Core.BOX_W[id][g], 2, id + ' 등급 ' + g)); } }
  // 용광로의 축복: 파츠·파츠 금고 없음. 웨이브가 오르면 특제형이 늘어남
  { const S = rest(5), cnt = (wn) => { S.wn = wn; let s = 0, b = 0; for (let i = 0; i < 1500; i++) { S.shop = null; Core.shopRoll(true); for (const o of S.shop.it) if (o) { if (o.id === 'sbox') s++; if (o.id === 'pbox') b++; } } return s / (s + b); };
    assert(cnt(2) < cnt(10) && cnt(10) < cnt(25), '높은 금고 비중'); S.pacts = ['forge']; for (let i = 0; i < 200; i++) { S.shop = null; Core.shopRoll(true); assert(S.shop.it.slice(0, 3).every((o) => !o) && S.shop.it.slice(3).every((o) => o && o.id !== 'pbox' && o.id !== 'sbox')); } }
  // 예전 저장 (조각이 있던 때): 재화는 웨이브 재화 2개치까지, 조각은 사라짐, 지운 자석 코어는 다시 고름
  { const S = rest(6), J = JSON.parse(JSON.stringify(S)); delete J.eco; delete J.shop; J.shards = 9999; J.gold = 5e5; J.gen = 70; J.inv[3] = { kind: 's', n: 40 }; J.base.lv = 20; J.base.augs[0] = { id: 'h_magnet', g: 2 };
    Core.setState(J); const T = Core.S; assert(T.gold === 2 * BAL.waveG && T.shards === undefined && !T.inv[3] && T.shop && T.pendingAug && T.pendingAug.base && !T.base.augs[0]); }
  ok('재화 고정과 상점 (T53b2): 웨이브 재화·보스 재화 고정, 상품 5칸, 새로고침 20·40·80, 찜, 금고 여러 개, 예전 저장');
}
/* 곁가지 새 노드 (T53c1b) */
{
  const DT = 1 / 60, cc0 = Core.CC.C; Core.CC.C = 1e9;
  const { BL, SG, LS, MT, TS, RL, AC } = Core, near = (a, b, m) => assert(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), m + ' ' + a + ' / ' + b);
  // 무기 하나(2번 칸)와 스킬. 적은 안 나오고 치명타는 crit 로
  const mk = (type, sk, crit) => { const S = game(3); S.spawnAcc = -1e9; S.nextBoss = 1e9; const w = put(type, 2, 100, true); w.sk = sk; Core.dirty(w); w.cd = 99; Core.stats(w).crit = crit || 0; return { S, w, st: Core.stats(w), D: Core.stats(w).dmg }; };
  const run = (t, f) => { for (let i = 0, n = Math.round(t / DT); i < n; i++) { Core.step(DT); if (f) f(i); } };
  const lost = (e) => e.maxHp - e.hp;
  // 예광탄: trN 발마다 레인의 적을 모두 꿰뚫음 (피해 그대로 유지), 다른 발은 첫 적만
  { const { w, D } = mk('blaster', { tracer: 2 }); const E = [420, 360, 300, 240].map((y) => foe2(250, y));
    w.n = BL.trN[1] - 2; w.cd = 0; Core.step(DT); w.cd = 99; run(0.7); assert(lost(E[0]) > 0 && !lost(E[1]), '보통 탄은 첫 적만'); const h = lost(E[0]);
    w.cd = 0; Core.step(DT); w.cd = 99; run(0.7); E.forEach((e, i) => near(lost(e) - (i ? 0 : h), D, '예광탄 ' + i)); }
  // 난사 랭크마다 배수
  { const { w, st } = mk('blaster', { hang: 3, spray: 3 }); near(st.spray, BL.spray, '난사 3랭크'); w.sk.spray = 1; Core.dirty(w); near(Core.stats(w).spray, BL.spray - 2 * BL.sprK, '난사 1랭크'); }
  // ---- 블래스터 리메이크 (T82, 사용자 2026-12-25)
  // 멈춘 탄: 적이 없으면 기지 앞부터 쌓이고(상한), 닿은 적을 하나씩 맞히고, 적을 쏠 때도 hgE 발마다 하나
  { const { S, w, st, D } = mk('blaster', { hang: 2 }); w.cd = 0; run(st.cd * (2 * BL.hgN + 3)); assert.strictEqual(w.hg.length, 2 * BL.hgN, '상한'); assert.strictEqual(w.n, 0, '발사 수는 세지 않음');
    assert(w.hg.every((q) => q.l === 2 && Math.abs(q.x - 250) <= 30) && Math.min(...w.hg.map((q) => q.d)) === BL.hgY && new Set(w.hg.map((q) => q.i)).size === 2 * BL.hgN, '기지 바로 앞부터, 자리는 겹치지 않음');
    w.cd = 99; const top = Math.max(...w.hg.map((q) => q.d)), e = foe2(250, Core.H - top - 60, { speed: 0.1 }), k0 = w.hg.length; run(3, () => { w.cd = 99; });
    const used = k0 - w.hg.length; assert(used > 3, '내려오며 닿은 탄 ' + used); near(lost(e), D * BL.hgM * used, '한 발에 공격력의 hgM');
    S.enemies.length = 0; w.hg = []; foe2(250, 200); w.cd = 0; const n0 = w.n; run(st.cd * 8.5); assert.strictEqual(w.hg.length, Math.floor((w.n - n0) / BL.hgE), '쏠 때 덤'); }
  // 멈춘 탄: 망령 블록과 이어진 동안은 걸리지도 맞히지도 않음, 꺼진 무기의 것은 맞힘, 웨이브가 끝나면 사라짐
  { const { S, w, st, D } = mk('blaster', { hang: 3, spray: 3, bltrain: 1 }); w.cd = 0; run(3); const k = w.hg.length; assert(k > 0);
    Object.defineProperty(w, 'gz', { get: () => 1, set() {}, configurable: true }); Core.dirty(w); w.cd = 0; w.hgT = 9; run(2); assert.strictEqual(w.hg.length, k, '망령: 새로 걸리지 않음');
    const e = foe2(250, Core.H - BL.hgY, { hp: 5e11 }); w.cd = 99; run(0.5); assert.strictEqual(w.hg.length, k, '망령: 가만히'); assert.strictEqual(e.hp, 5e11, '망령: 회복시키지 않음');
    w.bl = 0.001; w.cd = 0; Core.step(DT); assert(w.rl && w.hg.length === k && !S.bullets.some((b) => b.rn), '망령: 탄우도 쉼'); S.bullets.length = 0; w.cd = 99;
    e.pf = 4; e.pfS = Core.stats(w); const h = e.hp; Core.test.pfAdd(e, e.pfS, 1); assert(e.pf === 4 && e.hp === h, '망령: 파편은 늘지도 터지지도 않음');
    delete w.gz; w.gz = 0; Core.dirty(w); S.locks = { 2: { w: 0, l: 9 } }; Core.step(DT); w.cd = 99; run(0.3); assert(w.hg.length < k && e.hp < h, '봉쇄로 꺼진 무기의 멈춘 탄은 맞힘'); S.locks = {}; }
  // 웨이브가 끝나면 사라진다 (연결 모드)
  { const S = game(5); if (!S.prep) { Core.newGame(520, 'pipe'); } const T = Core.S; if (T.prep) { const w = Core.newWeapon('blaster'); w.lv = 60; w.evo = true; w.form = 0; w.skp = 3; w.sk = { hang: 3 }; T.slots[2] = w; T.prep.rdy = 0; for (let i = 0; i < 5 && !T.wave; i++) Core.step(DT); T.prep.rdy = 0; w.hg = [{ l: 2, i: 0, x: 250, d: BL.hgY, t: T.t, f: 2, s: 0 }];
      T.wave.bq = []; T.wave.sT = -1; T.enemies.length = 0; T.spawnAcc = 0; T.pendingBoss = null; Core.step(DT); assert.strictEqual(T.prep.phase, 'rest'); assert(!w.hg, '웨이브 끝'); } else assert(false, '연결 모드가 아님'); }
  // 충전 코일은 물길이 끊긴 시간만 세므로 멈춘 탄을 쏘아도 그대로, 과열 엔진은 적이 없는 동안 식는다
  { const { w } = mk('blaster', { hang: 3 }); w.rp = 0.3; w.cd = 0; run(3); assert(w.hg.length > 0 && w.rp < 0.05, '과열 엔진 식음 ' + w.rp); }
  // 탄우: 재장전할 때마다 멈춘 탄이 어느 레인이든 기지에 가까운 적부터, 없어도 최소 rnN 발
  for (const k of [0, 8]) { const { S, w } = mk('blaster', { hang: 3, spray: 3, bltrain: 1 }); w.cd = 0; if (k) { run(Core.stats(w).cd * k + 0.3); assert(w.hg.length >= k - 1); } else w.hg = [];
    const n = w.hg.length, lane = foe2(250, 260), a = foe2(450, 430), b = foe2(50, 300); w.bl = 0.001; w.cd = 0; Core.step(DT); assert(w.rl, '재장전'); const R = S.bullets.filter((q) => q.rn);
    assert.strictEqual(R.length, Math.max(BL.rnN, n), '날아간 수 ' + R.length); assert.strictEqual(w.hg.length, 0); run(1.2, () => { w.cd = 99; }); assert(lost(a) > 0 && !lost(b), '다른 레인의 가장 가까운 적부터'); }
  // 마지막 탄띠: 양옆 레인에 lbN x 랭크씩, 상한 lbX x 랭크. 끝 칸이면 한쪽만
  { const { S, w } = mk('blaster', { hang: 3, spray: 3, lastbelt: 2 }); foe2(250, 200); const side = (l) => w.hg.filter((q) => q.l === l && q.s).length;
    const rl = () => { w.rl = 0; w.bl = 0.001; w.cd = 0; Core.step(DT); assert(w.rl); w.cd = 99; run(0.5); }; w.hg = []; rl(); assert.deepStrictEqual([side(1), side(3)], [2 * BL.lbN, 2 * BL.lbN], '양옆'); for (let i = 0; i < 6; i++) rl(); assert.deepStrictEqual([side(1), side(3)], [2 * BL.lbX, 2 * BL.lbX], '상한');
    const e = foe2(150, Core.H - BL.hgY); run(0.2); assert(lost(e) > 0, '옆 레인의 적'); S.slots[0] = w; S.slots[2] = null; w.hg = []; S.enemies.length = 0; foe2(50, 200); rl(); assert.deepStrictEqual([side(1), side(3)], [2 * BL.lbN, 0], '끝 칸'); }
  // 예광탄이 멈춘 탄을 깨운다
  { const { S, w, D } = mk('blaster', { hang: 3, tracer: 3 }); w.cd = 0; run(Core.stats(w).cd * 5 + 0.3); w.hg = w.hg.slice(0, 4); const k = w.hg.length, e = foe2(250, 200); w.n = BL.trN[2] - 1; w.hgC = 0; w.cd = 0; Core.step(DT); w.cd = 99; run(0.8); assert.strictEqual(k, 4); assert.strictEqual(w.hg.length, 0, '깨어남'); near(lost(e), D * (1 + BL.hgM * k), '같이 날아가 맞힘'); }
  // 점착탄: 파편 하나마다 어느 무기에게든 치명타 확률, 세는 수의 상한
  { const { w } = mk('blaster', { stick: 3, uboom: 3, oldshard: 1 }); const st = Core.stats(w), o = Core.stats(put('laser', 1, 50)), e = foe2(250, 200); e.pfS = st; const c0 = Core.critP(o, e);
    e.pf = 4; near(Core.critP(o, e) - c0, 4 * 3 * BL.pfC, '파편 4개'); e.pf = BL.odN; near(Core.critP(o, e) - c0, BL.pfCN * 3 * BL.pfC, '상한'); assert(BL.pfCN * 3 * BL.pfC <= 0.35, '다른 치명타와 합쳐 100% 를 넘지 않게'); }
  // 깊이 박힘: 박힌 적을 어느 무기든 치명타로 맞히면 하나 더, 간격 안에는 한 번만, 안 박힌 적에는 없음
  { const { S, w } = mk('blaster', { stick: 3, deepst: 3 }); const o = put('laser', 1, 50), ls = Core.stats(o), e = foe2(250, 200), z = foe2(100, 200); e.pf = 1; e.pfS = Core.stats(w); ls.crit = 1;
    Core.hit(z, 1, ls); assert(!z.pf, '안 박힌 적'); Core.hit(e, 1, ls); Core.hit(e, 1, ls); assert.strictEqual(e.pf, 2, '간격'); S.t += BL.dpI[2] + 0.01; Core.hit(e, 1, ls); assert.strictEqual(e.pf, 3); S.t += 1; ls.crit = -1; Core.hit(e, 1, ls); assert.strictEqual(e.pf, 3, '치명타만'); }
  // 후폭풍: 같은 레인의 뒤쪽 적만
  { const { w, D } = mk('blaster', { stick: 3, backbl: 2 }); const e = foe2(250, 300), back = foe2(260, 220), front = foe2(250, 380), side = foe2(150, 220); e.pf = 4; const st = Core.stats(w); st.crit = -1; Core.test.pfAdd(e, st, 1);
    near(lost(e), D * 3 * BL.pfD, '터짐'); near(lost(back), D * 3 * BL.pfD * 2 * BL.bk, '뒤쪽'); assert(!lost(front) && !lost(side), '앞쪽·옆 레인은 아님'); }
  // 묵은 파편: 5개에서 안 터지고 odN 개에서 더 세게, 쓰러지면 둘레가 받음, 유폭에 함께 터져도 박힌 것은 남음
  { const { w, D } = mk('blaster', { stick: 3, uboom: 3, oldshard: 1 }); const st = Core.stats(w), P = D * 3 * BL.pfD; st.crit = -1; st.pfSp = 0; const e = foe2(250, 200); Core.test.pfAdd(e, st, BL.odN - 1); assert(!lost(e) && e.pf === BL.odN - 1); Core.test.pfAdd(e, st, 1); near(lost(e), P * BL.odN / Core.PF_N * (1 + BL.odG), '가득'); assert.strictEqual(e.pf, 0);
    const d = foe2(250, 400, { hp: 1, maxHp: 1 }), n1 = foe2(300, 400), n2 = foe2(200, 400); n2.pf = 5; n2.pfS = st; d.pf = 5; d.pfS = st; Core.hit(d, 9, st, true, true); assert(d.dead); const A = P * (1 + BL.odG * 4 / (BL.odN - 1)); near(lost(n1), A * BL.odB, '둘레'); near(lost(n2), A * BL.odB + A * BL.ubM[2], '함께 터짐'); assert.strictEqual(n2.pf, 5, '박힌 것은 남음'); }
  // 파편이 가득한 무리에서 끝없이 돌지 않는다 (치명타 100%, 모두 이웃)
  for (const sk of [{ stick: 3, uboom: 3, oldshard: 1, deepst: 3, backbl: 2 }, { stick: 3, uboom: 3, pfmove: 1, deepst: 3, backbl: 2 }]) { const { w, D } = mk('blaster', sk, 1); const st = Core.stats(w); for (let i = 0; i < 60; i++) { const e = foe2(220 + (i % 8) * 9, 200 + (i % 7) * 11, { hp: D * 2, maxHp: D * 2 }); e.pf = 4; e.pfS = st; } const t0 = Date.now(); w.cd = 0; run(3); assert(Date.now() - t0 < 4000, '시간 ' + (Date.now() - t0)); }
  // 예전 저장: 빠진 노드는 이은 노드로, 앞 노드가 모자라면 포인트로
  { const S = game(4), old = (sk, form) => { const w = put('blaster', 0, 100); w.evo = true; w.form = form; w.skp = 10; w.sk = sk; Core.setState(S); return S.slots[0]; };
    let w = old({ gatling: 3, spray: 3, heatw: 1 }, 0); assert.deepStrictEqual(w.sk, { spray: 3, hang: 3, bltrain: 1 }); assert.strictEqual(Core.skillPoints(w).left, 1);
    w = old({ gatling: 1, tracer: 3 }, 0); assert.deepStrictEqual(w.sk, { hang: 1 }, '예광탄은 멈춘 탄 뒤');
    w = old({ stick: 3, pfspread: 2, uboom: 3 }, 1); assert.deepStrictEqual(w.sk, { stick: 3, uboom: 3 }); assert.strictEqual(Core.skillPoints(w).left, 4);
    w = old({ stick: 3, pfspread: 2, pfmove: 1, deepst: 2 }, 1); assert.deepStrictEqual(w.sk, { stick: 3, deepst: 2, uboom: 2 }, '유폭이 덜 찍혀 파편 이동은 돌려줌'); Core.stats(w); }
  // 연쇄 충돌: 슬러그에 밀려난 적이 뒤의 적과 부딪히면 둘 다. 떨어져 있으면 없음
  for (const gap of [45, 140]) { const { w, st, D } = mk('shotgun', { slugb: 3, clash: 2 }); const a = foe2(250, 420), b = foe2(250, 420 - gap, { boss: false }); Core.S.bullets.length = 0;
    const q = { x: 250, y: 470, vx: 0, vy: -600, dmg: D, st, pierce: 0, hit: [], left: 400, c: '#fff', r: 13, rico: 0, split: 0, kn: Core.SLUG_KN, slg: 1, big: 1, pk: 1, d0: 400 }; Core.S.bullets.push(q); run(0.3);
    near(lost(a), D + (gap < 100 ? 2 * SG.cs * D : 0), '밀려난 적'); near(lost(b), gap < 100 ? 2 * SG.cs * D : 0, '부딪힌 적'); assert.strictEqual(Core.S.fx.some((f) => f.k === 'clsh') || gap > 100, true); }
  // 밀고 나가기 (T82): 맞은 적이 모두 사거리의 shTo 지점으로 뭉친다. 그 위의 적은 보통 밀어냄, 보스·저항은 덜, 상자는 그대로, 연쇄 충돌은 놓일 때
  { const slug = (sk, F) => { const m = mk('shotgun', sk), E = F(); m.w.n = Core.SLUG_N - 1; m.w.cd = 0; Core.step(DT); m.w.cd = 99; Core.S.bullets = Core.S.bullets.filter((b) => b.slg); return Object.assign(m, { E }); }, H = Core.H, yT = (k) => H - 0.5 * H * SG.shTo[k];
    for (const k of [1, 2]) { const { E, S } = slug({ slugb: 3, shove: k }, () => [[250, 480], [225, 430], [275, 400], [240, 390]].map(([x, y]) => foe2(x, y, { boss: false })));
      let top = 0; run(1, () => { if (S.fx.some((f) => f.k === 'shvx')) top = 1; }); assert(top, '놓이는 연출');
      const ys = E.map((e) => e.y), xs = E.map((e) => e.x); assert(E.every((e) => Math.abs(e.y - yT(k)) <= SG.shR + 1 && Math.abs(e.x - 250) <= SG.shR + 1), `한 덩어리 ${k}: ${ys.map(Math.round)} / ${xs.map(Math.round)}`); }
    { const { E, D } = slug({ slugb: 3, shove: 2 }, () => [foe2(250, 470, { boss: true, type: 'giant' }), foe2(250, yT(2) - 60, { boss: false })]); run(1);
      assert(Math.abs(470 - E[0].y - 0.5 * (470 - yT(2))) < 1, '보스는 절반 ' + E[0].y); near(yT(2) - 60 - E[1].y, Core.SLUG_KN, '끝 위의 적은 보통 밀어냄'); assert(lost(E[1]) > 0 && lost(E[1]) < 2 * D); }
    { Core.CC.C = cc0; const { E } = slug({ slugb: 3, shove: 2 }, () => { const e = foe2(250, 470, { boss: false }); e.cc = 2; e.ccT = Core.S.t; return [e]; }); run(1); assert(470 - E[0].y < 25, '누적 제어 내성 ' + (470 - E[0].y)); Core.CC.C = 1e9; }
    { const { E, w, S } = slug({ slugb: 3, shove: 2 }, () => [foe2(250, 470, { boss: false })]); run(2.98); E[0].y = 470; w.n = Core.SLUG_N - 1; w.cd = 0; Core.step(DT); w.cd = 99; S.bullets = S.bullets.filter((b) => b.slg); run(1); const u = (470 - E[0].y) / (470 - yT(2)); assert(Math.abs(u - (1 - Math.exp(-3 / SG.shT))) < 0.03, '곧바로 다시 밀면 덜 감 ' + u); }
    { const { E, S, D } = slug({ slugb: 3, shove: 2, clash: 3 }, () => [foe2(235, 470, { boss: false }), foe2(265, 330, { boss: false })]); let n0 = 0; run(0.2, () => { n0 += S.fx.filter((f) => f.k === 'clsh').length; }); assert(!n0, '밀리는 동안은 안 부딪힘'); run(0.8);
      assert(lost(E[0]) > D * (3 * SG.slug + SG.shD[2] + 3 * SG.cs) * 0.99, '놓일 때 부딪힘 ' + lost(E[0]) / D); }
    { const m = mk('shotgun', { slugb: 3, shove: 2 }); m.w.gz = 1; const e = foe2(250, 450, { boss: false }); e.hp = 1e10; const b = { x: 250, y: 470, vx: 0, vy: -600, dmg: 1, st: Object.assign({}, m.st, { gz: 1 }), pierce: 99, hit: [], left: 400, c: '#fff', r: 13, rico: 0, split: 0, kn: Core.SLUG_KN, slg: 1, big: 1, pk: 1, d0: 400 }; Core.S.bullets.push(b); Core.step(DT); assert(!b.car || !Core.ghW, '망령 블록과 이어지면 안 붙음'); } }
  // 걷어차기 (T82): 기지에 닿기 직전의 적만, 간격마다 하나. 길의 적과 부딪혀 둘 다 피해. 보스는 절반, 상자는 안 참
  { const H = Core.H, low = (r) => H - r - SG.kkH + 5, mk1 = (sk, F) => { const m = mk('shotgun', sk); m.E = F(); return m; };
    { const { E, S, D, w } = mk1({ kickup: 3 }, () => [foe2(250, low(12), { boss: false, r: 12 }), foe2(250, low(12) - 120, { boss: false, r: 12 }), foe2(250, low(12) - 3, { boss: false, r: 12 }), foe2(50, low(12) + 4, { boss: false, r: 12 })]); const y0 = E[0].y; Core.step(DT);
      assert(S.kkL.length === 1 && S.kkL[0].e === E[0] && S.fx.some((f) => f.k === 'kick'), '가장 가까운 하나, 사거리 밖 레인은 안 참'); near(w.kkT, SG.kkCd[3], '간격'); run(1.5); assert(S.kkL.length === 0 && y0 - E[0].y > 0.5 * SG.kkL * H, '위로 날아감 ' + (y0 - E[0].y));
      near(lost(E[1]), SG.kk * D, '길의 적'); assert(lost(E[0]) >= SG.kk * D * 0.999 && !lost(E[3])); assert(E[2].y > low(12) - 5 || lost(E[2]), '하나만'); }
    { const { E, S } = mk1({ kickup: 3 }, () => [foe2(250, low(20) - 40, { boss: false, r: 20 }), foe2(250, low(20), { boss: false, r: 20, cr: { t: 9, id: 'x' } })]); Core.step(DT); assert(!S.kkL || !S.kkL.length, '아직 멀면, 상자면 안 참'); }
    { const { E, S } = mk1({ kickup: 1 }, () => [foe2(250, low(40), { boss: true, type: 'giant', r: 40 })]); const y0 = E[0].y; Core.step(DT); assert(S.kkL.length === 1); near(S.kkL[0].d0, 0.5 * SG.kkL * H, '보스 절반'); run(1.5); assert(y0 - E[0].y < 0.55 * SG.kkL * H); }
    { Core.CC.C = cc0; const { E, S } = mk1({ kickup: 1 }, () => { const e = foe2(250, low(12), { boss: false, r: 12 }); e.cc = 3; e.ccT = Core.S.t; return [e]; }); Core.step(DT); assert(!S.kkL || !S.kkL.length, '내성이 큰 적은 고르지 않음'); Core.CC.C = 1e9; }
    { const { S } = mk1({ kickup: 3 }, () => [foe2(250, low(12), { boss: false, r: 12 })]); Core.step(DT); const J = JSON.parse(JSON.stringify(S)); assert(!('kkL' in J) && !('kkM' in J.enemies[0]), '저장에 안 들어감'); } }
  // 잔해 매설 (T82): 산탄으로 wrN 마리째 쓰러뜨린 자리에 지뢰. 지뢰로 쓰러뜨린 것은 안 셈, 최대 개수와 따로, 무기마다 wrX 개까지
  { const m = mk('shotgun', { mineb: 3, wreckm: 2 }), { S, w, st, D } = m; w.mt = 1e9; const shoot = (x, y) => { const e = foe2(x, y, { hp: 1, maxHp: 1, boss: false, speed: 0 }); Core.S.bullets.push({ x, y: y + 30, vx: 0, vy: -900, dmg: D, st, pierce: 0, hit: [], left: 60, c: '#fff', r: 5, rico: 0, split: 0, kn: 0, pk: 1, d0: 60 }); run(0.1); assert(e.dead); };
    for (let i = 1; i < SG.wrN[2]; i++) shoot(200, 300); assert(!S.mines.length, 'wrN 전'); shoot(310, 280); assert(S.mines.length === 1 && S.mines[0].wr && Math.abs(S.mines[0].x - 310) < 3 && Math.abs(S.mines[0].y - 280) < 3, '쓰러진 자리'); near(S.mines[0].dmg, D * 3 * SG.mine, '산탄 지뢰와 같은 피해');
    const v = foe2(310, 280, { hp: 1, maxHp: 1, boss: false, speed: 0 }); run(SG.wrArm - 0.25); assert(!v.dead, '남자마자는 안 터짐'); run(0.4); assert(v.dead && !S.mines.length && !(w.wrK > 0), '지뢰로 쓰러뜨린 것은 안 셈');
    for (let i = 0; i < 60; i++) shoot(30 + (i % 9) * 55, 60 + Math.floor(i / 9) * 30); assert.strictEqual(S.mines.length, SG.wrX, '무기마다 최대'); w.mt = 0; run(0.05); assert.strictEqual(S.mines.filter((q) => !q.wr).length, 1, '산탄 지뢰는 따로 셈'); }
  // 산탄 지뢰는 사거리 안에서 적이 가장 많은 레인에
  { const { S, w } = mk('shotgun', { mineb: 1 }); for (const x of [340, 350, 360, 250, 150]) foe2(x, 270, { boss: false, speed: 0, r: 5 }); for (const x of [150, 160, 140, 155]) foe2(x, 60, { boss: false, speed: 0 }); for (let i = 0; i < 12; i++) { S.mines.length = 0; w.mt = 0; Core.step(DT); assert.strictEqual(Math.floor(S.mines[0].x / Core.LW), 3, '레인'); } }
  // 예전 저장: 뺀 노드는 그 자리를 이은 노드로
  { const S = game(3), w = put('shotgun', 2, 95); assert(Core.evolve(2, 0).ok); w.skp = 10; w.sk = { slugb: 3, twoshot: 2, homer: 1, pointbl: 2 }; w.ag = 0.05; const v = put('shotgun', 1, 95); assert(Core.evolve(1, 1).ok); v.skp = 10; v.sk = { mineb: 3, quickm: 1, bait: 2 };
    const T = JSON.parse(JSON.stringify(S)); for (const x of T.slots) if (x) delete x._s; Core.setState(T); assert.deepStrictEqual(Core.S.slots[2].sk, { slugb: 3, homer: 1, shove: 2, kickup: 2 }); assert.deepStrictEqual(Core.S.slots[1].sk, { mineb: 3, bait: 2, wreckm: 1 }); assert.strictEqual(Core.skillPoints(Core.S.slots[2]).left, 0);
    Core.S.spawnAcc = -1e9; foe(250, 420); run(3); }
  // 미끼: 밟으면 곧바로 터지지 않고 bt 초 동안 끌어 모은 뒤 터진다. 상자는 안 끌림, 보스는 절반
  { const go = (sk) => { const { S, w, st, D } = mk('shotgun', sk); w.mt = 1e9; S.mines.push({ x: 250, y: 300, t: 12, tr: 16, R: 60, dmg: D, st, wk: w, mini: 0, ph: 0, cl: 0 }); foe2(250, 290); const f = foe2(345, 300), b = foe2(155, 300, { boss: true, type: 'giant' }); run(0.1); const m0 = S.mines.length; run(SG.bt + 0.1); return { f, b, m0, m1: S.mines.length }; };
    const x = go({ mineb: 3 }), y = go({ mineb: 3, bait: 3 }); assert(x.m0 === 0 && !lost(x.f) && x.f.x === 345); assert(y.m0 === 1 && y.m1 === 0 && lost(y.f) > 0, '미끼: 모아서 터짐'); assert(y.f.x < 300 && y.b.x - 155 > 5 && y.b.x - 155 < 345 - y.f.x, '보스는 덜 끌림'); }
  // 굵어지는 빔: 기지에 가까운 순서로 뒤의 적일수록
  { const { w, D } = mk('laser', { thickb: 3 }); const E = [200, 440, 320].map((y) => foe2(250, y)); w.cd = 0; Core.step(DT);
    [2, 0, 1].forEach((i, k) => near(lost(E[k]), D * (1 + 3 * LS.tk * i), '굵어지는 빔 ' + i)); }
  // 산란: 갈래에 맞은 적 둘레로. 모인 빛: gaN 번째 발사는 갈래가 모두 체력이 가장 많은 적에게
  { const { w, st, D } = mk('laser', { prismb: 3, scatter: 3 }); foe2(250, 450); const a = foe2(350, 250), c = foe2(410, 250); w.n = 0; w.cd = 0; Core.step(DT); near(lost(a), D * st.prism, '갈래'); near(lost(c), D * 3 * LS.sc, '산란'); }
  { const { w, st, D } = mk('laser', { prismb: 3, gather: 2 }); foe2(250, 450); foe2(250, 400); const a = foe2(350, 200), top = foe2(50, 200, { hp: 5e12, maxHp: 5e12 }); w.n = LS.gaN - 1; w.cd = 0; Core.step(DT); assert(!lost(a)); near(lost(top), D * st.prism * 4 * (1 + 2 * LS.ga), '모인 빛: 뚫은 적 둘 x 갈래 둘'); }
  // 전술핵: 핵탄두를 쏜 뒤 tnK x 랭크 발 (T82e). 불발탄: 박혀 있다가 핵탄두가 터지면
  { const { S, w, D } = mk('mortar', { nukeb: 3, tacnuke: 2 }), shot = () => { S.shells.length = 0; w.cd = 0; Core.step(DT); w.cd = 99; return S.shells.find((q) => !q.nuke); }; const e = foe2(250, 300); w.nkT = 1e9; assert(!shot().tn, '핵탄두 앞에는 보통 포탄');
    w.nkT = 0; run(DT); w.nkT = 1e9; run(1); let k = 0; for (let i = 0; i < 9; i++) { const q = shot(); if (q.tn) { k++; assert(i < k, '잇달아'); near(q.R, Core.stats(w).blast * MT.tnR, '전술핵 범위'); near(q.dmg, D * MT.tn, '전술핵 피해'); } } assert.strictEqual(k, 2 * MT.tnK, '전술핵 발 수'); }
  { const { S, w, D } = mk('mortar', { nukeb: 3, dud: 3 }); w.nkT = 1e9; w.n = MT.duN - 1; const e = foe2(250, 300); w.cd = 0; Core.step(DT); w.cd = 99; run(1); const P = () => S.pools.filter((p) => p.kind === 'dud'); assert(P().length === 1, '불발탄 박힘'); const h = lost(e); e.x = P()[0].x; e.y = P()[0].y; run(1); near(lost(e), h, '그냥은 안 터짐');
    for (let k = 0; k < MT.duMx + 3; k++) { w.n = MT.duN - 1; w.cd = 0; Core.step(DT); w.cd = 99; run(0.7); } assert(P().length === MT.duMx, '최대 개수 ' + P().length);
    w.nkT = 0; run(0.02); w.nkT = 1e9; w.cd = 99; const f0 = S.fx.length; run(2.2); assert(P().length === 0, '핵탄두와 함께 모두 폭발'); }
  // 돌기둥: 끝에서 밀어 올림
  { const life = (sk) => { const { S, w, D } = mk('mortar', sk); const E = []; for (let x = 60; x < 450; x += 26) for (let y = 120; y < 480; y += 30) E.push(foe2(x, y)); w.cd = 0; Core.step(DT); w.cd = 99; let t = 0, sl = 0, up = 0; run(6, () => { if (S.pools.some((p) => p.kind === 'crk')) t += DT; for (const e of E) { sl = Math.max(sl, e.slowPct); } }); up = E.filter((e, i) => e.y < 120 + 30 * (i % 12) - 1).length; return { t, sl, up }; };
    const a = life({ crackb: 3 }), c = life({ crackb: 3, pillar: 3 }); assert(!a.sl && !a.up); assert(c.up > 0 && c.up < 60, '돌기둥 ' + c.up); }
  // 터지는 점액: 시간이 다 된 덩이가 터지고 둘레에 부식
  { const { S, w, D } = mk('acid', { blob: 3, blobpop: 3 }); const e = foe2(250, 300); S.blobs.push({ wk: w, x: 250, y: 290, t: 0.05, k: 0, sd: 0, ht: 0, hx: 250, hy: 290 }); run(0.1); assert(!S.blobs.length && lost(e) >= D * 3 * AC.pp - 1e-6 && e.cor > 0, '터지는 점액'); }
  Core.CC.C = cc0;
  ok('곁가지 새 노드 (T53c1b): 예광탄·마지막 탄띠·깊이 박힘·연쇄 충돌·미끼·굵어지는 빔·산란·모인 빛·전술핵·불발탄·돌기둥·터지는 점액');
}

/* 칼 (T77): 선 하나, 발도, 난무. 사거리 모양을 켜고 돈다 */
{
  WEAPONS.blade.zone = ZONE0.blade;
  const DT = 1 / 60, B = Core.BLD, near = (a, b, m) => assert(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} ≠ ${b}`), lost = (e) => e.maxHp - e.hp;
  const run = (t, f) => { for (let i = 0; i < Math.round(t * 60); i++) { Core.step(DT); if (f) f(i * DT); } };
  const mk = (sk) => { game(1); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; const w = put('blade', 2, 100, !!sk); if (sk) w.sk = Object.assign({}, sk); Core.dirty(w); const st = Core.stats(w); st.crit = 0; w.cd = 99; return { S, w, st, D: st.dmg, go: () => { w.cd = 0; Core.step(DT); w.cd = 99; } }; };
  const far = 9e10, foe = (x, y, o) => foe2(x, y, Object.assign({ hp: far, maxHp: far }, o || {}));
  // 기본: 가장 많이 걸리는 방향으로 한 줄, 피해는 반 박자 뒤, 선이 지나간 순간의 적만. 사거리는 정면과 양옆 1레인, 높이 60%
  { const { S, D, go } = mk(); const on = [foe(180, 460), foe(250, 400), foe(320, 340)], off = foe(330, 480); go(); assert(on.every((e) => !lost(e)), '선만 지나감');
    const f = S.fx.find((q) => q.k === 'cutln'); assert(f && f.x1 > f.x0, '선'); const late = foe(250, 400); run(B.dl + 0.03); on.forEach((e) => near(lost(e), D, '비스듬한 셋')); assert(!lost(off) && !lost(late), '선 밖, 나중에 온 적'); }
  { const { w, go } = mk(); for (const [x, y] of [[40, 400], [460, 400], [250, 520 * 0.4 - 25]]) foe(x, y); go(); assert.strictEqual(w.n, 0, '사거리 밖만 있으면 베지 않음'); foe(150, 300); go(); assert.strictEqual(w.n, 1, '옆 레인은 닿음'); }
  { const { S, go } = mk(); for (let i = 0; i < 12; i++) foe(170 + i * 14, 420); go(); run(B.dl + 0.03); assert.strictEqual(S.enemies.filter(lost).length, WEAPONS.blade.cap, '최대 타격 수'); }
  // 기 모으기: 간격·길이·피해, 쓰러진 적은 갈라짐. 일도양단: 남은 체력이 적으면 쓰러짐 (보스는 1/10)
  { const { S, st, D, go } = mk({ iai: 3 }); const a = foe(250, 430), b = foe(200, 430, { hp: 1, maxHp: 1 }); go(); const f = S.fx.find((q) => q.k === 'cutln'); near(Math.hypot(f.x1 - f.x0, f.y1 - f.y0), B.len * B.iaL, '긴 선'); S.fx.length = 0; run(B.iaDl + 0.02); near(lost(a), D * st.iai, '기 모으기'); assert(b.dead && S.fx.some((q) => q.k === 'cutk'), '갈라짐'); near(st.cd, WEAPONS.blade.cd / BAL.baseRate * B.iaCd, '간격'); }
  { const { D, st, go } = mk({ iai: 3, halve: 2 }), M = 1e9, h = (p) => ({ maxHp: M, hp: M * p + D * st.iai }), a = foe(200, 430, h(st.hlv * 0.98)), b = foe(250, 430, h(st.hlv * 1.05)), bs = foe(300, 430, Object.assign(h(st.hlv * 0.9), { boss: true, type: 'giant' })); go(); run(0.3); assert(a.dead && !b.dead && !bs.dead, '일도양단'); near(st.hlv, 2 * B.sp, '문턱');
    bs.hp = M * st.hlv * 0.098 + D * st.iai; b.hp = 1e15; b.maxHp = 1e15; go(); run(0.3); assert(bs.dead, '보스는 1/10 에서'); }
  // 되베기: 셋 이상 베면 다른 방향으로, 랭크만큼 이어짐. 둘이면 안 이어짐
  { for (const [n, k, want] of [[2, 3, 1], [5, 1, 2], [5, 3, 4]]) { const { S, go } = mk({ iai: 3, recut: k }); for (let i = 0; i < n; i++) foe(200 + 25 * i, 420); if (n > 2) for (let i = 1; i < 5; i++) { foe(250, 420 - 30 * i); foe(250 + 26 * i, 420 - 30 * i); foe(250 - 26 * i, 420 - 30 * i); }
      const F = new Set(); go(); run(1.2, () => S.fx.forEach((q) => q.k === 'cutln' && F.add(q))); S.fx.forEach((q) => q.k === 'cutln' && F.add(q)); const A = [...F].map((q) => Math.atan2(q.y1 - q.y0, q.x1 - q.x0)); assert.strictEqual(A.length, want, `되베기 ${n}마리 ${k}랭크: ${A.length}`);
      for (let i = 1; i < A.length; i++) { const d = Math.abs(A[i] - A[i - 1]) % Math.PI; assert(Math.min(d, Math.PI - d) >= B.reA - 1e-9, '다른 방향'); } } }
  // 잔상: 베인 적은 빼고 새로 닿는 적만 한 번, 시간이 다 되면 사라짐
  { const { S, st, D, go } = mk({ afterim: 3 }); const a = foe(250, 430); go(); run(0.3); near(lost(a), D, '베인 적은 한 번'); const b = foe(a.x, a.y); run(0.5); near(lost(b), D * st.aft, '넘는 적'); near(lost(a), D, '다시 안 벰'); run(B.aiT); assert(!S.pools.length, '사라짐'); const c = foe(a.x, a.y); run(0.1); assert(!lost(c)); }
  // 어긋나기: B.sfN 번째 베기마다 (되베기는 안 셈), 끝에서 끝까지, 위쪽의 적만 밀려남, 보스는 절반
  { const { S, w, st, D, go } = mk({ iai: 3, halve: 2, shift: 1, recut: 3 }); for (let i = 1; i < B.sfN; i++) { S.enemies.length = 0; for (let j = 0; j < 5; j++) foe(200 + 25 * j, 420); S.fx.length = 0; go(); run(1); assert(!S.fx.some((q) => q.k === 'shift') && w.sfC === i, '되베기는 안 셈'); }
    S.enemies.length = 0; S.pools.length = 0; w.sk = { iai: 3, halve: 2, shift: 1 }; Core.dirty(w); Core.stats(w).crit = 0; const on = [foe(60, 420), foe(250, 420), foe(440, 420)], up = foe(250, 250), boss = foe(400, 250, { boss: true, type: 'giant', r: 50 }), low = foe(250, 500); S.fx.length = 0; const y = [up.y, boss.y, low.y]; go(); const f = S.fx.find((q) => q.k === 'cutln'); assert(f.x0 < 0 && f.x1 > 500, '끝에서 끝까지'); run(1.2);
    on.forEach((e) => near(lost(e), D * st.iai, '양 끝도 베임')); near(y[0] - up.y, B.sfK, '밀려남'); near(y[1] - boss.y, B.sfK / 2, '보스는 절반'); assert(low.y === y[2] && !lost(up) && w.sfC === 0, '아래쪽은 그대로'); }
  // 연참: 한 적에게 n 번, 쓰러지면 남은 베기는 다음 적에게. 그림자 칼
  { const { st, D, go } = mk({ flurry: 3 }), n = B.rc0 + 3 * B.rc; assert.strictEqual(st.ren, n); const a = foe(250, 430), b = foe(240, 400); go(); run(1); near(lost(a), D * B.rcD * n, '연참'); assert(!lost(b), '다른 적은 안 맞음'); a.maxHp = 10 * D * B.rcD; a.hp = D * B.rcD * 1.5; go(); run(1); assert(a.dead); near(lost(b), D * B.rcD * (n - 2), '남은 베기는 다음 적에게'); }
  { const { st, D, go } = mk({ flurry: 3, shade: 2 }); const a = foe(250, 430); go(); run(1); near(lost(a), D * B.rcD * st.ren * (1 + 2 * B.sh), '그림자 칼'); }
  // 긴 칼끝: 가까운 적도 몫만큼, 멀면 안 닿음. 칼춤
  { const { st, D, go } = mk({ flurry: 3, longtip: 3 }); const a = foe(250, 430), b = foe(250, 380), c = foe(250, 200); go(); run(1); near(lost(b), D * B.rcD * st.ren * 3 * B.tp, '긴 칼끝'); assert(!lost(c)); near(lost(a), D * B.rcD * st.ren, '노린 적은 그대로'); }
  { const { S, w } = mk({ bdance: 3 }); foe(250, 430); w.cd = 0; Core.step(DT); const c1 = w.cd; for (let i = 0; i < 12; i++) { w.cd = 0; Core.step(DT); } near(c1 / w.cd, (1 + B.bd * 3 * B.bdN) / (1 + B.bd * 3), '칼춤 최대'); w.cd = 99; run(B.bdT + 0.1); w.cd = 0; Core.step(DT); near(w.cd, c1, '쉬면 풀림'); assert(w.bdC === 1 && S.t > 0); }
  // 벌어지는 상처: 움직인 거리만큼 (내려온 것도 밀려난 것도), 안 움직이면 0, 지속이 끝나면 없음
  { const { st, D, go } = mk({ flurry: 3, shade: 2, wound: 1 }); const hitD = D * B.rcD * st.ren * (1 + 2 * B.sh), a = foe(250, 400); go(); run(0.6); near(lost(a), hitD, '안 움직이면 상처 피해 없음'); a.y -= 40; Core.step(DT); near(lost(a), hitD + D * B.wd * 0.4, '밀려난 거리'); a.speed = 0.05; const y0 = a.y, l0 = lost(a); run(1); near(lost(a) - l0, D * B.wd * (a.y - y0 - 0.05 * 520 * DT) / 100, '내려온 거리'); a.speed = 0; run(B.wdT); const l1 = lost(a); a.y -= 30; run(0.1); near(lost(a), l1, '끝나면 없음'); }
  // 한붓 베기: 두 번 누르기(act) → 긋기를 기다림 → 그은 길 위의 적만, 길이 제한, 쿨타임. 안 그으면 짧은 쿨타임
  const pipe = (form, sk) => { Core.seed(3); Core.newGame(520, 'pipe', ['laser', 'pulse', 'blade', 'rail', 'acid']); const S = Core.S, w = S.slots[2]; w.evo = true; w.form = form; w.lv = 95; w.skp = 10; w.sk = sk; Core.dirty(w);
    Core.step(DT); assert(!Core.act(2), '준비 시간에는 못 켬'); S.prep.rdy = 0; S.wave.bq = []; for (let r = 0; r < 4; r++) S.m3.g[r * S.m3.C + 2].s = 'blade'; Core.step(DT); S.enemies.length = 0; const st = Core.stats(w); st.crit = 0; w.cd = 99; return { S, w, st }; };
  { const { S, w, st } = pipe(0, { iai: 3, halve: 2, onestroke: 1 });
    const on = foe(200, 200), off = foe(420, 200), end = foe(250, 20); assert(Core.actList(2).join() === 'br' && Core.act(2) && S.br && !Core.brReady(2), '긋기를 기다림'); assert(JSON.stringify(S).indexOf('"br":{"w"') < 0, '저장에 안 들어감');
    Core.brushCut([[100, 200], [300, 200]]); assert(!S.br && !lost(on)); near(w.brT, B.brCd, '쿨타임'); run(B.brDl + 0.03); near(lost(on), st.dmg * st.br, '한붓 베기'); assert(!lost(off) && !lost(end));
    const T = Core.brushTrim([[0, 0], [300, 0], [300, 9999]]); near(T[2][1], B.brL - 300, '길이 제한');
    w.brT = 0; assert(Core.act(2)); Core.brushEnd(); near(w.brT, B.brRe, '안 그으면'); w.brT = 0; assert(Core.act(2)); S.slots[2] = Core.newWeapon('rail'); Core.step(DT); assert(!S.br, '무기가 사라지면 끝'); }
  // 난도질: 터치한 곳 둘레에서 체력이 가장 높은 적, 쓰러지면 그 자리에서 다음, 둘레에 없으면 가장 가까운 적. 전장 어디나
  { const { S, w, st } = pipe(1, { flurry: 3, hack: 1, shade: 2 }), K = st.dmg * st.hck * (1 + st.shd); const top = foe(60, 60, { hp: 5e10 }), big = foe(120, 90, { hp: 8e10, maxHp: 8e10 }), out = foe(420, 300); top.maxHp = 5e10;
    assert(Core.actList(2).join() === 'hk' && Core.act(2) && S.br && S.br.hk && !Core.hackReady(2), '터치를 기다림'); Core.hackAt(70, 70); assert(!S.br, '터치하면 바로 풀림'); near(w.hkT, B.hkCd, '쿨타임'); run(1); near(lost(big), K * B.hkN, '가장 튼튼한 적'); assert(!lost(top) && !lost(out));
    w.hkT = 0; big.maxHp = big.hp = K * 2.5; top.hp = top.maxHp = K * 2; assert(Core.act(2)); Core.hackAt(70, 70); run(1); assert(big.dead && top.dead && lost(out) > 0, '쓰러지면 둘레의 다음 적, 없으면 가장 가까운 적');
    w.hkT = 0; assert(Core.act(2)); run(B.brT + 0.1); assert(!S.br && w.hkT > 0 && w.hkT <= B.brRe, '안 터치하면'); }
  { const { S, w, D, st } = mk({ iai: 3, halve: 2, onestroke: 1 }); const a = foe(250, 100), b = foe(150, 80); run(0.5); near(lost(a), D * st.br, '도구는 스스로 그음'); near(lost(b), D * st.br, '이어서'); assert(w.brT > 0 && !S.br); }
  { const { w, D, st } = mk({ flurry: 3, shade: 2, hack: 1 }); const a = foe(250, 100); run(1); near(lost(a), D * st.hck * B.hkN * (1 + st.shd), '도구는 스스로 터치'); assert(w.hkT > 0); }
  // 싸우는 중의 저장: 숨긴 참조가 빠져도 오류 없이 이어진다
  for (const sk of [{ iai: 3, recut: 3, afterim: 3 }, { flurry: 3, shade: 2, wound: 1, longtip: 3 }, { flurry: 3, shade: 2, hack: 1 }]) { const { S, go } = mk(sk); for (let i = 0; i < 6; i++) foe(190 + 25 * i, 420, { speed: 0.03, hp: 1e6, maxHp: 1e6 }); go(); const T = JSON.parse(JSON.stringify(S)); for (const x of T.slots) if (x) delete x._s; Core.setState(T); run(3); assert(Core.S.enemies.every((e) => Number.isFinite(e.hp) && Number.isFinite(e.y)), '저장'); }
  // 예전 칼의 저장: 없어진 노드는 버리고 포인트가 돌아온다
  { const S = game(3), w = put('blade', 2, 80); assert(Core.evolve(2, 1).ok); w.skp = 7; w.sk = { dual: 3, bwind: 2, bdance: 2 }; const T = JSON.parse(JSON.stringify(S)); for (const x of T.slots) if (x) delete x._s; Core.setState(T); const v = Core.S.slots[2]; assert.deepStrictEqual(v.sk, { bdance: 2 }); assert.strictEqual(Core.skillPoints(v).left, 5); }
  // 연결 판·무작위 뽑기에 새 무기도 나온다, 고를 수 있다
  { const seen = new Set(); for (let i = 1; i < 60; i++) { Core.seed(i); T0.newGame({}, 520, 'pipe'); Core.S.slots.forEach((w) => seen.add(w.type)); } assert.strictEqual(seen.size, WEAPON_IDS.length, '무작위 시작 무기에 모든 무기'); }
  WEAPONS.blade.zone = null;
  ok('칼 (T77): 선의 방향과 사거리, 발도(기 모으기, 일도양단, 되베기, 잔상, 어긋나기, 한붓 베기), 난무(연참, 그림자 칼, 긴 칼끝, 칼춤, 벌어지는 상처, 난도질), 저장');
}

/* 드론 (T53c4): 쫓아가 쏨, 내려앉기, 편대, 모함. 사거리 모양(T55c)을 켜고 돈다 */
{
  WEAPONS.drone.zone = ZONE0.drone;
  const DT = 1 / 60, R = Core.DRN, near = (a, b, m) => assert(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} ≠ ${b}`), lost = (e) => e.maxHp - e.hp;
  const run = (t, f) => { for (let i = 0; i < Math.round(t * 60); i++) { Core.step(DT); if (f) f(i * DT); } };
  const mk = (sk, k) => { game(1); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; S.slots.fill(null); const w = put('drone', k == null ? 2 : k, 100, !!sk); if (sk) w.sk = Object.assign({}, sk); Core.dirty(w); const st = Core.stats(w); st.crit = 0; w.cd = 99; return { S, w, st, D: st.dmg, go: () => { w.cd = 0; Core.step(DT); w.cd = 99; } }; };
  const far = 9e9, foe = (x, y, o) => foe2(x, y, Object.assign({ hp: far, maxHp: far }, o || {}));
  // 기본: 끝 칸에서 양옆 2레인까지의 기지에 가장 가까운 적을 쫓아가 쏘고, 노릴 적이 없으면 칸 위로 돌아온다
  { const { S, w, D, st, go } = mk(null, 0); const a = foe(250, 300), b = foe(60, 200), z = foe(450, 420); run(2.2); const d = w.dr[0]; assert(w.dr.length === 1 && d.tg === a && Math.hypot(d.x - 250, d.y - 300) < R.rg, '표적 가까이로'); go(); run(0.5); near(lost(a), D, '한 발'); assert(!lost(b) && !lost(z), '사거리 밖의 더 가까운 적은 안 쏨');
    const c = foe(150, 320); run(0.1); assert(d.tg === a, '조금 더 가까운 적으로는 안 바꿈'); c.y = 300 + R.stk + 20; run(0.1); assert(d.tg === c); S.enemies.length = 0; run(2.5); assert(!d.tg && Math.abs(d.x - 50) < 26 && d.y > 430 && d.y < 480 && d.up === 1, '칸 위에 떠 있음 ' + d.x + ' ' + d.y);
    foe(250, 520 - st.range * 520 - 40); foe(350, 400); run(0.2); assert(!d.tg, '사거리 밖'); w.n = 5; go(); assert(w.n === 5, '쏠 적이 없으면 헛돌지 않음'); }
  // 사거리 모양 (T55c): 가로 반폭 2.5레인, 세로는 range. 가운데 칸은 다섯 레인, 끝 칸은 세 레인, 사거리 % 로 함께 커짐
  { for (const k of [0, 2, 4]) { const { st } = mk(null, k), L = [50, 150, 250, 350, 450].map((x) => foe(x, 300, { r: 12 })), wx = k * 100 + 50; assert.strictEqual(L.map((e) => (Core.inReach(e, wx, st) ? 1 : 0)).join(''), ['11100', '', '11111', '', '00111'][k]); }
    const { w, st } = mk(null, 0); near(st.zone.hw, 250, '반폭'); const e = foe(350, 300, { r: 12 }), hi = foe(50, 520 - st.range * 520 - 20, { r: 12 }); assert(!Core.inReach(hi, 50, st) && !Core.inReach(e, 50, st)); w.augs = [{ id: 'a_range', g: 3 }]; Core.dirty(w); const s2 = Core.stats(w); near(s2.zone.hw, 250 * (1 + Core.AUGS.a_range.v[3] / 100), '가로도 커짐'); assert(s2.range === 1, '세로는 전장 끝까지'); assert(Core.inReach(e, 50, s2) && Core.inReach(hi, 50, s2)); }
  // 노리던 적이 사거리 밖으로 옮겨 가면 놓고 돌아오고, 들어오면 다시 쏜다. 밖에만 적이 있을 때 봉쇄·이어하기를 거쳐도 멈추지 않는다
  { const { S, w, go } = mk(null, 0); const a = foe(250, 300); run(2); const d = w.dr[0]; assert(d.tg === a); a.x = 450; run(3); assert(!d.tg && Math.abs(d.x - 50) < 26 && d.up === 1, '놓고 돌아옴 ' + d.x); go(); run(0.5); assert(!lost(a)); a.x = 150; run(1.5); go(); run(0.4); assert(lost(a) > 0, '다시 쏨');
    a.x = 450; run(1); const J = JSON.stringify(S); Core.setState(JSON.parse(J)); for (const x of Core.S.slots) if (x) delete x._s; const T = Core.S, v = T.slots[0], q = T.enemies.find((e) => !e.dead); q.hp = q.maxHp; run(1); assert(v.dr.length === 1 && !v.dr[0].tg && v.dr[0].up === 1, '이어하기: 떠서 기다림'); q.x = 250; v.cd = 0; run(1.5); assert(lost(q) > 0, '이어하기 뒤 쏨'); }
  { Core.seed(3); Core.newGame(520, 'pipe', ['drone', 'pulse', 'laser', 'rail', 'acid']); const S = Core.S, w = S.slots[0], g = S.m3.g; for (let r = 0; r < S.m3.R; r++) for (let c = 0; c < S.m3.C; c++) g[r * S.m3.C + c].s = c === 0 && r < 4 ? 'drone' : ['laser', 'rail', 'acid'][(r + c) % 3];
    S.hp = S.maxHp = 1e9; Core.step(DT); S.prep.rdy = 0; S.wave.bq = []; S.enemies.length = 0; const e = foe(450, 300, { type: 'jammer', boss: true, abT: 1e9 }), keep = () => { S.enemies = S.enemies.filter((q) => q === e); e.x = X; }; let X = 450;
    run(1.5, keep); const d = w.dr[0]; assert(d.up === 1 && !d.tg && !w.n, '밖의 적: 떠서 기다림'); g[0].sl = 3; run(1.5, keep); assert(w.off && d.up === 0, '봉쇄'); g[0].sl = 0; run(1, keep); assert(d.up === 1 && !d.tg); X = 250; run(1.5, keep); assert(w.n > 0 && w.dealt > 0, '들어오면 쏨');
    e.type = 'ghost'; g[0].gh = 9; X = 450; run(2, keep); assert(w.gz && !d.tg && d.up === 1, '망령: 떠서 기다림'); X = 250; const n = w.n; run(1.5, () => { keep(); g[0].gh = 9; }); assert(w.n > n, '망령: 다시 쏨'); g[0].gh = 0; }
  // 노드도 같은 사거리: 끝 칸에서 네다섯째 레인의 적은 노리지 않는다
  { for (const sk of [{ addfl: 3 }, { addfl: 3, encirc: 2, volley: 1 }, { addfl: 3, kamikaze: 3, swoop: 3 }, { bigbody: 3, tractor: 2, hangar: 1 }, { bigbody: 3, bombrun: 3, supply: 3 }]) {
      const { S, w } = mk(sk, 0), L = [foe(50, 250), foe(250, 300)], O = [foe(450, 380, { hp: 9e12, maxHp: 9e12 }), foe(410, 200)]; put('laser', 1, 1).cd = 1e9; let bad = 0;
      run(16, () => { if (w.cd > 1) w.cd = 0; for (const q of w.dr.concat(w.mn || [])) if (O.indexOf(q.tg) >= 0) bad++; for (const b of S.bullets) if (O.indexOf(b.smT) >= 0) bad++; });
      assert(!bad && O.every((e) => !lost(e) && !(e.slowT > 0)) && L.some((e) => lost(e) > 0), Object.keys(sk).join() + ' 사거리 밖 ' + bad + ' ' + O.map(lost) + ' ' + L.map(lost)); assert.strictEqual(Core.volTarget(Core.stats(w), 0) === O[0], false); } }
  // 꺼지면 칸에 내려앉고 쏘지 않는다 (이음 없음, 봉쇄). 준비 시간에도 앉아 있다. 망령이면 회복, 부식이면 약해진다
  { Core.seed(3); Core.newGame(520, 'pipe', ['laser', 'pulse', 'drone', 'rail', 'acid']); const S = Core.S, w = S.slots[2], g = S.m3.g, col = (t) => { for (let r = 0; r < S.m3.R; r++) for (let c = 0; c < S.m3.C; c++) g[r * S.m3.C + c].s = c === 2 && r < 4 ? t : ['laser', 'rail', 'acid'][(r + c) % 3]; };
    S.hp = S.maxHp = 1e9; col('drone'); Core.step(DT); S.prep.rdy = 5; w.dr.length = 0; Core.step(DT); assert(w.dr[0].up === 0, '준비 시간'); S.prep.rdy = 0; S.wave.bq = []; S.enemies.length = 0; const e = foe(250, 300, { type: 'heavy' }); const keep = () => { S.enemies = S.enemies.filter((q) => q === e); };
    run(2, keep); assert(w.dr[0].up === 1 && w.dealt > 0, '떠올라 쏨'); col('pulse'); run(2, keep); const n = w.n, d = w.dr[0]; assert(w.off && d.up === 0 && Math.abs(d.x - 250) < 4 && Math.abs(d.y - 504) < 4, '내려앉음 ' + d.x + ' ' + d.y + ' ' + d.up); run(1, keep); assert(w.n === n && !S.bullets.some((b) => b.dn), '쏘지 않음');
    col('drone'); const bs = (t) => { e.type = t; e.boss = true; e.abT = 1e9; }; bs('jammer'); g[2].sl = 3; run(0.8, keep); assert(w.sz && w.off && w.n === n && w.dr[0].up === 0, '봉쇄'); g[2].sl = 0;
    w.evo = true; w.sk = { bigbody: 3, tractor: 2 }; w.lv = 100; Core.dirty(w); let up = 0; run(5, () => { keep(); if (e.lf && e.lf.z > 0.5) up = 1; }); assert(up && w.n > n, '다시 떠올라 끌어 올림');
    const dm = Core.stats(w).dmg; bs('corrode'); g[2].ru = 5; g[2].rs = 9; run(0.1, keep); near(Core.stats(w).dmg, dm * (1 - Core.RUST.cut), '부식'); for (const o of g) { delete o.ru; delete o.rs; } bs('ghost'); run(2.5, keep); const h = e.hp; g[2].gh = 9; run(1, keep); S.bullets.length = 0; e.hp = h; w.trT = 0; up = 0; run(2.5, () => { keep(); g[2].gh = 9; if (e.lf && S.t - e.lf.t < 0.05) up = 1; }); assert(w.gz && e.hp >= h && !up, '망령: 회복, 끌어 올리지 않음'); g[2].gh = 0;
    const J = JSON.stringify(S); assert(J.indexOf('"dr"') < 0, '드론은 저장하지 않음'); Core.setState(JSON.parse(J)); for (const x of Core.S.slots) if (x) delete x._s; Core.step(DT); assert(Core.S.slots[2].dr.length === 1, '이어하면 다시'); }
  // 증편·포위: 대수와 몫, 저마다 다른 적 / 모두 한 적
  { const { S, w, D, st, go } = mk({ addfl: 3 }); const L = [foe(100, 330), foe(200, 320), foe(300, 310), foe(400, 300)]; run(2); assert(w.dr.length === 4 && new Set(w.dr.map((d) => d.tg)).size === 4, '저마다 다른 적'); near(st.flm * 4, 1 + 3 * R.fl, '합'); go(); run(0.6); for (const e of L) near(lost(e), D * st.flm, '한 대의 한 발'); }
  { const { w, D, st, go } = mk({ addfl: 3, encirc: 2 }); const a = foe(250, 300); foe(100, 200); run(2.5); assert(w.dr.every((d) => d.tg === a), '모두 한 적'); const xs = w.dr.map((d) => Math.atan2(d.y - a.y, d.x - a.x)); assert(Math.max(...xs) - Math.min(...xs) > 3, '둘러쌈'); go(); run(0.5); near(lost(a), 4 * D * st.flm * (1 + 3 * st.srd), '포위'); }
  // 일제 포화: 지원 드론이 내려와 모은 뒤 체력이 가장 많은 적에게 편대 + 지원 드론
  { const { S, w, D } = mk({ addfl: 3, encirc: 2, volley: 1 }); foe(250, 300, { hp: 1e9, maxHp: 1e9 }); const big = foe(150, 200), seen = new Set(); let sup = 0;
    run(R.volCd + R.volIn + R.volCh + 0.2, () => { if (Core.volPos(w, 2).length === R.volN) sup = 1; for (const b of S.bullets) if (b.vl) seen.add(b); }); const v = [...seen]; assert(sup && v.length === 4 + R.volN && v.every((b) => b.smT === big), '일제 포화 ' + v.length); for (const b of v) near(b.dmg, D * R.volD, '한 발'); run(R.volOut + 0.1); assert(!w.vs, '지원 드론이 떠남'); }
  // 자폭: DRN.kmN 발 뒤 부딪혀 터지고 새 드론이 칸에서. 급강하: 새 적마다 첫 발만
  { const { S, w, D, st, go } = mk({ kamikaze: 3 }); const a = foe(250, 300), b = foe(285, 300, { y: 299 }), o = foe(420, 299); run(1.5); const d = w.dr[0]; for (let i = 0; i < R.kmN; i++) { go(); run(0.3); } run(1); assert(w.dr[0] !== d && w.dr.length === 1 && w.dr[0].n < R.kmN, '새 드론'); near(lost(b), D * st.kam, '둘레 폭발'); near(lost(a), D * (R.kmN + st.kam), '표적'); assert(!lost(o)); }
  // 급강하 (T82l): 기지 앞에 나란히 내리꽂았다가 함께 솟구치며 사거리 안의 적을 저마다 한 발씩. 보통 공격은 그동안 쉼. 간격 = 랭크
  { for (const r of [1, 2, 3]) near(mk({ addfl: 3, swoop: r }).st.dive, R.dvC - R.dvR * r, '간격');
    const { S, w, D, st } = mk({ addfl: 3, swoop: 3 }), L = [foe(60, 470), foe(150, 200), foe(250, 300), foe(260, 180), foe(420, 350), foe(330, 420)], hi = foe(250, 60); let low = 0, line = 1, busy = 0;
    run(2.1, () => { const v = w.dvS; if (!v) return; busy = 1; if (v.ph) { low = Math.max(low, v.D[0].y); for (const d of v.D) if (Math.abs(d.y - v.D[0].y) > 1e-9) line = 0; } }); run(1.8, () => { const v = w.dvS; if (v && v.ph) { low = Math.max(low, v.D[0].y); for (const d of v.D) if (Math.abs(d.y - v.D[0].y) > 1e-9) line = 0; } w.cd = 99; });
    assert(low > 460 && line, '기지 앞에서 나란히 ' + low); assert(!w.dvS && w.dr.length === 4 && w.dr.every((d) => d.dv == null), '끝나면 돌아옴'); L.forEach((e, i) => near(lost(e), D * R.dv, '한 발씩 ' + i)); assert(!lost(hi), '사거리 밖');
    run(st.dive, () => { w.cd = 99; }); for (const e of L) near(lost(e), 2 * D * R.dv, '간격마다'); }
  { const { S, w } = mk({ addfl: 3, swoop: 3 }); w.cd = 99; run(5); assert(!w.dvS && w.dvT === 0, '적이 없으면 기다림'); foe(250, 300); run(0.1); assert(w.dvS && !w.dvS.ph); w.cd = 0; const n = w.n; run(0.2); assert(w.n === n, '급강하 중에는 안 쏨');
    const J = JSON.stringify(S); Core.setState(JSON.parse(J)); for (const x of Core.S.slots) if (x) delete x._s; const v = Core.S.slots[2]; v.cd = 0; run(3); assert(v.dr.length === 4 && v.n > n, '급강하 중 이어하기'); Core.S.slots[2] = v; v.sk = {}; Core.dirty(v); run(1); assert(!v.dvS); }
  // 대형 기체, 견인 광선, 격납고
  { const { w, D, st, go } = mk({ bigbody: 3 }); const a = foe(250, 300); run(2); go(); run(0.6); near(lost(a), D * st.hvy, '큰 탄'); near(st.cd, WEAPONS.drone.cd / BAL.baseRate * R.hvCd, '간격'); }
  // 예전 저장: 증편을 다 안 찍은 급강하는 포인트로 돌아오고, 견인 광선·급강하의 랭크는 그대로
  { const S = game(3), w = put('drone', 2, 80); assert(Core.evolve(2, 0).ok); w.skp = 7; w.sk = { swoop: 3, kamikaze: 3, addfl: 1 }; const v = put('drone', 1, 80); assert(Core.evolve(1, 1).ok); v.sk = { bigbody: 3, tractor: 2 }; const q = put('drone', 3, 80); assert(Core.evolve(3, 0).ok); q.sk = { addfl: 3, swoop: 2 }; const T = JSON.parse(JSON.stringify(S)); for (const x of T.slots) if (x) delete x._s; Core.setState(T);
    assert.deepStrictEqual(Core.S.slots[2].sk, { kamikaze: 3, addfl: 1 }); assert.deepStrictEqual(Core.S.slots[1].sk, { bigbody: 3, tractor: 2 }); assert.deepStrictEqual(Core.S.slots[3].sk, { addfl: 3, swoop: 2 }); }
  // 견인 광선 (T82l): 가까운 무리를 최대 마리 수까지 끌고 올라가 모아 떨어뜨림. 보스는 거리 절반, 누적 제어 내성. 들린 동안에도 맞고 걷지 않음. 둔화 없음
  { const { st } = mk({ bigbody: 3, tractor: 2 }); near(st.trac, 2 * R.tbN, '마리 수'); near(mk({ bigbody: 3, tractor: 1 }).st.trac, R.tbN); }
  { const { S, w, D, st } = mk({ bigbody: 3, tractor: 2 }), L = []; for (let i = 0; i < 11; i++) L.push(foe(215 + (i % 4) * 24, 310 + (i >> 2) * 24)); const o = foe(60, 420), y0 = L.map((e) => e.y); let mx = 0, hold = null;
    run(5, () => { w.cd = 99; const n = L.concat(o).filter((e) => Core.lifted(e)).length; mx = Math.max(mx, n); if (n && !hold) hold = L.filter((e) => Core.lifted(e)); }); assert.strictEqual(mx, st.trac, '최대 마리 수');
    for (const e of L) { const h = hold.indexOf(e) >= 0; near(lost(e), h ? D * R.tb : 0, '떨어진 피해'); if (h) assert(e.y < y0[L.indexOf(e)] - 90, '끌려 올라감 ' + e.y); else assert(e.y === y0[L.indexOf(e)]); assert(!(e.slowT > 0) && !Core.lifted(e)); }
    assert(Math.max(...hold.map((e) => e.x)) - Math.min(...hold.map((e) => e.x)) < 52, '한 덩어리'); assert(!lost(o) && !w.trS); }
  { const { S, w, D, st } = mk({ bigbody: 3, tractor: 2 }), a = foe(250, 330, { speed: 0.05 }), b = foe(250, 330, { boss: true, type: 'giant', r: 60, speed: 0.024 }); let ya = 999, yb = 999, hitUp = 0, y0 = 0, y1 = 0; const c0 = Core.CC.C; Core.CC.C = 1.2; try {
    run(5, () => { w.cd = 99; if (Core.lifted(a) && !hitUp) { hitUp = 1; y0 = a.y; y1 = b.y; Core.hit(a, 100, st, true, true, true); } ya = Math.min(ya, a.y); yb = Math.min(yb, b.y); }); const da = y0 - ya, db = y1 - yb; assert(da > 120 && db > 50 && db < da * 0.62, '보스는 절반 ' + da + ' ' + db); assert(lost(a) > 100 && a.cc > 0, '들린 동안에도 맞음');
    const L2 = foe(250, 330, { speed: 0.02 }); Object.defineProperty(L2, 'cc', { value: 9, writable: true, configurable: true }); Object.defineProperty(L2, 'ccT', { value: S.t, writable: true, configurable: true }); S.enemies = [L2]; w.trT = 0; run(1, () => { L2.cc = 9; L2.ccT = S.t; w.cd = 99; }); assert(!w.trS && L2.lf == null, '내성이 가득 찬 적은 고르지 않음'); } finally { Core.CC.C = c0; } }
  // 들고 있을 때 꺼짐·이어하기·무기가 사라짐: 그 자리에서 다시 걷는다
  { const { S, w } = mk({ bigbody: 3, tractor: 2 }), a = foe(250, 330, { speed: 0.02 }); let i = 0; while (!(a.lf && a.lf.z > 0.9) && i++ < 400) Core.step(DT); assert(Core.lifted(a)); const J = JSON.stringify(S); assert(J.indexOf('"lf"') < 0 && J.indexOf('trS') < 0, '저장하지 않음'); S.slots[2] = null; const y = a.y; run(0.5); assert(a.y > y && !lost(a), '무기가 없어짐');
    Core.setState(JSON.parse(J)); for (const x of Core.S.slots) if (x) delete x._s; const q = Core.S.enemies[0], y1 = q.y; Core.step(DT); assert(!Core.lifted(q)); run(0.5); assert(q.y > y1, '이어하기'); run(12); assert(lost(q) > 0 && Core.S.slots[2].trT < R.tbCd, '다시 끌어 올림'); }
  // 격납고의 납치: 작은 적만 (대형·정예·보스 제외) 한 번에 hgA 마리. 처치로 치고, 그 수만큼 다음 출격에만 작은 드론이 더
  { const { S, w } = mk({ bigbody: 3, tractor: 2, hangar: 1 }), L = [foe(240, 330), foe(262, 335), foe(250, 352), foe(228, 350, { type: 'heavy' }), foe(272, 350, { elite: 1 }), foe(250, 312, { boss: true, type: 'giant' })]; for (const e of L) e.gold = 1; const k = S.kills, g = S.gold; w.kills = 0;
    let mx = 0; const n = []; run(40, () => { w.cd = 99; const q = w.mn ? w.mn.filter((m) => !m.in).length : 0; mx = Math.max(mx, q); if (S.kills > k) w.trT = 9; if (w.mnT <= R.hgC && mx) { if (w.mn.every((m) => m.in)) { n.push(mx); mx = 0; } } });
    assert.strictEqual(S.kills - k, R.hgA, '납치 ' + (S.kills - k)); assert.strictEqual(w.kills, R.hgA); assert(S.gold > g, '재화'); assert(L.slice(3).every((e) => !e.dead) && L.slice(0, 3).filter((e) => e.dead).length === R.hgA, '작은 적만');
    assert(n.filter((x) => x === R.hgN + R.hgA).length === 1 && n.filter((x) => x === R.hgN).length === n.length - 1 && !w.mnX, '다음 출격에만 ' + n); w.mnX = 99; }
  { const { S, w } = mk({ bigbody: 3, tractor: 2, hangar: 1 }); const L = [foe(250, 320), foe(120, 300), foe(380, 300), foe(250, 220)]; run(R.hgC - 0.1); assert(w.mn.every((m) => m.in), '쉬는 중'); w.trT = 99; run(2.5); assert(w.mn.every((m) => !m.in) && new Set(w.mn.map((m) => m.tg)).size === 3 && w.mn.every((m) => m.tg !== L[0]), '저마다 다른 적'); assert(L.slice(1).every((e) => lost(e) > 0)); run(R.hgT); assert(w.mn.every((m) => m.in), '돌아옴'); }
  // 폭탄 투하, 보급 투하 (양옆 번갈아, 끝나면 풀림)
  { const { S, w, D, st } = mk({ bombrun: 3 }); const a = foe(250, 300), b = foe(290, 300, { y: 298 }); run(3); near(lost(a), D * st.bmb, '폭탄'); near(lost(b), D * st.bmb, '둘레'); assert(w.bmT > 0); }
  { const { S, w, st } = mk({ supply: 3 }); const L = put('laser', 1, 1), Rr = put('rail', 3, 1); foe(250, 100, { speed: 0 }); foe(250, 200); let seenL = 0, seenR = 0, both = 0; run(25, () => { const l = L.sup && Core.supM(L) > 1, r = Rr.sup && Core.supM(Rr) > 1; if (l) seenL++; if (r) seenR++; if (l && r) both++; }); assert(seenL > 300 && seenR > 300 && !both, '번갈아 ' + seenL + ' ' + seenR + ' ' + both); L.sup = [{ a: 0.1, t: S.t + 9 }, { a: 0.2, t: S.t + 9 }]; near(Core.supM(L), 1.3, '더함'); Core.step(DT); near(L.spd, 1.3, '공격 속도'); }
  WEAPONS.drone.zone = null;
  ok('드론 (T53c4): 사거리 모양(T55c), 쫓아가 쏨, 표적 바꾸기, 꺼지면 내려앉음, 저장, 편대(증편, 포위, 일제 포화, 자폭, 급강하), 모함(대형 기체, 견인 광선, 격납고, 폭탄 투하, 보급 투하)');
}
/* 구름 (T53c5): 떠가기, 비, 폭풍, 궂은 날씨 */
{
  const DT = 1 / 60, B = Core.CLD, near = (a, b, m, tol) => assert(Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b)), `${m}: ${a} ≠ ${b}`), lost = (e) => e.maxHp - e.hp;
  const run = (t, f) => { for (let i = 0; i < Math.round(t * 60); i++) { Core.step(DT); if (f) f(i * DT); } };
  const cc0 = Core.CC.C; Core.CC.C = 1e9;
  // 구름을 (x, y) 에 세워 두고 공격 한 번씩
  const mk = (sk, x, y) => { game(1); const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; S.hp = S.maxHp = 1e9; const w = put('cloud', 2, 100, !!sk); if (sk) w.sk = Object.assign({}, sk); Core.dirty(w); const st = Core.stats(w); st.crit = 0; w.cd = 99; w.cp = [x || 250, y || 200, 0, 0]; const pin = () => { w.clT = 9; w.cg = null; w.cp[2] = w.cp[3] = 0; }; pin(); return { S, w, st, D: st.dmg, pin, go: () => { pin(); w.cd = 0; Core.step(DT); w.cd = 99; } }; };
  const far = 9e12, foe = (x, y, o) => foe2(x, y, Object.assign({ hp: far, maxHp: far }, o || {}));
  // 비: 구름 바로 아래 기둥 안의 적만, 최대 타격 수 (기지에 가까운 적부터). 아래에 적이 없으면 공격하지 않음
  { const { S, w, st, D, go } = mk(); const L = st.blast * B.len, a = foe(250, 260), b = foe(250 + st.blast, 200 + L), side = foe(250 + st.blast + 30, 260), up = foe(250, 140), dn = foe(250, 200 + L + 30); go(); near(lost(a), D, '비'); near(lost(b), D, '기둥 끝'); assert(!lost(side) && !lost(up) && !lost(dn), '밖'); assert(S.fx.some((f) => f.k === 'crn'));
    S.enemies = [side]; const n0 = w.n; go(); assert(w.n === n0, '아래에 없으면 안 쏨'); S.enemies = []; const M = []; for (let i = 0; i < 14; i++) M.push(foe(230 + i * 3, 200 + i * 8)); go(); assert(M.filter((e) => lost(e) > 0).length === 8 && lost(M[13]) > 0 && !lost(M[0]), '최대 8명'); }
  // 떠가기: 적이 많은 쪽으로 천천히, 최고 속도 안에서, 한 곳에 모인 여럿을 외톨이보다 먼저
  { const { S, w, st } = mk(null, 80, 300); w.clT = 0; const G = [380, 400, 420, 390, 410].map((x, i) => foe(x, 180 + i * 12)); foe(60, 60); let v = 0; run(8, () => { v = Math.max(v, Math.hypot(w.cp[2], w.cp[3])); w.cd = 99; }); assert(G.every((e) => Core.cloudIn(e, w.cp[0], w.cp[1], st.blast)), '무리 위로 ' + w.cp); assert(v <= B.v + 1e-6 && v > B.v * 0.8, '빠르기 ' + v); assert(JSON.stringify(S).indexOf('"cg"') < 0); }
  // 구름 둘은 다른 무리로 갈라진다
  { const { S, w } = mk(); w.clT = 0; const w2 = put('cloud', 1, 100); for (const x of [80, 420]) for (let i = 0; i < 4; i++) foe(x + i * 6, 200 + i * 10); run(8); assert(Math.abs(w.cp[0] - w2.cp[0]) > 200, '갈라짐 ' + w.cp[0] + ' ' + w2.cp[0]); }
  // 낙뢰: thN 번째 비마다 줄기 = 랭크, 서로 다른 적, 구름 둘레만
  { const { S, w, D, go } = mk({ thunderb: 3 }); const L = [foe(250, 260), foe(120, 260), foe(380, 260), foe(250, 330)], out = foe(480, 505); const got = []; for (let i = 0; i < 6; i++) { S.fx.length = 0; go(); got.push(S.fx.filter((f) => f.k === 'thunder').length); } assert.deepStrictEqual(got, [0, 0, 3, 0, 0, 3]); near(L.reduce((s, e) => s + lost(e), 0), D * (B.th * 6 + 12), '벼락 피해 (비는 둘이 여섯 번)'); assert(!lost(out), '먼 적'); }
  // 먹구름 (T82f): 비를 뿌릴수록 넓어지고, dkN 번째 비에 정해진 수의 벼락을 쏟고 처음 크기로. 수는 적의 수와 상관없고 적이 적으면 몰린다. 아래에 적이 없으면 기다린다
  { const bolts = (n) => { const { S, w, st, D, go, pin } = mk({ thunderb: 3, efield: 2, darkcl: 1 }); st.th = st.efD = 0; const L = []; for (let i = 0; i < n; i++) L.push(foe(220 + i * 12, 250 + i * 6)); const r0 = Core.cloudR(w, st); for (let i = 0; i < B.dkN - 1; i++) go(); assert(Core.cloudR(w, st) > r0 * 1.1 && Core.cloudG(w) > 0.8, '자람'); const h = L.map(lost); go(); assert(w.dkQ > 0 && w.dkQ < B.dkB + 1); let k = 0; const seen = new WeakSet(); const cnt = () => { for (const f of S.fx) if (f.k === 'thunder' && !seen.has(f)) { seen.add(f); k++; } }; cnt(); run(B.dkB * B.dkT + 0.3, () => { pin(); cnt(); }); assert.strictEqual(k, B.dkB, '벼락 수 ' + n); assert(!(w.dkQ > 0)); near(Core.cloudR(w, st), r0, '처음 크기'); return L.map((e, i) => Math.round((lost(e) - h[i] - D) / (D * B.dkD))); };
    assert.deepStrictEqual(bolts(1), [B.dkB], '하나면 몰림'); assert(bolts(4).every((v) => Math.abs(v - B.dkB / 4) < 1), '여럿이면 고르게');
    const { S, w, pin } = mk({ thunderb: 3, efield: 2, darkcl: 1 }); w.dkQ = B.dkB; run(1, pin); assert.strictEqual(w.dkQ, B.dkB, '적이 없으면 기다림'); foe(250, 260); run(1.2, pin); assert(!(w.dkQ > 0)); }
  // 전기장: 떨어진 자리에 efT 초, 같은 무기의 것은 겹쳐도 한 번
  { const { S, w, st, D, go } = mk({ thunderb: 1, efield: 2 }); foe(250, 260); w.n = B.thN - 1; go(); const p = S.pools.find((q) => q.kind === 'efield'); assert(p && p.x === 250 && p.r === B.efR); S.pools.push(Object.assign({}, p)); const e = foe(280, 260); run(1); near(lost(e), D * B.ef * 2, '전기장', 0.02); run(1.2); assert(!S.pools.length); }
  // 피뢰침 (T82f): 랭크 = 개수, 기지에 가까운 적부터 그 앞(기지 쪽)에, 서로 떨어져. 벼락이 칠 때 구름이 멀리 있어도 거기에 떨어져 둘레를 때리고, 전기장·천둥도 생기고, 새로 박힌다
  { const { S, w, D, pin, go } = mk({ thunderb: 3, lrod: 3, clap: 3, efield: 2 }, 80, 60); foe(80, 100); const f1 = foe(400, 470), f2 = foe(250, 440), f3 = foe(255, 420), f4 = foe(100, 380); run(0.1, pin); const Q = w.rods.map((q) => q.x); assert.deepStrictEqual(Q, [400, 250, 100], '가까운 적부터, 몰리지 않게 ' + Q); assert(w.rods[0].y > f1.y); w.n = B.thN - 1; go(); near(lost(f1), D * B.rd, '침에 떨어진 벼락', 0.02); assert(lost(f2) > 0 && lost(f3) > 0 && lost(f4) > 0); assert(f1.stunT > 0, '천둥도'); assert.strictEqual(S.pools.filter((p) => p.kind === 'efield').length, 4, '전기장도'); assert(!w.rods.length); run(B.rdW + 0.1, pin); assert.strictEqual(w.rods.length, 3, '새로 박힘');
    const r0 = w.rods[0]; f1.dead = true; f1.hp = 0; f2.y = 500; f3.y = 480; run(0.4, pin); assert(!w.rods.includes(r0), '적이 없어진 침은 뽑힘'); assert(JSON.parse(JSON.stringify(S)).slots[2].rods.length === w.rods.length); }
  { const one = mk({ thunderb: 3, lrod: 1 }, 80, 60); foe(400, 470); foe(250, 440); run(0.1, one.pin); assert.strictEqual(one.w.rods.length, 1, '랭크 1'); }
  // 천둥: 둘레만 기절, 보스 절반
  { const { S, w, go } = mk({ thunderb: 1, clap: 3 }); foe(250, 260); const n = foe(250 + B.cpR, 260), b = foe(250, 330 - 20, { boss: true, type: 'giant', r: 20 }), o = foe(470, 60); w.n = B.thN - 1; go(); const f = S.fx.find((q) => q.k === 'clap'); assert(f); for (const e of [n, b]) { const inn = Math.hypot(e.x - f.x, e.y - f.y) <= f.r + e.r * 0.5; near(e.stunT, inn ? B.cp * 3 * (e.boss ? 0.5 : 1) : 0, '기절', 0.1); } assert(!(o.stunT > 0)); }
  // 조각구름 (T82f): 랭크 = 개수, 첫 조각은 기지에 가장 가까운 적을 따라감, 큰 구름 아래가 비어도 비를 뿌림, 모였다가(폭우가 없어도) 다시 흩어짐
  { const { S, w, st, D, pin, go } = mk({ scud: 3 }, 250, 60); w.dpc = 99; const a = foe(60, 460), G = [380, 400, 420].map((x) => foe(x, 250)); run(4, pin); assert.strictEqual(w.sc.length, 3); assert(Core.cloudIn(a, w.sc[0][0], w.sc[0][1], Core.scudR(st)), '첫 조각'); assert(G.every((e) => w.sc.some((q, i) => i && Core.cloudIn(e, q[0], q[1], Core.scudR(st)))), '다른 조각은 무리로'); go(); near(lost(a), D * B.scD, '조각구름의 비'); const n0 = w.n; go(); assert(w.n === n0 + 1);
    w.dpc = 0; run(0.05, pin); assert(w.gaT > 0, '모임'); run(B.gaT + 0.1, pin); assert(!(w.gaT > 0) && !(w.dpT > 0) && w.sc.length === 3 && w.dpc > 0, '다시 흩어짐'); Core.S.slots[2].sk = { scud: 1 }; Core.dirty(w); run(0.1, pin); assert.strictEqual(w.sc.length, 1); }
  // 폭우: 처음 3초 뒤 한데 모여(조각구름이 사라짐) dpT 초 동안 세고 넓게, 그치면 다시 흩어지고 dpCd 초 뒤 또
  { const { S, w, st, D, pin } = mk({ scud: 3, downpour: 3 }); const e = foe(250, 260); let on = 0, starts = 0, was = 0, sc = 0; run(3 + B.dpT + B.dpCd + 2 * B.gaT + 1, () => { pin(); w.cd = 99; const q = w.dpT > 0 ? 1 : 0; on += q; if (q && !was) starts++; if (q && w.sc && w.sc.length) sc++; was = q; }); assert.strictEqual(starts, 2, '두 번 ' + starts); assert(on > 60 * B.dpT && !sc, '폭우 동안은 한 덩어리'); assert(w.dpT > 0); near(Core.cloudR(w, st), st.blast * B.dpR, '넓어짐'); const h = lost(e); w.cd = 0; Core.step(DT); near(lost(e) - h, D * (1 + 3 * B.dp), '폭우 피해'); }
  // 물벼락: 모이러 떠나기 직전 조각구름마다 한 번
  { const { S, w, st, D, pin } = mk({ scud: 3, dump: 3 }, 250, 40); w.dpc = 3; const a = foe(60, 460), o = foe(440, 460, { cr: null }); o.y = 440; run(2.9, pin); const h = lost(a); run(0.2, pin); assert(w.gaT > 0 && S.fx.filter((f) => f.k === 'dump').length === 3); near(lost(a) - h, D * B.dm * 3, '물벼락'); }
  // 증발: 구름이 쓰러뜨린 적마다 빨라지고, 한 번에 evM 초까지만
  { const gap = (n) => { const { S, w, pin, go } = mk({ scud: 3, downpour: 3, evap: 2 }); w.dpc = B.dpCd; const e = foe(250, 260); for (let i = 0; i < n; i++) foe(250, 280, { hp: 1e-6, maxHp: 1e-6 }); let t = 0; for (let i = 0; i < 12; i++) { go(); t += DT; } while (!(w.gaT > 0) && t < 20) { pin(); Core.step(DT); t += DT; } return t; }; near(gap(0), B.dpCd, '그대로', 0.03); near(gap(4), B.dpCd - 4 * 2 * B.ev, '넷', 0.03); near(gap(40), B.dpCd - B.evM, '상한', 0.03); const { S, w } = mk({ scud: 3, downpour: 3, evap: 2 }); const l = put('laser', 0, 100); const e = foe(50, 300, { hp: 1, maxHp: 1 }); l.cd = 0; run(0.5, () => { w.cd = 99; }); assert(e.dead && !(w.evA > 0), '다른 무기의 처치는 아님'); }
  // 홍수: 그치면 위로 밀려가며 레인의 적을 밀어냄 (보스 절반)
  { const { S, w, st, D, pin } = mk({ scud: 3, downpour: 3, flood: 1 }); const a = foe(250, 100), b = foe(270, 60, { boss: true, type: 'giant', r: 40 }), o = foe(420, 100); foe(250, 480); w.dpT = 0.01; pin(); Core.step(DT); assert(S.pools.some((p) => p.kind === 'flood') && w.dpc === B.dpCd); let y = 100, yb = 60; run(2.4, () => { pin(); w.cd = 99; y = Math.min(y, a.y); yb = Math.min(yb, b.y); }); assert(lost(a) >= D * B.fl - 1e-3 && lost(b) > 0 && !lost(o), '홍수 피해'); near(100 - y, B.flK, '밀림', 0.05); near(60 - yb, B.flK * 0.5, '보스 절반', 0.05); assert(!S.pools.length); }
  // 짙은 안개 (T82f): 폭우가 그친 자리에 남고, 들어온 적은 한 번만 거꾸로 걷는다. 둔화 아님, 보스 절반, 누적 제어 내성에 쌓임
  { const { S, w, pin } = mk({ scud: 3, downpour: 3, murk: 1 }); const sp = 0.05, V = sp * 520; const e = foe(250, 260, { speed: sp }), b = foe(250, 270, { boss: true, type: 'giant', speed: sp }), o = foe(450, 260, { speed: sp }), c = foe(230, 100, { speed: 0.2 }); w.dpT = 0.01; pin(); const y0 = e.y, yb = b.y; Core.step(DT); assert(S.pools.some((p) => p.kind === 'fog')); near(e.rvT, B.fgB, '시간', 0.02); near(b.rvT, B.fgB / 2, '보스 절반', 0.02); assert(!(o.rvT > 0) && !(e.slowPct > 0)); assert(e.cc > B.fgB, '내성에 쌓임'); run(B.fgB / 2, () => { pin(); w.cd = 99; }); assert(e.y < y0 - V * B.fgB * 0.4 && e.y < b.y, '거꾸로 ' + e.y); run(1.6, () => { pin(); w.cd = 99; }); assert(c.rvT != null, '늦게 들어온 적도'); assert(e.y > y0 - V * B.fgB && !(e.rvT > 0), '다시 내려옴, 한 번만'); run(B.fgT, () => { pin(); w.cd = 99; }); assert(!S.pools.some((p) => p.kind === 'fog')); }
  // 예전 저장 (T82f 앞): 산성비 → 조각구름, 고인 물 → 물벼락, 짙은 안개는 포인트로. 앞 노드가 덜 찍힌 것은 포인트로
  { const old = (sk) => { const S = game(1), w = put('cloud', 2, 100); w.evo = true; w.form = 1; w.lv = 95; w.skp = 10; w.sk = sk; w.pdT = 3; Core.setState(JSON.parse(JSON.stringify(S))); const v = Core.S.slots[2]; run(2); return [v.sk, Core.skillPoints(v).left]; };
    assert.deepStrictEqual(old({ rainb: 3, downpour: 3, flood: 1, fog: 1 }), [{ downpour: 3, flood: 1, scud: 3 }, 1]); assert.deepStrictEqual(old({ rainb: 3, puddle: 2, fog: 3 }), [{ scud: 3, dump: 2 }, 5]); assert.deepStrictEqual(old({ rainb: 1, puddle: 2, fog: 3 }), [{ scud: 1 }, 9]); }
  // 꺼진 무기 (이음 없음)·정비 때: 비가 멈추고 구름은 제자리. 망령 블록: 피해 대신 회복, 부가 효과 없음. 부식 블록: 공격력 절반
  { Core.seed(3); Core.newGame(520, 'pipe', ['laser', 'pulse', 'cloud', 'rail', 'acid']); const S = Core.S, w = S.slots[2]; w.evo = true; w.form = 1; w.lv = 95; w.skp = 10; w.sk = { scud: 3, downpour: 3, dump: 3 }; Core.dirty(w); Core.step(DT); S.prep.rdy = 0; S.wave.bq = [];
    const G = S.m3, set = (t) => { for (let r = 0; r < G.R; r++) for (let c = 0; c < G.C; c++) G.g[r * G.C + c].s = c === 2 ? t : ['laser', 'pulse', 'rail', 'acid'][(r + c * 2) % 4]; };
    set('cloud'); S.enemies.length = 0; for (let k = 0; k < 5; k++) if (k !== 2) S.slots[k].cd = 1e9; run(0.5); assert(!w.off); const e = foe(250, w.cp[1] + 60, { hp: 5e12 }); w.cd = 0; Core.step(DT); assert(e.hp < 5e12, '비'); w.dpc = 0; run(Core.CLD.gaT + 0.1); assert(w.dpT > 0 && e.hp < 5e12); w.cg = null;
    set('laser'); Core.step(DT); assert(w.off === 1, '꺼짐'); const n0 = w.n, h0 = e.hp, d0 = w.dpT; run(1.5); const x = w.cp.slice(); run(0.5); assert(w.n === n0 && e.hp === h0 && w.dpT === d0, '비가 멈춤'); assert(Math.hypot(w.cp[0] - x[0], w.cp[1] - x[1]) < 0.01, '제자리');
    set('cloud'); w.dpT = 0; w.dpc = 99; w.cp[0] = e.x; w.cp[1] = e.y - 60; for (const t of ['ghost', 'corrode']) foe(60, 40, { type: t, boss: true, bt: 1e9, ab: 1e9 }); G.g[2].gh = 5; w.cd = 0; Core.step(DT); w.cd = 0; const h1 = e.hp; Core.step(DT); assert(w.gz === 1 && e.hp > h1, '망령: 회복'); Core.stats(w).fog = 2; w.dpT = 0.001; Core.step(DT); assert(S.pools.some((p) => p.kind === 'fog') && !(e.rvT > 0), '망령: 안개가 안 듣는다'); S.pools.length = 0; Core.dirty(w);
    delete G.g[2].gh; Core.step(DT); const d1 = Core.stats(w).dmg; G.g[2].ru = 5; Core.step(DT); near(Core.stats(w).dmg, d1 * (1 - Core.RUST.cut), '부식 블록'); delete G.g[2].ru;
    // 저장하고 이어하기: 구름 자리가 남고 그대로 돈다
    const J = JSON.parse(JSON.stringify(S)); Core.setState(J); const v = Core.S.slots[2]; assert(v.cp && Math.abs(v.cp[0] - w.cp[0]) < 1e-9); run(1); assert(Core.S.slots[2].cp.every(Number.isFinite)); }
  Core.CC.C = cc0;
  ok('구름 (T53c5): 떠가기, 비 기둥, 폭풍(낙뢰, 전기장, 먹구름, 피뢰침, 천둥), 궂은 날씨(조각구름, 폭우, 물벼락, 증발, 홍수, 짙은 안개), 예전 저장, 꺼짐·망령·부식·저장');
}
/* 찾아오는 상인 (T68a): 등장 조건(웨이브 4 뒤, 도전 제안·튜토리얼·예전 방식 제외, rndG), 차례, 떠남, 물물교환 값·바꾸기, 보자기, 저장 */
{
  const DT = 1 / 30, M = Core.MERCH, BT = Core.BARTER, SH = Core.SHOP, p0 = M.p, near = (a, b, e, m) => assert(Math.abs(a - b) <= e, m + ' ' + a + ' / ' + b);
  const ids0 = M.ids; M.ids = ['barter'];   // 이 묶음은 물물교환만 (암시장은 아래 T68b 묶음)
  const clr = (S) => { S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = -1; S.enemies = []; S.crQ = 0; S.pendingBoss = null; Core.step(DT); assert.strictEqual(S.prep.phase, 'rest'); };
  const at = (sd, wn, f) => { Core.seed(sd); Core.newGame(520, 'pipe'); const S = Core.S; Core.step(DT); S.wn = wn; if (f) f(S); clr(S); return S; };
  // 확률과 결정론: 웨이브 4 를 막은 뒤 약 15%, 같은 시드면 같은 상인·물건
  { let k = 0; const N = 800; for (let sd = 1; sd <= N; sd++) if (at(sd, 4).mc) k++; near(k / N, M.p, 0.035, '상인 확률');
    let sd = 1; while (!at(sd, 6).mc) sd++; const a = JSON.stringify(Core.S.mc); assert.strictEqual(JSON.stringify(at(sd, 6).mc), a, '같은 시드는 같은 상인'); }
  M.p = 1;
  { for (let sd = 1; sd <= 40; sd++) { assert(!at(sd, 3).mc, '웨이브 3 까지는 안 옴'); assert(at(sd, 4).mc, '웨이브 4 부터'); }
    const c0 = Core.CHAL.p; Core.CHAL.p = 1; const S = at(2, 9, (S) => { S.chS = 5; S.chLast = false; }); Core.CHAL.p = c0; assert(S.chOff && !S.mc, '도전 제안이 정해진 정비에는 안 옴');
    Core.seed(3); Core.tutGame(520); const T = Core.S; Core.step(DT); T.wn = 6; clr(T); assert(T.tut && !T.mc, '튜토리얼은 안 옴');
    Core.seed(3); Core.newGame(520); const O = Core.S; for (let i = 0; i < 300; i++) Core.step(DT); assert(!O.mc && Core.mcNo() === 'busy' && Core.barterTrade(0, []).reason === 'busy', '예전 방식(도구)은 상인 없음');
    Core.test.newGame({}, 520); assert(!Core.test.merchant('barter'), '예전 방식은 부르기도 안 됨'); }
  // 차례: 구현된 상인을 다 만나면 처음부터 (지금은 물물교환 하나), 다음 웨이브를 시작하면 떠남
  { const S = at(4, 5); assert.deepStrictEqual(S.mcMet, ['barter']); assert(Core.prepGo() && S.prep.phase === 'wave' && !S.mc, '다음 웨이브에 떠남'); clr(S); assert(S.mc && S.mcMet.length === 1, '다시 옴: 만난 기록은 처음부터'); }
  // 물건: 파츠 2 (보통 뽑기 목록, 특별 파츠 없음) + 아이템 2, 겹치지 않음, 값은 상점가. 용광로의 축복이면 파츠·파츠 금고·울퉁불퉁·묵직 보자기 없음
  { let kinds = {}, q = [0, 0, 0];
    for (let sd = 1; sd <= 600; sd++) { const S = at(sd, 8), G = S.mc.g; assert(G.length === BT.goods && G.slice(0, 2).every((o) => o.k === 'p' && !Core.PARTS[o.id].sp && o.v === SH.price[o.g]) && G.slice(2).every((o) => o.k !== 'p' && BT.pool[o.id]));
      assert.strictEqual(new Set(G.map((o) => o.id)).size, 4); for (const o of G.slice(2)) assert.strictEqual(o.v, Core.mcUnit(Core.mcGoodItem(o)) * o.n);
      assert(BT.wantIds.indexOf(S.mc.want) >= 0 && S.mc.b.v === BT.bundle.v); kinds[S.mc.b.kind] = (kinds[S.mc.b.kind] || 0) + 1; q[S.mc.b.q]++;
      const [id, n] = BT.bundle[S.mc.b.kind][S.mc.b.q], it = S.mc.b.item; assert(id === 'p' ? it.kind === 'p' && it.g === n && !Core.PARTS[it.id].sp : it.id === id && it.n === n, '보자기 내용물'); }
    for (const k of BT.bundle.kinds) near(kinds[k] / 600, 1 / 3, 0.07, '보자기 종류 ' + k); q.forEach((x, i) => near(x / 600, BT.bundle.w[i] / 100, 0.06, '보자기 등급 ' + i));
    const S = at(5, 8, (S) => { S.pacts = ['forge']; }); for (let i = 0; i < 100; i++) { S.mc = null; S.chS = 0; S.chOff = null; Core.prepGo(); clr(S); assert(S.mc.g.every((o) => o.k !== 'p' && o.id !== 'pbox' && o.id !== 'sbox') && S.mc.b.kind === 'jingle', '용광로의 축복'); } }
  // 보자기 평균: 낸 값의 약 1.15배 (상점가 셈)
  { const W = BT.bundle.w, tot = W.reduce((a, b) => a + b, 0), val = ([id, n]) => (id === 'p' ? SH.price[n] : Core.mcUnit(Core.mkItem(id, 0)) * n);
    for (const k of BT.bundle.kinds) near(BT.bundle[k].reduce((a, c, i) => a + val(c) * W[i], 0) / tot / BT.bundle.v, 1.15, 0.05, '보자기 평균 ' + k); }
  // 내 물건의 값: 상점가 그대로, 상점에 없는 것은 BARTER.val, 무기는 못 냄. 오늘 찾는 물건은 2배
  { const S = at(6, 8); for (const id in SH.item) assert.strictEqual(Core.mcUnit(Core.mkItem(id, 0)) * (id === 'pouch' ? Core.ITEM.pouch[0] : 1), SH.item[id], '상점가 ' + id);
    [0, 1, 2, 3].forEach((g) => assert.strictEqual(Core.mcUnit({ kind: 'p', id: 'heat', g }), SH.price[g]));
    assert(Core.mcUnit({ kind: 't' }) === BT.val.t && Core.mcUnit(Core.mkItem('vault')) === BT.val.vault && Core.mcUnit({ kind: 'p', id: Core.SP_IDS[0], g: 3 }) === BT.val.sp && Core.mcUnit(Core.newWeapon('laser')) === 0);
    const st = Core.mkItem('stone'); st.n = 5; S.mc.want = 'pbox'; assert.strictEqual(Core.barterVal(st, 3), 3 * SH.item.stone); S.mc.want = 'stone'; assert.strictEqual(Core.barterVal(st, 3), 6 * SH.item.stone, '찾는 물건 2배'); assert.strictEqual(Core.barterVal(st), 10 * SH.item.stone);
    S.mc.want = 'p1'; assert(Core.barterVal({ kind: 'p', id: 'heat', g: 1 }) === 2 * SH.price[1] && Core.barterVal({ kind: 'p', id: 'heat', g: 2 }) === SH.price[2]); }
  // 바꾸기: 모자람·잘못 낸 것·가득 참(되돌림)·넘친 값은 안 돌려줌·한 번만, 재화는 그대로
  { const S = at(7, 8); S.mc.want = 'flare'; S.mc.g[0] = { k: 'p', id: 'heat', g: 2, n: 1, v: 600 }; S.mc.g[2] = { k: 'i', id: 'stone', n: 3, v: 450 }; S.inv.fill(null); const g0 = S.gold;
    S.inv[0] = Core.mkItem('stone'); S.inv[0].n = 10; S.inv[1] = { kind: 'p', id: 'lone', g: 1 }; S.inv[2] = Core.newWeapon('laser');
    assert.strictEqual(Core.barterTrade(0, [[0, 3]]).reason, 'short'); assert.strictEqual(Core.barterTrade(0, [[0, 3], [0, 1]]).reason, 'bad', '같은 칸 두 번');
    assert.strictEqual(Core.barterTrade(0, [[0, 11]]).reason, 'bad'); assert.strictEqual(Core.barterTrade(0, [[2, 1], [0, 4]]).reason, 'bad', '무기는 못 냄'); assert.strictEqual(Core.barterTrade(0, [[0, 1.5]]).reason, 'bad');
    for (let i = 3; i < 15; i++) S.inv[i] = { kind: 'p', id: 'heat', g: 0 }; S.inv[2] = { kind: 'p', id: 'heat', g: 0 };
    let r = Core.barterTrade(0, [[0, 4]]); assert(r.reason === 'full' && S.inv[0].n === 10 && S.inv.every(Boolean), '가득 차면 그대로 되돌림');
    r = Core.barterTrade(0, [[0, 2], [1, 1]]); assert(r.ok && r.v === 600 && r.over === 0 && S.inv[1].id === 'heat' && S.inv[1].g === 2 && S.inv[0].n === 8 && S.mc.g[0].done === 1, '낸 칸에 들어옴');
    assert.strictEqual(Core.barterTrade(0, [[0, 4]]).reason, 'sold');
    r = Core.barterTrade(2, [[0, 8]]); assert(r.ok && r.over === 750 && S.inv[0] && S.inv[0].id === 'stone' && S.inv[0].n === 3 && S.gold === g0, '승급석 전부를 내고 승급석 3 (같은 무더기 자리), 넘친 값은 안 돌려줌');
    const b = S.mc.b; S.inv[5] = { kind: 't' }; r = Core.barterTrade('b', [[5, 1]]); assert(r.ok && r.q === b.q && b.done === 1 && S.inv.some((o) => o && o !== b.item && (o.kind === b.item.kind && (o.id === b.item.id))), '보자기를 풀면 정해 둔 물건');
    assert.strictEqual(Core.barterTrade('b', []).reason, 'sold');
    S.pendingAug = { slot: 0, options: [] }; assert.strictEqual(Core.barterTrade(1, [[0, 3]]).reason, 'busy'); S.pendingAug = null;
    Core.prepGo(); assert.strictEqual(Core.barterTrade(1, [[0, 3]]).reason, 'busy', '웨이브 중'); }
  // 저장과 이어하기: 그대로 남음. 정비가 아니거나 모르는 상인은 떠남, 없어진 파츠는 바꿀 수 없음, 예전 저장(상인 없음)은 그대로
  { const S = at(8, 8), J = JSON.parse(JSON.stringify(S)); Core.setState(JSON.parse(JSON.stringify(J))); assert.deepStrictEqual(Core.S.mc, S.mc);
    const A = JSON.parse(JSON.stringify(J)); A.mc.id = 'nobody'; Core.setState(A); assert(!Core.S.mc);
    const B = JSON.parse(JSON.stringify(J)); B.prep.phase = 'wave'; Core.setState(B); assert(!Core.S.mc, '웨이브 중 저장');
    const D = JSON.parse(JSON.stringify(J)); D.mc.g[0].id = 'gone_part'; Core.setState(D); assert(Core.S.mc.g[0].done === 1 && !Core.S.mc.g[1].done);
    const E = JSON.parse(JSON.stringify(J)); delete E.mc; delete E.mcMet; Core.setState(E); assert(!Core.S.mc); Core.S.chOff = null; Core.prepGo(); clr(Core.S); assert(Core.S.mc && Core.S.mcMet.length === 1, '예전 저장에서도 상인이 옴'); }
  // 테스트 모드 상인 부르기: 정비 때만
  { Core.seed(9); Core.test.newGame({}, 520, 'pipe'); const S = Core.S; Core.step(DT); assert(!Core.test.merchant('barter'), '웨이브 중에는 안 됨'); S.wn = 1; clr(S); M.p = 0; Core.prepGo(); clr(S); assert(!S.mc && Core.test.merchant('barter') && S.mc.id === 'barter' && !Core.test.merchant('black')); }
  M.p = p0; M.ids = ids0;
  ok('찾아오는 상인 (T68a): 웨이브 4 뒤 15%(rndG), 도전 제안·튜토리얼·예전 방식 제외, 떠남, 물물교환(상점가·2배·넘침·가득 참), 보자기 1.15배, 저장');
}
/* 암시장 (T68b): 웨이브 8 뒤, 정비 두 번 머묾(도전 웨이브·저장 포함), 아직 없는 보스·도전 파츠, 흠집(반값·5웨이브 뒤 부서짐), 할인은 사고팔기 모두, 되팔기 구멍 없음 */
{
  const DT = 1 / 30, M = Core.MERCH, BK = Core.BLACK, SH = Core.SHOP, PA = Core.PACT, p0 = M.p, near = (a, b, e, m) => assert(Math.abs(a - b) <= e, m + ' ' + a + ' / ' + b);
  const clr = (S) => { S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = -1; S.enemies = []; S.crQ = 0; S.pendingBoss = null; Core.step(DT); assert.strictEqual(S.prep.phase, 'rest'); };
  const at = (sd, wn, f) => { Core.seed(sd); Core.newGame(520, 'pipe'); const S = Core.S; Core.step(DT); S.wn = wn; S.mcMet = ['barter']; if (f) f(S); clr(S); return S; };
  const own = (S) => { const o = {}; for (const p of S.inv.concat(S.base.parts, ...S.slots.map((w) => (w ? w.parts : [])))) if (p && Core.PARTS[p.id]) o[p.id] = 1; return o; };
  M.p = 1; const idsB = M.ids; M.ids = ['barter', 'black'];   // 이 묶음은 물물교환·암시장만 (장인은 아래 T68c 묶음)
  // 등장: 웨이브 8 을 막은 뒤부터, 도전 제안이 정해진 정비·용광로의 축복·더 나올 파츠가 없으면 안 옴
  { for (let sd = 1; sd <= 30; sd++) { assert.strictEqual(at(sd, 7).mc.id, 'barter', '웨이브 7 까지 암시장 없음 (만난 상인은 처음부터)'); assert.strictEqual(at(sd, 8).mc.id, 'black', '웨이브 8 부터'); }
    assert.strictEqual(at(3, 9, (S) => { S.pacts = ['forge']; }).mc.id, 'barter', '용광로의 축복');
    assert.strictEqual(at(3, 9, (S) => { S.inv.fill(null); Core.SP_IDS.forEach((id, i) => { if (i < 15) S.inv[i] = { kind: 'p', id, g: 3 }; else S.base.parts[i - 15] = { id, g: 3 }; }); }).mc.id, 'barter', '더 나올 파츠가 없음');
    const c0 = Core.CHAL.p; Core.CHAL.p = 1; const S = at(2, 9, (S) => { S.chS = 5; S.chLast = false; S.mcMet = ['barter']; }); Core.CHAL.p = c0; assert(S.chOff && !S.mc, '도전 제안이 정해진 정비에는 안 옴'); }
  // 상품: 아직 없는(인벤토리·장착·기지·받을 보상) 보스·도전 파츠 2개, 서로 다름, 흠집 약 25%(반값). 입고 안 됨은 밀수 때만, 적어도 한 칸
  { let fl = 0, n = 0, outN = 0;
    for (let sd = 1; sd <= 500; sd++) {
      const S = at(sd, 10, (S) => { S.inv[0] = { kind: 'p', id: 'soul', g: 3 }; S.slots[0].parts[0] = { id: 'bugle', g: 3 }; S.base.parts[0] = { id: 'wall', g: 3 }; S.drops.push({ kind: 'p', id: 'smag', g: 3 }); if (sd > 300) S.pacts = ['smuggle']; });
      const G = S.mc.g; assert(G.length === BK.goods && S.mc.stay === BK.stay && !S.mc.away);
      const ids = G.filter((o) => !o.out).map((o) => o.id); assert(ids.length >= 1 && new Set(ids).size === ids.length);
      for (const o of G) { if (o.out) { outN++; assert(sd > 300, '밀수가 없으면 늘 들어옴'); continue; } n++; if (o.fl) fl++;
        assert(Core.PARTS[o.id].sp && ['soul', 'bugle', 'wall', 'smag'].indexOf(o.id) < 0 && o.g === 3 && o.v === BK.price * (o.fl ? BK.flawK : 1), '아직 없는 특별 파츠 ' + o.id); } }
    near(fl / n, BK.flaw, 0.05, '흠집 비율'); near(outN / 400, PA.smuggleOut, 0.09, '밀수 입고 안 됨'); }
  // 머묾: 정비 두 번 같은 상품, 그 사이 웨이브 동안은 떠나 있고(away) 다른 상인은 안 옴, 이어하기, 그다음 웨이브에 떠남
  { const S = at(5, 8), g0 = JSON.stringify(S.mc.g); S.mc.seen = 1;
    assert(Core.prepGo() && S.mc && S.mc.away === 1 && S.mc.stay === 0 && Core.mcNo() === 'busy', '웨이브 동안 떠나 있음');
    const J = JSON.parse(JSON.stringify(S)); Core.setState(JSON.parse(JSON.stringify(J))); assert(Core.S.mc && Core.S.mc.away === 1, '웨이브 중 저장에도 남음');
    const T = Core.S; clr(T); assert(T.mc && T.mc.id === 'black' && !T.mc.away && T.mc.seen === 0 && JSON.stringify(T.mc.g) === g0 && Core.mcNo() === '', '다음 정비에 같은 상품으로 돌아옴 (안 본 것으로)');
    const J2 = JSON.parse(JSON.stringify(T)); Core.setState(J2); assert(Core.S.mc && JSON.stringify(Core.S.mc.g) === g0, '이어하기');
    const U = Core.S; U.chOff = null; Core.prepGo(); assert(!U.mc, '정비 두 번 뒤 떠남'); clr(U); assert(U.mc && U.mc.id === 'barter', '그다음엔 다른 상인');
    const B = JSON.parse(JSON.stringify(J)); B.mc.away = 0; Core.setState(B); assert(!Core.S.mc, '웨이브 중인데 away 아님: 떠남'); }
  // 도전 웨이브로 넘어가도: 사이 웨이브가 도전이면 웨이브 번호가 +3 되어도 다음 정비에 그대로, 돌아온 정비에 도전 제안이 정해져도 머묾
  { const S = at(6, 8), g0 = JSON.stringify(S.mc.g); S.chOff = { c: Core.chalConds ? Core.chalConds(() => 0.3) : ['tide', 'regen'], t: 0 };
    Core.prepGo(); assert(Core.chalAnswer(true) && S.mc.away === 1 && S.ch, '도전 웨이브 시작');
    const c0 = Core.CHAL.p; Core.CHAL.p = 1; S.chS = 9; S.chLast = false; S.wr.d = 0; clr(S); Core.CHAL.p = c0;
    assert(S.wn === 9 + Core.CHAL.skip - 1 && S.mc && JSON.stringify(S.mc.g) === g0 && !S.mc.away, '도전 웨이브 뒤에도 같은 암시장'); }
  // 할인: 밀수·단골 장부는 사고팔기 모두, 보급 독점은 안 듦
  { const S = at(7, 10, (S) => { S.pacts = ['smuggle', 'supply']; S.base.augs = [{ id: 'h_gen', g: 3 }, { id: 'h_gen', g: 3 }, null]; S.base._s = null; });
    const gc = Core.bstats().genCut, mul = PA.smuggleCost * (1 - gc); near(Core.blackMul(), mul, 1e-9, '할인 배수'); assert(gc > 0.4);
    const o = S.mc.g.find((x) => !x.out); assert.strictEqual(Core.blackPrice(o), Math.round(o.v * mul));
    const st = Core.mkItem('stone'); st.n = 4; near(Core.blackVal(st, 3), 3 * SH.item.stone * BK.buy * mul, 1e-9, '파는 값');
    near(Core.blackVal({ kind: 'p', id: 'heat', g: 2 }), SH.price[2] * BK.buy * mul, 1e-9); near(Core.blackVal({ kind: 'p', id: 'coil', g: 3 }), Core.BARTER.val.sp * BK.buy * mul, 1e-9); }
  // 사기·팔기
  { const S = at(8, 10); S.mc.g = [{ k: 'p', id: 'reso', g: 3, n: 1, fl: 0, v: BK.price }, { k: 'p', id: 'coil', g: 3, n: 1, fl: 1, v: BK.price * BK.flawK }]; S.inv.fill(null);
    S.gold = 1000; assert.strictEqual(Core.blackBuy(0).reason, 'gold');
    S.gold = 5000; let r = Core.blackBuy(0); assert(r.ok && S.gold === 2500 && S.inv[r.at].id === 'reso' && !S.inv[r.at].fl && S.mc.g[0].done, '사기');
    assert.strictEqual(Core.blackBuy(0).reason, 'sold');
    r = Core.blackBuy(1); assert(r.ok && S.gold === 1250 && S.inv[r.at].fl === S.wn + BK.flW, '흠집 난 것: 반값, 웨이브 번호 + 5 에 부서짐');
    S.mc.g.push({ out: 1, n: 0 }); assert.strictEqual(Core.blackBuy(2).reason, 'out');
    S.mc.g.push({ k: 'p', id: 'smag', g: 3, n: 1, fl: 0, v: 100 }); for (let i = 0; i < 15; i++) if (!S.inv[i]) S.inv[i] = { kind: 'p', id: 'heat', g: 0 }; assert.strictEqual(Core.blackBuy(3).reason, 'full');
    S.inv.fill(null); S.inv[0] = Core.mkItem('stone'); S.inv[0].n = 5; S.inv[1] = { kind: 'p', id: 'heat', g: 2 }; S.inv[2] = { kind: 'p', id: 'coil', g: 3, fl: S.wn + 2 }; S.inv[3] = Core.newWeapon('laser');
    const g0 = S.gold;
    assert.strictEqual(Core.blackSell([[2, 1]]).reason, 'bad', '흠집 난 파츠는 못 팜'); assert.strictEqual(Core.blackSell([[3, 1]]).reason, 'bad', '무기는 못 팜'); assert.strictEqual(Core.blackSell([]).reason, 'bad'); assert.strictEqual(Core.blackSell([[0, 6]]).reason, 'bad');
    r = Core.blackSell([[0, 3], [1, 1]]); assert(r.ok && r.v === Math.floor(3 * 75 + 300) && S.gold === g0 + r.v && S.inv[0].n === 2 && !S.inv[1], '팔기: 상점 값의 50%');
    Core.prepGo(); assert.strictEqual(Core.blackSell([[0, 1]]).reason, 'busy', '웨이브 중'); }
  // 흠집 난 파츠: 장착·떼기·기지·저장에서 흠집이 남고, 웨이브 번호가 fl 에 닿으면 어디에 있든 부서짐 (남은 웨이브가 줄어듦). 녹여도 게이지 0, 물물교환·팔기 0, 집중 거래로 옮겨도 남음
  { const S = at(9, 10); S.mc = null; S.inv.fill(null); const n = S.wn, f = n + BK.flW;
    S.inv[0] = { kind: 'p', id: 'smag', g: 3, fl: f }; S.inv[1] = { kind: 'p', id: 'wall', g: 3, fl: f }; S.inv[2] = { kind: 'p', id: 'bugle', g: 3, fl: f }; S.inv[3] = { kind: 'p', id: 'soul', g: 3, fl: f + 3 };
    assert.strictEqual(Core.meltValue(S.inv[0]), 0); assert.strictEqual(Core.mcUnit(S.inv[0]), 0); assert.strictEqual(Core.flLeft(S.inv[0]), BK.flW);
    S.slots[1].parts = [null, null, null]; assert(Core.attachPart(0, 1).ok && S.slots[1].parts[0].fl === f, '장착해도 흠집');
    assert(Core.detachPart(1, 0) && S.inv[0].fl === f && Core.attachPart(0, 1).ok, '떼어도 흠집');
    assert(Core.basePut(1).ok && S.base.parts.some((p) => p && p.id === 'wall' && p.fl === f), '기지에도 흠집');
    const J = JSON.parse(JSON.stringify(S)); Core.setState(J); const T = Core.S; assert(T.slots[1].parts[0].fl === f && T.inv[2].fl === f, '저장에도 흠집');
    for (let k = 1; k < BK.flW; k++) { Core.prepGo(); assert.strictEqual(Core.flLeft(T.slots[1].parts[0]), BK.flW - k + 1, '웨이브 중 남은 수 (이번 포함)'); clr(T); assert(T.slots[1].parts[0] && T.inv[2] && !T.flB, '아직 남음 ' + k); assert.strictEqual(Core.flLeft(T.inv[2]), BK.flW - k); }
    Core.prepGo(); clr(T); assert(!T.slots[1].parts[0] && !T.inv[2] && !T.base.parts.some((p) => p && p.id === 'wall') && T.inv[3] && T.inv[3].fl, '5웨이브 뒤 부서짐: 무기·인벤토리·기지 (뒤에 산 것은 남음)');
    assert.deepStrictEqual(T.flB.map((o) => o.id).sort(), ['bugle', 'smag', 'wall']);
    T.slots[2].parts = [{ id: 'roam', g: 3, fl: T.wn + 4 }, null, null]; T.pacts.push('focus'); T.fcP = 1; T.inv.fill({ kind: 'p', id: 'heat', g: 0 }); T.inv[5] = null; const m0 = T.melt || 0;
    assert(Core.focusPick(2).ok && T.inv[5].id === 'roam' && T.inv[5].fl, '집중 거래로 옮겨도 흠집'); assert.strictEqual(T.melt || 0, m0);
    T.inv[5] = null; T.slots[2] && (T.slots[2].parts = [{ id: 'smag', g: 3, fl: T.wn + 4 }, null, null]); T.fcP = 1; const m1 = T.melt || 0; Core.focusPick(2); assert.strictEqual((T.melt || 0) - m1, 0, '자리가 없어 녹아도 게이지 0');
    // 도전 웨이브로 번호가 3 넘어가면 그만큼 빨리 (웨이브 번호로 셈)
    const U = at(10, 12); U.mc = null; U.inv[0] = { kind: 'p', id: 'smag', g: 3, fl: U.wn + 2 }; U.chOff = { c: ['tide', 'regen'], t: 0 }; Core.prepGo(); Core.chalAnswer(true); clr(U); assert(!U.inv[0], '도전 웨이브(+3)에 부서짐'); }
  // 되팔기 구멍: 할인을 모두 겹쳐도(밀수 + 단골 장부 셋) 상점에서 사서 열거나 승급해 암시장에 되파는 기대값이 산 값보다 낮다
  { const S = at(11, 10, (S) => { S.pacts = ['smuggle']; S.base.augs = [{ id: 'h_gen', g: 3 }, { id: 'h_gen', g: 3 }, { id: 'h_gen', g: 3 }]; S.base._s = null; });
    const mul = Core.blackMul(), shopM = Core.shopMul(), sell = (it, n) => Core.blackVal(it, n), W = (w) => { const t = w.reduce((a, b) => a + b, 0); return w.map((x) => x / t); };
    near(mul, shopM, 1e-9, '할인이 같음 (보급 독점 없음)'); assert(mul < 0.25);
    const partEV = (w) => W(w).reduce((a, p, g) => a + p * sell({ kind: 'p', id: 'heat', g }), 0);
    const L = [];
    for (let g = 0; g < 4; g++) L.push(['파츠 ' + g, SH.price[g] * shopM, sell({ kind: 'p', id: 'heat', g })]);
    L.push(['보급형 파츠 금고', SH.item.pbox * shopM, partEV(Core.BOX_W.pbox)], ['특제형 파츠 금고', SH.item.sbox * shopM, partEV(Core.BOX_W.sbox)]);
    { const q = W(Core.ITEM.safeW); let ev = 0; q.forEach((p, k) => { const P = Core.SAFE_POOL[k + 1]; for (const id of P) { const it = Core.mkItem(id, k + 1); ev += p / P.length * sell(it, Core.mcCnt(it)); } }); L.push(['보급형 꾸러미 금고', SH.item.safe * shopM, ev]); }
    for (const id in SH.item) if (id !== 'pbox' && id !== 'sbox' && id !== 'safe') { const it = Core.shopItem({ k: 'i', id }); L.push([id, SH.item[id] * shopM, sell(it, Core.mcCnt(it))]); }
    for (let g = 0; g < 3; g++) L.push(['승급 ' + g, (SH.price[g] + Core.ITEM.need[g] * SH.item.stone) * shopM, sell({ kind: 'p', id: 'heat', g: g + 1 })]);   // 파츠를 사서 승급석으로 올려 팔기
    for (const [nm, cost, back] of L) assert(back < cost, `되팔기 구멍 ${nm}: 산 값 ${cost.toFixed(1)} / 되판 값 ${back.toFixed(1)}`);
    // 물물교환을 거치는 길: 상점에서 산 물건을 물물교환에 상점가(찾는 물건이면 2배)로 내고 받은 것을 되팔면, 보통 물건은 많아야 산 값과 같고(넘친 값을 빼면 손해),
    // 보자기(평균 1.15배)만 산 값을 넘는다. 상인 하나에 보자기 하나라 한 번에 많아야 보자기 값 x (1.15 / 2 x 0.5 ... ) 만큼: 아래 값으로 확인
    const via = BK.buy * Core.BARTER.want, bnd = via * 1.15; assert(via <= 1 + 1e-9, '물물교환을 거친 보통 물건: 산 값 이하');
    const gain = Core.BARTER.bundle.v / Core.BARTER.want * shopM * (bnd - 1); assert(gain < 30, '보자기를 거친 이득은 상인 한 번에 ◆ 30 미만 ' + gain.toFixed(1)); }
  // 테스트 모드 상인 부르기: 암시장도
  { Core.seed(12); Core.test.newGame({}, 520, 'pipe'); const S = Core.S; Core.step(DT); S.wn = 3; clr(S); M.p = 0; Core.prepGo(); clr(S); assert(!S.mc && Core.test.merchant('black') && S.mc.id === 'black' && S.mc.g.length === BK.goods); }
  M.p = p0; M.ids = idsB;
  ok('암시장 (T68b): 웨이브 8 뒤, 정비 두 번(도전 웨이브·저장), 아직 없는 특별 파츠 2(흠집 25% 반값·5웨이브 뒤 부서짐), 팔기 50%, 할인 양쪽, 되팔기 구멍 없음');
}
/* 장인 (T68c): 할 수 있는 작업만(없으면 안 옴), 하루 하나, 스킬 다시 찍기·형태 바꾸기(포인트 모두 돌려받음, 단계·파츠·증강 그대로, 싸움 상태 지움), 증강 올리기(min~max)·맞바꾸기(중복)·위험(두 등급, 종류 무작위),
   파츠 셋 중 하나(같은 등급·partOn·one, 특별·흠집 제외, 고르기 전 닫기·저장·웨이브 시작에도 재화만 나가지 않음) */
{
  const DT = 1 / 30, M = Core.MERCH, SM = Core.SMITH, p0 = M.p, ids0 = M.ids;
  const clr = (S) => { S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = -1; S.enemies = []; S.crQ = 0; S.pendingBoss = null; Core.step(DT); assert.strictEqual(S.prep.phase, 'rest'); };
  const at = (sd, wn, f) => { Core.seed(sd); Core.newGame(520, 'pipe'); const S = Core.S; Core.step(DT); S.wn = wn; S.mcMet = ['barter', 'black']; if (f) f(S); clr(S); return S; };
  const fresh = (S, jobs) => { S.mc = { id: 'smith', seen: 0, jobs: jobs || SM.kinds.slice(), done: '', pend: null }; S.gold = 5000; };
  const resume = () => { Core.setState(JSON.parse(JSON.stringify(Core.S))); return Core.S; };
  M.p = 1; M.ids = ['barter', 'black', 'smith'];
  // 등장: 할 수 있는 작업이 없으면 안 옴. 오면 작업은 지금 할 수 있는 종류 중 셋까지, 서로 다름, SMITH.kinds 순서
  { for (let sd = 1; sd <= 20; sd++) assert.notStrictEqual(at(sd, 10, (S) => { S.inv.fill(null); }).mc.id, 'smith', '할 일이 없으면 안 옴');
    const seen = {};
    for (let sd = 1; sd <= 60; sd++) {
      const S = at(sd, 10, (S) => { S.slots[0].augs[0] = { id: 'a_dmg', g: 1 }; S.slots[1].augs[0] = { id: 'a_rate', g: 0 }; S.inv[0] = { kind: 'p', id: 'gamble', g: 1 }; });
      assert.strictEqual(S.mc.id, 'smith'); const J = S.mc.jobs; assert(J.length === SM.jobs && new Set(J).size === J.length && J.every((k) => Core.smithKinds().indexOf(k) >= 0), '할 수 있는 작업 셋');
      assert.deepStrictEqual(J, SM.kinds.filter((k) => J.indexOf(k) >= 0)); assert(J.indexOf('skill') < 0 && J.indexOf('form') < 0, '진화 무기가 없으면 진화 작업 없음'); J.forEach((k) => { seen[k] = 1; });
      if (sd === 1) { const T = resume(); assert.deepStrictEqual(T.mc.jobs, J, '이어하기에도 같은 작업'); } }
    assert.deepStrictEqual(Object.keys(seen).sort(), ['aswap', 'aup', 'gamble', 'part']); }
  const evoGame = (sd, type, form) => { const S = at(sd, 12); S.slots[0] = Core.newWeapon(type); const w = S.slots[0]; w.lv = 77; S.gold = 1e5; assert(Core.evolve(0, form).ok); w.augs = [{ id: 'a_dmg', g: 2 }, null, { id: 'a_rate', g: 1 }]; w.parts = [{ id: 'gamble', g: 2 }, null, null]; return S; };
  // 스킬 다시 찍기: 스킬을 비우고 포인트는 그대로. 하루 하나. 찍은 스킬이 없으면 막힘
  { const S = evoGame(3, 'blaster', 0), w = S.slots[0]; fresh(S);
    assert.strictEqual(Core.smithWhy('skill', 0), 'empty', '찍은 스킬이 없음');
    const id0 = Core.SKILLS.blaster.br[0].ids[0]; assert(Core.skillUp(0, id0).ok); const tot = Core.skillPoints(w).total;
    const g0 = S.gold, r = Core.smithDo('skill', 0); assert(r.ok && S.gold === g0 - SM.cost && !Object.keys(w.sk).length && Core.skillPoints(w).left === tot && w.form === 0);
    assert.strictEqual(S.mc.done, 'skill'); assert.strictEqual(Core.smithDo('form', 0).reason, 'done', '하루 하나'); assert.strictEqual(S.gold, g0 - SM.cost); }
  // 형태 바꾸기 (모든 무기): 다른 형태, 스킬 비움 + 포인트 모두, 단계·파츠·증강·hi 그대로, 옛 형태의 싸움 상태 지움, 웨이브가 문제없이 돎
  for (const type of Object.keys(Core.SKILLS)) for (const f of [0, 1]) {
    const S = evoGame(4, type, f), w = S.slots[0];
    for (const id of Core.SKILLS[type].br[f].ids) while (Core.skillUp(0, id).ok);
    assert(Core.skillPoints(w).spent > 0);
    S.gold = 1e5; Core.prepGo(); for (let i = 0; i < 300; i++) Core.step(DT); clr(S);   // 옛 형태로 싸워 상태를 만든다 (드론·구름·쿨타임 등)
    w.nkT = 5; w.wsT = 3; w.gvT = 2; w.mkN = 3;
    const keep = JSON.stringify({ lv: w.lv, hi: w.hi, augs: w.augs, parts: w.parts, skp: w.skp, kills: w.kills, dealt: w.dealt });
    fresh(S); assert(Core.smithDo('form', 0).ok);
    assert(w.form === 1 - f && !Object.keys(w.sk).length && Core.skillPoints(w).left === w.skp && w.skp === Core.skEarn(w.lv), type + ' 포인트 모두 돌려받음');
    assert.strictEqual(JSON.stringify({ lv: w.lv, hi: w.hi, augs: w.augs, parts: w.parts, skp: w.skp, kills: w.kills, dealt: w.dealt }), keep, type + ' 단계·파츠·증강 그대로');
    for (const k of Core.FORM_RT) assert(!(k in w), type + ' 옛 싸움 상태 ' + k);
    for (const id of Core.SKILLS[type].br[1 - f].ids) while (Core.skillUp(0, id).ok);
    Core.prepGo(); for (let i = 0; i < 300; i++) Core.step(DT);
    assert(!S.over && S.enemies.every((e) => Number.isFinite(e.hp) && Number.isFinite(e.x) && Number.isFinite(e.y)) && Number.isFinite(w.dealt), type + ' 새 형태로 싸움');
  }
  // 증강 한 등급 올리기: 그 증강의 min~max 를 지킴 (모든 증강·등급), 기지 증강도
  { const S = at(5, 10); fresh(S);
    for (const id in Core.AUGS) for (let g = Core.AUGS[id].min; g <= (Core.AUGS[id].max == null ? 3 : Core.AUGS[id].max); g++) {
      const base = Core.AUGS[id].for === 'base', h = base ? S.base : S.slots[0]; h.augs = [{ id, g }, null, null];
      assert.strictEqual(Core.smithWhy('aup', { k: base ? 'base' : 0, j: 0 }), g + 1 <= (Core.AUGS[id].max == null ? 3 : Core.AUGS[id].max) ? '' : 'max', id + ' ' + g); }
    S.slots[0].augs = [{ id: 'a_crit', g: 1 }, null, null]; S.base.augs = [{ id: 'h_armor', g: 2 }, null, null];
    assert(Core.smithDo('aup', { k: 0, j: 0 }).ok && S.slots[0].augs[0].g === 2 && S.slots[0].augs[0].id === 'a_crit');
    fresh(S); assert(Core.smithDo('aup', { k: 'base', j: 0 }).ok && S.base.augs[0].g === 3);
    fresh(S); assert.strictEqual(Core.smithDo('aup', { k: 0, j: 0 }).reason, 'max', 'a_crit 영웅은 끝'); assert.strictEqual(Core.smithDo('aup', { k: 0, j: 1 }).reason, 'none', '빈 칸'); }
  // 위험: 두 등급 올리고 종류는 무작위 (그 등급이 있는 같은 줄 증강, 이미 단 것과 자기 빼고). 영웅·전설은 안 됨
  { const got = {};
    for (let sd = 1; sd <= 150; sd++) {
      const S = at(sd, 10), w = S.slots[sd % 5]; fresh(S); const g = sd % 2;
      w.augs = [{ id: 'a_dmg', g }, { id: 'a_rate', g: 3 }, null]; S.base.augs = [{ id: 'h_armor', g: 1 }, { id: 'h_rate', g: 0 }, null];
      const base = sd % 3 === 0, t = base ? { k: 'base', j: 1 } : { k: sd % 5, j: 0 }, h = base ? S.base : w, old = h.augs[t.j];
      const r = Core.smithDo('gamble', t); assert(r.ok, 'gamble ' + sd);
      const a = h.augs[t.j], D = Core.AUGS[a.id]; got[a.id] = 1;
      assert(a.g === old.g + 2 && a.id !== old.id && a.g >= D.min && a.g <= (D.max == null ? 3 : D.max) && (D.for === 'base') === base, '두 등급, 다른 종류, 등급 있음');
      assert.strictEqual(new Set(h.augs.filter(Boolean).map((x) => x.id)).size, h.augs.filter(Boolean).length, '같은 증강 둘 없음');
      assert(a.id !== 'a_rate' || base, '이미 단 것은 안 나옴'); }
    assert(Object.keys(got).length >= 12, '여러 종류');
    const S = at(6, 10); fresh(S); S.slots[0].augs = [{ id: 'a_dmg', g: 2 }, null, null]; assert.strictEqual(Core.smithWhy('gamble', { k: 0, j: 0 }), 'max'); }
  // 맞바꾸기: 다른 두 무기, 한쪽 빈 칸이면 옮김, 같은 증강이 둘이 되면 막힘, 기지는 안 됨
  { const S = at(7, 10); fresh(S); const [a, b] = S.slots;
    a.augs = [{ id: 'a_dmg', g: 3 }, { id: 'a_rate', g: 0 }, null]; b.augs = [{ id: 'a_dmg', g: 0 }, { id: 'a_crit', g: 1 }, null];
    const T = (x, i, y, j) => ({ a: { k: x, j: i }, b: { k: y, j } });
    assert.strictEqual(Core.smithWhy('aswap', T(0, 1, 1, 0)), 'dup', 'a 에 공격력이 둘'); assert.strictEqual(Core.smithWhy('aswap', T(0, 0, 0, 1)), 'same');
    assert.strictEqual(Core.smithWhy('aswap', T(0, 2, 1, 2)), 'none', '둘 다 빈 칸'); assert.strictEqual(Core.smithWhy('aswap', { a: { k: 'base', j: 0 }, b: { k: 1, j: 0 } }), 'none', '기지 안 됨');
    assert.strictEqual(Core.smithWhy('aswap', T(0, 0, 1, 0)), '', '같은 증강 다른 등급은 됨');
    assert(Core.smithDo('aswap', T(0, 1, 1, 1)).ok && a.augs[1].id === 'a_crit' && a.augs[1].g === 1 && b.augs[1].id === 'a_rate' && b.augs[1].g === 0);
    fresh(S); assert.strictEqual(Core.smithWhy('aswap', T(0, 0, 1, 2)), 'dup', 'b 에 공격력이 둘'); assert(Core.smithDo('aswap', T(0, 1, 1, 2)).ok && !a.augs[1] && b.augs[2].id === 'a_crit' && b.augs[2].g === 1, '빈 칸으로 옮김');
    assert(Core.smithTargets('aswap').every((t) => t.a.k !== t.b.k)); }
  // 파츠: 같은 등급·같은 줄 셋, 장착한 것은 partOn·one, 특별·흠집 제외. 값을 낸 뒤 닫거나 이어하거나 웨이브를 시작해도 파츠를 받음
  { const S = at(8, 10); fresh(S); S.inv.fill(null);
    S.inv[2] = { kind: 'p', id: 'gamble', g: 1 }; S.inv[3] = { kind: 'p', id: 'soul', g: 3 }; S.inv[4] = { kind: 'p', id: 'gamble', g: 2, fl: S.wn + 3 };
    assert.strictEqual(Core.smithWhy('part', 3), 'sp'); assert.strictEqual(Core.smithWhy('part', 4), 'fl'); assert.strictEqual(Core.smithWhy('part', 5), 'none');
    const g0 = S.gold, r = Core.smithDo('part', 2); assert(r.ok && S.gold === g0 - SM.cost && !S.inv[2] && S.mc.pend, '맡김');
    const P = S.mc.pend; assert(P.opts.length === SM.opts && new Set(P.opts).size === SM.opts && P.opts.every((id) => id !== 'gamble' && !Core.PARTS[id].base && !Core.PARTS[id].sp && P.old.g >= Core.PARTS[id].min && P.old.g <= (Core.PARTS[id].max == null ? 3 : Core.PARTS[id].max)));
    assert.strictEqual(Core.smithDo('aup', { k: 0, j: 0 }).reason, 'done', '고르는 중에는 다른 작업 안 됨');
    const T = resume(); assert.deepStrictEqual(T.mc.pend.opts, P.opts, '이어하기에도 같은 후보');
    const id1 = P.opts[1], pk = Core.smithPick(1); assert(pk.ok && T.inv[2] && T.inv[2].id === id1 && T.inv[2].g === 1 && T.mc.done === 'part' && !T.mc.pend, '원래 칸에');
    // 장착한 파츠: 그 무기에 달 수 있고 하나만 규칙. 웨이브를 시작하면 첫 후보로 그 자리에
    for (let sd = 1; sd <= 40; sd++) {
      const S2 = at(sd, 10), w = S2.slots[sd % 5]; fresh(S2); w.parts = [{ id: 'heavy', g: 2 }, { id: 'gamble', g: 2 }, null];

      if (!Core.partOn('heavy', w.type)) continue;
      assert(Core.smithDo('part', { k: sd % 5, p: 0 }).ok && !w.parts[0]); const L = S2.mc.pend.opts;
      assert(L.every((id) => Core.partOn(id, w.type) && id !== 'gamble' && !Core.PARTS[id].base), '달 수 있는 것만, 주사위(하나만) 빼고');
      Core.prepGo(); assert(S2.prep.phase === 'wave' && w.parts[0] && w.parts[0].id === L[0] && w.parts[0].g === 2 && !S2.mc, '웨이브 시작: 첫 후보'); }
    // 기지 파츠와 칸이 막힌 경우 (원래 자리에 다른 파츠를 달았으면 인벤토리, 가득 차면 받을 보상)
    const S3 = at(9, 10); fresh(S3); S3.base.parts = [{ id: Core.BASE_PART_IDS ? Core.BASE_PART_IDS[0] : 'repair', g: 1 }, null, null, null];
    const bid = S3.base.parts[0].id; if (Core.smithWhy('part', { k: 'base', p: 0 }) === '') {
      assert(Core.smithDo('part', { k: 'base', p: 0 }).ok); assert(S3.mc.pend.opts.every((id) => Core.PARTS[id].base && id !== bid), '기지 파츠끼리');
      S3.base.parts[0] = { id: bid, g: 0 }; S3.inv.fill({ kind: 'i', id: 'flare', g: 0, n: 1 }); const d0 = S3.drops.length;
      const q = Core.smithPick(0); assert(q.ok && q.where === 'drop' && S3.drops.length === d0 + 1 && S3.drops[d0].g === 1, '가득 차면 받을 보상'); } }
  // 재화가 모자라면·다른 창을 고르는 중이면 아무것도 안 바뀜
  { const S = at(10, 10); fresh(S); S.slots[0].augs = [{ id: 'a_dmg', g: 0 }, null, null]; S.gold = SM.cost - 1;
    assert.strictEqual(Core.smithDo('aup', { k: 0, j: 0 }).reason, 'gold'); assert(S.slots[0].augs[0].g === 0 && S.gold === SM.cost - 1 && !S.mc.done);
    S.gold = 5000; S.pendingAug = { slot: 0, lv: 10, options: [{ id: 'a_rate', g: 0 }] }; assert.strictEqual(Core.smithDo('aup', { k: 0, j: 0 }).reason, 'busy'); S.pendingAug = null;
    fresh(S, ['part']); assert.strictEqual(Core.smithDo('aup', { k: 0, j: 0 }).reason, 'job', '오지 않은 작업'); }
  // 테스트 모드 상인 부르기
  { Core.seed(12); Core.test.newGame({}, 520, 'pipe'); const S = Core.S; Core.step(DT); S.wn = 3; clr(S); assert(Core.test.merchant('smith') && S.mc.id === 'smith' && Array.isArray(S.mc.jobs)); }
  M.p = p0; M.ids = ids0;
  ok('장인 (T68c): 할 수 있는 작업만(없으면 안 옴)·하루 하나, 스킬 다시 찍기, 형태 바꾸기(포인트 모두, 단계·파츠·증강 그대로, 싸움 상태 지움, 11종), 증강 올리기(min~max)·맞바꾸기(중복)·위험(두 등급 무작위), 파츠 셋(partOn·one·특별·흠집, 닫기·저장·웨이브 시작)');
}
/* 골동품 (T68d): 골동품상(셋, 원하는 만큼), 다른 뽑기에 안 나옴, 팔기·교환·용해로·승급 막힘, 물건 8개의 규칙, 앞날(예언서)이 실제와 같음, 저장 */
{
  const DT = 1 / 30, A = Core.ANT, M = Core.MERCH, p0 = M.p, IDS = Core.ANT_IDS;
  const clr = (S) => { S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = -1; S.enemies = []; S.crQ = 0; S.crF = null; S.crate = null; S.pendingBoss = null; Core.step(DT); assert.strictEqual(S.prep.phase, 'rest'); };
  const at = (sd, wn, f) => { Core.seed(sd); Core.newGame(520, 'pipe'); const S = Core.S; Core.step(DT); S.wn = wn; if (f) f(S); clr(S); S.chOff = null; S.mc = null; S.inv.fill(null); S.gold = 5000; return S; };
  const next = (S) => { S.chOff = S.chOff && S.chOff.iv ? S.chOff : null; assert(Core.prepGo()); S.prep.rdy = 0; }, has = (S, id) => S.inv.findIndex((o) => o && o.id === id), give = (S, id, i) => { S.inv[i] = Core.mkItem(id); return i; };
  M.p = 0;
  // 목록: 모두 ant, 값·수치가 있고 다른 뽑기에는 없음. 팔기·물물교환·용해로·승급에 못 넣음
  { const S = at(1, 8), src = JSON.stringify([Core.SAFE_POOL, Core.CARD_POOL, Core.SHOP, Core.BARTER.pool, Core.BARTER.wantIds, Core.BARTER.bundle]);
    assert(IDS.length >= 8); for (const id of IDS) { assert(Core.ITEMS[id].ant && A[id].v > 0 && src.indexOf(`"${id}"`) < 0, id); S.inv[0] = Core.mkItem(id);
      assert(Core.mcUnit(S.inv[0]) === 0 && !Core.meltable(S.inv[0]) && Core.meltPart(0) === 0 && S.inv[0] && !Core.promoteInfo(0), '못 넣는 곳 ' + id); }
    assert(Core.test.items && Core.test.antique('jar') === -1, '일반 게임에서는 테스트로 받을 수 없음'); }
  // 골동품상: 서로 다른 셋, 하나씩 원하는 만큼, 재화·가득 참·품절, 떠남, 저장
  { M.p = 1; const ids0 = M.ids; M.ids = ['antique']; const cnt = {};
    for (let sd = 1; sd <= 200; sd++) { Core.seed(sd); Core.newGame(520, 'pipe'); const S = Core.S; Core.step(DT); S.wn = 5; clr(S); assert(S.mc.id === 'antique' && S.mc.g.length === 3 && new Set(S.mc.g.map((o) => o.id)).size === 3); for (const o of S.mc.g) { assert.strictEqual(o.v, A[o.id].v); cnt[o.id] = 1; } }
    assert.strictEqual(Object.keys(cnt).length, IDS.length, '모두 나옴');
    const S = Core.S; S.chOff = null; S.inv.fill(null); S.gold = S.mc.g[0].v - 1; assert.strictEqual(Core.antBuy(0).reason, 'gold'); S.gold = 5000; S.inv.fill({ kind: 't' }); assert.strictEqual(Core.antBuy(0).reason, 'full'); S.inv.fill(null);
    let g = S.gold; for (let i = 0; i < 3; i++) { const r = Core.antBuy(i); assert(r.ok && r.cost === S.mc.g[i].v && S.inv[r.at].id === S.mc.g[i].id); g -= r.cost; } assert(S.gold === g && Core.antBuy(1).reason === 'sold' && Core.antBuy(9).reason === 'sold');
    const J = JSON.parse(JSON.stringify(S)); Core.setState(JSON.parse(JSON.stringify(J))); assert.deepStrictEqual(Core.S.mc, S.mc); J.mc.g[0] = { id: 'gone', v: 1 }; Core.setState(J); assert(Core.S.mc.g[0].done === 1);
    next(Core.S); assert(!Core.S.mc && Core.antBuy(0).reason === 'busy', '다음 웨이브에 떠남'); M.p = 0; M.ids = ids0; }
  // 항아리: 막을 때마다 한 단계(여럿이면 모두, 끝이 있음), 도전 웨이브는 3단계, 피해를 입는 순간 깨짐(회복해도), 막아 낸 피해는 괜찮음
  { const S = at(2, 8); give(S, 'jar', 0); give(S, 'jar', 4); const val = ([id, n]) => (id === 'p' ? Core.SHOP.price[n] : Core.mcUnit(Core.mkItem(id, 0)) * n);
    A.jar.t.forEach((L, k) => { assert(L.every((x) => val(x) === val(L[0])), '같은 단계는 같은 값'); if (k) assert(val(L[0]) > val(A.jar.t[k - 1][0]), '점점 좋아짐'); }); assert(val(A.jar.t[0][0]) < A.jar.v);
    for (let k = 1; k <= 6; k++) { next(S); clr(S); S.mc = null; assert(S.inv[0].lv === Math.min(4, k) && S.inv[4].lv === Math.min(4, k), '한 웨이브에 한 단계'); }
    for (let lv = 0; lv < 5; lv++) for (let q = 0; q < 12; q++) { S.inv.fill(Core.mkItem('flare')); give(S, 'jar', 3); S.inv[3].lv = lv; const r = Core.useItem(3), it = r.item; assert(r.ok && r.at === 3 && S.inv[3] === it, '가득 차도 그 칸에');
      assert(A.jar.t[lv].some(([id, n]) => (id === 'p' ? it.kind === 'p' && it.g === n && !Core.PARTS[it.id].sp : it.id === id && it.n === n)), '적힌 것이 나옴'); }
    const T = at(3, 8); give(T, 'jar', 0); T.ch = { c: ['guard', 'rubble'], n: 9 }; T.prep.phase = 'rest'; next(T); T.ch = { c: ['guard', 'rubble'], n: 9 }; clr(T); T.chRw = null; assert(T.wn === 11 && T.inv[0].lv === 3, '도전 웨이브는 세 단계 ' + T.wn + ' ' + T.inv[0].lv);
    give(T, 'jar', 5); next(T); const hp = T.hp; T.enemies.push(Object.assign(Core.spawn('basic', 2), { y: 519 })); T.enemies.length = 1; for (let i = 0; i < 40 && T.hp >= hp; i++) Core.step(DT);
    assert(T.hp < hp && has(T, 'jar') < 0 && T.anN.some((o) => o.k === 'jar' && o.n === 2), '맞는 순간 모두 깨짐'); T.hp = T.maxHp; clr(T); assert(has(T, 'jar') < 0, '회복해도 깨진 채'); }
  // 거울: 인벤토리·무기·기지의 파츠, 복제품은 팔기·교환·분해·승급·재복제·장인 모두 막힘, 옮겨도 표시가 남고 3웨이브(도전이면 번호로) 뒤 깨짐, 버리기는 됨
  { const S = at(4, 8), sp = Core.SP_IDS[0]; S.inv[1] = { kind: 'p', id: 'heat', g: 3 }; S.inv[2] = { kind: 'p', id: sp, g: 3 }; give(S, 'twin', 0); S.slots[0].parts = [{ id: 'heat', g: 2 }, null, null];
    assert(Core.useItem(0).reason === 'target' && Core.useItem(0, 2).reason === 'sp' && Core.useItem(0, 0).reason === 'none' && Core.useItem(0, 9).reason === 'none' && S.inv[0].id === 'twin', '못 쓰면 그대로');
    let r = Core.useItem(0, 1); const c = S.inv[0]; assert(r.ok && c.id === 'heat' && c.g === 3 && c.cp === 1 && Core.flLeft(c) === A.twin.w && S.inv[1].g === 3 && !S.inv[1].cp);
    c.g = 0; give(S, 'stone', 5); assert(Core.mcUnit(c) === 0 && !Core.meltable(c) && Core.meltValue(c) === 0 && Core.meltList([0]).n === 0 && !Core.promoteInfo(0) && !Core.promote(0).ok && Core.twinWhy(0) === 'fl' && Core.smithWhy('part', 0) === 'fl', '막힌 것'); c.g = 3;
    { const n0 = Core.meltAllValue().n; c.g = 0; assert.strictEqual(Core.meltAllValue().n, n0, '모두 분해에서도 빠짐'); c.g = 3; }
    assert(Core.attachPart(0, 1).ok && S.slots[1].parts[0].cp === 1 && Core.detachPart(1, 0) && S.inv[0].cp === 1 && Core.attachPart(0, 1).ok, '옮겨도 복제품');
    give(S, 'twin', 6); r = Core.useItem(6, { k: 0, p: 0 }); assert(r.ok && S.inv[6].g === 2 && S.slots[0].parts[0].g === 2, '장착한 파츠도');
    for (let k = 1; k <= 3; k++) { assert(S.slots[1].parts[0] && S.inv[6], '아직 ' + k); next(S); clr(S); S.mc = null; } assert(!S.slots[1].parts[0] && !S.inv[6] && S.flB.length === 2 && S.flB.every((o) => o.cp) && S.inv[1].g === 3, '3웨이브 뒤 복제품만 깨짐');
    S.inv.fill(null); give(S, 'twin', 0); assert.strictEqual(Core.itemBlock(0) === '', S.slots.concat(S.base).some((h) => h.parts.some((p) => p && !Core.twinWhy({ k: 0, p: h.parts.indexOf(p) }))), '복제할 파츠가 없으면 막힘'); S.slots[0].parts = [null, null, null]; assert.strictEqual(Core.itemBlock(0), 'nopart'); }
  // 열쇠: 상자를 깨면 셋 다, 열쇠 하나만 씀, 못 깨면 남음, 가득 차면 받을 보상으로 기다림. 열쇠가 없으면 예전처럼 하나
  { const S = at(5, 8); give(S, 'key', 0); give(S, 'key', 1); assert.strictEqual(Core.itemBlock(0), 'pas'); next(S); const e = () => ({ x: 100, y: 100, r: 20, cr: { t: 1, id: 1 } });
    const g0 = S.gold; Core.crateOpen(e()); assert(S.gold > g0 && S.drops.length === 2 && S.drops[0].id === 'pbox' && S.drops[1].kind === 'p' && S.drops[1].g >= 1 && !S.inv[0] && S.inv[1].id === 'key', '셋 모두, 열쇠 하나만');
    S.drops = []; S.inv.fill(Core.mkItem('deal')); S.inv[1] = Core.mkItem('key'); Core.crateOpen(e()); Core.step(DT); assert(S.drops.length === 1 && S.inv.every(Boolean) && S.inv[1].id === 'pbox', '가득: 열쇠 자리에 하나, 나머지는 기다림'); S.inv[3] = null; Core.step(DT); assert(!S.drops.length && S.inv[3].kind === 'p', '칸이 나면 들어옴');
    give(S, 'key', 2); const c = Core.spawn('crate', 1, 150, 200); c.cr = { t: 0.01, id: 9 }; S.prep.rdy = 0; Core.step(DT); Core.step(DT); assert(!S.enemies.some((o) => o.cr) && S.inv[2].id === 'key', '못 깨면 남음');
    S.inv[2] = null; S.drops = []; const g1 = S.gold; Core.crateOpen(e()); assert((S.gold > g1 ? 1 : 0) + S.drops.length === 1, '열쇠가 없으면 하나'); }
  // 앞날: 예언서로 본 것 = 실제. 그 뒤에 수배서·거래 티켓·황금 티켓·가면·도전·천칭 차례·사냥철이 끼어들어도 표시가 따라 바뀌고 늘 같다. 같은 보스·종류가 잇달아 나오지 않음
  { let seen = 0, mix = {};
    for (let sd = 1; sd <= 154; sd++) { const S = at(sd, 6 + (sd % 9)); S.bossN = sd % 7; if (sd % 5 === 0) S.pacts = ['hunt']; if (sd % 4 === 1) { give(S, 'mask', 1); assert(Core.useItem(1, 'heavy').ok); }
      give(S, 'book', 0); assert(Core.useItem(0).ok && Core.fateSee().length === 3 && !S.inv[0]);
      const first = JSON.stringify(Core.fateSee()); assert.strictEqual(JSON.stringify(Core.fateSee()), first, '보기만 해서는 안 바뀜');
      for (let k = 0; k < 3; k++) { const q = (sd * 7 + k * 3) % 11; let ch = false;
        if (q === 0) { give(S, 'wanted', 2); const r = Core.useItem(2, 'stone'); if (r.ok) mix.wanted = 1; } else if (q === 1) { give(S, 'deal', 2); if (Core.useItem(2).ok) mix.deal = 1; } else if (q === 2) { S.inv[2] = { kind: 't' }; if (Core.useTicket(2).ok) mix.gold = 1; }
        else if (q === 3 && !S.mask) { give(S, 'mask', 2); assert(Core.useItem(2, ['mix', 'line', 'elite'][sd % 3]).ok); mix.mask = 1; } else if (q === 4) { give(S, 'invite', 2); assert(Core.useItem(2).ok); ch = true; mix.invite = 1; } else if (q === 5) { S.pacts = ['hunt']; mix.hunt = 1; }
        const F = Core.fateSee(), w = F[0]; assert.strictEqual(F.length, 3 - k); assert.strictEqual(w.n, S.wn + 1); if (ch && F[1]) assert.strictEqual(F[1].n, S.wn + 1 + Core.CHAL.skip, '초대장: 다음 번호가 넘어감');
        for (let j = 0; j + 1 < F.length; j++) { const a = F[j].b.filter((x) => x !== 'scale').pop(); if (a && !(F[j + 1].b[0] === 'gold' && S.gT) && !S.wd) assert.notStrictEqual(F[j + 1].b[0], a, '잇달아 같은 보스'); }
        next(S); if (ch) { assert(Core.chalOpen() && Core.chalAnswer(true)); S.prep.rdy = 0; assert(S.ch && has(S, 'invite') < 0); }
        assert.strictEqual(S.wave.v, w.v, '종류'); const got = []; S.wave.sT = 0; S.crF = null; S.crQ = 0; S.crate = null;
        for (let i = 0; i < 6000 && (S.wave.bq.length || S.pendingBoss); i++) { S.enemies = []; if (S.pendingBoss && got.length < S.wave.bt.length - S.wave.bq.length) got.push(S.pendingBoss.type); Core.step(DT); S.hp = S.maxHp; }
        assert.deepStrictEqual(got, w.b, `보스 ${sd}/${k}`); if (w.b[0] === 'scale') mix.scale = 1; seen++;
        clr(S); S.mc = null; S.chRw = null; S.pendingPact = null; S.chOff = null; S.inv.fill(null);
        if (k === 0) { Core.setState(JSON.parse(JSON.stringify(S))); assert.deepStrictEqual(Core.fateSee(), (Core.setState(S), Core.fateSee()), '이어하기'); } }
      assert(!S.fate && !Core.fateSee().length); }
    assert(seen === 462 && ['wanted', 'deal', 'gold', 'mask', 'invite', 'hunt', 'scale'].every((k) => mix[k]), '끼어든 것 ' + Object.keys(mix)); }
  // 예언서: 남아 있으면 또 못 봄. 예언이 보통 웨이브와 같은 비율로 나옴. 못 알아보는 저장은 버림
  { const S = at(7, 8); give(S, 'book', 0); give(S, 'book', 1); Core.useItem(0); assert(Core.useItem(1).reason === 'fate' && S.inv[1]); const J = JSON.parse(JSON.stringify(S)); J.fate[1].b[0][0] = 'nobody'; J.flute = 9; J.mask = 'x'; Core.setState(J); assert(!Core.S.fate && Core.S.flute == null && !Core.S.mask);
    Core.setState(S); const v = {}; for (let i = 0; i < 1500; i++) { S.fate = null; S.wLast = 'line'; S.inv[0] = Core.mkItem('book'); Core.useItem(0); const F = Core.fateSee(); v[F[0].v] = (v[F[0].v] || 0) + 1; assert(F[0].v !== 'line' && F[1].v !== F[0].v && F[2].v !== F[1].v); } assert(Math.abs(v.mix / 1500 - 2 / 7) < 0.045 && Math.abs(v.fast / 1500 - 1 / 7) < 0.035, JSON.stringify(v)); }
  // 가면: 다음 웨이브만, 예약돼 있으면 또 못 씀, 난수열은 그대로
  { const run = (m) => { const S = at(8, 8); if (m) { give(S, 'mask', 0); assert(Core.useItem(0).reason === 'target' && Core.useItem(0, 'x').reason === 'none' && Core.useItem(0, m).ok); give(S, 'mask', 1); assert.strictEqual(Core.useItem(1, 'mix').reason, 'dup'); assert.deepStrictEqual(Core.fateSee(), [{ n: 9, v: m, b: null }]); } next(S); return S; };
    for (const m of Core.WAVE_IDS) { const S = run(m); assert(S.wave.v === m && S.wLast === m && !S.mask); } const a = run(''), v0 = a.wave.v, q = a.crQ, b = run(v0); assert(b.crQ === q && b.wave.rate === a.wave.rate, '난수 순서 그대로'); }
  // 피리: 일반 적의 절반이 그 레인으로 (일렬·무리·몰림 포함), 보스·호위대·분열·소환은 그대로, 한 웨이브만
  { for (const v of Core.WAVE_IDS) for (const k of [0, 4]) { const S = at(9, 9); S.mask = v; give(S, 'flute', 0); assert(Core.useItem(0).reason === 'target' && Core.useItem(0, 7).reason === 'none' && Core.useItem(0, k).ok); next(S); const wv = S.wave; assert(wv.fl === k && S.flute == null); S.enemies = []; for (let i = 0; i < 200; i++) Core.waveSpawn(wv);
      const n = S.enemies.length, c = wv.flC; assert(c[1] === n && Math.abs(c[0] / n - 0.5) < 0.03, v + ' 절반 ' + c); const inL = S.enemies.filter((e) => e.lane === k).length; assert(inL >= c[0] && inL <= n * (v === 'focus' ? 1 : 0.72), v + ' ' + inL / n); assert(S.enemies.every((e) => Math.floor(e.x / Core.LW) === e.lane), '제 레인 안');
      if (v === 'mix') { S.enemies = []; Core.spawnBoss('split'); S.prep.rdy = 0; const b = S.pendingBoss; assert(b.lane >= 1 && b.lane <= 3); } clr(S); next(S); assert(S.wave.fl == null, '한 웨이브만'); } }
  // 초대장: 예약(물건은 남음)·거두기, 이미 제안이 있으면 못 씀, 거절·시간 초과면 남음, 받으면 없어짐, 버리면 도전도 없던 일
  { const S = at(10, 8); give(S, 'invite', 2); S.chOff = { c: ['guard', 'rubble'], t: 0 }; assert(Core.useItem(2).reason === 'chal' && S.inv[2]); S.chOff = null;
    assert(Core.useItem(2).ok && S.chOff.iv && S.chOff.c.length === 2 && S.inv[2]); assert(Core.useItem(2).off === 1 && !S.chOff && S.inv[2], '거두기'); Core.useItem(2); Core.discard(2); assert(!S.chOff, '버리면 취소');
    give(S, 'invite', 2); Core.useItem(2); assert(Core.prepGo() && Core.chalOpen() && Core.chalAnswer(false) && !S.ch && S.inv[2].id === 'invite' && S.anN.some((o) => o.k === 'invite') && S.prep.phase === 'wave', '거절: 보통 웨이브, 초대장은 남음'); clr(S); S.chOff = null; S.mc = null;
    Core.useItem(2); Core.setState(JSON.parse(JSON.stringify(S))); const T = Core.S; assert(T.chOff.iv); Core.prepGo(); for (let i = 0; i < 16 / DT && Core.chalOpen(); i++) Core.step(DT); assert(!T.ch && T.inv[2], '시간이 다 되어도 남음'); clr(T); T.chOff = null; T.mc = null;
    Core.useItem(2); Core.prepGo(); assert(Core.chalAnswer(true) && T.ch.n === T.wn && !T.inv[2], '받으면 없어짐'); clr(T); assert(T.chRw && T.chRw.cards.length === 10, '도전 보상'); }
  // 고양이: 선물 70·잠 20·훔침 10%, 장착한 것·희귀 이상·복제품은 안 건드림, 6웨이브 뒤 희귀로 돌려주고 떠남, 가득 차면 기다림, 도전 웨이브는 세 번, 저장
  { const c = { gift: 0, nap: 0, steal: 0 }; let N = 0;
    for (let sd = 1; sd <= 500; sd++) { const S = at(sd, 8); give(S, 'cat', 0); S.inv[1] = { kind: 'p', id: 'heat', g: 0 }; S.inv[2] = { kind: 'p', id: 'heat', g: 1 }; S.inv[3] = { kind: 'p', id: 'lone', g: 0, fl: 99, cp: 1 }; S.slots[0].parts[0] = { id: 'heat', g: 0 };
      for (let k = 1; k <= 6; k++) { if (sd % 9 === 0 && k === 2) S.inv = JSON.parse(JSON.stringify(S.inv)); next(S); clr(S); S.mc = null; S.chOff = null; const it = S.inv[0]; if (k < 6) { assert(it.id === 'cat' && it.t === k); c[it.ev[0]]++; N++; } }
      assert(has(S, 'cat') < 0 && S.anN.some((o) => o.k === 'catx') && S.inv.some((p) => p && p.g === 1 && p.id === 'heat') && S.inv.filter((p) => p && p.id === 'heat').length === 2 && S.inv.some((p) => p && p.cp) && S.slots[0].parts[0].g === 0, '떠난 뒤 ' + sd); }
    assert(Math.abs(c.gift / N - 0.7) < 0.03 && Math.abs(c.nap / N - 0.2) < 0.03 && Math.abs(c.steal / N - 0.1) < 0.03, JSON.stringify(c));
    const w0 = A.cat.w; A.cat.w = [0, 0, 1]; let S = at(3, 8); give(S, 'cat', 0); S.gold = 1000; next(S); clr(S); assert(S.inv[0].ev[1] === 'gold' && S.inv[0].ev[2] === A.cat.gold, '훔칠 파츠가 없으면 재화'); S.gold = 0; next(S); S.gold = 0; clr(S); assert(S.inv[0].ev[0] === 'nap' && S.gold === 0);
    // 희귀가 없는 파츠를 훔쳤으면 다른 희귀 파츠로 (지금은 그런 파츠가 없어 등급 범위를 잠깐 바꿔 봄)
    { const D = Core.PARTS.heat, m0 = D.max; S = at(3, 8); give(S, 'cat', 0); S.inv[0].t = 5; S.inv[0].st = ['gone_part', 'heat']; D.max = 0; next(S); clr(S); D.max = m0; const L = S.inv.filter((p) => p && p.kind === 'p' && p.g === 1); assert(L.length === 2 && L.every((p) => p.id !== 'heat' && !Core.PARTS[p.id].base && !Core.PARTS[p.id].sp), '희귀로'); }
    A.cat.w = [1, 0, 0]; S = at(4, 8); S.inv.fill(Core.mkItem('deal')); give(S, 'cat', 7); const g0 = A.cat.gift; A.cat.gift = [['stone', 1]]; next(S); clr(S); assert(S.drops.length === 1, '가득 차면 기다림'); S.inv[2] = null; Core.step(DT); assert(S.inv[2].id === 'stone' && !S.drops.length); next(S); clr(S); assert(S.inv[2].n === 2, '있으면 쌓임');
    S.ch = null; next(S); S.ch = { c: ['guard', 'rubble'], n: S.wn }; clr(S); assert(S.inv[7].t === 5 && S.inv[2].n === 5, '도전 웨이브는 세 번'); A.cat.w = w0; A.cat.gift = g0; }
  // 골동품이 없으면 난수 순서가 그대로: 웨이브를 막을 때 rndG 를 더 쓰지 않음
  { const S = at(11, 8); next(S); clr(S); const a = JSON.stringify(S.shop); S.inv[0] = null; const T = at(11, 8); give(T, 'jar', 0); next(T); clr(T); assert.strictEqual(JSON.stringify(T.shop), a); }
  // 튜토리얼·예전 방식 제외, 테스트 모드에서 하나씩
  { Core.seed(3); Core.newGame(520); Core.S.inv[0] = Core.mkItem('mask'); assert.strictEqual(Core.useItem(0, 'mix').reason, 'busy', '예전 방식'); Core.test.newGame({}, 520); assert(Core.test.antique('jar') === -1);
    Core.test.newGame({}, 520, 'pipe'); for (const id of IDS) { const i = Core.test.antique(id); assert(i >= 0 && Core.S.inv[i].id === id); } assert(Core.test.antique('stone') === -1); Core.S.inv.fill(null); Core.test.items(); assert(!Core.S.inv.some((o) => o && Core.ITEMS[o.id] && Core.ITEMS[o.id].ant)); }
  M.p = p0;
  ok('골동품 (T68d): 골동품상(셋, 하나씩), 다른 뽑기·팔기·교환·용해로·승급 제외, 항아리·거울·열쇠·가면·예언서(실제와 같음, 끼어드는 것 7가지)·피리·초대장·고양이, 저장');
}
/* 웨이브 중에 쓰는 골동품 (T68e): 쓸 수 있는 때, 짚 인형(판 능력 다섯을 대신 맞음)·허수아비·화석 알, 웨이브 끝, 저장 */
{
  const DT = 1 / 30, A = Core.ANT, M = Core.MERCH, p0 = M.p, L = Core.LW; M.p = 0;
  // 웨이브 중인 판: 무기 없음, 보스·등장 없음 (남은 적이 없으면 끝나니 가만히 있는 적 하나를 둔다)
  const at = (sd, wn, keep) => { Core.seed(sd); Core.newGame(520, 'pipe'); const S = Core.S; Core.step(DT); S.wn = wn || 9; S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = -1; S.crQ = 0; S.enemies = []; if (!keep) S.slots.fill(null); const e = Core.spawn('basic', 0, 20, 5); e.speed = 0; e.hp = e.maxHp = 1e15; S.inv.fill(null); S.chOff = null; return S; };
  const give = (S, id, i, o) => { S.inv[i] = Object.assign(Core.mkItem(id), o); return i; }, run = (t) => { for (let k = 0; k < t / DT; k++) Core.step(DT); }, end = (S) => { S.enemies = []; Core.step(DT); assert.strictEqual(S.prep.phase, 'rest'); };
  const board = (S, t) => { const b = S.m3; Core.m3Fill(b); b.ev = []; const e = Core.spawn(t, 2, 250, 100); e.speed = 0; e.hp = e.maxHp = 1e15; return [b, e]; };
  const bad = (b) => b.g.filter((o) => o.ru > 0 || o.sl > 0 || o.gh > 0 || o.st || o.hm).length, ids = (b) => b.g.map((o) => o.id).join();
  // 쓸 수 있는 때: 준비 시간·정비에는 wave, 알은 다 품어야, 목록은 쓸 수 있는 것만
  { const S = at(1); assert.strictEqual(Core.faList().length, 0, '없으면 빈 목록'); give(S, 'egg', 0); assert(!Core.faList().length && Core.itemBlock(0) === 'egg'); S.inv[0].t = 3; give(S, 'doll', 1); give(S, 'doll', 2, { u: 1 }); give(S, 'scare', 3); give(S, 'jar', 4);
    const F = Core.faList(); assert.deepStrictEqual(F.map((o) => [o.id, o.i, o.n]), [['egg', 0, 1], ['doll', 2, 2], ['scare', 3, 1]], '인형은 덜 남은 것부터'); assert(Core.itemBlock(4) === 'busy' && Core.useItem(3).reason === 'target' && Core.useItem(3, 7).reason === 'none' && S.inv[3]);
    S.prep.rdy = 3; assert(!Core.faList().length && Core.itemBlock(1) === 'wave', '준비 시간'); S.prep.rdy = 0; end(S); S.chOff = null; assert(!Core.faList().length && Core.itemBlock(1) === 'wave' && !Core.useItem(1).ok && S.inv[1].u === 3 && !S.inv[1].out, '정비');
    Core.seed(1); Core.newGame(520); Core.S.inv[0] = Core.mkItem('doll'); assert(Core.itemBlock(0) === 'busy' && !Core.faList().length, '예전 방식'); }
  // 짚 인형: 다섯 능력을 걸리는 순간에 막고 세 번이면 없어짐. 판에는 아무 일도 없음(망치도), 막은 뒤의 간격은 그대로, 인형이 없으면 걸림
  for (const [t, key] of [['corrode', 'ru'], ['jammer', 'sl'], ['ghost', 'gh'], ['stone', 'st'], ['jumble', 'jb']]) {
    const hits = (doll) => { const S = at(3), [b] = board(S, t), g0 = ids(b), T = []; if (doll) { give(S, 'doll', 5); assert(Core.useItem(5).ok && S.inv[5].out && Core.dollAt() === 5 && Core.freeSlot() !== 5); } let n = 0, was = 0, fxN = 0;
      for (let k = 0; k < 70 / DT && T.length < 3; k++) { b.ev = []; Core.step(DT); for (const f of S.fx) if (f.k === 'dollx' && !f.z) { f.z = 1; fxN++; assert.strictEqual(f.c, key); T.push(S.t); }
        if (!doll) { const v = key === 'jb' ? b.ev.filter((x) => x.k === 'jumble').length : key === 'st' ? b.ev.filter((x) => x.k === 'stone').length : b.ev.filter((x) => x.k === { ru: 'rust', sl: 'seal', gh: 'ghost' }[key]).length; if (v && (key !== 'ru' || !was || S.t - was > 5)) { was = S.t; T.push(S.t); } }
        else { assert(!bad(b) && (key === 'jb' ? ids(b) === g0 : 1), t + ' 판에 걸림'); if (key === 'sl') assert(!b.ev.some((x) => x.k === 'cast'), '봉쇄는 빛줄기도 없음'); } }
      return [S, T, b]; };
    const [S, T] = hits(true), [, U] = hits(false); assert(T.length === 3 && !S.inv[5] && Core.dollAt() < 0 && S.anN.some((o) => o.k === 'doll'), t + ' 세 번 ' + T.length);
    assert(Math.abs(T[0] - U[0]) < 0.1 && Math.abs((T[1] - T[0]) - (U[1] - U[0])) < 0.2, `${t} 간격 그대로 ${T.map((x) => x.toFixed(1))} / ${U.map((x) => x.toFixed(1))}`);
  }
  // 예고 중에 꺼내도 막고, 예고 중에 넣으면 안 막음. 이미 걸린 부식은 번짐까지 그대로, 급류는 안 막음
  { for (const out of [1, 0]) { const S = at(4), [b] = board(S, 'ghost'); give(S, 'doll', 0); if (!out) Core.useItem(0); for (let k = 0; k < 300 && !b.g.some((o) => o.ghw > 0); k++) Core.step(DT); assert(b.g.some((o) => o.ghw > 0)); if (out) Core.useItem(0); else assert(Core.dollBack() && !S.inv[0].out && !Core.dollBack()); run(3.2);
      assert(out ? !bad(b) && S.inv[0].u === 2 : bad(b) === 1 && S.inv[0].u === 3, '예고 중 ' + out); }
    const S = at(5), [b] = board(S, 'corrode'); b.g.forEach((o) => { o.s = 'laser'; }); b.g[12].ru = 6; b.g[12].rs = 0.1; give(S, 'doll', 0); Core.useItem(0); run(0.5); assert(b.g.filter((o) => o.ru > 0).length === 5 && S.inv[0].u === 3, '번짐은 그대로');
    const R = at(6), [rb] = board(R, 'giant'), g0 = ids(rb); give(R, 'doll', 0); Core.useItem(0); rb.jw = { rows: [2], t: 0.1, rp: 1 }; run(0.3); assert(ids(rb) !== g0 && R.inv[0].u === 3, '급류는 상관없음');
    const Q = at(6), [qb, qe] = board(Q, 'jumble'); give(Q, 'doll', 0); Core.useItem(0); qe.abT = 99; const g1 = ids(qb); qb.jw = { rows: [2], t: 0.1, rp: 1 }; run(0.3); assert(ids(qb) !== g1 && Q.inv[0].u === 3, '교란체가 있어도 급류는 급류'); }
  // 나가 있는 동안 칸이 지켜짐, 하나만, 웨이브가 끝나면 돌아옴, 저장
  { const S = at(7); S.inv.fill(Core.mkItem('deal')); give(S, 'doll', 6); give(S, 'doll', 8); assert(Core.useItem(6).ok && Core.useItem(8).reason === 'dup'); S.drops.push({ kind: 't' }); Core.step(DT); assert(S.drops.length === 1 && S.inv[6].id === 'doll' && Core.freeSlot() < 0, '다른 물건이 못 들어옴');
    Core.setState(JSON.parse(JSON.stringify(S))); const J = Core.S; assert(J.inv[6].out === 1 && Core.dollAt() === 6); const K = JSON.parse(JSON.stringify(J)); K.inv[8].out = 1; Core.setState(K); assert(Core.S.inv[6].out && !Core.S.inv[8].out, '하나만'); end(Core.S); assert(!Core.S.inv[6].out && Core.S.inv[6].u === 3 && Core.dollAt() < 0, '웨이브 끝에 돌아옴');
    const Z = JSON.parse(JSON.stringify(Core.S)); Z.inv[6].out = 1; Z.fa = { sc: [], al: [] }; Core.setState(Z); assert(!Core.S.inv[6].out && !Core.S.fa, '정비의 저장이면 안에'); }
  // 허수아비: 제 레인의 일반 적은 멈추고 옆 레인·지나간 적은 그대로, 보스는 절반, 저항이면 다시 절반, 상자는 그대로. 누적 제어 내성은 안 쌓임
  { const go = (type, lane, o) => { const S = at(8), y = Core.scareY(), e = Core.spawn(type, lane, (lane + 0.5) * L, y - Core.ENEMIES[type].r + 1); e.hp = e.maxHp = 1e15; if (type === 'scale') e.sc = { heavy: false, t: 99 }; if (o && o.y != null) e.y = o.y; if (o && o.ch) S.ch = { c: ['resist', 'rubble'], n: S.wn }; if (!o || !o.no) { give(S, 'scare', 0); assert(Core.useItem(0, 2).ok && !S.inv[0] && S.fa.sc[0].k === 2); } const y0 = e.y; run(0.5); return [e.y - y0, e, S]; };
    const v = (t, o) => go(t, 2, Object.assign({ no: 1 }, o))[0], [d, e, S] = go('basic', 2); assert(d === 0 && S.fa.sc[0].hp < A.scare.hp - 0.4 * Core.ENEMIES.basic.leak && !(e.cc > 0) && e.hdT === S.t, '멈춰서 때림');
    assert(Math.abs(go('basic', 1)[0] - v('basic')) < 1e-9 && go('basic', 2, { y: Core.scareY() + 1 })[0] > 1, '옆 레인·지나간 적'); for (const t of ['summon', 'scale', 'gold']) assert(Math.abs(go(t, 2)[0] / v(t) - 0.5) < 1e-6, t + ' 절반');
    assert(Math.abs(go('basic', 2, { ch: 1 })[0] / v('basic', { ch: 1 }) - 0.5) < 1e-6 && Math.abs(go('summon', 2, { ch: 1 })[0] / v('summon', { ch: 1 }) - 0.75) < 1e-6, '저항');
    const T = at(9); give(T, 'scare', 0); give(T, 'scare', 1); Core.useItem(0, 3); assert(Core.useItem(1, 3).reason === 'dup' && T.inv[1] && Core.useItem(1, 0).ok && T.fa.sc.length === 2, '레인마다 하나'); const c = Core.spawn('crate', 3, 350, Core.scareY() - 5); c.cr = { t: 9, id: 1 }; run(1); assert(T.fa.sc[0].hp === T.fa.sc[1].hp, '상자는 안 때림');
    // 아무도 못 쏘는 판에서도 웨이브가 끝남: 멈춘 적이 있어도 수명이 있어 결국 지나감
    T.enemies = []; Core.spawn('swarm', 3, 350, Core.scareY() - 30); T.hp = T.maxHp = 1e9; let t = 0; while (T.prep.phase === 'wave' && t < 60) { Core.step(DT); t += DT; } assert(T.prep.phase === 'rest' && t < A.scare.life + 6 && !T.fa, '끝남 ' + t.toFixed(1)); }
  // 돌격체·분열: 레인을 옮겨 온 적도 막히고, 옆으로 옮기는 것은 안 막음
  { const S = at(10); give(S, 'scare', 0); Core.useItem(0, 2); const e = Core.spawn('heavy', 1, 150, Core.scareY() - 20); e.hp = e.maxHp = 1e15; e.tx = 250; run(1); assert(e.x === 250 && e.y < Core.scareY(), '옮겨 온 적'); const y = e.y; run(0.5); assert.strictEqual(e.y, y); }
  // 화석 알: 웨이브마다 하나씩(도전은 셋), 다 차면 소식 한 번. 종류 넷이 나오고, 부딪친 적의 체력만큼 씀, 기록은 기지, 사령 나팔 횟수·소환과 무관
  { const S = at(11); give(S, 'egg', 0); end(S); S.chOff = null; assert(S.inv[0].t === 1 && !(S.anN || []).length); S.prep.phase = 'wave'; S.wave.sT = -1; S.ch = { c: ['guard', 'rubble'], n: S.wn }; Core.step(DT); assert(S.inv[0].t === 3 && S.anN.some((o) => o.k === 'egg'), '도전 웨이브는 셋');
    const seen = {}; for (let sd = 1; sd <= 60; sd++) { const T = at(sd); give(T, 'egg', 0, { t: 3 }); const r = Core.useItem(0); assert(r.ok && !T.inv[0] && T.fa.al.length === 1 && T.fa.al[0].ty === r.ty); seen[r.ty] = (seen[r.ty] || 0) + 1; } assert(Object.keys(seen).length === 4 && Object.values(seen).every((n) => n > 5), JSON.stringify(seen));
    for (const ty of Object.keys(A.egg.ty)) { const T = at(12, 9, 1), E = A.egg.ty[ty]; for (const w of T.slots) { w.parts[0] = { id: 'bugle', g: 3 }; Core.dirty(w); } T.enemies.length = 1; T.slots.forEach((w) => { w.cd = 1e9; }); give(T, 'egg', 0, { t: 3 }); const e = Core.spawn('heavy', 3, 350, 200); e.speed = 0; e.hp = e.maxHp = 1; assert.strictEqual(Core.laneMost(500), 0); T.enemies[0].hp = 0.5; T.enemies[0].maxHp = 0.5; Core.useItem(0); let a = T.fa.al[0]; assert(a.x === 350, '적이 많은 레인');
      Object.assign(a, { ty, r: E.r, sp: E.sp, hp: a.u * E.hp, h0: a.u * E.hp }); e.hp = e.maxHp = a.hp * 0.25; const h0 = a.hp, d0 = T.base.dealt, k0 = T.base.kills; run(0.5); assert(a.hp === h0 && T.enemies.indexOf(e) >= 0, '부화하는 동안은 가만히'); for (let k = 0; k < 400 && !e.dead; k++) { Core.step(DT); T.enemies.forEach((o) => { if (o !== e) o.y = -500; }); }
      assert(e.dead && T.base.kills === k0 + 1 && T.base.dealt > d0 && T.slots.every((w) => !w.alN && !w.kills) && !T.bullets.some((b) => b.al), ty + ' 기록'); if (ty !== 'summon') assert(Math.abs(a.hp - h0 * 0.75) < h0 * 1e-6, ty + ' 체력'); else assert(T.fa.al.length > 1 && T.fa.al.slice(1).every((q) => q.kid), '작은 아군을 부름');
      const big = Core.spawn('heavy', 2, a.x, a.y - 90); big.speed = 0; big.hp = big.maxHp = 1e12; Core.setState(JSON.parse(JSON.stringify(T))); const J = Core.S; assert.strictEqual(J.fa.al.length, T.fa.al.length); a = J.fa.al[0]; const L0 = J.fa.al.length; for (let k = 0; k < 200 && J.fa && J.fa.al.indexOf(a) >= 0; k++) Core.step(DT); assert(!(J.fa && J.fa.al.indexOf(a) >= 0) && J.fx.some((f) => f.k === 'stx'), ty + ' 다 쓰면 부서짐');
      if (ty === 'split') assert(J.fa.al.length === 2 && J.fa.al.every((q) => q.kid && q.ty === 'split'), '둘로 갈라짐'); else assert(L0 >= 1); }
    // 돌격체는 적이 많은 레인으로, 단단한 천칭은 지나가고 상자는 깸, 웨이브가 끝나면 부서짐, 위로 나가면 사라짐
    const T = at(13); T.fa = { sc: [], al: [{ ty: 'charge', x: 250, y: 450, u: 1e6, hp: 1e6, h0: 1e6, r: 50, sp: 70, wt: 0, w0: 0, t: 0, kid: 0, b: 0 }] }; T.enemies[0].hp = 1; const q = Core.spawn('heavy', 4, 450, 60); q.speed = 0; q.hp = 100; run(1.2); assert.strictEqual(T.fa.al[0].x, 450, '적이 많은 레인으로');
    const sc = Core.spawn('scale', 4, 450, T.fa.al[0].y - 60); sc.speed = 0; sc.dmgMul = 0; sc.sc = { heavy: true, t: 99 }; const c = Core.spawn('crate', 4, 450, T.fa.al[0].y - 20); c.cr = { t: 9, id: 3 }; const h = T.fa.al[0].hp, n0 = T.crN || 0; run(0.6); assert(!sc.dead && T.crN === n0 + 1 && h - T.fa.al[0].hp < 1e5, '단단한 천칭·상자'); end(T); assert(!T.fa && T.fx.some((f) => f.k === 'stx'), '웨이브 끝');
    const U = at(14); U.fa = { sc: [], al: [{ ty: 'giant', x: 450, y: 30, u: 1e6, hp: 1e6, h0: 1e6, r: 84, sp: 50, wt: 0, w0: 0, t: 0, kid: 0, b: 0 }] }; U.enemies[0].y = -900; run(3); assert(!U.fa && !U.fx.some((f) => f.k === 'stx'), '위로 나감'); }
  // 웨이브를 처음부터 끝까지: 셋을 다 쓰며 막히지 않고 끝남 (보스마다)
  for (const b of Core.BOSS_IDS.concat('scale')) { Core.seed(21); Core.test.newGame({ god: true }, 520, 'pipe'); const S = Core.S; Core.step(DT); S.wn = 9; S.prep.rdy = 0; for (const id of ['doll', 'scare', 'egg', 'scare']) Core.test.antique(id); S.wave.bq = []; Core.spawnBoss(b); let t = 0;
    while (S.prep.phase === 'wave' && t < 400) { Core.step(DT); t += DT; if (S.pendingPact) { S.pendingPact = null; } if (Math.floor(t * 30) % 200 === 0) for (const o of Core.faList()) Core.useItem(o.i, o.id === 'scare' ? Math.floor(t) % 5 : null); } assert(S.prep.phase === 'rest' && !S.fa && Core.dollAt() < 0, b + ' 끝 ' + t); }
  M.p = p0;
  ok('웨이브 중에 쓰는 골동품 (T68e): 쓰는 때·목록, 짚 인형(능력 다섯, 예고 중 꺼내고 넣기, 번짐·급류 제외, 칸 지킴), 허수아비(보스 절반·저항·수명), 화석 알(품기, 네 종류, 체력 규칙, 기록), 웨이브 끝, 저장');
}
/* 골동품 넷 (T68f): 말굽자석(새 판에만, 순서, 같은 무기, 돌려받기), 보물 지도(임무 셋, 쉬워짐, 천칭·황금체), 요술 램프(엉뚱해도 비슷한 값), 도깨비방망이(값 범위·못 두드리는 것), 재화가 불어나는 구멍 없음, 저장 */
{
  const DT = 1 / 30, A = Core.ANT, M = Core.MERCH, p0 = M.p, BK = Core.BLACK, near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m} ${a} / ${b}`); M.p = 0;
  const clr = (S) => { S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = -1; S.enemies = []; S.crQ = 0; S.crF = null; S.crate = null; S.pendingBoss = null; Core.step(DT); assert.strictEqual(S.prep.phase, 'rest'); };
  const at = (sd, wn, ws) => { Core.seed(sd); Core.newGame(520, 'pipe', ws); const S = Core.S; Core.step(DT); S.wn = wn; clr(S); S.chOff = null; S.mc = null; S.inv.fill(null); S.gold = 5000; return S; };
  const go = (S) => { S.chOff = null; assert(Core.prepGo()); S.prep.rdy = 0; }, give = (S, id, i) => { S.inv[i] = Core.antMk(id); return i; }, cnt = (S, t) => S.m3.g.filter((o) => o.s === t).length;
  const val = (it) => (it.kind === 'i' && A[it.id] ? A[it.id].v : Core.mcUnit(it) * Core.mcCnt(it)), WS = ['blaster', 'shotgun', 'laser', 'pulse', 'rail'];
  // 말굽자석: 평균 5 → 9, 다른 종류는 하나 넘게 남고, 25칸 그대로. 한 웨이브만
  { let a = 0, b = 0; const N = 300, S = at(1, 8, WS);
    for (let i = 0; i < N; i++) { give(S, 'magnet', 0); const r = Core.useItem(0, 2); assert(r.ok && S.mag === 'laser' && !S.inv[0]); go(S); a += cnt(S, 'laser'); assert(!S.mag && WS.every((t) => cnt(S, t) >= 1) && S.m3.g.length === 25); clr(S); S.mc = null; S.chOff = null; go(S); b += cnt(S, 'laser'); clr(S); S.mc = null; }
    near(a / N, 9, 0.35, '자석 판'); near(b / N, 5, 0.35, '다음 판은 보통'); S.chOff = null;
    give(S, 'magnet', 0); give(S, 'magnet', 1); assert(Core.useItem(0).reason === 'target' && Core.useItem(0, 9).reason === 'none' && Core.useItem(0, 0).ok && Core.useItem(1, 1).reason === 'dup' && S.inv[1]); }
  // 순서: 황금 블록(만능 주형·주머니·병주고 약주고)·석판·잡석이 있어도 그 수는 그대로이고 자석 몫은 보통 블록으로 다 들어감. 정렬 장치는 그 뒤라 더 길게 이음
  { let g0 = 0, g1 = 0, al = 0; for (let sd = 1; sd <= 40; sd++) { const run = (mag, align) => { const S = at(sd, 8, WS); S.pacts = ['mixed']; S.pch = 2; S.slots[1].parts = [{ id: 'slab', g: 3 }, null, null]; Core.dirty(S.slots[1]); if (align) { S.base.bld = { bell: 1 }; S.base._s = null; } if (mag) { give(S, 'magnet', 0); Core.useItem(0, 0); } go(S); return S; };
      const k = (S) => [S.m3.g.filter((o) => o.s === 'gold').length, S.m3.g.filter((o) => o.st).length, S.m3.g.filter((o) => o.hm).length].join(); let S = run(0), n = cnt(S, 'blaster'), q = k(S); g0 += n; S = run(1); assert.strictEqual(k(S), q, '황금·돌·석판·망치는 그대로'); const n1 = cnt(S, 'blaster'); assert(n1 > n && n1 <= n + 4, '보통 블록이 모자라면 그만큼만 ' + n + ' ' + n1); g1 += cnt(S, 'blaster');
      S = run(1, 1); assert.strictEqual(cnt(S, 'blaster'), n1); if (Core.bstats().align) { al++; assert(Core.pipeLinks()[0][0] >= n + 2, '정렬 장치는 늘어난 블록까지 이음'); } }
    assert(g1 > g0 && al === 40 && (g1 - g0) / 40 > 3, `정렬 장치 ${al} ${(g1 - g0) / 40}`); }
  // 웨이브 중 새로 채워지는 블록에는 안 들음, 같은 무기 둘이면 함께, 무기를 옮겨도 종류로, 교체·집중으로 없어지면 돌려받음
  { const S = at(3, 8, WS); give(S, 'magnet', 0); Core.useItem(0, 2); go(S); assert(S.m3.pool.length === 5 && new Set(S.m3.pool).size === 5, '채우는 비율은 보통'); clr(S); S.mc = null;
    S.chOff = null; S.slots[4] = Core.newWeapon('laser'); give(S, 'magnet', 0); Core.useItem(0, 4); const x = S.slots[2]; S.slots[2] = S.slots[0]; S.slots[0] = x; go(S); assert(S.m3.pool.length === 5 && cnt(S, 'laser') >= 5); clr(S); S.mc = null; S.chOff = null;
    const T = at(4, 8, WS); give(T, 'magnet', 0); Core.useItem(0, 2); T.slots[2].lv = 35; T.gold = 9999; assert(Core.swapWeapon(2, 'acid').ok && !T.mag && T.inv[0].id === 'magnet' && T.anN.some((o) => o.k === 'mag'), '교체하면 돌려받음');
    const U = at(5, 8, WS); give(U, 'magnet', 0); Core.useItem(0, 1); U.pacts.push('focus'); U.fcP = 1; assert(Core.focusPick(1).ok && !U.mag && U.inv.some((o) => o && o.id === 'magnet'), '집중으로 버리면 돌려받음');
    const V = at(6, 8, WS); give(V, 'magnet', 0); Core.useItem(0, 1); V.slots[1] = Core.newWeapon('drone'); go(V); assert(!V.mag && V.inv.some((o) => o && o.id === 'magnet'), '시작할 때도 확인');
    const J = JSON.parse(JSON.stringify(V)); J.mag = 'gone'; Core.setState(J); assert(!Core.S.mag); J.mag = 'laser'; Core.setState(J); assert.strictEqual(Core.S.mag, 'laser', '저장'); }
  // 자석이 없으면 판의 난수 그대로
  { const f = (id) => { const S = at(7, 8, WS); if (id) give(S, id, 3); go(S); return S.m3.g.map((o) => o.s).join(); }; assert.strictEqual(f(''), f('magnet')); assert.strictEqual(f(''), f('lamp')); }
  // 보물 지도: 임무 셋을 이루면 바로 보물(받을 보상으로), 늦으면 안 됨, 못 이루면 남고 쉬워짐(끝이 있음)
  { const MM = A.tmap.m; for (const m of Core.TMAP_M) { const it = Core.antMk('tmap', null, m), a = Core.tmapNeed(it); let p = a; for (let f = 1; f < 30; f++) { it.f = f; const n = Core.tmapNeed(it); assert(MM[m].up > 0 ? n >= p : n <= p, m); p = n; } assert.strictEqual(p, MM[m].to); assert(Core.ITEMS.tmap.d(it).indexOf(String(p)) >= 0); }
    assert(A.tmap.t.every((x) => val(Object.assign(Core.mkItem(x[0], 0), { n: x[1] })) === 900), '보물은 같은 값');
    for (const type of ['giant', 'gold', 'scale', 'split']) for (const late of [0, 1]) { const S = at(8, 8, WS); S.inv[0] = Core.antMk('tmap', null, 'boss'); go(S); S.wave.bq = []; Core.spawnBoss(type); S.pendingBoss.t = 0.01; for (let i = 0; i < 9 && !S.enemies.some((e) => e.boss); i++) Core.step(DT); const e = S.enemies.find((o) => o.boss); assert(e && Core.tmapSee()[0].v > 14, '남은 초'); S.t += late ? 16 : 13; assert(late ? Core.tmapSee()[0].v === 0 && Core.tmapSee()[0].out : Core.tmapSee()[0].v > 0); const d0 = S.drops.length; Core.kill(e, null);
      const got = S.drops.concat(S.inv).some((o) => o && o.kind === 'i' && A.tmap.t.some(([id, n]) => o.id === id && o.n === n)); assert(late ? S.inv[0] && S.inv[0].id === 'tmap' : got && !S.inv.some((o) => o && o.id === 'tmap') && S.anN.some((o) => o.k === 'tmap'), `${type} ${late}`); if (late) { S.pendingPact = null; clr(S); assert(S.inv[0].f === 1 && Core.tmapNeed(S.inv[0]) === 20 && S.anN.some((o) => o.k === 'tmapf')); } }
    { const S = at(9, 8, WS); S.inv[0] = Core.antMk('tmap', null, 'link'); S.inv[1] = Core.antMk('tmap', null, 'link'); S.inv[1].f = 9; go(S); const g = S.m3.g; g.forEach((o, i) => { o.s = i % 5 === 0 ? 'blaster' : 'acid'; }); Core.step(DT); Core.step(DT); assert(S.inv[0].id === 'tmap' && S.inv[0].b === 5 && (!S.inv[1] || S.inv[1].id !== 'tmap'), '5개: 쉬워진 것만'); for (const i of [1, 6]) g[i].s = 'blaster'; Core.step(DT); Core.step(DT); assert(S.inv[0].id === 'tmap' && Core.tmapSee()[0].v === 7); g[11].s = 'gold'; Core.step(DT); Core.step(DT); assert(!S.inv.some((o) => o && o.id === 'tmap'), '황금 블록까지 8개'); }
    { const S = at(10, 8, WS); S.inv[0] = Core.antMk('tmap', null, 'combo'); go(S); const kill = (n) => { for (let i = 0; i < n; i++) Core.kill(Core.spawn('basic', 1, 150, 90), null); }; S.wt += 1; kill(14); S.wt += 3.1; assert.strictEqual(Core.tmapSee()[0].v, 0); kill(14); assert(S.inv[0].id === 'tmap' && S.inv[0].b === 14); kill(1); assert(!S.inv.some((o) => o && o.id === 'tmap'), '3초 안에 15마리');
      const T = at(10, 8, WS); T.inv[0] = Core.antMk('tmap', null, 'combo'); go(T); T.wt += 1; for (let i = 0; i < 14; i++) Core.kill(Core.spawn('basic', 1, 150, 90), null); clr(T); T.mc = null; T.chOff = null; go(T); Core.kill(Core.spawn('basic', 1, 150, 90), null); assert(T.inv[0].id === 'tmap' && T.inv[0].f === 1 && Core.tmapSee()[0].v === 1, '앞 웨이브의 처치는 안 셈');
      T.inv.fill(Core.mkItem('deal')); T.inv[5] = Core.antMk('tmap', null, 'combo'); T.inv[5].f = 9; T.drops = []; for (let i = 0; i < 6; i++) Core.kill(Core.spawn('basic', 1, 150, 90), null); assert.strictEqual(T.drops.length, 1, '하나만 받음');
      const J = JSON.parse(JSON.stringify(T)); J.inv[1] = { kind: 'i', id: 'tmap', g: 2, n: 1, m: 'gone' }; Core.setState(J); assert(Core.S.inv[1].m === 'boss' && Core.S.inv[1].f === 0, '모르는 임무'); }
    // 상인이 보여 준 임무 = 받는 임무, 셋 다 나옴
    const c = {}; M.p = 1; const ids0 = M.ids; M.ids = ['antique']; for (let sd = 1; sd <= 150; sd++) { Core.seed(sd); Core.newGame(520, 'pipe'); const S = Core.S; Core.step(DT); S.wn = 5; clr(S); S.chOff = null; S.inv.fill(null); S.gold = 9999; const i = S.mc.g.findIndex((o) => o.id === 'tmap'); if (i < 0) continue; const m = S.mc.g[i].m; assert(Core.antBuy(i).ok && S.inv[0].m === m); c[m] = 1; } M.p = 0; M.ids = ids0; assert.strictEqual(Object.keys(c).length, 3); }
  // 요술 램프: 엉뚱한 확률, 결과 값이 비슷함(평균 ±25%, 재화 소원은 산 값과 같음), 가득 차도 사라지지 않음
  const EV = {}; { const S = at(11, 8, WS); let sd = 1; const rg = () => { sd = (sd * 48271) % 2147483647; return sd / 2147483647; }; const N = 6000;
    for (const k of Core.LAMP_W) { let odd = 0, v = [0, 0]; for (let i = 0; i < N; i++) { const r = Core.lampWish(k, rg); if (r.odd) odd++; v[r.odd ? 1 : 0] += r.v || r.L.reduce((a, it) => a + val(it), 0); assert(r.v || r.L.every((it) => it && it.id !== 'lamp')); } near(odd / N, A.lamp.odd, 0.02, '엉뚱한 확률'); const a = v[0] / (N - odd), b = v[1] / odd; EV[k] = [a, b]; assert(b >= a * 0.75, `${k} 엉뚱해도 비슷 ${a.toFixed(0)} / ${b.toFixed(0)}`); assert(a >= A.lamp.v && b >= A.lamp.v, k + ' 산 값 이상의 물건'); }
    assert.strictEqual(A.lamp.gold, A.lamp.v); assert(Core.ITEMS.lamp.d().indexOf('20%') >= 0, '확률이 보임');
    const o0 = A.lamp.odd; A.lamp.odd = 1; S.inv.fill(Core.mkItem('deal')); give(S, 'lamp', 4); const r = Core.useItem(4, 'part'); assert(r.ok && r.odd && r.got.length === 5 && S.inv[4].kind === 'p' && S.drops.length === 4, '가득 차면 기다림'); S.inv[0] = null; Core.step(DT); assert(S.inv[0] && S.drops.length === 3);
    A.lamp.odd = 0; S.drops = []; give(S, 'lamp', 4); assert(Core.useItem(4).reason === 'target' && Core.useItem(4, 'x').reason === 'none'); const g = S.gold; assert(Core.useItem(4, 'gold').v === 600 && S.gold === g + 600 && !S.inv[4]); A.lamp.odd = o0; }
  // 도깨비방망이: 못 두드리는 것, 값 범위, 다른 물건으로, 특별 파츠는 아직 없는 것만, 용광로의 축복, 실제로 나온 것 = 목록
  const things = () => { const L = [0, 1, 2, 3].map((g) => ({ kind: 'p', id: 'heat', g })); L.push({ kind: 't' }, { kind: 'p', id: Core.SP_IDS[0], g: 3 }); for (const id in Core.ITEMS) if (!Core.ITEMS[id].ant) { for (const n of Core.ITEMS[id].stack ? [1, 2, 3, 5, 8, 13, 30] : [1]) L.push(Object.assign(Core.mkItem(id, 0), { n })); } return L; };
  { const S = at(12, 8, WS); give(S, 'club', 0); assert(Core.itemBlock(0) === 'nothing'); S.inv[1] = { kind: 'p', id: 'heat', g: 3, fl: 99, cp: 1 }; give(S, 'jar', 2); S.inv[3] = Object.assign(Core.mkItem('pouch', 0), { n: 1 }); assert(Core.clubWhy(1) === 'fl' && Core.clubWhy(2) === 'ant' && Core.clubWhy(0) === 'ant' && Core.clubWhy(3) === 'cheap' && Core.clubWhy(9) === 'none' && Core.itemBlock(0) === 'nothing'); assert(!Core.useItem(0, 1).ok && S.inv[0] && S.inv[1]);
    let sd = 7; const rg = () => { sd = (sd * 48271) % 2147483647; return sd / 2147483647; };
    for (const forge of [0, 1]) { S.pacts = forge ? ['forge'] : []; for (const it of things()) { S.inv.fill(null); S.inv[5] = it; const v = val(it); if (it.id === 'pouch' && it.n === 1) continue; assert.strictEqual(Core.clubWhy(5), '', JSON.stringify(it)); const L = Core.clubPool(it), W = L.reduce((a, o) => a + o.w, 0), m = L.reduce((a, o) => a + o.w * o.v, 0) / W / v; assert(m > 0.85 && m < 1.34 && L.length >= (forge ? 1 : 2), JSON.stringify(it) + m);
      for (let i = 0; i < 25; i++) { const r = Core.clubMake(it, rg), w = val(r); assert(w >= v * A.club.lo - 1 && w <= v * A.club.hi + 1, '비슷한 값'); assert(it.kind === 'p' ? !(r.kind === 'p' && r.id === it.id) : Core.mcKey(r) !== Core.mcKey(it), '다른 물건'); assert(!(r.kind === 'i' && Core.ITEMS[r.id].ant) && !r.fl); if (forge) assert(r.kind !== 'p' && r.id !== 'pbox' && r.id !== 'sbox'); if (r.kind === 'p' && Core.PARTS[r.id].sp) assert(Core.blackIds().indexOf(r.id) >= 0); } } }
    S.pacts = []; S.inv.fill(Core.mkItem('deal')); give(S, 'club', 0); S.inv[3] = Object.assign(Core.mkItem('stone', 0), { n: 7 }); const r = Core.useItem(0, 3); assert(r.ok && !S.inv[0] && r.at === 3 && S.inv[3] === r.item && r.item.id !== 'stone', '가득 차도 그 칸에'); }
  // 재화가 불어나는 구멍 (할인이 없을 때와 모두 겹쳤을 때): 암시장에 되파는 값은 상점가 x 0.5, 물물교환을 한 번 거치면 찾는 물건만 2배라 많아야 상점가
  { const S = at(13, 10, WS), T2 = Core.BARTER.want, keys = Core.BARTER.wantIds;
    for (const disc of [0, 1]) { if (disc) { S.pacts = ['smuggle']; S.base.augs = [{ id: 'h_gen', g: 3 }, { id: 'h_gen', g: 3 }, { id: 'h_gen', g: 3 }]; S.base._s = null; }
      const mul = Core.blackMul(), sell = (it, want) => val(it) * (Core.mcKey(it) === want ? T2 : 1) * BK.buy * mul, sellO = (o, want) => o.v * ((o.k === 'p' ? 'p' + o.g : o.k === 'i' ? o.id : o.k) === want ? T2 : 1) * BK.buy * mul;
      const club = (it, want) => { const L = Core.clubPool(it); if (!L.length) return 0; return L.reduce((a, o) => a + o.w * sellO(o, want), 0) / L.reduce((a, o) => a + o.w, 0); };
      for (const it of things()) { const c = val(it) * mul; for (const w of keys) { const back = club(it, w); assert(back <= c + 1e-6, `방망이 ${JSON.stringify(it)} ${w}: ${back.toFixed(0)} / ${c.toFixed(0)}`); } }   // 방망이 값 250 을 빼지 않아도 이득 없음
      // 가장 유리한 길: 찾는 물건 (값의 반) → 상인의 물건 → 방망이 → 암시장. 상인의 물건 하나 (황금 티켓 2600 까지)
      for (const it of things()) if (val(it) <= 2600) { const c = val(it) / T2 * mul; assert(club(it, '') < c + A.club.v, '물물교환 → 방망이'); }
      // 램프: 소원의 물건을 바로, 또는 찾는 물건으로, 또는 방망이(값 250)까지 거쳐 팔아도 산 값 아래
      let sd = 3; const rg = () => { sd = (sd * 48271) % 2147483647; return sd / 2147483647; }, N = 1500;
      for (const k of ['part', 'item']) for (const w of [''].concat(keys)) { let a = 0, b = 0; for (let i = 0; i < N; i++) { const r = Core.lampWish(k, rg); r.L.forEach((it, j) => { if (Core.mcUnit(it)) { const s = sell(it, w); a += s; b += j ? s : Math.max(s, club(it, w)); } }); } a /= N; b /= N; assert(a <= A.lamp.v, `램프 ${k} ${w} ${a.toFixed(0)}`); assert(b <= A.lamp.v + A.club.v, `램프+방망이 ${k} ${w} ${b.toFixed(0)}`); }
      // 보물 지도: 찾는 물건으로 팔아도 평균이 산 값 이하
      for (const w of keys) { const a = A.tmap.t.reduce((q, [id, n]) => q + sell(Object.assign(Core.mkItem(id, 0), { n }), w), 0) / A.tmap.t.length; assert(a <= A.tmap.v + 1e-6, `지도 ${w} ${a}`); } } }
  M.p = p0;
  ok('골동품 넷 (T68f): 말굽자석(평균 5→9, 황금·돌·석판 그대로, 정렬 장치 앞, 돌려받기), 보물 지도(임무 셋·쉬워짐·황금체·천칭), 램프(엉뚱해도 비슷한 값), 방망이(값 0.75~1.34배), 되팔기 구멍 없음, 저장');
}
/* 설명 글의 숫자 (T55b): 모든 파츠·증강(등급마다)·스킬(랭크마다)·거래·아이템·무기·웨이브·도전 조건의 글에 소수점 셋째 자리 아래가 없고, 빠진 값(undefined·NaN)이 없다 */
{
  const L = [], add = (id, f) => { let t; try { t = f(); } catch (e) { t = 'NaN ' + e.message; } if (typeof t === 'string') L.push([id, t]); };
  for (const [T, D] of [[Core.PARTS, Core.partDesc], [Core.AUGS, Core.augDesc]]) for (const id in T) for (let g = T[id].min || 0; g <= (T[id].max == null ? 3 : T[id].max); g++) add(`${T[id].name} ${g}`, () => D({ id, g }));
  for (const t of Object.keys(SKILLS)) { add(WEAPONS[t].name, () => WEAPONS[t].desc); for (const id in SKILLS[t].by) for (let k = 1; k <= SKILLS[t].by[id].max; k++) add(`${SKILLS[t].by[id].nw.name} ${k}`, () => Core.skillText({ type: t }, id, k)); }
  for (const T of [Core.PACTS, Core.ITEMS, Core.WAVES, Core.CHAL_C]) for (const id in T) for (const k of ['up', 'dn', 'd', 'desc']) if (T[id][k]) add(`${T[id].name} ${k}`, () => (typeof T[id][k] === 'function' ? T[id][k]({ kind: 'i', id, g: 0, n: 1 }) : T[id][k]));
  const bad = L.filter(([, t]) => /\d\.\d{3}|\de-\d|undefined|NaN/.test(t));
  assert(L.length > 400, '글 수 ' + L.length); assert(!bad.length, '\n' + bad.map((b) => b.join(': ')).join('\n'));
  const old = L.filter(([, t]) => /보스는 절반|배 많은|두 번 누르/.test(t)); assert(!old.length, '설명글 지침(docs/writing_guide.md)에 어긋남\n' + old.map((b) => b.join(': ')).join('\n'));
  // 액티브 표시 (T70-그림): '(액티브, …)' 라고 적힌 파츠·스킬과 core ACTS 의 다섯째 칸(isAct)이 같다. 글의 이 모양을 화면이 표시로 바꾼다
  const acts = []; for (const id in Core.PARTS) acts.push([id, Core.partDesc({ id, g: Core.PARTS[id].min || 0 })]); for (const t of Object.keys(SKILLS)) for (const id in SKILLS[t].by) acts.push([id, Core.skillText({ type: t }, id, 1)]);
  const wr = acts.filter(([id, t]) => t.includes('(액티브') !== Core.isAct(id) || (t.includes('(액티브') && !t.includes('(액티브, '))); assert(!wr.length && acts.filter(([id]) => Core.isAct(id)).length === 6, '액티브 표시가 안 맞음: ' + wr.map((x) => x[0]).join());
  ok(`설명 글의 숫자 (T55b): ${L.length}개에 긴 소수점·빠진 값 없음`);
}
console.log(`\n${n} 묶음 통과`);
