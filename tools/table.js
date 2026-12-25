// 전체 수치 표 (T17p): 파츠·증강·기지 항목·진화 스킬의 등급별 수치, 겹침 규칙, 계산기 판정 비, 상태이상 규칙을 한 페이지로.
//   node tools/table.js   -> next/table.html (배포 주소/next/table.html 에서 휴대폰으로 본다. 루트의 것은 개편 전 게임)
// 겹침 규칙(더함/큰 값/작은 값/곱/나중 것)은 항목의 ap 를 빈 능력치에 두 번 적용해 자동으로 판별한다(손으로 적지 않는다).
// 판정 비: 무기 파츠·증강은 수치 대응표(tools/ntable.js, 측정. T17n), 기지 항목·스킬은 tools/value.js 의 buildTables (value_report.txt 와 같은 값).
const fs = require('fs');
const path = require('path');
const V = require('./value.js');
const Core = V.Core;
const { PARTS, AUGS, WEAPONS, WEAPON_IDS, SKILLS } = Core;
const GR = ['일반', '희귀', '영웅', '전설'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const wn = (t) => (WEAPONS[t] ? WEAPONS[t].name : t);
const gOk = (D, g) => g >= D.min && g <= (D.max != null ? D.max : 3);
const val = (D, g) => [D.v[g], D.w ? D.w[g] : undefined];

/* ---------- 빈 능력치 (무기, 기지) ---------- */
Core.seed(1); Core.newGame(600, 'pipe');
const S = Core.S, W0 = S.slots[0];
function blank(base) {
  let s;
  if (base) { const b = S.base, sv = [b.parts, b.augs]; b.parts = []; b.augs = []; b._s = null; s = Object.assign({}, Core.bstats()); b.parts = sv[0]; b.augs = sv[1]; b._s = null; }
  else { const sv = [W0.parts, W0.augs]; W0.parts = []; W0.augs = []; W0._s = null; s = Object.assign({}, Core.stats(W0)); W0.parts = sv[0]; W0.augs = sv[1]; W0._s = null; }
  for (const k in s) if (typeof s[k] !== 'number') delete s[k];
  return s;
}
const B0 = { w: blank(false), b: blank(true) };

/* ---------- 겹침 규칙 자동 판별 ---------- */
// add: 두 번 달면 두 배 / max: 큰 값 하나 / min: 작은 값 하나 / last: 나중에 단 것 / mul: 남는 몫끼리 곱 (정화 필터)
function rules(D, base) {
  const gs = [0, 1, 2, 3].filter((g) => gOk(D, g)), hi = gs[gs.length - 1], lo = gs[0], b0 = base ? B0.b : B0.w;
  const run = (...g) => { const s = Object.assign({}, b0); for (const x of g) D.ap(s, ...val(D, x)); return s; };
  const one = run(hi), two = run(hi, hi), hl = run(hi, lo), lh = run(lo, hi), out = {};
  for (const k in one) {
    if (one[k] === b0[k]) continue;
    const d1 = one[k] - b0[k], d2 = two[k] - b0[k];
    let r;
    if (Math.abs(d2 - 2 * d1) < 1e-9) r = 'add';
    else if (Math.abs(d2 - d1) < 1e-9) r = hl[k] !== lh[k] ? 'last' : lo === hi ? 'max' : Math.abs(hl[k] - one[k]) < 1e-9 ? 'max' : 'min';
    else r = 'mul';
    if (D === PARTS.bfreeze && k === 'wave') r = 'freq';   // 간격: 빈도(1/간격)를 더함 (2026-12-16)
    if (D === PARTS.bbomb) r = k === 'bombCd' ? 'freq' : 'fix';   // 발동 체력은 모든 등급 같은 값
    if (D === PARTS.filter) r = 'mul';     // 1 - (1-a)(1-b): 첫 판별은 전설 100% 에서 포화라 큰 값으로 보인다
    if (D.one) r = 'one';                  // 한 무기에 하나만 달 수 있음 (T17q: 도박사의 주사위)
    if (D === PARTS.barrier) r = 'each';   // 비상 방벽은 여러 개면 하나씩 따로 쓰인다 (막을 때마다 하나 사라짐)
    out[k] = { r, d: d1 };
  }
  return out;
}
const RULE_KO = { add: '더함', max: '큰 값 하나', min: '작은 값 하나', last: '나중 것', mul: '남는 몫끼리 곱', each: '하나씩 따로', one: '무기마다 하나', freq: '빈도 더함(간격 줄어듦)', fix: '같은 값' };
const KEY_KO = {
  dmgM: '공격력 깎임(따로 곱)', rateM: '공격 속도 깎임(따로 곱)', rangeM: '사거리·피해 범위 깎임(따로 곱)', bossM: '보스 피해 배수(따로 곱)', mobM: '일반 적 피해 배수(따로 곱)', jam: '보스 능력 간격',
  dmgPct: '공격력', ratePct: '공격 속도', crit: '치명타 확률', critDmg: '치명타 피해', rangePct: '사거리·피해 범위', bossPct: '보스 피해', mobPct: '일반 적 피해', goldPct: '처치 재화',
  execPct: '처형', firstPct: '선제', dbl: '즉시 한 번 더', farPct: '먼 적 피해', slow: '둔화', burn: '화상', frzAmp: '얼림 시간 키움', burnAmp: '화상 키움', ign: '화상(발화)', gamble: '주사위 최대', ramp: '과열 최대', spread: '최대 타격 수', nolimit: '제한 해제',
  shield: '받는 피해 감소', hpPct: '기지 최대 체력', dmgAll: '모든 무기 공격력', regenPct: '초당 회복', goldAll: '재화', heal: '처치 회복 확률', bossHeal: '보스 처치 회복', nearSlow: '기지 앞 둔화',
  luck: '강화 성공률', save: '강화 비용 아낌 확률', rangeAll: '모든 무기 사거리·피해 범위', revive: '부활 회복', pipeStep: '이음당 공속', mold: '황금 블록', moldD: '황금 블록 공격력',
  pipeFree: '더 이은 것으로 치는 블록 수', blkCut: '보스 블록 지속 감소', shots: '추가 탄', shotMul: '추가 탄 피해', splash: '폭발', lanes: '레인', knock: '밀치기', closePct: '근접 피해', pierce: '관통', pk: '관통 뒤 피해',
  third: '3번째 발사', lens: '집광', areaPct: '피해 범위', cluster: '소형 폭발 수', clusterD: '소형 폭발 피해', pool: '화염 지대', chain: '연쇄', stun: '기절 확률', chainGrow: '연쇄 증가',
  deathBoom: '처치 폭발', split: '분열 탄 수', splitD: '분열 탄 피해', freeze: '얼림 확률', orbit: '궤도 포격', shrap: '파편 수', multi: '첫 표적 수', multiD: '추가 연쇄 피해',
  vuln: '취약', vulnT: '취약 시간', through: '관통 저격', twin: '이중 저격', aVuln: '부식 겹 세기', aSlow: '산에 맞은 적 둔화', aMulti: '산성 방울 수',
  dmgRed: '받는 피해 감소(장갑)', turret: '포탑', shock: '충격 방벽', fence: '울타리', wave: '빙결 간격', bomb: '폭격 문턱', bombCd: '폭격 간격', vein: '이음당 공격력',
};
const ITEMS = [];   // {kind: 'p'|'a', id, D, base, rules}
for (const id in PARTS) ITEMS.push({ kind: 'p', id, D: PARTS[id], base: !!PARTS[id].base, rules: rules(PARTS[id], !!PARTS[id].base) });
for (const id in AUGS) ITEMS.push({ kind: 'a', id, D: AUGS[id], base: AUGS[id].for === 'base', rules: rules(AUGS[id], AUGS[id].for === 'base') });
const ITEM = {}; for (const it of ITEMS) ITEM[it.id] = it;

/* ---------- 상한: 한 무기(기지)에 모을 수 있는 최대 합 ---------- */
// 파츠는 같은 파츠를 여러 칸에 달 수 있다(무기 3칸, 기지 4칸). 증강은 같은 증강을 두 번 고를 수 없다(칸 3개, 고르면 등급만 바뀜)
function maxSum(key, base) {
  const b0 = (base ? B0.b : B0.w)[key];
  const contrib = (it) => { if (it.base !== base || !it.rules[key]) return 0; const D = it.D, g = D.max != null ? D.max : 3; const s = Object.assign({}, base ? B0.b : B0.w); D.ap(s, ...val(D, g)); return s[key] - b0; };
  const ts = base ? ['base'] : WEAPON_IDS;
  let best = null;
  for (const t of ts) {
    const ps = ITEMS.filter((it) => it.kind === 'p' && (base || !it.D.area || WEAPONS[t].cap)).map((it) => ({ id: it.id, v: contrib(it) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    const as = ITEMS.filter((it) => it.kind === 'a' && (base ? it.base : it.D.for === 'all' || it.D.for === t)).map((it) => ({ id: it.id, v: contrib(it) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 3);
    const nP = base ? 4 : 3, mul = ps.length && ITEM[ps[0].id].rules[key].r === 'mul';   // 남는 몫끼리 곱하는 수치 (방패 발생기, T17q)
    const sum = mul ? 1 - (1 - b0) * Math.pow(1 - ps[0].v, nP) * as.reduce((a, x) => a * (1 - x.v), 1) : b0 + (ps.length ? ps[0].v * nP : 0) + as.reduce((a, x) => a + x.v, 0);
    if (!best || sum > best.sum) best = { t, sum, p: ps[0], nP, as };
  }
  return best;
}
const CAPS = [
  { key: 'crit', cap: 1, base: false, txt: '치명타 확률', how: '더하고 100%에서 자름 (기본 10%)' },
  { key: 'dbl', cap: 1, base: false, txt: '이중 장전기 (즉시 한 번 더)', how: '더함. 100%가 넘으면 늘 한 번 더라 남는 몫은 버려짐' },
  { key: 'shield', cap: 0.6, base: true, txt: '방패 발생기 (받는 피해 감소)', how: '남는 몫끼리 곱하고 60%에서 자름 (강화 장갑의 감소는 따로 곱함, T17q)' },
  { key: 'save', cap: 1, base: true, txt: '절약 회로 (조각 아낌)', how: '더함. 100% 넘으면 남음' },
];

/* ---------- 계산기 표 ---------- */
const T = V.buildTables();
const pct = (v) => (v == null || isNaN(v) ? '-' : (v >= 0 ? '+' : '') + Math.round(v * 100));
const fmt = (x) => (x == null ? '' : +(+x).toFixed(3) + '');
function judgeCell(v, budget) {
  const j = V.judge(v, budget), cls = j.flag === '강함' ? 'hi' : j.flag === '약함' ? 'lo' : 'ok';
  return { r: j.r, cls };
}
const NT = require('./ntable.js');
function ntCell(id, g) {   // 대응표 판정 (T17n): 비 = 가장 잘 맞는 무기 값 / 예산
  const J = NT.judgeItem(id, g); if (!J) return { note: '측정 없음' };
  return { r: J.r, cls: J.flag === '강함' ? 'hi' : J.flag === '약함' ? 'lo' : 'ok', best: J.best };
}
function ruleChips(it) {
  return Object.entries(it.rules).filter(([k]) => k !== 'vulnT').map(([k, x]) => `<span class="chip ${x.r}">${esc(KEY_KO[k] || k)} · ${RULE_KO[x.r]}</span>`).join('');
}
function gradeCells(D, f) {   // f(g) -> {num, r, cls, note}
  let h = '';
  for (let g = 0; g < 4; g++) {
    if (!gOk(D, g)) { h += '<td class="na">–</td>'; continue; }
    const x = f(g), vw = val(D, g);
    h += `<td class="${x.cls || ''}"><b class="g${g}">${fmt(vw[0])}${vw[1] != null && D.w ? ' / ' + fmt(vw[1]) : ''}</b>` + (x.r != null ? `<i>${x.r.toFixed(2)}</i>` : '') + (x.note ? `<s>${esc(x.note)}</s>` : '') + '</td>';
  }
  return h;
}
const descOf = (D) => { const g = D.max != null ? D.max : 3; return D.d(...val(D, g)); };
const head = '<tr><th>항목</th><th class="g0">일반</th><th class="g1">희귀</th><th class="g2">영웅</th><th class="g3">전설</th></tr>';
const counts = { hi: 0, lo: 0, ok: 0 };
const cnt = (c) => { if (c && c.cls) counts[c.cls]++; return c; };

function partRows() {
  let h = '';
  for (const r of T.parts) {
    const it = ITEM[r.id], D = it.D;
    const cells = gradeCells(D, (g) => {
      const x = r.g[g];
      if (r.id === 'gold') return { note: '재화' };
      const c = cnt(ntCell(r.id, g));
      return Object.assign(c, { note: c.best ? wn(c.best) : c.note });
    });
    h += `<tr><td class="nm"><b>${esc(D.name)}</b>${V.TRADE[r.id] ? '<em>거래형</em>' : ''}${D.area ? '<em>범위 무기</em>' : ''}<small>${esc(descOf(D))}</small>${ruleChips(it)}</td>${cells}</tr>`;
  }
  return h;
}
function augRows(filter) {
  let h = '';
  for (const r of T.augs) {
    if (!filter(r)) continue;
    const it = ITEM[r.id], D = it.D;
    const cells = gradeCells(D, (g) => {
      const c = cnt(ntCell(r.id, g));
      return Object.assign(c, { note: r.for === 'all' && c.best ? wn(c.best) : c.note || '' });
    });
    h += `<tr><td class="nm"><b>${esc(D.name)}</b><small>${esc(descOf(D))}</small>${ruleChips(it)}</td>${cells}</tr>`;
  }
  return h;
}
function baseRows(kind) {
  let h = '';
  for (const r of T.base) {
    if (r.kind !== kind) continue;
    const D = kind === 'part' ? PARTS[r.id] : AUGS[r.id], it = ITEM[r.id], hero = T['base' + kind + 'Hero'];
    const cells = gradeCells(D, (g) => { const x = r.g[g], c = cnt(judgeCell(x.tot / 100, V.GRADE_RATIO[g] * hero)); return Object.assign(c, { note: x.mk ? '측정' : '' }); });
    h += `<tr><td class="nm"><b>${esc(D.name)}</b>${D.board ? '<em>판</em>' : ''}<small>${esc(descOf(D))}</small>${ruleChips(it)}</td>${cells}</tr>`;
  }
  return h;
}
function skillSec() {
  let h = '';
  const sk = {}; for (const s of T.skills) sk[s.id] = s;
  const tg = (R, lo, hi) => (R < lo ? 'lo' : R > hi ? 'hi' : 'ok');
  for (const t of WEAPON_IDS) {
    h += `<h3>${esc(wn(t))}</h3><table class="sk"><tr><th>줄 · 노드</th><th>1랭크</th><th>다 찍음</th></tr>`;
    SKILLS[t].br.forEach((ln, l) => {
      const s = sk[`${t}.${l}`], Rr = 1 + s.root.wave, Rf = 1 + s.full.wave;
      h += `<tr class="ln"><td colspan="3"><b>${esc(ln.name)}</b> <span class="mut">배율 ${s.sc == null ? '-' : s.sc}</span> · 뿌리만 R <span class="${tg(Rr, 1.3, 1.7)}">${Rr.toFixed(2)}</span> · 완성 R <span class="${tg(Rf, 2.5, 3.5)}">${Rf.toFixed(2)}</span> <span class="mut">(잘 맞을 때 ${(1 + s.full.hi).toFixed(2)})</span></td></tr>`;
      ln.nodes.forEach((n, i) => {
        h += `<tr><td class="nm"><b>${esc(n.nw.name)}</b><small>${['뿌리', '상위', '궁극'][i]} · 최대 ${n.max}랭크${i === 2 ? ' · 3점' : ''}</small></td><td><small>${esc(n.nw.d(1, n.sc))}</small></td><td><small>${n.max > 1 ? esc(n.nw.d(n.max, n.sc)) : '–'}</small></td></tr>`;
      });
    });
    h += '</table>';
  }
  return h;
}

/* ---------- 겹침·상한 절 ---------- */
function capSec() {
  let h = '<table class="rule"><tr><th>수치</th><th>겹치는 방식</th><th>한 무기 최대 합</th></tr>';
  for (const c of CAPS) {
    const m = maxSum(c.key, c.base);
    const parts = m.p ? `${ITEM[m.p.id].D.name} 전설 x${m.nP}` : '';
    const augs = m.as.map((x) => ITEM[x.id].D.name).join(', ');
    const over = m.sum > c.cap + 1e-9;
    h += `<tr><td><b>${esc(c.txt)}</b></td><td>${esc(c.how)}</td><td class="${over ? 'hi' : ''}"><b>${Math.round(m.sum * 100)}%</b>${over ? ` <span>(${Math.round((m.sum - c.cap) * 100)}%p 버려짐)</span>` : ''}<small>${esc([c.base ? '' : wn(m.t), parts, augs].filter(Boolean).join(' · '))}</small></td></tr>`;
  }
  // 사거리: 무기 사거리 x (1 + 합) 이 전장 끝(1)을 넘으면 사거리는 더 안 늘고 범위(폭발·파동·튀는 산·연쇄 거리)만 늘어남
  const rw = WEAPON_IDS.filter((t) => WEAPONS[t].range > 0 && WEAPONS[t].range < 1).map((t) => `${wn(t)} +${Math.round((1 / WEAPONS[t].range - 1) * 100)}%`);
  const r1 = WEAPON_IDS.filter((t) => WEAPONS[t].range >= 1).map(wn);
  h += `<tr><td><b>사거리</b></td><td>더함. 전장 끝까지만 닿음. 넘친 몫은 사거리에는 버려지고 피해 범위(폭발·파동·튀는 산·연쇄 거리)에만 듦</td><td>사거리가 끝에 닿는 합: ${esc(rw.join(', '))}<small>${esc(r1.join('·'))}는 처음부터 끝까지 닿아 사거리 몫은 0</small></td></tr>`;
  h += '<tr><td><b>레인</b></td><td>더함. 모든 레인이면 끝</td><td><small>유도탄·광각 산탄·광역 방전</small></td></tr>';
  h += '<tr><td><b>하한</b></td><td>공격력 합 −80%, 공격 속도 합 −60%, 사거리·피해 범위 합 −60% 아래로 안 내려감</td><td><small>천칭으로만 깎임. 거래형 파츠의 깎임은 이 합에 섞지 않고 따로 곱함</small></td></tr>';
  h += '</table>';
  // 큰 값 하나만 남는 수치: 한 무기에 함께 달 수 있는 항목
  h += '<h3>한 무기 안에서 큰 값 하나만 남는 수치</h3><p class="mut">같은 파츠를 여러 칸에 달거나, 아래 항목끼리 함께 달면 가장 큰 값 하나만 듭니다. 나머지는 버려집니다.</p><table class="rule"><tr><th>수치</th><th>항목 (같이 달 수 있는 무기)</th></tr>';
  const keys = {};
  for (const it of ITEMS) for (const [k, x] of Object.entries(it.rules)) if (!['add', 'mul', 'each', 'one', 'freq', 'fix'].includes(x.r) && k !== 'vulnT') (keys[k] = keys[k] || []).push(it);
  const lone = []; let nMeet = 0;
  // 같은 무기에 함께 달 수 있는가: 파츠(같은 것 여러 칸), 공용 증강, 같은 무기의 증강 둘, 기지 파츠
  const meet = (L) => L.some((it) => it.kind === 'p' && !it.D.one) || L.length > 1 && L.some((it) => it.D.for === 'all') || new Set(L.map((it) => it.D.for)).size < L.length;
  for (const k in keys) {
    const L = keys[k];
    const where = (it) => (it.base ? '기지' : it.kind === 'p' ? '모든 무기' : it.D.for === 'all' ? '모든 무기' : wn(it.D.for));
    if (!meet(L)) { lone.push(`${KEY_KO[k] || k}(${L.map((it) => it.D.name).join('·')})`); continue; }
    nMeet++;
    h += `<tr><td><b>${esc(KEY_KO[k] || k)}</b><small>${RULE_KO[L[0].rules[k].r]}</small></td><td>${L.map((it) => `${esc(it.D.name)} <span class="mut">(${esc(where(it))})</span>`).join(', ')}${L.some((it) => it.kind === 'p') ? '<small>파츠는 같은 것을 여러 칸에 달아도 하나만 듦</small>' : ''}</td></tr>`;
  }
  if (!nMeet) h += '<tr><td colspan="2">없음 (T17q: 상태이상은 증강·스킬에서만, 같은 파츠가 겹치지 않는 것은 무기마다 하나)</td></tr>';
  h += '</table>';
  h += `<p class="mut">큰 값(작은 값) 규칙이지만 한 무기에 둘이 모일 수 없어 버려질 일이 없는 것: ${esc(lone.join(', '))}. 같은 증강은 다시 고르면 등급만 바뀝니다.</p>`;
  return h;
}
// 적에게 걸리는 상태이상 (src/core.js 의 hit, dot, 적 이동에서 읽은 규칙)
const STATUS = [
  ['둔화', '무기마다 따로 시간을 재고, 여러 무기의 둔화는 남는 속도끼리 곱함(50%와 50%면 75%, 100%에 안 닿음). 같은 무기는 센 값 하나. 보스는 절반. 감속 철조망(기지 앞)은 이것과 따로 곱함. 끈적한 산·용융선·냉동 광선(보스)·빙결 파동(보스)도 같은 방식. 냉각수 탱크는 둔화를 새로 주지 않고 그 무기의 둔화를 (1+v)번 겹친 만큼 키움', '냉각탄, 빙결장, 정전기장, 끈적한 산, 긴 열기 / 냉각수 탱크(키움)'],
  ['화상', '무기마다 따로 쌓아 더함(같은 무기는 센 값 하나, 시간은 3초로 다시 참). 피해 기록은 건 무기로. 화염 산탄의 불도 따로. 발화 장치는 화상을 새로 주지 않고 그 무기의 화상·화염 피해를 키움', '잔열, 화염 산탄, 화염 지대 / 발화 장치(키움)'],
  ['기절·얼림', '같은 칸을 씀. 남은 시간 중 긴 것 하나(겹쳐서 늘지 않음). 보스는 안 걸림(냉동 광선·빙결 파동은 보스에게 40% 둔화)', '감전, 충격 마비, 냉동 광선, 빙결 파동, 묵직한 탄, 구전 폭발'],
  ['기절 확률', '맞을 때마다 따로 굴림. 한 무기에 둘이 모이지 않음', '감전, 충격 마비'],
  ['취약', '무기마다 따로 시간을 재고 더함(같은 무기는 센 값 하나)', '표식, 약화(역장)'],
  ['부식 겹', '산성 방울에 맞으면 쌓임(최대 5겹). 애시드가 여럿이어도 겹은 하나. 취약과는 곱함', '애시드, 부식액'],
  ['밀치기', '맞을 때마다 세기만큼 밀림(합). 보스 제외', '충격탄, 파동 밀치기, 슬러그탄, 충격파'],
];
function statusSec() {
  return '<table class="rule"><tr><th>상태</th><th>규칙</th></tr>' + STATUS.map(([a, b, c]) => `<tr><td><b>${a}</b></td><td>${esc(b)}<small>${esc(c)}</small></td></tr>`).join('') + '</table>' +
    '<p class="mut">피해 배수는 모두 곱합니다: 치명타 x 주사위 x 먼 적 x 보스(일반 적) x 처형 x 선제 x 근접 x 취약 x 부식 x 천칭 x 황금 블록.</p>';
}

/* ---------- 페이지 ---------- */
const stamp = new Date().toISOString().slice(0, 10);
const body = `
<header><h1>도형 디펜스 수치 표</h1><p class="mut">${stamp} · src/core.js · tools/ntable.js · tools/value.js 에서 자동 생성 (node tools/table.js)</p></header>
<nav><a href="#rule">겹침·상한</a><a href="#status">상태이상</a><a href="#part">무기 파츠</a><a href="#aug">증강</a><a href="#base">기지</a><a href="#skill">스킬</a></nav>
<section class="how"><b>읽는 법</b> 칸의 굵은 숫자 = 등급별 수치(둘째 수치는 / 뒤), 작은 숫자 = 판정 비(값 / 예산). <span class="hi pill">1.1 넘음 강함</span> <span class="lo pill">0.9 밑 약함</span>.
판정은 평소 웨이브 하나 기준. 무기 파츠·증강은 측정(수치 대응표: 그 무기 공격력 몇 %어치, 가장 잘 맞는 무기 = 칸 아래 이름, 측정 흔들림 약 ±10%), 기지 항목·스킬은 계산기('측정' = 측정으로 보정한 값).
항목을 하나씩 따로 재므로 아래의 겹침 손실은 판정에 들지 않습니다. 이름 아래 칩 = 그 항목의 수치가 같은 무기 안에서 겹치는 방식.
<br><b>판정 합계</b> 강함 __HI__ · 약함 __LO__ · 맞음 __OK__</section>
<h2 id="rule">겹침과 상한</h2>${capSec()}
<h2 id="status">상태이상 (적에게 걸리는 것)</h2>${statusSec()}
<h2 id="part">무기 파츠 <span class="mut">영웅 예산 ${Math.round(T.partHero * 100)}</span></h2><table class="it">${head}${partRows()}</table>
<h2 id="aug">증강 <span class="mut">영웅 예산 ${Math.round(T.augHero * 100)}</span></h2>
${['all', ...WEAPON_IDS].map((t) => `<h3>${t === 'all' ? '공용' : esc(wn(t))}</h3><table class="it">${head}${augRows((r) => r.for === t)}</table>`).join('')}
<h2 id="base">기지 <span class="mut">영웅 예산 파츠 ${(T.basepartHero * 100).toFixed(1)}, 증강 ${(T.baseaugHero * 100).toFixed(1)}</span></h2>
<h3>기지 파츠</h3><table class="it">${head}${baseRows('part')}</table>
<h3>기지 증강</h3><table class="it">${head}${baseRows('aug')}</table>
<h3>건물 (기지 증축, 20강마다)</h3><table class="it"><tr><th>건물</th><th>1층</th><th>2층</th></tr>${Core.BUILD_IDS.map((id) => `<tr><td class="nm">${esc(Core.BUILDS[id].name)}</td><td>${esc(Core.bldDesc(id, 1))}</td><td>${esc(Core.bldDesc(id, 2))}</td></tr>`).join('')}${Core.GRAND_IDS.map((id) => `<tr><td class="nm">${esc(Core.BUILDS[id].name)}<small>100강 큰 건물</small></td><td colspan="2">${esc(Core.bldDesc(id, 1))}</td></tr>`).join('')}</table>
<h2 id="skill">진화 스킬</h2><p class="mut">R = 같은 무기 다섯 자루 팀이 버티는 적 체력 배수(평소 웨이브). 색은 예전 목표(뿌리만 1.3~1.7, 완성 2.5~3.5) 기준이며 목표는 다시 정할 예정.</p>${skillSec()}
`.replace('__HI__', counts.hi).replace('__LO__', counts.lo).replace('__OK__', counts.ok);
const css = `
:root{--bg:#f6f3ea;--panel:#fffdf7;--ink:#2a2a2a;--mut:#7a7466;--line:#ddd5c3;--g0:#6b7688;--g1:#1f7fe0;--g2:#8a4be0;--g3:#e07a00;--hi:#c62f2f;--lo:#0f8a6e}
*{box-sizing:border-box}body{margin:0;padding:12px;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui,-apple-system,'Noto Sans KR',sans-serif}
h1{font-size:20px;margin:0}h2,h3{scroll-margin-top:84px}h2{font-size:17px;margin:22px 0 8px;border-bottom:2px solid var(--line);padding-bottom:4px}h3{font-size:15px;margin:14px 0 6px}
.mut{color:var(--mut);font-weight:normal;font-size:12px}p{margin:4px 0}
nav{position:sticky;top:0;background:var(--bg);padding:6px 0;display:flex;gap:6px;flex-wrap:wrap;z-index:2}nav a{padding:4px 9px;border:1px solid var(--line);border-radius:14px;background:var(--panel);color:var(--ink);text-decoration:none;font-size:13px}
.how{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font-size:13px;margin-top:6px}
table{border-collapse:collapse;width:100%;background:var(--panel);margin-bottom:6px}th,td{border:1px solid var(--line);padding:4px 5px;vertical-align:top;text-align:left}th{background:#efe9da;font-size:12px}
table.it td:not(.nm){text-align:center;width:16%;font-size:13px}table.it td b{display:block}td i{display:block;font-style:normal;font-size:12px;color:var(--mut)}td s{display:block;text-decoration:none;font-size:10px;color:var(--mut)}
td.nm small,td small{display:block;font-size:11px;color:var(--mut)}td.nm em{font-style:normal;font-size:10px;border:1px solid var(--line);border-radius:6px;padding:0 4px;margin-left:4px;color:var(--mut)}
td.na{color:var(--line);text-align:center}
td.hi{background:#fbe6e3}td.hi i{color:var(--hi);font-weight:bold}td.lo{background:#e1f3ee}td.lo i{color:var(--lo);font-weight:bold}
span.hi{color:var(--hi);font-weight:bold}span.lo{color:var(--lo);font-weight:bold}span.ok{font-weight:bold}.pill{padding:0 5px;border-radius:6px;background:var(--panel)}
.chip{display:inline-block;font-size:10px;padding:0 5px;margin:2px 3px 0 0;border-radius:8px;border:1px solid var(--line);color:var(--mut)}.chip.max,.chip.min,.chip.last{border-color:var(--hi);color:var(--hi)}.chip.mul,.chip.each{border-color:var(--lo);color:var(--lo)}
.g0{color:var(--g0)}.g1{color:var(--g1)}.g2{color:var(--g2)}.g3{color:var(--g3)}
table.rule td:first-child{width:28%}table.sk tr.ln td{background:#efe9da}table.sk td{font-size:13px}
`;
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>도형 디펜스 수치 표</title><style>${css}</style></head><body>${body}</body></html>\n`;
const out = path.join(__dirname, '..', 'next', 'table.html');
fs.writeFileSync(out, html);
console.log(`저장: next/table.html (강함 ${counts.hi}, 약함 ${counts.lo}, 맞음 ${counts.ok})`);
