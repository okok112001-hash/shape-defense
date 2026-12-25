'use strict';
/* 레이저가 자기 레인을 얼마나 놓치나 (T82i2): 섞은 팀에서 체력을 팀의 M* x 배수로 두고 웨이브 하나를 돌려, 새는 적과 기지 피해를 레이저의 레인 / 나머지로 가른다.
   쏠리는 빛 (T82i3, 앞의 과부하)을 찍은 쪽은 달아오른 정도의 평균과 다 달아오른 시간의 몫, 나눠 준 빛 가운데 옆 무기가 쓴 몫, 레이저가 준 피해 가운데 그 빛의 몫도 센다. 앞의 과부하는 a9d5a8a 의 폴더에서 그때의 이 도구로.
   사용: node tools/lane_leak.js M표.json [--mul 0.8,1,1.3] [--types mix,swarm,elite,focus] [--seeds 4]
     M표.json = cloud_t82f.js --w laser --out 의 결과 (찍기 지속 빔3·상시 빔·집광1 의 M* 를 기준으로 씀) */
const fs = require('fs'), path = require('path');
const A = require('./arena.js'), G = require('./wgap.js'), F = require('./form_gap.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const C = A.init(), arr = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8')).arr, pick = JSON.parse(fs.readFileSync(path.join(__dirname, 'form_gap.json'), 'utf8')).pick, WS = C.WEAPON_IDS;
const RR = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), LW = C.LW, KIND = (e) => (e.boss ? '보스' : e.elite ? '정예' : e.type === 'heavy' ? '큰 적' : e.type === 'swarm' ? '무리' : '보통');
const T = G.evenTeams(WS, 11, 0).map((t) => arr[G.tk(t)]).map((t, i) => [t, i]).filter(([t]) => t.includes('laser'));
const SK = { '상시 빔까지': { holdb: 3, always: 1 }, '쏠리는 빛': { holdb: 3, always: 1, overload: 1 } };
for (const mul of arg('mul', '0.8,1,1.3').split(',').map(Number)) for (const v of arg('types', 'mix,swarm,elite,focus').split(',')) for (const nm in SK) {
  const o = { all: 0, own: 0, n: 0, spN: 0, own_: {}, on: 0, onE: 0, T: 0, up: 0, mk: 0, us: 0, dl: 0 };
  for (const [t, ti] of T) for (let seed = 1; seed <= +arg('seeds', 4); seed++) {
    const k0 = t.indexOf('laser'), M = RR[['10', 0, JSON.stringify({ holdb: 3, always: 1, lens: 1 }), '', ti, v].join('|')]; if (M == null) continue;
    const add = (Co, S) => { t.forEach((W, k) => { const w = S.slots[k]; w.evo = true; w.skp = 10; if (W === 'laser') { w.form = 0; w.sk = Object.assign({}, SK[nm]); } else { const g = (ti + WS.indexOf(W) * 3) % 2, p = pick['10|' + W + '.' + g]; w.form = g; w.sk = p ? Object.assign({}, p[ti % p.length]) : {}; } Co.dirty(w); }); Co.bdirty(); };
    let prev = [], d0 = 0, was = -1, qp = 0, dl = 0; const seen = new WeakSet();
    A.runWave({ team: t, wn: 20, v, lv: 95, add, tick: (Co, S) => {
      F.useActs(Co, S); const w = S.slots[k0], st = Co.stats(w), H = Co.H;
      const lk = prev.filter((e) => e.dead && !e.cr && e.y + e.r * 0.3 >= H && !seen.has(e)), d = S.wr ? S.wr.d - d0 : 0; d0 = S.wr ? S.wr.d : 0;
      if (lk.length && d > 0) { const sum = lk.reduce((a, e) => a + e.leak, 0); for (const e of lk) { seen.add(e); const x = d * e.leak / sum, me = Math.floor(e.x / LW) === k0; o.all += x; o.n++; if (me) { o.own += x; o.spN++; const K = KIND(e); (o.own_[K] = o.own_[K] || [0, 0])[0]++; o.own_[K][1] += x; } } }
      prev = S.enemies.slice(); if (!S.enemies.length) return; o.T++;
      if (!st.od || !w.lx) return; const h = w.lx.h, q = w.lx.q[0] + w.lx.q[1], P = st.dmg * Co.LS.odS / st.cd; o.on += h; if (h >= 0.999) o.onE++; if (h <= 0.001) o.up++;
      if (w.bk !== was) { was = w.bk; o.mk += P * (1 - h) * 0.1; o.us += Math.max(0, qp + P * (1 - h) * 0.1 - q); qp = q; } else { o.us += Math.max(0, qp - q); qp = q; } dl = w.dealt || 0;
    } }, Math.exp(M) * mul, seed); o.dl += dl;
  }
  const N = T.length * +arg('seeds', 4), p = (x) => (100 * x).toFixed(0) + '%';
  console.log(`M* x${mul} ${v.padEnd(5)} ${nm.padEnd(7)} 기지 피해/판 ${(o.all / N).toFixed(0).padStart(5)}, 레이저 레인 몫 ${o.all ? p(o.own / o.all) : '-'} (샌 적 ${(o.spN / N).toFixed(1)}/${(o.n / N).toFixed(1)}마리; ${Object.entries(o.own_).map(([k, x]) => k + ' ' + (x[0] / N).toFixed(1) + '마리·' + p(x[1] / o.own)).join(', ')})` + (nm === '쏠리는 빛' ? ` | 달아오름 평균 ${p(o.on / o.T)}, 가득 ${p(o.onE / o.T)}, 0 ${p(o.up / o.T)}; 빛을 쓴 몫 ${p(o.us / Math.max(1, o.mk))}, 레이저 피해 가운데 빛 ${p(o.us / Math.max(1, o.dl))}` : ''));
}
