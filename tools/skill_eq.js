'use strict';
/* 진화 스킬 세기 측정 (등가 화력). 자세한 설명은 tools/README.md 의 "스킬 등가 화력" 절.
   팀 = 같은 무기 다섯 자루, 모두 진화 0강(파츠, 증강 없음), 다섯 자루 모두 같은 스킬.
   시나리오마다 팀이 "무기 없을 때 새는 피해의 45%"만 새게 버티는 적 체력 배수 M* 를 찾고,
   R = M*(스킬) / M*(스킬 없음) 을 그 스킬의 등가 화력 배수로 읽는다 (공격력 +X% 이면 R = 1 + X/100).
   --mix: 섞인 팀 [블래스터, W, 블래스터, W, 블래스터] (모두 진화 0강, 블래스터는 스킬 없음). 같은 무기 다섯 자루가 버티지 못하는 무기(박격포)용.
     운반 칸(1, 3)에만 스킬을 주고, 운반 칸 공격력 +100/+300/+700/+1500% 가짜 마디의 ln M* 꺾은선에서 같은 M* 가 되는 공격력 배수를 R 로 읽는다
     (같은 무기 팀의 R 과 같은 뜻: "그 무기의 공격력 몇 배어치"). 검증은 가짜 +50% 가 1.50 으로 나오는지.
   --team a,b,c,d: 다른 무기 넷 + W 하나 (칸 0, 1, 3, 4 에 a~d, 가운데 칸 2 에 W. 모두 진화 0강, 스킬은 W 만). 실제 게임처럼 다른 무기가 적을 깎아 줄 때의 세기.
     R 은 --mix 와 같이 운반 칸(2) 공격력 가짜 마디로 읽는다 (T10b 에서 더함)
   --raw (--mix, --team 과 함께): 마디로 환산하지 않고 R = M*(스킬)/M*(스킬 없음), 곧 팀이 버티는 적 체력 배수의 비. 저격포처럼 발 수가 한계라
     운반 칸 공격력을 올려도 팀 M* 가 거의 안 움직이는 무기용 (T10b)
   노드 단위 (T33d): 구성 하나 = 그 노드까지의 경로(앞 노드 모두 최대 + 그 노드 최대). 기준(점당 가치 V0·k)은 tools/eq_lib.js 의 SKV.
   사용: node tools/skill_eq.js [--only blaster,laser.1,gatling] [--runs 4] [--tag 이름(리포트 + skill_eq_nodes_이름.json)] [--nofake] [--jit 0.2] [--from 1] [--mix | --team a,b,c,d] [--raw] */
const { isMainThread, parentPort } = require('worker_threads');
const path = require('path');
const fs = require('fs');
const os = require('os');
const B = require('./bench.js');           // 시나리오, 한 판 시뮬레이션(runSim), 목표 비율을 그대로 쓴다

const L = require('./eq_lib.js');         // M* 찾기(findM), 워커 실행기, 리포트 도우미 (tools/item_eq.js 와 같이 쓴다)
const { T, PREC, D, K } = L;                // T = 0.45: 무기 없을 때 피해 대비 비율. PREC, D, K 는 리포트 설명에만 쓴다
const PHASE1_GUESS = 300;                   // 스킬 없는 팀 M* 의 첫 추정 (진화 0강 = 일반 100강 화력)
// 가짜 줄: core.js 를 고치지 않고 이 도구 안에서만 쓰는 파츠로 stats 에 끼운다 (무기 파츠 칸 0)
const FAKE = {
  _eq_dmg50: { name: '가짜 줄: 공격력 +50%', v: [0.5, 0.5, 0.5, 0.5], ap: (s, v) => { s.dmgPct += v; } },
  _eq_null:  { name: '가짜 줄: 효과 없음',   v: [0, 0, 0, 0],         ap: () => {} },
};
// --mix 의 환산 마디: 운반 칸 공격력 +d (꺾은선 점 ln(1+d))
const KNOT = { _eq_k1: 1, _eq_k3: 3, _eq_k7: 7, _eq_k15: 15 };
for (const [id, d] of Object.entries(KNOT)) FAKE[id] = { name: `가짜 마디: 공격력 +${d * 100}%`, v: [d, d, d, d], ap: (s, v) => { s.dmgPct += v; } };

