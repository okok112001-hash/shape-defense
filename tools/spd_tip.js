// 배속 알려 주기 기준 점검 (T80): 연결 모드에서 웨이브 n, 모든 무기 강화 L 로 한 웨이브를 돌려 조건(Core.spdTip)이 맞는 판과, 그 뒤에 기지가 맞은 판을 센다.
// 실행: node tools/spd_tip.js <웨이브들> <강화들> [시드 수=20] [팀]   예) node tools/spd_tip.js 3,4 8,15,22 40 acid,shotgun,tesla,pulse,blaster
// 팀을 안 주면 시드마다 무작위 무기 다섯. 판은 무기마다 4칸 이음, 파츠·증강 없음, 기지 무적.
const C = require('../src/core.js');
function link() {
  const S = C.S, b = S.m3, own = S.slots.map((w) => w && w.type), rest = Object.keys(C.WEAPONS).filter((t) => own.indexOf(t) < 0);
  for (let k = 0; k < b.C; k++) for (let r = 0; r < b.R; r++) { const o = b.g[r * b.C + k]; o.s = r < 4 && own[k] ? own[k] : rest[(r + k) % rest.length]; o.st = 0; }
}
const [wArg, lArg, sArg, tArg] = process.argv.slice(2);
if (!wArg || !lArg) { console.log('사용법: node tools/spd_tip.js <웨이브들> <강화들> [시드 수] [팀]'); process.exit(1); }
const TEAM = tArg ? tArg.split(',') : null, N = +sArg || 20; let F = 0, B = 0, A = 0;
console.log(`기준 ${JSON.stringify(C.SPD_TIP)}  팀 ${TEAM ? TEAM.join(',') : '무작위'}  시드 ${N}`);
for (const n of wArg.split(',').map(Number)) for (const L of lArg.split(',').map(Number)) {
  let f = 0, bad = 0, at = 0;
  for (let sd = 1; sd <= N; sd++) {
    C.seed(sd); C.test.newGame({ god: true }, undefined, 'pipe'); const S = C.S;
    if (TEAM) for (let k = 0; k < 5; k++) S.slots[k] = C.newWeapon(TEAM[k]);
    for (const w of S.slots) { w.lv = L; w.hi = L; C.dirty(w); }
    if (n > 1) C.test.addTime((n - 1) * C.PREP.span);
    link(); let t = -1, lk = null, hit = false;
    for (let i = 0; i < 60 * 300 && S.prep.phase === 'wave'; i++) {
      C.step(1 / 60); if (S.prep.phase !== 'wave') break;
      if (t < 0) { if (C.spdTip()) { t = S.wt - S.wave.t0; lk = S.lkW; } } else if (S.lkW !== lk) hit = true;
    }
    if (t >= 0) { f++; at += t; if (hit) bad++; }
  }
  F += f; B += bad; A += N; console.log(`w${n} L${L} | 뜬 판 ${f}/${N}${f ? ` (평균 ${(at / f).toFixed(0)}초)` : ''} | 그 뒤 기지가 맞음 ${bad}`);
}
console.log(`합 ${F}/${A} (${(100 * F / A).toFixed(0)}%), 그 뒤 맞음 ${B} (${F ? (100 * B / F).toFixed(0) : 0}%)`);
