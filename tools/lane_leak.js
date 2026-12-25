'use strict';
/* 레이저가 자기 레인을 얼마나 놓치나 (T82i2): 섞은 팀에서 체력을 팀의 M* x 배수로 두고 웨이브 하나를 돌려, 새는 적과 기지 피해를 레이저의 레인 / 나머지로 가른다.
   과부하를 찍은 쪽은 켜진 시간의 몫과, 켜진 순간 자기 레인에 남은 체력(과부하 한 번이 줄 수 있는 피해 대비)도 센다.
   사용: node tools/lane_leak.js M표.json [--mul 0.8,1,1.3] [--types mix,swarm,elite,focus] [--seeds 4]
     M표.json = cloud_t82f.js --w laser --out 의 결과 (찍기 지속 빔3·상시 빔·집광1 의 M* 를 기준으로 씀) */
const fs = require('fs'), path = require('path');
const A = require('./arena.js'), G = require('./wgap.js'), F = require('./form_gap.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const C = A.init(), arr = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgap.json'), 'utf8')).arr, pick = JSON.parse(fs.readFileSync(path.join(__dirname, 'form_gap.json'), 'utf8')).pick, WS = C.WEAPON_IDS;
const RR = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), LW = C.LW, KIND = (e) => (e.boss ? '보스' : e.elite ? '정예' : e.type === 'heavy' ? '큰 적' : e.type === 'swarm' ? '무리' : '보통');
const T = G.evenTeams(WS, 11, 0).map((t) => arr[G.tk(t)]).map((t, i) => [t, i]).filter(([t]) => t.includes('laser'));
const SK = { '상시 빔까지': { holdb: 3, always: 1 }, '과부하': { holdb: 3, always: 1, overload: 1 } }, med = (L) => (L.length ? L.slice().sort((a, b) => a - b)[L.length >> 1] : NaN);
for (const mul of arg('mul', '0.8,1,1.3').split(',').map(Number)) for (const v of arg('types', 'mix,swarm,elite,focus').split(',')) for (const nm in SK) {
  const o = { all: 0, own: 0, n: 0, spN: 0, own_: {}, on: 0, onE: 0, T: 0, up: 0, q: [], q1: 0, cnt: [] };
  for (const [t, ti] of T) for (let seed = 1; seed <= +arg('seeds', 4); seed++) {
    const k0 = t.indexOf('laser'), M = RR[['10', 0, JSON.stringify({ holdb: 3, always: 1, lens: 1 }), '', ti, v].join('|')]; if (M == null) continue;
    const add = (Co, S) => { t.forEach((W, k) => { const w = S.slots[k]; w.evo = true; w.skp = 10; if (W === 'laser') { w.form = 0; w.sk = Object.assign({}, SK[nm]); } else { const g = (ti + WS.indexOf(W) * 3) % 2, p = pick['10|' + W + '.' + g]; w.form = g; w.sk = p ? Object.assign({}, p[ti % p.length]) : {}; } Co.dirty(w); }); Co.bdirty(); };
    let prev = [], d0 = 0, was = false; const seen = new WeakSet();
    A.runWave({ team: t, wn: 20, v, lv: 95, add, tick: (Co, S) => {
      F.useActs(Co, S); const w = S.slots[k0], st = Co.stats(w), H = Co.H;
      const lk = prev.filter((e) => e.dead && !e.cr && e.y + e.r * 0.3 >= H && !seen.has(e)), d = S.wr ? S.wr.d - d0 : 0; d0 = S.wr ? S.wr.d : 0;
      if (lk.length && d > 0) { const sum = lk.reduce((a, e) => a + e.leak, 0); for (const e of lk) { seen.add(e); const x = d * e.leak / sum, me = Math.floor(e.x / LW) === k0; o.all += x; o.n++; if (me) { o.own += x; o.spN++; const K = KIND(e); (o.own_[K] = o.own_[K] || [0, 0])[0]++; o.own_[K][1] += x; } } }
      prev = S.enemies.slice(); if (!S.enemies.length) return; o.T++;
      if (!st.od) return; const on = Co.odOn(w, st), L = S.enemies.filter((e) => !e.dead && e.y + e.r > 0 && Math.abs(e.x - (k0 + 0.5) * LW) <= LW / 2 + e.r * 0.4 && H - e.y <= st.range * H + e.r);
      if (on) { o.on++; if (!L.length) o.onE++; }
      if (on && !was) { o.up++; const P = L.length * st.dmg * (st.alwaysM * st.od + 1) / st.cd * Co.LS.odT, h = L.reduce((a, e) => a + e.hp, 0); if (P > 0) { o.q.push(h / P); if (h < P) o.q1++; } o.cnt.push(L.length); } was = on;
    } }, Math.exp(M) * mul, seed);
  }
  const N = T.length * +arg('seeds', 4), p = (x) => (100 * x).toFixed(0) + '%';
  console.log(`M* x${mul} ${v.padEnd(5)} ${nm.padEnd(7)} 기지 피해/판 ${(o.all / N).toFixed(0).padStart(5)}, 레이저 레인 몫 ${o.all ? p(o.own / o.all) : '-'} (샌 적 ${(o.spN / N).toFixed(1)}/${(o.n / N).toFixed(1)}마리; ${Object.entries(o.own_).map(([k, x]) => k + ' ' + (x[0] / N).toFixed(1) + '마리·' + p(x[1] / o.own)).join(', ')})` + (nm === '과부하' ? ` | 켜진 시간 ${p(o.on / o.T)}, 판마다 ${(o.up / N).toFixed(1)}번, 켜진 동안 레인 빔 ${p(o.onE / Math.max(1, o.on))}; 켜질 때 적 ${med(o.cnt)}마리, 남은 체력 = 과부하 한 번의 ${med(o.q).toFixed(1)}배 (중앙), 한 번에 다 지울 수 있던 때 ${p(o.q1 / Math.max(1, o.q.length))}` : ''));
}