let Core = null;
function setup() {
  B.init(); Core = B.core();
  for (const [id, P] of Object.entries(FAKE)) Core.PARTS[id] = P;   // 생성 목록(WEAPON_PART_IDS)은 불러올 때 정해져 있어 영향 없음
}

/* ---------- 워커: (팀, 시나리오) 하나의 M* 찾기 (tools/eq_lib.js 의 findM) ---------- */
if (!isMainThread) {
  setup();
  parentPort.on('message', (m) => {
    try { parentPort.postMessage({ id: m.id, res: L.findM(m.spec, m.sk, m.s0, m.N, m.jit, m.guess) }); }
    catch (e) { parentPort.postMessage({ id: m.id, err: String(e && e.stack || e) }); }
  });
  return;
}

/* ---------- 메인 ---------- */
setup();
const SC = B.SC;
const args = process.argv.slice(2);
const val = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const N = val('--runs') ? +val('--runs') : 4;
const S0 = val('--from') ? +val('--from') : 1;               // 시드 S0..S0+N-1 (시드 수 안정성 확인용)
const JIT = val('--jit') != null ? +val('--jit') : 0.2;
const TAG = val('--tag');
const ONLY = val('--only') ? val('--only').split(',') : null;

const TEAM = val('--team') ? val('--team').split(',') : null;   // --team: 다른 무기 넷 (칸 0, 1, 3, 4)
if (TEAM && TEAM.length !== 4) { console.error('--team 은 무기 넷 (예: blaster,shotgun,laser,pulse)'); process.exit(1); }
const MIX = args.includes('--mix') || !!TEAM;
const CARRY = TEAM ? [2] : [1, 3];                             // --mix 의 운반 칸 (--team 은 가운데 칸 하나)
const RAW = MIX && args.includes('--raw');                    // --raw: 팀 M* 의 비 그대로
const other = (i) => (TEAM ? TEAM[i < 2 ? i : i - 1] : 'blaster');   // 운반 칸이 아닌 칸의 무기
const FIRST = ['blaster', 'shotgun', 'laser', 'pulse'];       // 1차분 (새 트리). 2차분은 --only 로 이름을 줄 때만

// 측정 대상 노드 (T33d: 노드 단위). 구성 하나 = 그 노드까지의 경로(앞 노드 모두 최대 + 그 노드 최대). 뿌리·윗단·궁극 = 예전 뿌리만·상위까지·완성
// --only: 무기(blaster), 가지(blaster.0), 노드 id(gatling)
const nodes = [];
for (const W of Core.WEAPON_IDS) {
  const tree = Core.SKILLS[W];
  const pick = new Set();                     // 고른 노드와 그 앞 노드들 (노드 몫 = 경로 R / 앞 노드 경로 R 이라 앞 노드도 잰다)
  for (const n of tree.nodes) if (ONLY ? ONLY.includes(W) || ONLY.includes(`${W}.${n.br}`) || ONLY.includes(n.id) : FIRST.includes(W))
    for (const i of L.skPath(tree, n.id).ids) pick.add(i);
  for (const n of tree.nodes) {
    const bid = `${W}.${n.br}`;
    if (!pick.has(n.id)) continue;
    const P = L.skPath(tree, n.id);
    nodes.push({ id: n.id, W, bid, name: Core.skName ? Core.skName(n) : n.nw.name, br: tree.br[n.br].name, dp: n.dp, par: n.par, P });
  }
}
if (!nodes.length) { console.error('대상 노드가 없습니다 (--only 확인)'); process.exit(1); }
const types = [...new Set(nodes.map((x) => x.W))];
const team = (W, sk, part) => Array.from({ length: 5 }, (_, i) => (!MIX || CARRY.includes(i) ? { t: W, p: part ? [[part, 0]] : [], a: [], evo: 1, sk } : { t: other(i), p: [], a: [], evo: 1, sk: {} }));
const FAKE_IDS = MIX ? (args.includes('--nofake') ? [] : ['_eq_dmg50']).concat(RAW ? [] : Object.keys(KNOT)) : args.includes('--nofake') ? [] : ['_eq_dmg50', '_eq_null'];
// 구성: 스킬 없음(기준), 가짜 줄, 노드마다 경로
const cfgs = [];
for (const W of types) {
  cfgs.push({ key: W + '|none', W, kind: 'none', spec: team(W, {}) });
  for (const id of FAKE_IDS) cfgs.push({ key: W + '|' + id, W, kind: 'fake', fid: id, spec: team(W, {}, id) });
}
for (const x of nodes) cfgs.push({ key: x.W + ':' + x.id, W: x.W, kind: 'node', node: x, spec: team(x.W, x.P.sk) });

