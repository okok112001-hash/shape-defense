'use strict';
/* 수치 대응표 (T17n, 사용자 결정 2026-12-02): 계산기 모델 대신 측정을 바로 쓴다.
   단위: 그 무기의 공격력 +1% = 1 ("이 항목 = 이 무기 공격력 +몇 %어치"). 공격력은 어느 무기에서나 1.
   측정: tools/item_eq.js (평소 웨이브, 시드 8). 무기마다 "공격력이 제대로 듣는 자리"에서 잰 것만 쓴다
     (그 칸 공격력 +50% 가 팀 효과로 그 칸 피해 몫만큼 듣는 자리. 섞인 팀 확인은 item_eq_cw_solo*.json:
      공격력이 안 듣는 자리에서 재면 다른 수치가 부풀고, 제대로 듣는 자리끼리는 팀이 바뀌어도 값이 거의 같다).
     X2 = [블래스터, 그 무기, 블래스터, 그 무기, 블래스터], 레이저는 레이저 다섯 자루(섞인 팀에서는 자기 레인을 다 막아 잴 수 없음),
     박격포는 [레이저, 산탄포, 박격포, 전격기, 펄스] 의 가운데 칸 (X2 에서는 공격력이 몫의 46% 만 들어 다른 수치가 2배쯤 부풂).
   판정: 항목을 달 수 있는 무기 중 가장 잘 맞는 무기의 값. 예산 = 등급 비 x 영웅 기준 x 웃돈 x 운용 난이도 (budget.js OP_ITEM, T47j).
     웃돈 = 1 + 0.45 d², d = 1 - (상위 3개 무기 평균 / 1등). 무기 전용 증강은 웃돈 없음.
   수치가 측정 때와 다르면: 같은 무기의 잰 두 등급(영웅·전설)으로 수치-값 거듭제곱 꼴(값 ∝ 수치^k)을 잡아 옮긴다. 잰 등급이 하나면 비례.
     둘째 수치(w)가 측정 때와 다르면 옮길 수 없어 "다시 잼" 표시 (첫째 수치 비로만 어림).
   측정이 없는 항목: 강화 탄두·고출력(정의상 수치 그대로), 냉각수 탱크·발화 장치(그 무기의 상태이상을 키움, T17q)는 예전 계산기(tools/value.js) 값. 채굴 칩은 판정 안 함.
   기지 항목·진화 스킬은 여기서 다루지 않는다 (기지는 tools/value.js, 스킬은 T17r).
   사용: node tools/ntable.js            표와 예산 밖 목록 (tools/ntable_report.txt)
         node tools/ntable.js item <id>  항목 하나의 무기별 값 */
const path = require('path');
const fs = require('fs');
const Core = require(path.join(__dirname, '..', 'src', 'core.js'));
const { PARTS, AUGS, WEAPONS, WEAPON_IDS } = Core;

