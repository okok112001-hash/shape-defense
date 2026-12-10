// 서리 번짐 확인: 레이저 한 자루(가운데 칸, 냉기 빔 3·서리 번짐 2)가 5레인에 촘촘히 선 적 무리를 쏠 때 언 적의 비율
// node tools/frost_crowd.js [core.js 경로] [줄 간격 px]
const Core = require(require('path').resolve(process.argv[2] || 'src/core.js'));
const gap = +(process.argv[3] || 40);
Core.seed(1); Core.newGame(520); const S = Core.S; S.shards = 1e9;
const w = Core.newWeapon('laser'); w.lv = 100; S.slots[2] = w; Core.evolve(2); w.sk = { frostb: 3, frostsp: 2 }; Core.dirty(w);
for (let k = 0; k < 5; k++) if (k !== 2) S.slots[k] = null;
S.spawnAcc = -1e9; S.nextBoss = 1e9;
const KEYS = { type: 'basic', r: 19, speed: 0, leak: 1, gold: 0, boss: false, born: 0, slowT: 0, slowPct: 0, vulnT: 0, vulnPct: 0, burnT: 0, burnDps: 0, burnSt: null, stunT: 0, dead: false, flash: 0, fT: 0, fDps: 0, fSt: null, fcB: null, fcN: 0, fcT: 0, chT: -9 };
const all = [];
for (let j = 0; j < 5; j++) for (let r = 0; r < 8; r++) { const e = Object.assign({ lane: j, x: j * 100 + 50, y: 500 - r * gap, hp: 1e12, maxHp: 1e12 }, KEYS); S.enemies.push(e); all.push(e); }
const out = []; let sum = 0, n = 0, mx = 0;
for (let i = 1; i <= 600; i++) { Core.step(1 / 60); const f = all.filter((e) => e.ice && e.stunT > 0); const lanes = [0, 1, 2, 3, 4].map((j) => f.filter((e) => e.lane === j).length);
  sum += f.length; n++; mx = Math.max(mx, f.length); if (i % 30 === 0) out.push((i / 60).toFixed(1) + 's ' + lanes.join(' ')); }
console.log(out.join('\n')); console.log('언 적 평균 ' + (sum / n).toFixed(1) + ' / 40, 최대 ' + mx);
