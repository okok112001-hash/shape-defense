// 파츠·증강 추천 표 (T13g, 증강은 2026-12-13): 무기 파츠·공용 증강마다 "잘 맞는 무기"를 무기별 값으로 뽑는다.
//   T17n 부터 값은 수치 대응표(tools/ntable.js, 측정)의 "그 무기 공격력 %어치". 측정이 없는 칸(냉각수 탱크·발화 장치·채굴 칩)만 tools/value.js.
//   node tools/part_fit.js            표를 보이고 tools/part_fit.txt 에 남긴다
//   node tools/part_fit.js --write    src/core.js 의 PART_FIT 블록을 새 표로 바꾼다 (수치를 바꾼 뒤)
//   node tools/part_fit.js --check    core 의 표가 지금 계산과 같은지 본다 (다르면 종료 코드 1)
// 규칙: 영웅 등급(영웅이 없으면 가장 가까운 등급)의 종합 가치 v(무기)로
//   - 가장 높은 값 mx 가 0 이하면 추천 없음
//   - 가장 낮은 값이 mx x FIT_FLAT 이상이면 추천 없음 (어디에 달아도 비슷)
//   - v >= mx x FIT_HI 이고 0 보다 큰 무기를 추천
//   - 추천이 후보의 FIT_MANY 이상이면 추천 없음 (거의 어디든 맞아 가려 주는 것이 없음)
//   후보 무기는 달 수 있는 무기(ws), 범위 무기 전용 파츠(area)면 범위 무기만, 아니면 8종 모두. 기지 파츠·코어 증폭기·판 파츠는 뺀다.
'use strict';
const path = require('path');
const fs = require('fs');
const V = require('./value.js');
const { Core, P, partVal, measK } = V;
const { PARTS, AUGS, WEAPONS, WEAPON_IDS, GRADES } = Core;
const NT = require('./ntable.js');
const FIT_HI = 0.75, FIT_FLAT = 0.5, FIT_MANY = 0.75;
const AREA_W = WEAPON_IDS.filter((t) => WEAPONS[t].cap && !WEAPONS[t].capSk);   // value.js 와 같은 범위 무기
const CORE = path.join(__dirname, '..', 'src', 'core.js');
const A = '// PART_FIT 시작', Z = '// PART_FIT 끝';
const AA = '// AUG_FIT 시작', AZ = '// AUG_FIT 끝';
const KA = '// PART_PICK 시작', KZ = '// PART_PICK 끝';
// 무기를 정해 두고 고르는 창 (증강 고르기 AUG_FIT, 대장간 파츠 고르기 PART_PICK. T71, 사용자 2026-12-23: 같은 등급이면 따봉이 뜬 쪽이 더 세야 한다)
//   값 / 그 등급의 기본 예산(웃돈·운용 난이도 없이)을 등급마다 내어 PICK 이상이면 추천. 측정 오차로 들쭉날쭉하지 않게 등급 사이에서 한 번만 바뀔 수 있고(예: 전설에서만),
//   바뀌는 데 벌점 SW 가 있어 뚜렷할 때만 갈린다 (사용자 2026-12-25: 캐논의 사거리 확장은 전설에서만 셈). 뒤집힘 검사는 tools/fit_check.js
const PICK = 0.9, SW = 0.08;
// n = [[등급, 예산 비]…] → 켜는 등급들. 어긋나는 등급마다 |비 - PICK|, 등급에 따라 갈리면 SW 를 더해 가장 작은 모양
function onGrades(n) {
  const c = [[() => true, 0], [() => false, 0]];
  for (let i = 1; i < n.length; i++) c.push([(j) => j >= i, SW], [(j) => j < i, SW]);
  let best = null;
  for (const [f, w] of c) { const e = n.reduce((a, [, x], j) => a + (f(j) !== (x >= PICK) ? Math.abs(x - PICK) : 0), w); if (!best || e < best[0] - 1e-9) best = [e, f]; }
  return n.filter((_, j) => best[1](j)).map(([g]) => g);
}
const FC = require('./fit_check.js');
function pick(kind) {
  const TB = kind === 'aug' ? AUGS : PARTS, Vt = FC.table(kind), fit = {}, rows = [];
  const ids = [...new Set(Object.values(Vt).flatMap((o) => Object.keys(o)))];
  for (const id of ids) {
    const val = {}, on = {}, p = [];
    for (const t of WEAPON_IDS) {
      const a = Vt[t][id]; if (!a) continue;
      const b = a.map((x, g) => [g, x == null ? null : x / FC.GRADE_RATIO[g] / FC.HERO[kind]]).filter((q) => q[1] != null);
      val[t] = b.reduce((x, y) => x + y[1], 0) / b.length; on[t] = onGrades(b);
      if (on[t].length) p.push(on[t].length === b.length ? t : t + ':' + on[t].join(''));
    }
    if (p.length) fit[id] = p;
    rows.push({ id, val, pick: p, name: TB[id].name });
  }
  return { rows, fit };
}