const GR = ['일반', '희귀', '영웅', '전설'];
const GRADE_RATIO = [0.25, 0.5, 1, 2.5];
const HERO = { part: 30, aug: 40 };                 // 영웅 예산 (tools/value.js 의 HERO_BUDGET 과 같다. T47j 사용자 2026-12-18: 21 / 50 -> 30 / 40)
const { opMul } = require('./budget.js');           // 운용 난이도 (T47j): 예산 x OP. 거래형 파츠의 1.3배 웃돈(T15a)은 지움
const PREM_K = 0.45, TOP = 3;
const JUDGE_LO = 0.9, JUDGE_HI = 1.1;
const ACID_HIT = ['a_far', 'a_close', 'a_exec', 'a_first', 'heat', 'crowd', 'lone', 'gamble'];   // 산성에서 웅덩이 적중 보정(condMul, T33c2)으로 값이 바뀐 항목
const GONE = { core: 't33', frost: 't39', stun: 't39', ember: 't39', knock: ['t33_c', 't33_d'], crowd: 't42', lone: 't42' };   // T42: 난전·각개 격파가 사거리 안 적 수로 바뀌고 저격·박격·산성에 사거리 모양이 생김   // T39: 냉각탄(얼림)·발화 장치(직접 화상)로 바뀌고, 기절이 무기끼리 더해져 충격 장치도 그 뒤 측정만
// T53d3 에서 기구가 바뀐 항목: 바뀌기 전에 잰 파일의 그 항목은 안 쓴다 (박격포 폭발 범위 % 를 넓이로, 칼의 냉각탄은 벨 때만)
const D3OLD = { 'item_eq_t53d3_mortar.json': ['a_range', 'area', 'big', 'glass', 'a_bal'], 'item_eq_t53d3_blade.json': ['frost'] };
// 경량 프레임(보스 -30 → -20%)·제압 사격(둘째 옵션 공격력, 사용자 2026-12-23): 바뀐 뒤에 잰 파일만
const D3B = ['light', 'a_mob'], D3BF = ['item_eq_t53d3b1.json', 'item_eq_t53d3b1m.json', 'item_eq_t53d3b2.json', 'item_eq_t53d3b2m.json'];
const T71F = ['a', 'm', 'r', 'p', 'c', 'd'].map((x) => `item_eq_t71${x}.json`);   // T71: 궁합 증강 5종을 올린 뒤 (제압 사격은 둘째 수치도 바뀜)
const NEWER = ['t47j'];   // 기구가 바뀐 뒤에 잰 파일 (GONE 의 모든 항목에 대해 최신)
const gone = (id, f) => GONE[id] && !/t53[cd]\d_/.test(f) && ![].concat(GONE[id], NEWER).some((x) => f.includes(x));   // T33c: 코어 증폭기가 공명형(양옆 칸)으로 바뀜. 파일 이름에 이 글자가 든 측정(item_eq_t33*)만 쓴다.
//   T33c2: 기절·얼림·밀치기에 누적 제어 내성이 생겨 냉각탄·충격 장치·충격탄은 그 뒤 측정(t33_c*)만, 냉각수 탱크는 냉각탄 영웅을 숙주로 단 측정(t33_cc, item_eq --with frost:2)만
const NOISY = 0.25;                                  // 잡음 폭이 값의 25% 를 넘는 측정 칸은 다른 등급 측정을 옮겨 쓴다 (값이 작은 낮은 등급, 박격포처럼 피해 몫이 작은 팀)
const NOMEAS = { dmg: 'def', a_dmg: 'def', link: 'link', gold: 'skip', a_gold: 'skip' };
// 시험장 판정 (T47j 다음, 사용자 2026-12-18): 최대 타격 수 파츠는 적이 몰리는 웨이브에서 값이 나와 평소 웨이브 측정(item_eq)이 못 잡는다.
//   tools/part_arena.js(연결 모드 웨이브, 종류마다, 뽑기 무게 평균)의 값을 쓴다. 레이저 I5, 다른 범위 무기는 X2(값이 거의 0, 레이저 말고는 개수만 잰 t47k_*_A·B·nl 에서 옮김).
//   잴 때의 수치(v, w, x)와 지금 core 수치가 다르면 '다시 잼'
const ARENA = {
  spread: { 1: { v: 2, x: 0, val: { laser: 22.7, pulse: 1.1, mortar: 0, acid: 1.2, blade: 2.8, cloud: 0.8 }, f: 'part_arena_t47k_*_B (개수만, 박격포는 X2 라 0)' },
            2: { v: 3, x: 0, val: { laser: 32.2, pulse: 4.5, mortar: 0, acid: 3, blade: 4.5, cloud: 2 }, f: 'part_arena_t53d3b_laser (사용자 2026-12-23: 영웅은 개수만). 레이저만 재고 나머지는 희귀·예전 영웅 값 사이로 어림' },
            3: { v: 6, x: 3.5, val: { laser: 85, pulse: 26.5, mortar: 0, acid: 20, blade: 22, cloud: 19.5 }, f: 'T53d3: 레이저(피해 15)는 x 4.5 에서 90.5, 6 에서 98.7 을 재고 3.5 로 이음(part_arena_t53d3_laser·laser2). 나머지는 T47k·T53c 의 x 6 값에서 옵션이 준 몫만큼 어림' } },
};
// 전투 열기 (T53d3): 벤치는 60초마다 시계가 처음으로 돌아가고 보스가 15초에 나와 덜 오른 채로 잰다(수치의 0.67배). 실제 웨이브는 보스가 30초에 나오고
//   60초 뒤에도 남은 적과 싸우며 다 오른 채로 있어 시험장(part_arena_t53d3_*, 웨이브 종류 평균)을 믿는다. 값 = 수치 x 배수 (피해에 그대로 곱하는 수치라 비례).
//   안 잰 무기는 섞인 팀 하나씩 측정(combo_report_one, 0.89)
const ARENA_K = { heat: { _: 0.89, pulse: 0.95, tesla: 0.94, acid: 0.73, cloud: 0.72 } };
// 시험장 점 (T53d3): 저격포의 유리 대포와 폭발탄은 X2(양옆이 블래스터)에서 부푼다. 유리 대포는 옆 레인을 안 봐도 되니 좁아진 사거리가 오히려 득(+11), 폭발탄은 졸개만 남는 45% 기준이라 큼.
//   섞인 팀 가운데 칸(part_arena_t53d3_raila, 웨이브 종류 평균)의 값을 쓴다. [잰 수치, 값]…
const ARENA_PT = { rail: { glass: [[12, 14.7], [25, 27.6], [65, 67.7]], boom: [[15.5, 35.2], [49, 75.4]] } };
const V0 = { gamble: 150 };   // 이 수치에서 값이 0 인 항목 (주사위 50%~150% 는 평균 100%): 옮길 때 수치 - V0 에 비례로 본다 (T53d3. 예전엔 그냥 비례라 희귀 150% 가 +22 로 잘못 나왔고, 실제로 재면 0)
const LINK_N = 5;   // 연결 증폭(link): 판이 없는 벤치로 못 재서 판단값 = 수치 x 무기마다 이은 블록 수 가정 5개 (계산기 가정과 같음, T33c2. T47i·T47j 에서 4 -> 5)

