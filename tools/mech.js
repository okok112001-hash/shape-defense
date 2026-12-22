'use strict';
/* 동작 비교: core.js 를 고친 뒤, 고치기 전과 **전투 결과가 달라진 항목**을 자동으로 찾는다 (예산표의 정의 사본은 수치만 봐서 기구(코드) 변경을 못 잡음).
   항목마다 시험장(arena.js) 웨이브 하나를 같은 시드로 예전 core 와 지금 core 에서 돌려 1초마다의 상태(적 체력 합·수·기지 피해·처치·재화·조각)를 견준다.
   시뮬레이션이 결정론이라 하나라도 다르면 그 항목이 지나는 코드가 실제로 달라진 것이고, 같으면 이 판에서는 영향이 없는 것.
   알리는 것:
     수치    항목의 정의(수치·적용 식)가 바뀜
     기구    정의는 같은데 결과가 다름 = 코드가 바뀜. 손으로 기억하지 않아도 다시 잴 것이 나온다
     바탕    그 항목이 얹힌 바탕(그 무기만 단 판, 기준 팀 판)부터 달라서 항목 탓인지 가를 수 없음. 바탕이 다 바뀌었으면 공통 규칙을 고친 것
     새로·없어짐
   못 잡는 것: 이 판(웨이브 10, 시드 하나)에서 한 번도 일어나지 않은 일, 여러 웨이브에 걸친 것(이자·장기전·무결점 훈장), 정비 때 일. 얼마나 세졌는지는 안 나온다(세기는 --measure·item_eq 로 잰다).
   사용: node tools/mech.js            커밋 안 한 수정 (HEAD 와 지금 src/core.js)
         node tools/mech.js 7c19bbd    그 커밋의 core 와 지금 (예산표를 잰 뒤 무엇이 달라졌나)
         node tools/mech.js 이전 이후  두 커밋끼리 (커밋 대신 core.js 파일 경로도 됨)
   끝 코드: 달라진 것이 있으면 1 */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const TEAM = ['blaster', 'shotgun', 'laser', 'pulse', 'tesla'];   // 기준 팀
const KIND = { ctl: '바탕', weapon: '무기', boss: '보스', wave: '웨이브 종류', chal: '도전 조건', pact: '거래', part: '무기 파츠', aug: '무기 증강', basepart: '기지 파츠', baseaug: '기지 증강', node: '진화 노드' };

const grade = (D) => Math.max(D.min || 0, Math.min(D.max != null ? D.max : 3, 2));
// 함수까지 글로 (수치와 적용 식). name·desc 같은 글은 빼고 본다
const TXT = ['name', 'desc', 'd', 'abbr', 'up', 'dn', 'hint', 'tip', 'color', 'ic', 'short'];
const def = (o) => JSON.stringify(o, (k, v) => (TXT.includes(k) ? undefined : typeof v === 'function' ? String(v) : v));
// 항목 목록: { key, name, on (바탕), def, test (일꾼이 판을 만드는 데 쓰는 것) }
function list(C) {
  const out = [], add = (key, name, on, d, test) => out.push({ key, name, on, def: d, test });
  const D = require('./budget.js').defOf, bd = (k) => { try { return D(C, k); } catch (e) { return null; } };
  add('ctl.team', '기준 팀', null, null, {});
  add('ctl.base', '기준 팀 (난이도 조건 없음)', null, null, { chal: '' });
  for (const w of C.WEAPON_IDS) add('weapon.' + w, C.WEAPONS[w].name, null, bd('weapon.' + w), { w });
  for (const w of C.WEAPON_IDS) add('ctl.evo.' + w, '진화 ' + C.WEAPONS[w].name, 'weapon.' + w, null, { w, evo: 1 });
  for (const b of C.BOSS_IDS.concat(['scale'])) if (b !== 'giant') add('boss.' + b, C.ENEMIES[b].name, 'ctl.team', bd('boss.' + b), { boss: b });
  for (const v of C.WAVE_IDS) if (v !== 'mix') add('wave.' + v, C.WAVES[v].name, 'ctl.team', bd('wave.' + v), { v });
  for (const c of C.CHAL_IDS) add('chal.' + c, C.CHAL_C[c].name, 'ctl.base', bd('chal.' + c), { chal: c });
  for (const p of C.PACT_IDS) add('pact.' + p, C.PACTS[p].name, 'ctl.team', bd('pact.' + p), { pact: p });
  for (const id of Object.keys(C.PARTS)) {
    const P = C.PARTS[id], g = P.sp ? 3 : grade(P);
    if (P.base) { add('basepart.' + id, P.name, 'ctl.team', def(P), { basepart: { id, g } }); continue; }
    const area = (t) => C.WEAPONS[t].cap && !C.WEAPONS[t].capSk;
    for (const w of C.WEAPON_IDS) if ((!P.ws || P.ws.includes(w)) && (!P.area || area(w))) add('part.' + id + '@' + w, P.name, 'weapon.' + w, def(P), { w, part: { id, g } });
  }
  for (const id of Object.keys(C.AUGS)) {
    const G = C.AUGS[id], a = { id, g: grade(G) }; if (G.pool === false) continue;
    if (G.for === 'base') add('baseaug.' + id, G.name, 'ctl.team', def(G), { baseaug: a });
    else for (const w of C.WEAPON_IDS) if (G.for === 'all' || G.for === w) add('aug.' + id + '@' + w, G.name, 'weapon.' + w, def(G), { w, aug: a });
  }
  for (const w of C.WEAPON_IDS) for (const n of (C.SKILLS[w] || { nodes: [] }).nodes) {
    const by = C.SKILLS[w].by, sk = {}; for (let q = n; q; q = q.par != null ? by[q.par] : null) sk[q.id] = q.max;
    add('node.' + w + '.' + n.id, `${C.WEAPONS[w].name} ${(n.nw && n.nw.name) || n.id}`, 'ctl.evo.' + w, def(Object.assign({}, n, { par: undefined, kids: undefined })), { w, evo: 1, sk });
  }
  return out;
}

