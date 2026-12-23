'use strict';
/* 설계 도면(제조할 때 후보 n개 중 고르기, T62)의 값 어림: "제조로 얻는 파츠가 몇 % 늘어난 것과 같은가" (재련 숙련과 같은 단위, value.js 의 CRAFT_SH 에 곱함).
   무작위 다섯 무기 팀이 다른 곳(상점·보스)에서 파츠 B개, 제조로 C개를 얻어 무기 칸 15·기지 칸 4 에 가장 좋은 것부터 단다. 값은 수치 대응표(영웅 등급, 그 무기 공격력 %어치), 기지 파츠는 예산 12 x 5.
   고르는 사람은 지금 달았을 때 총합이 가장 커지는 후보를 고른다. 등급은 모두 영웅으로 봄. 한계: 판 파츠·코어 증폭기는 평균값, 등급 차이로 갈아 끼우는 몫은 안 셈.
   node tools/draft_sim.js */
const { Core, partVal, P } = require('./value.js'), NT = require('./ntable.js');
let s = 1; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const W = Core.WEAPON_IDS, IDS = [...Core.WEAPON_PART_IDS, ...Core.BASE_PART_IDS].filter((id) => { const D = Core.PARTS[id]; return !D.sp && !((D.min || 0) > 2) && !((D.max != null ? D.max : 3) < 2); });
const val = {}; for (const id of IDS) { const D = Core.PARTS[id]; if (D.base) { val[id] = null; continue; } val[id] = {}; for (const t of W) { if (D.ws && !D.ws.includes(t)) { val[id][t] = 0; continue; } const x = NT.valueAt(id, 2, t); val[id][t] = Math.max(0, id === 'core' || D.board ? 30 : x && isFinite(x.val) ? x.val : 100 * partVal(id, 2, t, P).all || 0); } }
const st = () => ({ w: [0, 1, 2, 3, 4].map(() => []), b: [], sum: 0 });
function gain(S, team, id) {   // 달았을 때 늘어나는 몫과 자리
  if (!val[id]) { const v = 60; const lo = S.b.length < 4 ? 0 : Math.min(...S.b); return { d: v - lo, b: 1, v }; }
  let best = { d: 0 };
  team.forEach((t, k) => { const v = val[id][t], a = S.w[k], lo = a.length < 3 ? 0 : Math.min(...a); if (v - lo > best.d) best = { d: v - lo, k, v }; });
  return best;
}
function put(S, g) { if (!(g.d > 0)) return; const a = g.b ? S.b : S.w[g.k], m = g.b ? 4 : 3; if (a.length >= m) a.splice(a.indexOf(Math.min(...a)), 1); a.push(g.v); S.sum += g.d; }
function run(B, C, n, N = 6000) { s = 7; let t = 0; for (let i = 0; i < N; i++) { const p = W.slice(), team = []; while (team.length < 5) team.push(p.splice(Math.floor(R() * p.length), 1)[0]); const S = st(), any = () => IDS[Math.floor(R() * IDS.length)];
  const c = Math.floor(C) + (R() < C % 1 ? 1 : 0), seq = [...Array(B).fill(1), ...Array(c).fill(n)]; for (let q = seq.length - 1; q > 0; q--) { const j = Math.floor(R() * (q + 1)); [seq[q], seq[j]] = [seq[j], seq[q]]; }
  for (const m of seq) { const c = new Set(); while (c.size < m) c.add(any()); put(S, [...c].map((id) => gain(S, team, id)).sort((a, b) => b.d - a.d)[0]); } t += S.sum; } return t / N; }
console.log('다른 곳 B, 제조 C 개 -> 후보 2 / 3 / 4 개가 제조 +몇 % 와 같은가');
for (const [B, C] of [[4, 3], [8, 6], [12, 8], [16, 10], [24, 14]]) {
  const eq = (n) => { const y = run(B, C, n); let lo = C, hi = C * 6; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; run(B, m, 1) < y ? lo = m : hi = m; } return Math.round((lo / C - 1) * 100); };
  console.log(`B ${B} C ${C}: ` + [2, 3, 4].map(eq).map((x) => '+' + x + '%').join(' / '));
}