// 무기마다 측정 출처 (팀 이름, 파일). 뒤 파일이 앞 파일의 같은 (항목, 등급)을 덮어쓴다
const MORTAR_TEAM = 'T:laser-shotgun-mortar-tesla-pulse:2';
const SRC = {};
// w·w3: 증강과 무기마다 다를 만한 파츠 7개 (영웅·전설), wx_parts: 나머지 파츠 12개, wr_fix: T17q 로 둘째 수치가 바뀐 정밀 타격과 희귀 등급 둘째 수치가 다른 항목
for (const t of WEAPON_IDS) SRC[t] = { team: (t === 'laser' ? 'I5:' : 'X2:') + t, files: [`item_eq_w_${t}.json`, `item_eq_w3_${t}.json`, 'item_eq_wx_parts.json', 'item_eq_wr_fix.json', 'item_eq_wl_low.json', 'item_eq_t17o.json', 'item_eq_t17o2.json', 'item_eq_t17o3.json', 'item_eq_t17o3b.json', 'item_eq_t17o4.json', 'item_eq_t17n_fix.json', 'item_eq_t17n_fix2.json', 'item_eq_t17n_fix3.json', 'item_eq_t17n_fix4.json'] };   // wl_low: 모든 항목의 일반·희귀, t17o*: 상태이상 걸린 적 추가 피해 (T17o)
SRC.pulse.files = ['item_eq_pfoc.json', 'item_eq_pfoc2.json', 'item_eq_pfoc3.json', 'item_eq_pfoc4.json'];   // 펄스 집중(2026-12-08) 뒤 모든 항목·등급을 다시 잰 값만 쓴다 (예전 측정은 규칙이 달라 섞지 않음)
SRC.rail.files.push('item_eq_rail_dbl.json');   // 이중 장전기가 저격포에서 안 듣던 오류를 고친 뒤 다시 잰 값 (2026-12-04, 아래에서 예전 값을 뺀다)
for (const t of WEAPON_IDS) SRC[t].files.push('item_eq_t33_a.json', 'item_eq_t33_b.json', 'item_eq_t33_c.json', 'item_eq_t33_ca.json', 'item_eq_t33_cc.json', 'item_eq_t33_d.json', 'item_eq_t39a.json', 'item_eq_t39b.json', 'item_eq_t39c.json', 'item_eq_t39d.json', 'item_eq_t42.json', 'item_eq_t42b.json', 'item_eq_t47j_a.json', 'item_eq_t47j_b.json', 'item_eq_t47j_c.json', 'item_eq_t47j_d.json', 'item_eq_t47j_e.json');   // t47j: 예산 다시 잡기 뒤 잰 범위 밖 칸   // t39*: T39 냉각탄·발화 장치·충격 장치   // T33c2: 새 파츠·증강과 둘째 수치가 바뀐 항목 (모든 등급, X2·I5)
SRC.blade = { team: 'X2:blade', files: ['item_eq_t53d3_blade.json', 'item_eq_t53d3_blade2.json'] };   // 칼 (T53d3: 찌르기 배수가 바뀐 뒤, 시드 8. 예전 t53c3 은 안 씀): 모든 항목·등급을 한 번에 (item_eq.js --only blade --allparts --grades 0,1,2,3), 다중 타격기는 part_arena_t53c3
SRC.drone = { team: 'X2:drone', files: ['item_eq_t53d3_drone.json'] };   // 드론 (T53d3: 사거리가 정면과 양옆 2레인으로 바뀐(T55c) 뒤 모든 항목·등급. 예전 t53c4·t53d3_h 는 안 씀)
SRC.cloud = { team: 'X2:cloud', files: ['item_eq_t53d3_cloud.json', 'item_eq_t53d3_cloud2.json'] };   // 구름 (T53d3: 기본 세기가 바뀐 뒤. 예전 t53c5 는 안 씀): 칼과 같은 방법, 다중 타격기는 part_arena_t53c5
SRC.mortar = { team: MORTAR_TEAM, files: ['item_eq_t53d3_mortar.json', 'item_eq_t53d3_mortar2.json'] };   // 박격포 (T53d3: 폭발 반경 62 → 72, 피해 41 → 46 뒤 모든 항목·등급, 시드 8. 예전 wm·t33·t39·t42·t47j 측정은 안 씀)
SRC.rail = { team: 'X2:rail', files: ['item_eq_t53d3_rail.json', 'item_eq_t53d3_rail2.json'] };   // 저격포 (T53d3: 피해 108 → 62(사용자 확정 2026-12-23) 뒤 모든 항목·등급. 예전 것은 안 씀)
SRC.acid = { team: 'X2:acid', files: ['item_eq_t53d3_acid.json', 'item_eq_t53d3_acid2.json'] };   // 산성 (T53d3: 사거리 모양(T42)과 간격 1.6 → 1.9 뒤 모든 항목·등급. 사거리 확장 2 → 24 처럼 크게 달라져 예전 것은 안 씀)
for (const t of ['shotgun', 'pulse']) SRC[t].files.push('item_eq_t53d3_h.json');   // T53d3 영웅 확인: 예전과 같아(평균 차 -0.5 ~ +0.9) 합쳐 평균한다
for (const t of ['blaster', 'laser']) SRC[t].files.push('item_eq_t53d1_new.json');   // T53d1 영웅 확인: 예전과 같음