if (!isMainThread && require.main === module) {
  const A = require('./arena.js'), C = A.init(workerData.core);
  const h = (a, x) => { const s = typeof x === 'number' ? x.toPrecision(7) : String(x); for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 16777619) >>> 0; return a; };
  parentPort.on('message', (j) => {
    if (!j) process.exit(0);
    const t = j.test, team = t.w ? [t.w].concat(TEAM.filter((x) => x !== t.w)).slice(0, 5) : TEAM.slice();
    if (t.w) { const x = team[0]; team[0] = team[2]; team[2] = x; }   // 한 무기 판: 가운데 칸에 그 무기만
    let H = 2166136261, nx = 0, n = 0;
    const spec = { team, lv: 40, wn: 10, v: t.v || 'mix', boss: t.boss || 'giant', links: 5, mv: 1,
      add: (_, S) => {
        const w = S.slots[2];
        if (t.w) {
          for (let k = 0; k < 5; k++) if (k !== 2) S.slots[k] = null;
          if (t.evo) { w.evo = true; w.lv = w.hi = C.CFG.evoLv ? 100 : 0; w.skp = 0; w.sk = Object.assign({}, t.sk || {}); }
          if (t.part) w.parts = [t.part, null, null];
          if (t.aug) w.augs = [t.aug];
        }
        if (t.basepart) S.base.parts[0] = t.basepart;
        if (t.baseaug) S.base.augs = [t.baseaug];
        if (t.chal != null) { S.ch = { c: t.chal ? [t.chal] : [], n: S.wn + 1 }; if (t.chal === 'rubble') C.boardPut(S.m3, 0, 0, C.CHAL.rubble); }
        if (t.pact) { S.pacts.push(t.pact); if (t.pact === 'focus') S.slots[C.PACT.focusSlot] = null; if (t.pact === 'mixed') C.mixedPut(S.m3); if (t.pact === 'brink') S.hp = S.maxHp * C.PACT.brinkHp * 0.75; if (t.pact === 'long') S.longK = 7; }
        C.bdirty();
      },
      tick: (_, S, T) => {
        if (C.act) for (let k = 0; k < 5; k++) if (S.slots[k]) C.act(k);   // 액티브는 쓸 수 있을 때마다
        if (T < nx) return; nx += 1; n++;
        let hp = 0; for (const e of S.enemies) hp += e.hp;
        for (const x of [hp, S.enemies.length, S.wr ? S.wr.d : 0, S.kills, S.gold, S.shards || 0]) H = h(H, x || 0);
      } };
    let r; try { A.runWave(spec, t.evo ? 400 : 20, 1); r = H + ':' + n; } catch (e) { r = '오류 ' + e.message; }
    parentPort.postMessage({ key: j.key, r });
  });
} else if (require.main === module) {
  const revs = process.argv.slice(2).filter((a) => !a.startsWith('--')), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mech-'));
  const coreAt = (rev, nm) => { if (rev.endsWith('.js')) return path.resolve(rev); const f = path.join(dir, nm + '.js'); fs.writeFileSync(f, cp.execFileSync('git', ['show', rev + ':src/core.js'], { cwd: ROOT, maxBuffer: 1 << 28 })); return f; };
  const fa = coreAt(revs[0] || 'HEAD', 'a'), fb = revs[1] ? coreAt(revs[1], 'b') : path.join(ROOT, 'src', 'core.js');
  const same = fs.readFileSync(fa, 'utf8').replace(/\r/g, '') === fs.readFileSync(fb, 'utf8').replace(/\r/g, '');
  const done = () => fs.rmSync(dir, { recursive: true, force: true });
  if (same) { console.log('동작 비교: core.js 가 같음'); done(); process.exit(0); }
  const run = (core) => new Promise((res) => {
    const L = list(require(core)), M = new Map(L.map((x) => [x.key, x])); let next = 0, left = L.length;
    for (let q = 0; q < Math.max(1, Math.floor(os.cpus().length / 2)); q++) {
      const w = new Worker(__filename, { workerData: { core } }), feed = () => { const x = L[next++]; w.postMessage(x ? { key: x.key, test: x.test } : null); };
      w.on('error', (e) => { console.error(e); done(); process.exit(2); });
      w.on('message', (m) => { M.get(m.key).r = m.r; if (!--left) res(M); feed(); }); feed();
    }
  });
  const t0 = Date.now();
  Promise.all([run(fa), run(fb)]).then(([a, b]) => {
    done();
    const ch = (k) => a.has(k) && b.has(k) && a.get(k).r !== b.get(k).r, G = { 수치: [], 기구: [], 바탕: [], 새로: [], 없어짐: [], 오류: [] };
    for (const [k, y] of b) {
      const x = a.get(k);
      if (String(y.r).startsWith('오류')) G.오류.push([k, y.name + ' ' + y.r]);
      if (!x) { G.새로.push([k, y.name]); continue; }
      const dd = x.def !== y.def && y.def != null;
      if (dd) G.수치.push([k, y.name + (ch(k) ? '' : ' (이 판의 결과는 같음)')]);
      else if (ch(k)) (y.on && ch(y.on) ? G.바탕 : G.기구).push([k, y.name]);
    }
    for (const [k, x] of a) if (!b.has(k)) G.없어짐.push([k, x.name]);
    console.log(`동작 비교 (tools/mech.js): ${revs[0] || 'HEAD'} -> ${revs[1] || '지금'}, 항목 ${b.size}개, ${((Date.now() - t0) / 1000).toFixed(0)}초`);
    const nt = [...b.keys()].filter((k) => b.get(k).on && !(b.get(k).def == null) && a.has(k) && b.get(b.get(k).on) && b.get(k).r === b.get(b.get(k).on).r);
    let bad = 0;
    for (const g of Object.keys(G)) if (G[g].length) {
      bad += G[g].length;
      const by = {}; for (const [k, n] of G[g]) { const [kd, ...r] = k.split('.'), id = r.join('.'), m = id.split('@'); const o = (by[kd] = by[kd] || new Map()); if (!o.has(n)) o.set(n, []); o.get(n).push(m[1] || ''); }
      console.log(`${g} ${G[g].length}개:`);
      for (const kd in by) console.log(`  ${KIND[kd]}: ` + [...by[kd]].map(([n, ws]) => n + (ws[0] ? `(${ws.length > 3 ? '무기 ' + ws.length + '종' : ws.join('·')})` : '')).join(', '));
    }
    if (!bad) console.log('달라진 항목 없음');
    if (process.argv.includes('--blind')) console.log(`이 판에서 바탕과 결과가 같은(= 못 보는) 항목 ${nt.length}개: ${nt.join(', ')}`);
    else if (nt.length) console.log(`못 보는 항목 ${nt.length}개 (이 판에서 효과가 안 나옴, --blind 로 목록)`);
    process.exitCode = bad ? 1 : 0;
  });
}