function build() {
  const rows = [], fit = {}, TB = PARTS;
  for (const id of Object.keys(TB)) {
    const D = TB[id];
    {
      if (D.base || D.sp) continue;   // 특별 파츠(T18)는 추천하지 않는다
      if (id === 'core' || D.board) continue;   // 코어 증폭기(공명형)는 옆 칸을 키워 단 무기와 상관없음, 판 파츠(연결 증폭)는 이은 블록 수에만 달림 (T33c2)
    }
    const g = Math.min(D.max != null ? D.max : 3, Math.max(2, D.min || 0));
    const cands = D.ws ? D.ws.slice() : D.area ? AREA_W : WEAPON_IDS;   // ws: 그 무기들에만 달 수 있다 (T33c)
    const val = {}; for (const t of WEAPON_IDS) {
      const x = NT.valueAt(id, g, t);   // 대응표 (공격력 %어치)
      if (x && x.how !== '계산기') { val[t] = x.val / 100; continue; }
      const e = partVal(id, g, t, P), m = measK(id, t, g, e, P); val[t] = m ? m.val : e.all;   // 측정이 없으면 예전 계산기 (T17m 보정)
    }
    const vs = cands.map((t) => val[t]), mx = Math.max(...vs), lo = Math.min(...vs);
    let pick = [], why;
    if (!(mx > 0.02)) why = '가치 없음';   // 채굴처럼 화력이 아닌 것은 측정 흔들림(1%쯤)뿐이라 뺀다
    else if (lo >= mx * FIT_FLAT) why = '어디나 비슷';
    else {
      pick = cands.filter((t) => val[t] > 0 && val[t] >= mx * FIT_HI);
      if (pick.length >= cands.length * FIT_MANY) { why = `거의 어디나 (${pick.length}/${cands.length})`; pick = []; }
    }
    if (pick.length) fit[id] = pick;
    rows.push({ id, g, val, cands, pick, why });
  }
  return { rows, fit };
}
const fitText = (fit, nm) => `const ${nm} = {\n` + Object.keys(fit).map((id) => `  ${id}: [${fit[id].map((t) => `'${t}'`).join(', ')}],`).join('\n') + '\n};';