for (const t of WEAPON_IDS) SRC[t].files.push(...D3BF, ...T71F);   // T53d3 마무리: 제압 사격·경량 프레임
const areaW = (t) => !!(WEAPONS[t].cap && !WEAPONS[t].capSk);
const defOf = (id) => PARTS[id] || AUGS[id];
const kindOf = (id) => (PARTS[id] ? 'part' : 'aug');
const gradesOf = (D) => [0, 1, 2, 3].filter((g) => g >= (D.min || 0) && g <= (D.max != null ? D.max : 3));
const weaponsOf = (id) => {
  const D = defOf(id);
  if (AUGS[id]) return D.for === 'all' ? WEAPON_IDS.slice() : [D.for];
  if (id === 'core') return ['blaster'];   // 코어 증폭기(공명형)는 양옆 칸을 키워 운반 무기 단위로는 피해 몫이 작은 무기(박격포·산성)에서 부푼다 → 같은 무기 다섯 팀(X2:blaster = 블래스터 다섯)으로 판정 (T33c2)
  return D.ws ? D.ws.slice() : D.area ? WEAPON_IDS.filter(areaW) : WEAPON_IDS.slice();
};
// T33c: 증강·파츠를 옮기거나 합친 항목은 같은 기구·같은 수치 뜻을 가진 예전 항목의 측정을 함께 쓴다 ('*' = 모든 무기, 아니면 그 무기만).
//   둘째 수치의 뜻이 다른 예전 항목(추가 산탄의 공격력, 철갑탄 등)은 넣지 않는다. 새로 재면 그 측정이 같은 (수치, 둘째) 점에서 합쳐진다
const ALIAS = {
  a_rate: { '*': ['rate'] }, a_crit: { '*': ['crit'] }, a_mob: { '*': ['mob'] }, a_critd: { '*': ['critd'] }, a_boss: { '*': ['boss'], mortar: ['m_boss'], rail: ['r_heavy'] },
  a_exec: { '*': ['exec'] }, a_first: { '*': ['first'] }, a_far: { '*': ['sniper'] }, a_range: { '*': ['range'] }, a_dbl: { '*': ['dbl'] },
  a_third: { laser: ['l_charge'] }, a_close: { shotgun: ['s_close'] },
  multi: { blaster: ['b_multi'] }, pierce: { shotgun: ['s_pierce'] }, boom: { blaster: ['b_boom'], shotgun: ['s_blast'] },
  area: { pulse: ['p_area'], mortar: ['m_big'], acid: ['c_range'] }, knock: { pulse: ['p_knock'] },
  frost: { blaster: ['b_frost'], tesla: ['t_slow'], pulse: ['p_frost:w0'], acid: ['c_pool'] }, stun: { tesla: ['t_stun'], pulse: ['p_stun:w0'] }, kboom: { '*': ['a_boom'] },
};
const ALIAS_OF = {};   // ALIAS_OF[무기][예전 id] = [새 id...]
for (const t of WEAPON_IDS) { ALIAS_OF[t] = {}; for (const nid in ALIAS) for (const k of ['*', t]) for (const q of ALIAS[nid][k] || []) { const [oid, f] = q.split(':'); (ALIAS_OF[t][oid] = ALIAS_OF[t][oid] || []).push(f ? nid + ':' + f : nid); } }   // ':w0' = 둘째 수치가 없는(0) 측정만 (둘째 수치의 뜻이 다를 때)
const same = (a, b) => Math.abs((a || 0) - (b || 0)) < 1e-9;   // 둘째 수치 없음 = 0