// 작업 실행기 (bench.js 와 같은 방식: CPU 수만큼 워커. tools/eq_lib.js)
const errors = [];
const runJobs = (jobs, label) => L.runJobs(__filename, jobs, label, errors);
const COST = L.COST;                        // 오래 걸리는 작업부터 (부하 고르게)
const KCOST = { node: 2, none: 1, fake: 1 };
const mkJobs = (list, guessOf) => list.flatMap((c) => SC.map((sk) => ({ key: c.key + '|' + sk, cost: COST[sk] * KCOST[c.kind], msg: { spec: c.spec, sk, s0: S0, N, jit: JIT, guess: guessOf(c, sk) } })))
  .sort((a, b) => b.cost - a.cost);

const { gm, pad, lpad, fnvStr } = L;

(async function main() {
  const t0 = Date.now();
  // 1단계: 스킬 없는 팀의 M*
  const base = cfgs.filter((c) => c.kind === 'none');
  const R1 = await runJobs(mkJobs(base, () => PHASE1_GUESS), '기준');
  const noneM = (W, sk) => { const r = R1.get(W + '|none|' + sk); return r && !r.fail ? Math.exp(r.lnM) : NaN; };
  // 2단계: 나머지 (첫 추정 = 같은 무기 기준팀의 M*)
  const rest = cfgs.filter((c) => c.kind !== 'none');
  const R2 = await runJobs(mkJobs(rest, (c, sk) => noneM(c.W, sk) || PHASE1_GUESS), '측정');
  const res = new Map([...R1, ...R2]);
  const mins = (Date.now() - t0) / 60000;
  let sims = 0; for (const r of res.values()) if (r) sims += r.sims;

  // R = M*(구성) / M*(스킬 없음)
  const ratio = (c, sk) => {
    const a = res.get(c.key + '|' + sk), z = res.get(c.W + '|none|' + sk);
    if (!a || !z) return { s: 'ERR' };
    if (z.fail) return { s: 'n/a' };
    if (a.fail) return { s: a.fail === 'high' ? '포화' : '못버팀' };
    if (MIX && !RAW && !(c.fid && KNOT[c.fid])) return mixR(c, sk, a, z);
    return { R: Math.exp(a.lnM - z.lnM), se: Math.hypot(a.se || 0, z.se || 0), cl: a.clamped || z.clamped, mv: (a.moved || 0) + (z.moved || 0) };
  };
  // --mix: 가짜 마디의 꺾은선 (x = ln(1+d), y = ln M*)에서 a.lnM 에 맞는 x. 마디 밖은 끝 구간을 늘여 쓰고 "!" 표시
  function mixR(c, sk, a, z) {
    const pts = [[0, z.lnM]];
    for (const [id, d] of Object.entries(KNOT)) { const r = res.get(c.W + '|' + id + '|' + sk); if (r && !r.fail) pts.push([Math.log(1 + d), r.lnM]); }
    if (pts.length < 2) return { s: 'n/a' };
    const top = pts[pts.length - 1];
    if (top[1] - pts[0][1] < Math.log(1.5)) return { s: '평평' };   // 운반 칸 공격력을 16배로 올려도 팀 M* 가 1.5배도 안 움직인다: 공격력으로 환산할 수 없다
    const y = a.lnM; let x = null, out = false;
    if (y > top[1] + 0.05) return { s: '>' + Math.round(Math.exp(top[0])) };   // 가장 높은 마디보다 위: 공격력 16배어치를 넘는다
    for (let i = 1; i < pts.length && x == null; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; if ((y - y0) * (y - y1) <= 0 && y1 !== y0) x = x0 + (x1 - x0) * (y - y0) / (y1 - y0); }
    if (x == null) {                         // 마디 밖: 가까운 끝 구간을 늘인다
      const lo = y < pts[0][1], [p0, p1] = lo ? [pts[0], pts[1]] : [pts[pts.length - 2], pts[pts.length - 1]];
      x = p1[1] !== p0[1] ? p0[0] + (p1[0] - p0[0]) * (y - p0[1]) / (p1[1] - p0[1]) : NaN; out = true;
    }
    if (!isFinite(x)) return { s: 'n/a' };
    const slope = (pts[pts.length - 1][1] - pts[0][1]) / pts[pts.length - 1][0];   // 오차 환산용 평균 기울기
    return { R: Math.exp(x), se: Math.hypot(a.se || 0, z.se || 0) / Math.max(0.05, slope), cl: out || a.clamped || z.clamped, mv: (a.moved || 0) + (z.moved || 0) };
  }
  const cell = (q) => (q.R != null ? q.R.toFixed(2) + (q.cl ? '!' : q.mv ? '*' : '') : q.s);
  const lvOf = (R) => Math.log(R) / Math.log(1.03);
  const out = [];
  out.push('도형 디펜스 진화 스킬 등가 화력 리포트 (tools/skill_eq.js)');
  out.push(`생성: ${new Date().toISOString()}  시드 ${S0}..${S0 + N - 1}, 체력 흔들기 ±${JIT} (ln), 목표 비율 ${T}, 소요 ${mins.toFixed(1)}분, 시뮬레이션 ${sims}판, 워커 ${os.cpus().length}개${ONLY ? ', 대상 ' + ONLY.join(',') : ''}`);
  out.push('');
  out.push(TEAM ? `[방법] 섞인 팀(--team) = [${TEAM[0]}, ${TEAM[1]}, W, ${TEAM[2]}, ${TEAM[3]}], 모두 진화 0강(파츠, 증강 없음), 운반 칸 2 의 W 만 스킬. 시나리오는 bench.js 와 같다(워밍업 10초 + 측정 120초, 기지는 죽지 않음).`
    : MIX ? '[방법] 섞인 팀(--mix) = [블래스터, W, 블래스터, W, 블래스터], 모두 진화 0강(파츠, 증강 없음), 운반 칸 1, 3 의 W 만 스킬. 시나리오는 bench.js 와 같다(워밍업 10초 + 측정 120초, 기지는 죽지 않음).'
    : '[방법] 팀 = 같은 무기 5자루, 모두 진화 0강(파츠, 증강 없음), 다섯 자루 모두 같은 스킬. 시나리오는 bench.js 와 같다(워밍업 10초 + 측정 120초, 기지는 죽지 않음).');
  if (RAW) out.push('  R = M*(스킬)/M*(스킬 없음) 그대로 (--raw): 팀이 버티는 적 체력 배수가 몇 배가 되는지. 운반 칸 공격력으로 환산하지 않는다(가짜 +50% 도 1.50 이 아니라 팀 몫만큼).');
  else if (MIX) out.push('  R = 운반 칸 공격력 +100/+300/+700/+1500% 가짜 마디의 ln M* 꺾은선에서 같은 M* 가 되는 운반 칸 공격력 배수 (같은 무기 팀의 R 과 같은 뜻). "!" = 마디 밖이라 끝 구간을 늘여 읽음.',
    '  "평평" = 운반 칸 공격력을 16배로 올려도 팀 M* 가 1.5배도 안 움직여 환산할 수 없는 시나리오, ">16" = 가장 높은 마디(16배)보다 위.');
  out.push(`  M* = 팀이 "무기 없을 때 피해의 ${T * 100}%"만 받는 적 체력 배수. 구간 잡기 + 이분법(폭 ${PREC}) 뒤 ±${(K * D).toFixed(3)} 안 ${2 * K + 1}점에 직선을 맞춰 구한다(ln M).`);
  out.push(`  계단 현상 완화: 적마다 체력에 exp(±${JIT}) 범위의 고정 배수를 곱한다(등장 정보의 해시라 구성이 달라도 같은 적이면 같다).`);
  out.push('  R = M*(스킬) / M*(스킬 없음) = 등가 화력 배수. 공격력 +(R-1)% 와 같고, 진화 강화로는 ln R / ln 1.03 단계어치.');
  out.push('  "*" = 답이 처음 창 밖이라 창을 옮겨 다시 맞춤(곡선이 고르지 않음), "!" = 옮겨도 창 밖이라 잘림(믿기 어려움), 포화 = M=1e7 에서도 목표만큼 새지 않음, 못버팀 = M=0.01 에서도 목표보다 많이 샘.');
  out.push('');
  out.push('[스킬 없는 팀의 M*] (괄호 = 맞춤 표준오차 %, 남은 계단의 크기)');
  for (const W of types) out.push('  ' + pad(W, 9) + SC.map((sk) => { const r = res.get(W + '|none|' + sk); return pad(`${sk} ${r && !r.fail ? Math.exp(r.lnM).toPrecision(4) + ' (' + (r.se * 100).toFixed(1) + ')' : r ? (r.fail === 'high' ? '포화' : '못버팀') : 'ERR'}`, 22); }).join(''));
  out.push('');
  const hdr = '  ' + pad('', 30) + SC.map((sk) => lpad(sk, 7)).join('') + lpad('기하평균', 10) + lpad('공격력', 9) + lpad('강화단계', 9) + lpad('오차%', 7);
  const row = (label, c) => {
    const qs = SC.map((sk) => ratio(c, sk)), ok = qs.filter((q) => q.R != null);
    const g = ok.length === SC.length ? gm(ok.map((q) => q.R)) : NaN;
    const se = ok.length ? Math.max(...ok.map((q) => q.se)) * 100 : NaN;
    return { qs, g, text: '  ' + pad(label, 30) + qs.map((q) => lpad(cell(q), 7)).join('') + lpad(isNaN(g) ? '-' : g.toFixed(3), 10) + lpad(isNaN(g) ? '-' : (Math.round((g - 1) * 100) >= 0 ? '+' : '') + Math.round((g - 1) * 100) + '%', 9) + lpad(isNaN(g) ? '-' : lvOf(g).toFixed(1), 9) + lpad(isNaN(se) ? '-' : se.toFixed(1), 7) };
  };
  const fakes = cfgs.filter((c) => c.kind === 'fake');
  if (fakes.length) {
    out.push(RAW ? '[참고: 가짜] 운반 칸 공격력 +50% 일 때 팀 M* 의 비 (--raw 라 1.50 이 아니어도 된다. 운반 칸 화력이 팀에서 차지하는 몫)'
      : MIX ? '[방법 검증: 가짜] 공격력 +50% 는 R = 1.50 이어야 한다 (허용 ±0.05). 마디 줄은 R = M*(마디)/M*(없음): 운반 칸 화력이 팀 M* 를 얼마나 움직이는지 (1 에 가까우면 환산이 불안정)'
      : '[방법 검증: 가짜 줄] 공격력 +50% 는 R = 1.50, 효과 없음은 R = 1.00 이어야 한다 (허용 ±0.05)');
    out.push(hdr);
    let worst = 0, cnt = 0, bad = 0;
    for (const c of fakes) {
      const want = c.fid === '_eq_dmg50' ? 1.5 : 1;
      const r = row(`${c.W} ${FAKE[c.fid].name.replace(/가짜 (줄|마디): /, '')}`, c);
      if (!KNOT[c.fid] && !RAW) for (const q of r.qs) { cnt++; if (q.R == null || Math.abs(q.R - want) > 0.05) bad++; else worst = Math.max(worst, Math.abs(q.R - want)); }
      out.push(r.text);
    }
    if (!RAW) out.push(`  판정: ${cnt}칸 중 허용 밖 ${bad}칸, 허용 안 칸의 최대 차이 ${worst.toFixed(3)}`);
    out.push('');
  }
  // 노드 표: 경로 R(앞 노드까지 모두 찍은 상태) / 목표, 노드 몫 = 경로 R / 앞 노드 경로 R
  const rowOf = new Map();
  for (const x of nodes) rowOf.set(x.W + ':' + x.id, row(`${x.bid} ${x.name}`, cfgs.find((q) => q.key === x.W + ':' + x.id)));
  const fx = (v, d) => (isNaN(v) ? '-' : v.toFixed(d));
  out.push(`[노드 측정] 셀 = 시나리오별 경로 R (그 노드까지 모두 최대로 찍은 상태 / 스킬 없음). 기준: 깊이 d 의 점당 ln R = V0 r^(d-1), V0 = ln1.5/5 = ${L.SKV.V0.toFixed(4)}, r = ${L.SKV.r.toFixed(4)}`);
  out.push(hdr);
  for (const x of nodes) out.push(rowOf.get(x.W + ':' + x.id).text);
  out.push('');
  if (RAW) out.push('  (--raw: 팀 M* 의 비라 같은 무기 팀 기준의 목표보다 작게 나온다. 목표·비는 참고만, 판정 안 함. 줄끼리·노드끼리 비교에 쓴다)');
  out.push(`[기준 대비] 경로 R 이 목표의 ${1 - L.SKV.tol}~${1 + L.SKV.tol}배, 노드 점수 ${L.SKV.ownMin}점 이상이면 점당 비도 ${1 - L.SKV.own}~${1 + L.SKV.own} 이면 안. 노드 몫 = 경로 R / 앞 노드 경로 R, 점당 = 노드 몫의 ln / 노드 점수 / 그 깊이의 기준 점당 값`);
  out.push('  ' + pad('노드', 30) + lpad('깊이', 5) + lpad('점수', 6) + lpad('경로점', 7) + lpad('경로 R', 8) + lpad('목표', 7) + lpad('비', 7) + lpad('노드 몫', 9) + lpad('목표 몫', 9) + lpad('점당 비', 9) + '  판정');
  const tbl = [];
  for (const x of nodes) {
    const g = rowOf.get(x.W + ':' + x.id).g, pr = x.par != null ? rowOf.get(x.W + ':' + x.par) : null;
    const gp = x.par == null ? 1 : pr ? pr.g : NaN, T = Math.exp(x.P.lnT), own = g / gp, ownT = Math.exp(x.P.ownLn);
    const ratio = g / T, perPt = Math.log(own) / x.P.ownLn;
    const ok = RAW ? '-' : L.skJudge(ratio, perPt, x.P.own);
    tbl.push({ W: x.W, br: x.bid, node: x.id, name: x.name, dp: x.dp, pts: x.P.own, path: x.P.pts, R: +fx(g, 3), T: +T.toFixed(3), ratio: +fx(ratio, 3), own: +fx(own, 3), ownT: +ownT.toFixed(3), perPt: +fx(perPt, 2) });
    out.push('  ' + pad(`${x.bid} ${x.name}`, 30) + lpad(String(x.dp), 5) + lpad(String(x.P.own), 6) + lpad(String(x.P.pts), 7) + lpad(fx(g, 2), 8) + lpad(T.toFixed(2), 7) + lpad(fx(ratio, 2), 7) + lpad(fx(own, 2), 9) + lpad(ownT.toFixed(2), 9) + lpad(fx(perPt, 2), 9) + '  ' + ok);
  }
  out.push('');
  if (TAG) fs.writeFileSync(path.join(__dirname, `skill_eq_nodes_${TAG}.json`), JSON.stringify({ meta: { mode: TEAM ? 'team:' + TEAM.join(',') + (RAW ? ':raw' : '') : MIX ? 'mix' + (RAW ? ':raw' : '') : 'same', runs: N, from: S0, V0: L.SKV.V0, r: L.SKV.r }, nodes: tbl }, null, 1));
  const digest = fnvStr(JSON.stringify([...res.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, r]) => [k, r && (r.fail || r.lnM.toFixed(12))])));
  out.push(`[결정성] 결과 해시 ${digest.toString(16)} (같은 입력이면 같아야 한다)`);
  out.push(`[오류] ${errors.length}건`, ...errors.slice(0, 10));
  const rp = path.join(__dirname, TAG ? `skill_eq_report_${TAG}.txt` : 'skill_eq_report.txt');
  fs.writeFileSync(rp, out.join('\n') + '\n');
  console.log(out.join('\n'));
  console.log('\n저장:', rp);
  process.exit(0);
})();
