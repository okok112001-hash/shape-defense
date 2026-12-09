/* 확률 즉사 노드(산탄포 홈런 같은, 적 체력과 상관없이 처치) 세기 재기 (T33f)
   skill_eq.js 는 적 체력 배수를 올려 버티는 한계(M*)를 찾는데, 확률 즉사는 체력이 아무리 커도 같은 몫을 처치해 '포화'가 된다.
   그래서 앞 노드까지의 팀이 겨우 버티는 체력 M0 = M*(앞 경로)에 고정하고:
     ℓ = 그 노드까지 찍은 팀의 M0 에서의 새는 비율 (무기 없을 때 대비)
     M' = 앞 경로 팀이 같은 ℓ 만큼 새는 체력 배수 (같은 곡선을 거꾸로 읽음)
     노드 몫 = M0 / M' (= 앞 경로 팀에 공격력 몇 배를 주면 M0 에서 그 노드와 같은 만큼 새는가)
   같은 무기 다섯 자루 팀, 평소 웨이브 (skill_eq 와 같은 시나리오·시드·흔들기).
   사용: node tools/insta_eq.js 무기 노드id [--runs 4] [--set SG.hr=0.2,...] [--from 1] */
'use strict';
const L = require('./eq_lib.js');
const B = require('./bench.js');
const args = process.argv.slice(2);
const val = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const W = args[0], ID = args[1];
const N = val('--runs') ? +val('--runs') : 4, S0 = val('--from') ? +val('--from') : 1, JIT = 0.2, SK = 'wave';
B.init(); const Core = B.core();
if (val('--set')) for (const kv of val('--set').split(',')) { const [k, v] = kv.split('='); const [o, f] = k.split('.'); Core[o][f] = +v; }
const tree = Core.SKILLS[W], n = tree.by[ID];
const P = L.skPath(tree, ID), prev = n.par != null ? L.skPath(tree, n.par).sk : {};
const team = (sk) => Array.from({ length: 5 }, () => ({ t: W, p: [], a: [], evo: 1, sk }));
const nl = L.noneLeak(SK, S0, N, JIT);
const leak = (sk, M) => { let l = 0; for (let s = S0; s < S0 + N; s++) l += B.runSim(team(sk), SK, s, M, JIT).leak; return l / nl; };
const m0 = L.findM(team(prev), SK, S0, N, JIT, 300), M0 = Math.exp(m0.lnM);
const ell = leak(P.sk, M0);
// 앞 경로 팀의 곡선에서 ℓ 이 되는 체력 (ln M 이분법 + 주변 직선 맞춤은 생략: 이분법 폭 0.01)
let lo = Math.log(M0) - 3, hi = Math.log(M0);
for (let i = 0; i < 40 && hi - lo > 0.01; i++) { const m = (lo + hi) / 2; if (leak(prev, Math.exp(m)) > ell) hi = m; else lo = m; }
const Mp = Math.exp((lo + hi) / 2), own = M0 / Mp;
const target = Math.exp(L.skPerPt(n.dp) * n.max * n.cost);
console.log(`${W}.${ID} 깊이 ${n.dp} ${n.max * n.cost}점: M0 ${M0.toFixed(1)}, 그 노드 팀 새는 비율 ${ell.toFixed(3)} (앞 경로 ${L.T}), M' ${Mp.toFixed(1)}`);
console.log(`  노드 몫 ${own.toFixed(3)}  목표 몫 ${target.toFixed(3)}  점당 비 ${(Math.log(own) / Math.log(target)).toFixed(2)}`);