/* ---------- 측정 읽기 ---------- */
// 환산: 팀 R(= M*(항목) / M*(기준)) 을 같은 팀 가짜 공격력 꺾은선 [ln(1+d), ln M*] 에서 찾는다 (item_eq.js 와 같다).
//   다만 꺾은선이 공격력 +100% 뒤에서 앞 구간(0~+100%)보다 완만해지면 앞 구간 기울기를 잇는다: 운반 무기가 너무 세져 그 레인이 남고
//   다른 레인이 새는 구간(공격력이 제대로 안 듣는 자리)이라, 그대로 쓰면 큰 항목(전설)의 환산이 부푼다 (예: 블래스터 X2 속사 전설 153 → 이으면 약 115).
function fairEq(pts, lnR) {
  if (!pts || pts.length < 2 || lnR == null) return null;
  const P = pts.map(([d, y]) => [Math.log(1 + d), y - pts[0][1]]).sort((a, b) => a[0] - b[0]);
  let i1 = P.findIndex((p) => Math.abs(p[0] - Math.log(2)) < 1e-6);
  // +25% 마디가 0~+100% 직선에서 20% 넘게 벗어나면 그 마디는 버린다 (T53d3: 산성 0.64배, 저격포 0.76배로 낮게 나와 작은 항목이 모두 1.5배쯤 부풀었다)
  if (i1 === 2) { const q = P[1][1] / P[1][0] / (P[2][1] / P[2][0]); if (q < 0.8 || q > 1.25) { P.splice(1, 1); i1 = 1; } }
  const sRef = i1 > 0 ? P[i1][1] / P[i1][0] : null;
  for (let i = 1; i < P.length; i++) {
    if (sRef != null && P[i - 1][0] >= Math.log(2) - 1e-9) {   // +100% 뒤 구간
      const s = (P[i][1] - P[i - 1][1]) / (P[i][0] - P[i - 1][0]);
      if (s < sRef) P[i][1] = P[i - 1][1] + sRef * (P[i][0] - P[i - 1][0]);
    }
  }
  const sl = (i) => (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]);
  let x = null;
  if (lnR <= 0) { const s = sl(0); x = s > 0 ? lnR / s : null; }
  else { for (let i = 0; i < P.length - 1 && x == null; i++) if (lnR <= P[i + 1][1]) { const s = sl(i); x = s > 0 ? P[i][0] + (lnR - P[i][1]) / s : null; }
    if (x == null) { const n = P.length - 1, s = sRef != null ? Math.max(sl(n - 1), sRef) : sl(n - 1); x = s > 0 ? P[n][0] + (lnR - P[n][1]) / s : null; } }
  return x == null ? null : (Math.exp(x) - 1) * 100;
}
const M = {};        // M[t][id]["수치|둘째"] = { g, v, w, eq (공격력 %어치), eq0 (item_eq.js 의 환산), R, sat, file }
const TEAMS = {};    // TEAMS[t] = { share, c50, file }
for (const t of WEAPON_IDS) {
  M[t] = {};
  for (const f of SRC[t].files) {
    const fp = path.join(__dirname, f);
    if (!fs.existsSync(fp)) continue;
    const j = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const rows = j.rows.filter((r) => r.team === SRC[t].team);
    if (!rows.length) continue;
    const pts = j.meta.teams[SRC[t].team] && j.meta.teams[SRC[t].team].curves.wave.pts;
    const n = rows.find((r) => r.kind === 'none'), f50 = rows.find((r) => r.id === '_eq_d50');
    if (n && n.sc.wave && n.sc.wave.share && f50 && f50.sc.wave.R && !TEAMS[t]) {   // 가짜 +50% 가 있는 첫 파일
      const sh = n.sc.wave.share;
      TEAMS[t] = { share: sh, c50: (f50.sc.wave.R - 1) / 0.5 / sh, file: f };
    }
    const seB = n && n.sc.wave && n.sc.wave.se || 0;
    for (const r of rows) {
      if (r.kind !== 'part' && r.kind !== 'aug') continue;
      if (t === 'rail' && r.id === 'dbl' && !/rail_dbl|t53d3/.test(f)) continue;
      if (D3OLD[f] && D3OLD[f].includes(r.id)) continue;
      if (gone(r.id, f)) continue;   // 기구가 바뀐 항목의 예전 측정은 안 쓴다
      if (r.id === 'frost' && r.g === 3 && !/t39d|t53/.test(f)) continue;   // 냉각탄 전설 셋째 옵션이 공격력 → 얼린 적 추가 피해(t39d*)로 바뀜
      for (const id0 of [r.id, ...(ALIAS_OF[t][r.id] || [])]) {
        const [id, af] = id0.split(':'); if (af === 'w0' && r.w && r.w[r.g]) continue;
        if (gone(id, f) || !T71F.includes(f) && D3B.includes(id) !== D3BF.includes(f)) continue;   // 옮겨 온 예전 측정도 같은 규칙
        if (t === 'acid' && ACID_HIT.includes(id) && !f.includes('t33_ca') && !f.includes('t42') && !f.includes('t53d3') && !f.includes('t71')) continue;   // T33c2: 산성 웅덩이가 적중 보정을 받게 된 뒤 측정만
      const s = r.sc.wave; if (!s || s.R == null) continue;
      const lnR = Math.log(s.R), eq = fairEq(pts, lnR); if (eq == null) continue;
      // 잡음: ln M* 의 표준오차(항목, 기준)를 환산한 폭. 값의 NOISY 배를 넘으면 그 칸 대신 같은 무기의 다른 등급 측정을 옮겨 쓴다
      const sg = Math.sqrt((s.se || 0) ** 2 + seB ** 2), hi = fairEq(pts, lnR + sg), lo = fairEq(pts, lnR - sg), ns = hi != null && lo != null ? (hi - lo) / 2 : 0;
      // 점은 (수치, 둘째 수치)마다 하나 (T17n 넷째 세션): 같은 수치를 다시 재면 잡음 폭으로 가중 평균하고, 다른 수치로 잰 점은 모두 남겨 그 사이를 잇는다
      const v = r.v ? r.v[r.g] : null, w = r.w ? r.w[r.g] : null, x = r.x ? r.x[r.g] || 0 : 0, key = `${v || 0}|${w || 0}|${x}`;   // 둘째 수치 없음(null) = 0. x: 셋째 수치 (T39, 없으면 0)
      const box = (M[t][id] = M[t][id] || {}), old = box[key];
      let p = { g: r.g, v, w, x, eq, ns, eq0: s.eq != null ? s.eq * 100 : null, R: s.R, sat: !!s.sat, file: f, n: 1 };
      if (old) {
        const a = old.ns > 0 ? 1 / old.ns ** 2 : 1, b = ns > 0 ? 1 / ns ** 2 : 1;
        p = Object.assign(p, { eq: (old.eq * a + eq * b) / (a + b), ns: old.ns > 0 && ns > 0 ? 1 / Math.sqrt(a + b) : Math.max(old.ns, ns), file: old.file + '+' + f, n: old.n + 1, sat: old.sat || p.sat });
      }
      p.noisy = p.ns > NOISY * Math.abs(p.eq);
      box[key] = p;
      }
    }
  }
}