const PB = build(), AB = pick('aug'), KB = pick('part');
const pad = (s, n) => { s = String(s); const w = [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0); return s + ' '.repeat(Math.max(0, n - w)); };
const lpad = (s, n) => ' '.repeat(Math.max(0, n - String(s).length)) + s;
const o = [];
o.push(`파츠 추천 표 (tools/part_fit.js). 어느 무기에 달까 (PART_FIT). 칸 = 영웅 등급(없으면 가까운 등급)의 종합 가치 %, * = 추천, ( ) = 후보 밖(범위 무기 전용)`);
o.push(`규칙: 가장 높은 값의 ${FIT_HI}배 이상 추천, 가장 낮은 값이 ${FIT_FLAT}배 이상이면 없음, 추천이 후보의 ${FIT_MANY} 이상이면 없음`);
for (const [nm, B, TB] of [['파츠', PB, PARTS]]) {
  o.push('', pad(nm, 26) + pad('등급', 5) + WEAPON_IDS.map((t) => lpad(t.slice(0, 6), 8)).join('') + '   추천');
  for (const r of B.rows) {
    const cells = WEAPON_IDS.map((t) => { const v = Math.round(r.val[t] * 100), s = r.cands.includes(t) ? `${v}${r.pick.includes(t) ? '*' : ' '}` : `(${v})`; return lpad(s, 8); }).join('');
    o.push(pad(`${r.id} ${TB[r.id].name}`, 26) + pad(GRADES[r.g], 5) + cells + '   ' + (r.pick.length ? r.pick.map((t) => WEAPONS[t].name).join(', ') : `- (${r.why})`));
  }
}
o.push('', `이 무기에 무엇을 달까 (증강 AUG_FIT, 파츠 PART_PICK). 칸 = 그 등급 기본 예산의 몇 % (등급 평균), * = 추천, *3 = 그 등급에서만 (0 일반 ~ 3 전설)`);
for (const [nm, B] of [['증강', AB], ['파츠', KB]]) {
  o.push('', pad(nm, 26) + WEAPON_IDS.map((t) => lpad(t.slice(0, 6), 8)).join(''));
  for (const r of B.rows) o.push(pad(`${r.id} ${r.name}`, 26) + WEAPON_IDS.map((t) => lpad(r.val[t] == null ? '' : Math.round(r.val[t] * 100) + (r.pick.includes(t) ? '*' : (r.pick.find((x) => x.startsWith(t + ':')) || ': ').replace(/^.*:/, (m) => (r.pick.some((x) => x.startsWith(t + ':')) ? '*' : ''))), 8)).join(''));
}
const txt = o.join('\n') + '\n';

const args = process.argv.slice(2);
let src = fs.readFileSync(CORE, 'utf8');
const nl = src.includes('\r\n') ? '\r\n' : '\n';
let same = true;
const blocks = [[A, Z, 'PART_FIT', PB.fit], [AA, AZ, 'AUG_FIT', AB.fit], [KA, KZ, 'PART_PICK', KB.fit]];
for (const [a, z, nm, fit] of blocks) {
  const i0 = src.indexOf(a), i1 = src.indexOf(z);
  if (i0 < 0 || i1 < i0) { console.error(`src/core.js 에 ${nm} 표시 줄이 없습니다`); process.exit(1); }
  const body = fitText(fit, nm).replace(/\n/g, nl), cur = src.slice(src.indexOf(nl, i0) + nl.length, i1).replace(/\s+$/, '');
  if (cur !== body) { same = false; src = src.slice(0, src.indexOf(nl, i0) + nl.length) + body + nl + src.slice(i1); }
}
if (args.includes('--check')) {
  console.log(same ? 'PART_FIT·AUG_FIT·PART_PICK 이 지금 계산과 같습니다' : 'PART_FIT·AUG_FIT·PART_PICK 이 지금 계산과 다릅니다. node tools/part_fit.js --write');
  process.exit(same ? 0 : 1);
}
process.stdout.write(txt);
fs.writeFileSync(path.join(__dirname, 'part_fit.txt'), txt);
if (args.includes('--write')) {
  if (same) console.log('\nPART_FIT·AUG_FIT·PART_PICK 그대로 (바뀐 것 없음)');
  else { fs.writeFileSync(CORE, src); console.log('\nsrc/core.js 의 PART_FIT·AUG_FIT·PART_PICK 을 바꿨습니다'); }
} else console.log(same ? '\ncore 의 표와 같음' : '\ncore 의 표와 다름 (--write 로 바꿈)');