for (const t in ARENA_PT) for (const id in ARENA_PT[t]) { M[t][id] = {}; ARENA_PT[t][id].forEach(([v, eq]) => { M[t][id][v + '|0|0'] = { v, w: null, x: 0, eq, ns: 0, sat: false, file: 'part_arena_t53d3_raila.json', n: 1 }; }); }

/* ---------- 예전 계산기 (측정이 없는 냉각수 탱크·발화 장치) ---------- */
let OLD = null;
function oldPer(id, g) {
  if (!OLD) { const V = require('./value.js'); OLD = V.buildTables(); }
  const r = OLD.parts.find((q) => q.id === id) || OLD.augs.find((q) => q.id === id);
  if (!r || !r.g[g]) return null;
  if (r.g[g].per && typeof Object.values(r.g[g].per)[0] === 'number') { const o = {}; for (const t in r.g[g].per) o[t] = r.g[g].per[t] * 100; return o; }   // 파츠: 무기별 값 (보정 포함, 비율 → %)
  const o = {}; for (const t in r.g[g].per) o[t] = r.g[g].per[t].all * 100; return o;
}

/* ---------- 값: 무기 t 에 단 항목 id 등급 g (지금 수치 v, w) ---------- */
// 돌려줌: { val (공격력 %어치), how ('측정' | '옮김' | '다시 잼' | '정의' | '계산기'), m (쓴 측정) }
function valueAt(id, g, t, v, w) {
  const D = defOf(id);
  if (v == null) v = D.v[g];
  if (w == null && D.w) w = D.w[g];
  if (ARENA[id] && ARENA[id][g]) {
    const q = ARENA[id][g], x = D.x ? D.x[g] || 0 : 0;
    if (q.val[t] == null) return null;
    return { val: q.val[t], how: same(q.v, v) && same(q.w, w) && same(q.x, x) ? '시험장' : '다시 잼' };
  }
  if (ARENA_K[id]) return { val: v * (ARENA_K[id][t] || ARENA_K[id]._), how: '시험장' };
  if (NOMEAS[id] === 'def') return { val: v, how: '정의' };
  if (NOMEAS[id] === 'link') return { val: v * LINK_N, how: '판단' };
  if (NOMEAS[id] === 'calc') { const o = oldPer(id, g); return o && o[t] != null ? { val: o[t] * (D.v[g] ? v / D.v[g] : 1), how: '계산기' } : null; }
  const ms = M[t] && M[t][id];
  if (!ms) return null;
  const x0 = D.x ? D.x[g] || 0 : 0, all = Object.values(ms).filter((p) => same(p.x, x0));   // 셋째 수치가 다른 측정은 쓰지 않는다 (T39)
  if (!all.length) return null;
  // 쓸 점: 같은 둘째 수치의 잡음 적은 점 → (없으면) 같은 둘째 수치의 잡음 큰 점 → (없으면) 잡음 적은 점 전부
  const clean = all.filter((p) => !p.noisy), sameW = all.filter((p) => same(p.w, w));
  const pts = sameW.some((p) => !p.noisy) ? clean : sameW.length ? sameW : clean.length ? clean : all;
  const hit = pts.find((p) => same(p.v, v) && same(p.w, w));
  if (hit) return { val: hit.eq, how: '측정', m: hit };
  const noisyHit = all.find((p) => p.noisy && same(p.v, v) && same(p.w, w));
  // 옮기기 (같은 둘째 수치의 점을 먼저): 잰 두 점 사이는 값 ∝ 수치^k (두 점으로 k), 가장 낮게 잰 수치 밑은 비례(k 1),
  //   가장 높게 잰 수치 위는 위 두 점의 k (0.5~1.5 로 자름). 잰 점이 하나면 비례
  const okW = pts.filter((p) => same(p.w, w));
  const v00 = V0[id] || 0; v -= v00;
  const use = (okW.length ? okW : pts).filter((p) => p.v > v00).map((p) => (v00 ? Object.assign({}, p, { v: p.v - v00 }) : p)).sort((a, b) => a.v - b.v);
  if (!use.length || !(v > 0)) { const p0 = (okW.length ? okW : pts)[0]; return { val: p0.eq, how: '다시 잼', m: p0 }; }
  const kOf = (a, b) => (a.eq > 0 && b.eq > 0 && b.v > a.v * 1.01 ? Math.log(b.eq / a.eq) / Math.log(b.v / a.v) : 1);
  let base, k = 1;
  if (v <= use[0].v) base = use[0];
  else if (v >= use[use.length - 1].v) { base = use[use.length - 1]; if (use.length >= 2) k = Math.max(0.5, Math.min(1.5, kOf(use[use.length - 2], base))); }
  else { const i = use.findIndex((p) => p.v >= v); base = use[i - 1]; k = kOf(use[i - 1], use[i]); }
  return { val: base.eq * Math.pow(v / base.v, k), how: noisyHit && okW.length ? '잡음' : okW.length ? '옮김' : '다시 잼', m: base, k, nm: noisyHit };
}

/* ---------- 판정 ---------- */
function judgeItem(id, g, over) {   // over: { v, w } 로 수치를 바꿔 볼 때
  const D = defOf(id), kind = kindOf(id), ws = weaponsOf(id);
  const per = {};
  for (const t of ws) { const x = valueAt(id, g, t, over && over.v, over && over.w); if (x) per[t] = x; }
  const ts = Object.keys(per).sort((a, b) => per[b].val - per[a].val);
  if (!ts.length) return null;
  const best = ts[0], bv = per[best].val;
  const top = ts.slice(0, TOP).map((t) => per[t].val), mean = top.reduce((a, b) => a + b, 0) / top.length;
  const own = kind === 'aug' && D.for !== 'all';
  const d = own || !(bv > 0) ? 0 : 1 - Math.max(0, mean) / bv;
  const prem = 1 + PREM_K * d * d;
  const budget = GRADE_RATIO[g] * HERO[kind] * prem * opMul(id);
  const r = bv / budget;
  return { id, g, kind, per, best, bv, top: mean, d, prem, budget, r, flag: r > JUDGE_HI ? '강함' : r < JUDGE_LO ? '약함' : '', own, miss: ws.filter((t) => !per[t]) };
}
// 예산 1.0배가 되는 첫째 수치 (가장 잘 맞는 무기가 바뀌어도 따라감)
function solveV(id, g) {
  const D = defOf(id);
  let v = D.v[g]; if (!(v > 0)) return null;
  for (let i = 0; i < 30; i++) {
    const J = judgeItem(id, g, { v }); if (!J || !(J.r > 0)) return null;
    if (Math.abs(Math.log(J.r)) < 0.002) break;
    const k = (J.per[J.best] && J.per[J.best].k) || 1;
    v *= Math.pow(J.r, -1 / Math.max(0.3, k));
  }
  return v;
}

/* ---------- 리포트 ---------- */
const wid = (s) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - wid(s)));
const lpad = (s, n) => ' '.repeat(Math.max(0, n - wid(s))) + String(s);
const f1 = (x) => (x == null || isNaN(x) ? '-' : Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2));
const HOW = { 측정: '', 옮김: '~', 잡음: '!', '다시 잼': '?', 정의: '=', 계산기: 'c', 판단: 'j', 시험장: 'a' };
const ABBR = { blaster: '블래', shotgun: '샷건', laser: '레이', pulse: '펄스', mortar: '캐논', tesla: '스파', rail: '스나', acid: '애시', blade: '블레', drone: '드론', cloud: '스콜' };

function report() {
  const out = [], flags = [], remeasure = new Set();
  out.push('도형 디펜스 수치 대응표 (tools/ntable.js, T17n)');
  out.push(`생성: ${new Date().toISOString()}`);
  out.push('');
  out.push('[단위] 그 무기의 공격력 +1% = 1. 칸 = 그 무기에 달았을 때 "공격력 +몇 %어치" (평소 웨이브 측정, 시드 8).');
  out.push('  표시: (없음) 측정 그대로, ~ 지금 수치로 옮김(같은 무기의 잰 등급에서 값 ∝ 수치^k), ! 그 칸 측정은 잡음이 커서(값의 25% 넘게) 다른 등급 측정을 옮김, ? 둘째 수치가 측정 때와 달라 다시 잴 것, = 정의(공격력 그대로), c 예전 계산기, j 판단값(연결 증폭 = 수치 x 이은 블록 5개).');
  out.push(`  판정 = 가장 잘 맞는 무기 값 / 예산. 예산 = 등급 비 [${GRADE_RATIO.join(', ')}] x 영웅(파츠 ${HERO.part}, 증강 ${HERO.aug}) x 웃돈 x 운용 난이도.`);
  out.push(`  웃돈 = 1 + ${PREM_K} d², d = 1 - 상위 ${TOP}개 무기 평균 / 1등 (무기 전용 증강은 없음). ${JUDGE_LO}~${JUDGE_HI}배 밖이면 강함·약함. "1당" = 수치 1 당 공격력 %어치 (1등 무기).`);
  out.push('');
  out.push('[측정 자리] 무기마다 쓴 팀과 그 칸 공격력이 듣는 정도 c (가짜 +50% 의 팀 효과 / 그 칸 피해 몫, 1 = 제대로 들음)');
  for (const t of WEAPON_IDS) { const q = TEAMS[t]; out.push(`  ${pad(t, 8)} ${pad(SRC[t].team, 38)} 피해 몫 ${q ? (q.share * 100).toFixed(0) + '%' : '-'}  c ${q && q.c50 != null ? q.c50.toFixed(2) : '-'}`); }
  out.push('');
  const sec = (title, ids) => {
    out.push(`=== ${title} ===`);
    out.push('  ' + pad('항목', 22) + pad('등급', 6) + pad('수치', 10) + WEAPON_IDS.map((t) => lpad(ABBR[t], 7)).join('') + lpad('1등', 7) + lpad('상위3', 7) + lpad('웃돈', 6) + lpad('예산', 7) + lpad('비', 6) + '  판정' + '  ' + '1당' + '  제안');
    for (const id of ids) {
      const D = defOf(id);
      if (NOMEAS[id] === 'skip') continue;
      for (const g of gradesOf(D)) {
        const J = judgeItem(id, g); if (!J) { out.push('  ' + pad(`${id} ${D.name}`, 22) + pad(GR[g], 6) + '측정 없음'); continue; }
        const vs = D.w ? `${D.v[g]}/${D.w[g]}` : `${D.v[g]}`;
        for (const t in J.per) if (J.per[t].how === '다시 잼') remeasure.add(`${id}.${g}@${t}`);
        const cells = WEAPON_IDS.map((t) => (J.per[t] ? lpad(f1(J.per[t].val) + HOW[J.per[t].how], 7) : lpad('', 7))).join('');
        const sv = J.flag ? solveV(id, g) : null;
        const per1 = D.v[g] > 0 ? J.bv / D.v[g] : null;
        out.push('  ' + pad(`${id} ${D.name}`, 22) + pad(GR[g], 6) + pad(vs, 10) + cells + lpad(ABBR[J.best], 7) + lpad(f1(J.top), 7) + lpad(J.prem.toFixed(2), 6) + lpad(f1(J.budget), 7) + lpad(J.r.toFixed(2), 6) + '  ' + pad(J.flag, 4) + '  ' + pad(per1 != null ? f1(per1) : '-', 5) + (sv != null ? ' ' + f1(sv) : ''));
        if (J.flag) flags.push({ J, D, sv });
      }
    }
    out.push('');
  };
  // 대응 한눈에: 영웅(없으면 가장 가까운 등급)에서 첫째 수치 1 당 공격력 %어치 (1등 무기). 둘째 수치가 있는 항목은 둘을 합친 값을 첫째 수치로 나눈 것
  out.push('=== 대응 한눈에 (영웅 기준, 1등 무기에서 첫째 수치 1 당 공격력 %어치. 상위 3개 평균도) ===');
  const allIds = [...Core.WEAPON_PART_IDS, ...Object.keys(AUGS).filter((id) => AUGS[id].for !== 'base' && AUGS[id].pool !== false)];
  for (const id of allIds) {
    const D = defOf(id); if (NOMEAS[id] === 'skip') continue;
    const gs = gradesOf(D), g = gs.includes(2) ? 2 : gs[gs.length - 1];
    const J = judgeItem(id, g); if (!J || !(D.v[g] > 0)) continue;
    const desc = PARTS[id] ? Core.partDesc({ id, g }) : Core.augDesc({ id, g });
    out.push(`  ${pad(id + ' ' + D.name, 22)} ${pad(GR[g], 4)} ${lpad(f1(J.bv / D.v[g]), 6)} (${pad(ABBR[J.best], 4)}) 상위3 ${lpad(f1(J.top / D.v[g]), 6)}   ${String(desc).replace(/\s+/g, ' ')}`);
  }
  out.push('');
  sec('무기 파츠', Core.WEAPON_PART_IDS);
  sec('공용 증강', Object.keys(AUGS).filter((id) => AUGS[id].for === 'all' && AUGS[id].pool !== false));
  for (const t of WEAPON_IDS) sec(`${t} 전용 증강`, Object.keys(AUGS).filter((id) => AUGS[id].for === t && AUGS[id].pool !== false));
  out.push(`=== 예산 밖 (${JUDGE_LO}~${JUDGE_HI}배 밖 ${flags.length}개, 강함 ${flags.filter((q) => q.J.flag === '강함').length} 약함 ${flags.filter((q) => q.J.flag === '약함').length}) ===`);
  flags.sort((a, b) => b.J.r - a.J.r);
  for (const { J, D, sv } of flags) out.push(`  ${pad(J.id + ' ' + D.name, 22)} ${pad(GR[J.g], 4)} x${J.r.toFixed(2)} ${J.flag}  (${J.best}, 수치 ${D.v[J.g]} → 1.0배 ${sv != null ? f1(sv) : '-'})`);
  out.push('');
  out.push(`=== 다시 잴 것 (둘째 수치가 측정 때와 다름) ${remeasure.size}칸 ===`);
  out.push('  ' + [...remeasure].join(', '));
  return { text: out.join('\n') + '\n', flags, remeasure };
}

module.exports = { valueAt, judgeItem, solveV, M, TEAMS, SRC, weaponsOf };

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args[0] === 'item') {
    const id = args[1], D = defOf(id);
    if (!D) { console.error('모르는 항목: ' + id); process.exit(1); }
    for (const g of gradesOf(D)) {
      const J = judgeItem(id, g); if (!J) { console.log(`${GR[g]}: 측정 없음`); continue; }
      console.log(`${id} ${D.name} ${GR[g]} 수치 ${D.v[g]}${D.w ? '/' + D.w[g] : ''}: 1등 ${J.best} ${f1(J.bv)}, 상위3 ${f1(J.top)}, 웃돈 ${J.prem.toFixed(3)}, 예산 ${f1(J.budget)}, 비 ${J.r.toFixed(2)} ${J.flag}`);
      for (const t in J.per) { const x = J.per[t]; console.log(`   ${pad(t, 8)} ${lpad(f1(x.val), 7)} ${x.how}${x.m ? ` (잰 수치 ${x.m.v}${x.m.w != null ? '/' + x.m.w : ''} = ${f1(x.m.eq)}${x.m.sat ? ' 천장' : ''}, ${x.m.file})` : ''}${x.k && x.k !== 1 ? ` k ${x.k.toFixed(2)}` : ''}`); }
    }
  } else {
    const R = report();
    fs.writeFileSync(path.join(__dirname, 'ntable_report.txt'), R.text);
    console.log(R.text.split('\n').filter((l) => l.startsWith('===')).join('\n'));
    console.log('저장: tools/ntable_report.txt');
  }
}
