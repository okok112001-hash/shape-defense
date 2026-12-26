"""전장 그리기 성능 벤치 (휴대폰 대신 CPU 4배 감속 + 소프트웨어 래스터로 잰다).
   고정된 장면(진화 블래스터·산탄포·레이저·펄스·블래스터, 무기마다 무거운 두 줄을 20점으로, 적 20)에서
   한 프레임(게임 진행 + 그리기 + 래스터)에 걸리는 시간을 잰다. rAF 를 직접 돌리고 매 프레임 getImageData 로 그리기를 끝까지 밀어낸다.
   실행 (저장소 루트, 먼저 python build.py):
     git show HEAD:index.html > dist/before.html            # 비교 기준
     python tools/draw_bench.py paper dist/before.html none none none none
     python tools/draw_bench.py paper index.html none none none none
     python tools/draw_bench.py paper index.html none none drawField VX.glow   # 함수를 꺼 보며 범인 찾기
     DRAW_TEAM=mortar python tools/draw_bench.py paper index.html none none none   # 박격포 다섯 자루 (줄마다 무거운 조합, T5a)
     DRAW_TEAM=tesla python tools/draw_bench.py paper index.html none none none    # 전격기 다섯 자루 (같은 조합, T5b). rail, acid 도 같다 (T5c, T5d). pulse 는 T33h 나무, mortar 는 T33i 나무, tesla 는 T33j 나무, blaster 는 T33e 나무, shotgun 은 T33f 나무, laser 는 T33g 나무, rail 은 T33k 나무, acid 는 T33l 나무 (가지 둘씩)
     DRAW_FLING=1 python tools/draw_bench.py paper index.html none none none     # 큰 한 방에 쓰러지는 적(fling) 40개를 늘 띄워 둔다 (T10c. 기준 html 은 fling 을 그리지 않아 그 비용이 빠진다)
     DRAW_TEAM=cloud DRAW_RAIN=1 python tools/draw_bench.py paper next/index.html none none none   # 구름 다섯 (T53c5): 폭우가 그치면 0.3초 뒤 다시 내린다 (홍수도 그때마다)
     DRAW_T11=1 python tools/draw_bench.py paper index.html none none none      # 정예(적 절반)와 돌격체·석화체·교란체·망령체, 망령 회복 빛 6명 (T11, T12, T13a. 기준 html 이 그 보스를 모르면 같은 자리에 거대체)
     DRAW_GOLD=1 python tools/draw_bench.py paper index.html none none none     # 황금체(전장의 금빛. T12 전에는 레인 옮김과 예고도)와 동전 (0.1초마다 하나, 1초마다 20개 한꺼번에. T11②. 기준 html 은 같은 자리에 거대체 하나)
     DRAW_CRATE=1 python tools/draw_bench.py paper index.html none none none    # 보급 상자: 늘 하나가 날고, 떨어진 상자 하나가 맞고, 1.5초마다 깨짐 효과(재화 동전) (T11③. 기준 html 은 같은 자리에 거대체 하나)
     DRAW_DARE=1 python tools/draw_bench.py paper index.html none none none     # 도전 웨이브의 어두운 전장 (T26. 기준 html 은 보통 전장)
     DRAW_BOSS=giant,summon,corrode python tools/draw_bench.py paper index.html none none none   # 고른 보스를 늘어놓는다 (T31, 보스 그림 비교)
     DRAW_T32=1 python tools/draw_bench.py paper index.html none none none     # 사령 나팔 아군·분열 탄창 탄과 갈라짐·처치 조각 (T32b. 기준 html 이 모르는 연출은 빠진다)
     DRAW_REGEN=1 python tools/draw_bench.py paper index.html none none none    # 일반 적이 모두 재생 중 (도전 웨이브, T11④. 기준 html 은 그리지 않아 그 비용이 빠진다)
     DRAW_RALLY=1 python tools/draw_bench.py paper index.html none none none    # 결전의 북 발동(북과 붉은 물결 띠, T33n): 끝나자마자 다시 울린다(1.7초마다) (기준 html 은 그리지 않아 그 비용이 빠진다)
     DRAW_TEAM=laser DRAW_SIDE=full python tools/draw_bench.py paper next/index.html none none none   # 실제 형태 둘을 번갈아 다 찍음 (T53c1b). DRAW_SIDE=base 는 새 노드 18개를 뺀 것. DRAW_ALT=1 은 택일의 뒤엣것 (T82e). DRAW_CM=1 은 다 쌓인 핵탄두 (캐논 임계 질량, T82-그림)
     DRAW_TEAM=rail DRAW_SIDE=full DRAW_HOP=1 python tools/draw_bench.py paper next/index.html none none none   # 저격포: 꺾이는 탄, 부러진 모서리 (T53c-그림)
     DRAW_WVA=1 python tools/draw_bench.py paper next/index.html none none none   # 웨이브 중 골동품 (T68e): 짚 인형, 허수아비 둘, 돌 아군 여덟, 빛줄기와 부서지는 돌. DRAW_FLUTE=1 은 준비 시간의 피리 레인 (T68d), DRAW_TMAP=1 은 보물 지도 임무 표시 셋 (T68f. 같은 html 을 이 변수 없이 잰 것과 비교)
     DRAW_TEAM=drone DRAW_SIDE=full DRAW_DRN=1 python tools/draw_bench.py paper next/index.html none none none   # 드론 다섯이 급강하·견인 광선·납치를 쉬지 않고 (T82-그림)
     DRAW_TEAM=shotgun DRAW_SIDE=full DRAW_SG=1 python tools/draw_bench.py paper next/index.html none none none   # 샷건 (T82-그림): 밀고 나가기·걷어차기가 쉬지 않고, 잔해의 지뢰 40개
     DRAW_HATCH=1 python tools/draw_bench.py paper next/index.html none none none   # 알 부화와 항아리 깨짐 (T68-그림3): 쉬지 않고 되풀이
   읽는 법: 첫 측정은 준비(JIT, 스프라이트 생성) 때문에 늘 느리니 버리고, 나머지 평균을 기준과 비교한다. 잡음이 +-10% 쯤이다.
   알게 된 것: 이 환경에서는 넓이보다 drawImage 호출 수가 비용을 정한다(빛 번짐 한 장에 약 0.3ms). 큰 빛 번짐을 여러 장 겹치지 말 것."""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
INIT = '''
(() => {
  const q = []; window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.__ts = 1000;
  window.__tick = (n) => { for (let i = 0; i < n; i++) { window.__ts += 1000 / 60; const run = q.splice(0); for (const cb of run) cb(window.__ts); } };
})();
'''
FOE = '''() => { const S = Core.S; S.spawnAcc = -1e9; S.nextBoss = 1e9; S.enemies.length = 0; const H = Core.H;
  if (S.m3) { const b = S.m3, own = S.slots.map(w => w && w.type), rest = Object.keys(Core.WEAPONS).filter(t => own.indexOf(t) < 0), same = own.every(t => t === own[0]);   // 연결 모드: 판이 무작위면 무기가 꺼져 측정이 흔들리므로
    for (let k = 0; k < b.C; k++) for (let r = 0; r < b.R; r++) { const o = b.g[r * b.C + k]; o.s = r < (same ? 1 : 3) && own[k] ? own[k] : rest[(r + k) % rest.length]; o.st = 0; } }   // 무기마다 3칸을 이어 보통 공속 (같은 무기 다섯이면 0행만, 다섯이 한 줄로 이어져 1.5배)
  const add = (type, x, y) => { const d = Core.ENEMIES[type]; S.enemies.push({ type, lane: Math.max(0, Math.min(4, Math.floor(x / 100))), x, y, r: d.r, hp: 1e15, maxHp: 1e15, speed: 0, leak: d.leak, gold: 0, boss: false, born: S.t,
    slowT: 0, slowPct: 0, vulnT: 0, vulnPct: 0, burnT: 0, burnDps: 0, burnSt: null, stunT: 0, dead: false, flash: 0, fcB: null, fcN: 0, fcT: 0 }); };
  for (let i = 0; i < 20; i++) add(i % 5 === 4 ? 'heavy' : 'basic', 50 + (i % 5) * 100 + ((i * 37) % 30 - 15), H - 60 - ((i * 53) % 9) * 38); }'''
async def main():
    theme = sys.argv[1] if len(sys.argv) > 1 else 'paper'; name = sys.argv[2] if len(sys.argv) > 2 else 'next/index.html'; sets = sys.argv[3:] or ['none']
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 700}, has_touch=True, is_mobile=True, device_scale_factor=2)
        await c.add_init_script(INIT)
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        src = (ROOT / name).read_text(encoding='utf-8')
        inj = '''window.__orig = {}; window.__flush = () => ctx.getImageData(0, 0, 1, 1);
window.__off = (names, off) => { for (const n of names) { try { if (off) { if (!window.__orig[n]) window.__orig[n] = eval(n); eval(n + ' = function () {}'); } else if (window.__orig[n]) eval(n + ' = window.__orig[n]'); } catch (e) { console.log(e); } } };
window.__game = {'''
        i = src.rindex('window.__game = {'); src = src[:i] + inj + src[i + len('window.__game = {'):]
        (ROOT / 'dist' / '_prof.html').write_text(src, encoding='utf-8')
        await pg.goto((ROOT / 'dist' / '_prof.html').as_uri()); await pg.wait_for_timeout(500)
        await pg.evaluate('(t) => { localStorage.setItem("shape-defense-theme", t); localStorage.removeItem("shape-defense-test"); }', theme)
        await pg.reload(); await pg.wait_for_timeout(500)
        await pg.click('[data-act=opts]'); await pg.locator('[data-act="testStart"]').first.tap(); await pg.wait_for_timeout(300)
        if await pg.locator('[data-act="pickRnd"]').count():   # 시작 무기 고르기 (2026-12-13 뒤): 무작위로 고르고 시작
            await pg.locator('[data-act="pickRnd"]').first.tap(); await pg.locator('[data-act="pickGo"]').first.tap(); await pg.wait_for_timeout(300)
        await pg.evaluate('window.__tick(3)')
        await pg.evaluate('''(team) => { const S = Core.S; S.cheat.god = true;
          const T = ['mortar', 'tesla', 'rail', 'acid', 'pulse', 'blaster', 'shotgun', 'laser', 'blade', 'drone', 'cloud'].includes(team) ? [team, team, team, team, team] : ['blaster','shotgun','laser','pulse','blaster'];
          T.forEach((t, k) => { if (S.pipe) Core.test.give(t, k); else Core.equipWeapon(Core.test.give(t), k); });   // 연결 모드는 칸을 줘야 바뀐다 (T33h-그림 전에는 처음 무작위 무기 그대로 쟀음)
          Core.test.evolveAll();
          // 무기마다 다섯 조합 (칸 번호대로). 모르는 노드는 버려지므로 예전 html 과 견줄 때는 남은 노드만 비교된다. 실제 형태 그대로는 DRAW_SIDE=full
          const PSK = [{fieldb: 3, well: 2, collapse: 1, bhole: 3, rback: 2}, {buffer: 3, guard: 2, timewarp: 1, parry: 3, fwall: 2}, {fieldb: 3, well: 2, antigrav: 1, bhole: 3, rback: 2},
            {fieldb: 3, well: 2, antigrav: 1, buffer: 3, guard: 2, timewarp: 1}, {fieldb: 3, well: 2, collapse: 1, buffer: 3, parry: 3, fwall: 2}];   // 펄스 (반중력은 액티브)
          const MSK = [{nukeb: 3, shockw: 2, reactor: 1, crackb: 3, aftersh: 2, bigquake: 1}, {nukeb: 3, shockw: 2, fallout: 1, dud: 3, tacnuke: 3}, {crackb: 3, aftersh: 2, delayf: 1, softgr: 3, pillar: 3},
            {nukeb: 3, shockw: 2, fallout: 1, crackb: 3, aftersh: 2, delayf: 1}, {crackb: 3, aftersh: 2, bigquake: 1, softgr: 3, tacnuke: 3}];   // 박격포
          const TSK = [{loop: 3, widen: 2, cage: 1, snapc: 3, arcb: 3}, {ballb: 3, eat: 3, twinball: 1, spark: 2, linkb: 3}, {loop: 3, widen: 2, shortc: 1, ballb: 3, eat: 3, dive: 1},
            {arcb: 3, loop: 3, ballb: 3, spark: 2, linkb: 3}, {ballb: 3, eat: 3, dive: 1, loop: 3, widen: 2, cage: 1}];   // 스파크 (T82b)
          const BSK = [{hang: 3, spray: 3, bltrain: 1, lastbelt: 2, tracer: 3}, {stick: 3, uboom: 3, pfmove: 1, deepst: 3, backbl: 2}, {stick: 3, uboom: 3, oldshard: 1, deepst: 3, backbl: 2},
            {hang: 3, spray: 3, endless: 1, lastbelt: 2, tracer: 3}, {stick: 3, uboom: 3, oldshard: 1, deepst: 3}];   // 블래스터
          const GSK = [{slugb: 3, shove: 2, homer: 1, mineb: 3, wreckm: 2, chainm: 3, clay: 1}, {slugb: 3, shove: 2, homer: 1, clash: 3, kickup: 3}, {mineb: 3, wreckm: 2, chainm: 3, clay: 1, bait: 3},
            {slugb: 3, shove: 2, homer: 1, mineb: 3, bait: 3}, {mineb: 3, wreckm: 2, chainm: 3, clay: 1, slugb: 3, shove: 2, homer: 1}];   // 산탄포
          const LSK = [{holdb: 3, lens: 2, always: 1, overload: 1, thickb: 3, hotend: 2, dazzle: 2}, {prismb: 3, mirror: 2, rainbow: 1, scatter: 3, gather: 3}, {holdb: 3, lens: 2, prismb: 3, mirror: 2, rainbow: 1},
            {holdb: 3, lens: 2, always: 1, overload: 1, prismb: 3, mirror: 2}, {prismb: 3, mirror: 2, rainbow: 1, thickb: 3, hotend: 2, dazzle: 2}];   // 레이저
          const ASK = [{strongac: 3, dsvb: 2, wangsu: 1, blob: 3, breed: 2, kingb: 1}, {blob: 3, blobpop: 3, stickac: 3, expose: 3, vital: 2}, {blob: 3, breed: 2, kingb: 1, blobpop: 3},
            {strongac: 3, dsvb: 2, wangsu: 1, stickac: 3, expose: 3, vital: 2}, {blob: 3, breed: 2, kingb: 1, strongac: 3, dsvb: 2, wangsu: 1}];   // T33l 산성 분사기 나무 (DRAW_TEAM=acid, 가지 둘씩. 왕수는 쓸 수 있으면 바로)
          const RSK = [{laserm: 3, markv: 2, crack: 1, burst: 3, beacon: 3}, {burst: 3, twinsn: 3, beacon: 3, trail: 3}, {overkill: 3, relay: 2, streak: 1, twinsn: 3, trail: 3},
            {beacon: 3, burst: 3, twinsn: 3, overkill: 3, relay: 2}, {laserm: 3, markv: 2, crack: 1, beacon: 3, twinsn: 3}];   // 저격포
          const KSK = [{iai: 3, halve: 2, onestroke: 1, afterim: 3, recut: 3}, {flurry: 3, shade: 2, hack: 1, bdance: 3, longtip: 3}, {iai: 3, halve: 2, shift: 1, afterim: 3, recut: 3},
            {flurry: 3, shade: 2, wound: 1, longtip: 3}, {flurry: 3, shade: 2, wound: 1, bdance: 3, longtip: 3}];   // 칼 (T77. 한붓 베기는 쿨타임마다 저절로)
          const DSK = [{addfl: 3, encirc: 2, volley: 1, kamikaze: 3, swoop: 3}, {bigbody: 3, tractor: 2, hangar: 1, bombrun: 3, supply: 3}, {addfl: 3, kamikaze: 3, swoop: 3},
            {bigbody: 3, tractor: 2, hangar: 1}, {addfl: 3, encirc: 2, volley: 1}];   // 드론 (T53c4)
          const CSK = [{thunderb: 3, efield: 2, darkcl: 1, lrod: 3, clap: 3}, {scud: 3, downpour: 3, flood: 1, dump: 3, evap: 2}, {thunderb: 3, efield: 2, darkcl: 1, clap: 3},
            {scud: 3, downpour: 3, murk: 1, dump: 3}, {thunderb: 3, efield: 2, darkcl: 1, lrod: 3}];   // 구름 (T53c5)
          const NSK = { drone: DSK, cloud: CSK, blade: KSK, acid: ASK, rail: RSK, laser: LSK, blaster: BSK, shotgun: GSK, pulse: PSK, mortar: MSK, tesla: TSK };
          if (team === 'acid' && Core.actReady) setInterval(() => { for (let k = 0; k < 5; k++) if (Core.wsReady(k)) Core.act(k); }, 300);
          if (team === 'blade' && Core.brReady) setInterval(() => { for (let k = 0; k < 5; k++) if (Core.brReady(k) || (Core.hackReady && Core.hackReady(k))) (Core.brushTool ? Core.brushTool(k) : Core.brushCut(Core.brushAuto(), k)); }, 300);
          if (team === 'pulse' && Core.agReady) setInterval(() => { for (let k = 0; k < 5; k++) if (Core.agReady(k)) Core.act(k); }, 300);   // 반중력 (액티브)
          S.slots.forEach((w, k) => { w.skp = 20; w.sk = Object.assign({}, NSK[w.type][k]); Core.dirty(w); });
          S.slotDirty = true; S.invDirty = true; }''', os.environ.get('DRAW_TEAM', ''))
        if os.environ.get('DRAW_SIDE'):         # T53c1b: 실제 형태 하나씩 (칸마다 번갈아). full = 형태의 노드 모두, base = 새 노드 18개를 뺀 것
            await pg.evaluate('''([full, alt, cm]) => { const N = ['tracer','lastbelt','deepst','clash','kickup','bait','thickb','dazzle','scatter','gather','tacnuke','dud','softgr','linkck','pillar','trail','blobpop'];
              Core.S.slots.forEach((w, k) => { w.skp = 20; w.form = k % 2; w.sk = {}; const g = {}; for (const n of (alt ? Core.SKILLS[w.type].br[k % 2].nodes.slice().reverse() : Core.SKILLS[w.type].br[k % 2].nodes)) { if ((n.alt && g[n.alt]) || (!full && N.includes(n.id))) continue; if (n.alt) g[n.alt] = 1; w.sk[n.id] = n.max; } Core.dirty(w); });
              setInterval(() => { for (let k = 0; k < 5; k++) if (Core.nkReady(k)) { if (cm) Core.S.slots[k].nkM = 99; Core.act(k); } }, 300); }''', [os.environ['DRAW_SIDE'] == 'full', bool(os.environ.get('DRAW_ALT')), bool(os.environ.get('DRAW_CM'))])
        await pg.evaluate(FOE)
        await pg.evaluate('() => { const P = Core.S.prep; if (P) P.rdy = 0; }')   # 웨이브 앞 준비 시간(T17e)을 건너뜀: 그동안은 무기가 쏘지 않아 연출이 빠진 채 재었다 (T53c1b 에서 고침)
        if os.environ.get('DRAW_SG'):           # T82-그림 샷건: 1.2초마다 적을 처음 자리로 돌려 밀고 나가기와 걷어차기가 이어지게 하고, 밟히지 않는 잔해의 지뢰를 무기마다 8개씩 늘 둔다
            await pg.evaluate('''() => { const o = Core.step, S = Core.S, P = S.enemies.map((e, i) => { if (i % 5 === 0) e.y = Core.H - 45; return [e, e.x, e.y]; }), T = ['basic', 'runner', 'swarm', 'heavy']; let a = 0;
              Core.step = (dt) => { o(dt); a += dt; if (a > 1.2) { a = 0; for (const [e, x, y] of P) { e.x = x; e.y = y; e.cc = 0; e.shvT = null; e.slkT = -9; } for (const w of S.slots) if (w) w.kkT = 0; }
                let n = 0; for (const m of S.mines) if (m.wr && m.tr < 0) { n++; m.t = 8; }
                for (; n < 40; n++) S.mines.push({ x: 100 + (n % 4) * 100, y: 60 + Math.floor(n / 4) * 45, t: 12, tr: -1, R: 60, dmg: 0, st: Core.stats(S.slots[n % 5]), wk: S.slots[n % 5], mini: 0, ph: n * 1.37 % 6, cl: 0, wr: 1, ox: 0, oy: 0, ty: T[n % 4], er: [19, 15, 10, 27][n % 4] }); }; }''')
        if os.environ.get('DRAW_FLING'):
            await pg.evaluate('''() => { const o = Core.step, K = ['nova', 'nuke', 'ball', 'rain', 'giant', 'slug'], T = ['basic', 'runner', 'swarm', 'heavy']; let j = 0;
              Core.step = (dt) => { o(dt); const S = Core.S; let n = 0; for (const f of S.fx) if (f.k === 'fling') n++;
                for (; n < 40; n++, j++) S.fx.push({ k: 'fling', d: 0.8, t: 0.8 * ((j * 0.37) % 1), x: 40 + (j * 83) % 420, y: 120 + (j * 151) % 480, r: 19, ty: T[j % 4], ax: Math.cos(j), ay: -Math.abs(Math.sin(j)), b: K[j % 6] }); }; }''')
        if os.environ.get('DRAW_DRN'):          # T82-그림: 드론의 급강하·견인 광선·납치를 쉬지 않고 되풀이. 납치된 적은 다시 채운다
            await pg.evaluate('''() => { const o = Core.step, H = Core.H, S0 = Core.S.enemies.map((e) => Object.assign({}, e)); let j = 0;
              Core.step = (dt) => { o(dt); const S = Core.S; for (const w of S.slots) if (w && w.dr) { if (!w.trS) w.trT = 0; if (!w.dvS) w.dvT = 0; w.mnX = 2; }
                for (const e of S.enemies) { e.cc = 0; if (!Core.lifted(e) && e.y < H * 0.35) e.y += 180; } while (S.enemies.length < 20) S.enemies.push(Object.assign({}, S0[j++ % S0.length])); }; }''')
        if os.environ.get('DRAW_T11'):          # T11: 적 절반이 정예, 돌격체(예고와 돌진을 되풀이)와 시계체(웨이브를 빠르게). 예전 html 은 같은 자리에 거대체 둘 (새 보스를 모른다)
            await pg.evaluate('''() => { const S = Core.S, nw = !!Core.BOSS_IDS, H = Core.H;
              S.enemies.forEach((e, i) => { if (i % 2) e.elite = 1; });
              const add = (type, x, y) => { const d = Core.ENEMIES[type]; const e = { type, lane: Math.floor(x / 100), x, y, r: d.r, hp: 1e15, maxHp: 1e15, speed: 0, leak: d.leak, gold: 0, boss: true, born: S.t - 1,
                slowT: 0, slowPct: 0, vulnT: 0, vulnPct: 0, cor: 0, corV: 0, corA: 0, corH: 0, corS: -1, burnT: 0, burnDps: 0, burnSt: null, stunT: 0, dead: false, flash: 0, fcB: null, fcN: 0, fcT: 0 };
                if (type === 'charge') e.ch = { ph: 0, t: 0.3, to: e.lane }; S.enemies.push(e); };
              add(nw ? 'charge' : 'giant', 150, H * 0.22); add(Core.STONE ? 'stone' : nw ? 'clock' : 'giant', 350, H * 0.3); add(Core.STONE ? 'jumble' : nw ? 'thief' : 'giant', 250, H * 0.42);
              add(Core.GHOST ? 'ghost' : 'giant', 50, H * 0.5);   // T13a: 망령체 (예전 html 은 그 자리에 거대체)
              if (Core.GHOST) { const o = Core.step; Core.step = (dt) => { o(dt); let n = 0; for (const e of Core.S.enemies) if (!e.boss && n++ < 6) e.hl = 0.3; }; } }''')   # T12: 시계체 -> 석화체, 약탈체 -> 교란체 (예전 html 은 그 자리에 시계체·약탈체). T13a: 일반 적 6명이 늘 망령 회복 빛
        if os.environ.get('DRAW_BOSS'):         # T31: 보스를 골라 늘어놓는다 (예: DRAW_BOSS=giant,summon,corrode). 같은 보스로 예전 html 과 그림만 비교
            await pg.evaluate('''(L) => { const S = Core.S, H = Core.H;
              L.split(',').forEach((type, i) => { const d = Core.ENEMIES[type], x = 90 + (i * 160) % 360, y = H * (0.2 + 0.14 * i);
                S.enemies.push({ type, lane: Math.floor(x / 100), x, y, r: type === 'giant' && Core.GIANT ? Core.GIANT.r : d.r, hp: 1e15, maxHp: 2e15, speed: 0, leak: d.leak, gold: 0, boss: true, born: S.t - 1, abT: 99,
                  slowT: 0, slowPct: 0, vulnT: 0, vulnPct: 0, cor: 0, corV: 0, corA: 0, corH: 0, corS: -1, burnT: 0, burnDps: 0, burnSt: null, stunT: 0, dead: false, flash: 0, fcB: null, fcN: 0, fcT: 0 }); }); }''', os.environ['DRAW_BOSS'])
        if os.environ.get('DRAW_GOLD'):         # T11②: 황금체 하나와 동전. 예전 html 은 황금 적을 모르므로 같은 자리에 거대체 하나
            await pg.evaluate('''() => { const S = Core.S, nw = !!Core.GOLD, H = Core.H, d = Core.ENEMIES[nw ? 'gold' : 'giant'];
              const e = { type: nw ? 'gold' : 'giant', lane: 2, x: 250, y: H * 0.3, r: d.r, hp: 1e15, maxHp: 2e15, speed: 0, leak: d.leak, gold: 0, boss: true, born: S.t - 1,
                slowT: 0, slowPct: 0, vulnT: 0, vulnPct: 0, cor: 0, corV: 0, corA: 0, corH: 0, corS: -1, burnT: 0, burnDps: 0, burnSt: null, stunT: 0, dead: false, flash: 0, fcB: null, fcN: 0, fcT: 0 };
              if (nw) e.gd = { G: 0, mv: 2, to: -1, bt: 1e9, got: 12345, acc: 0 };   // mv, to: T12 전 html 의 레인 옮김 예고 (새 html 은 쓰지 않음)
              S.enemies.push(e);
              if (nw) { const o = Core.step; let acc = 0, j = 0; Core.step = (dt) => { o(dt); acc += dt; while (acc >= 0.1) { acc -= 0.1; j++; S.fx.push({ k: 'coin', d: 1.1, t: 1.1, x: e.x, y: e.y, r: e.r, n: j % 10 ? 1 : 20 }); } }; } }''')
        if os.environ.get('DRAW_CRATE'):        # T11③: 보급 상자. 예전 html 은 보급 상자를 모르므로 같은 자리에 거대체 하나
            await pg.evaluate('''() => { const S = Core.S, nw = !!Core.CRATE, H = Core.H, d = Core.ENEMIES[nw ? 'crate' : 'giant'];
              const e = { type: nw ? 'crate' : 'giant', lane: 2, x: 250, y: H * 0.45, r: d.r, hp: 1e15, maxHp: 2e15, speed: 0, leak: d.leak, gold: 0, boss: true, born: S.t - 1,
                slowT: 0, slowPct: 0, vulnT: 0, vulnPct: 0, cor: 0, corV: 0, corA: 0, corH: 0, corS: -1, burnT: 0, burnDps: 0, burnSt: null, stunT: 0, dead: false, flash: 0, fcB: null, fcN: 0, fcT: 0 };
              if (nw) e.cr = { t: 1e9, id: 7 };
              S.enemies.push(e);
              if (nw) { const o = Core.step; let acc = 0, id = 100; Core.step = (dt) => { o(dt); acc += dt; if (!S.crate) Core.test.crate();
                if (acc >= 1.5) { acc -= 1.5; S.fx.push({ k: 'cropen', d: 1.3, t: 1.3, x: 150, y: H * 0.35, r: d.r, c: 0, v: 1234, g: -1, id: id++ }); } }; } }''')
        if os.environ.get('DRAW_T32'):          # T32b: 사령 나팔 아군 12(강한 아군 3), 분열 탄창 탄 20, 갈라지는 순간 0.1초마다 둘, 처치 조각 0.15초마다, 사령 나팔 소환 0.25초마다 (T32e), 아군 승천 0.15초마다 (T32g) (기준 html 이 모르는 연출은 빠진다)
            await pg.evaluate('''() => { const o = Core.step, S = Core.S, H = Core.H, T = ['basic', 'runner', 'swarm', 'heavy']; let j = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0;
              Core.step = (dt) => { o(dt); const st = Core.stats(S.slots[0]); let na = 0, ns = 0;
                for (const b of S.bullets) { if (b.al) na++; if (b.smg) ns++; }
                for (; na < 12; na++, j++) S.bullets.push({ x: 40 + (j * 83) % 320, y: H * (0.35 + 0.5 * ((j * 0.37) % 1)), vx: 0, vy: -170, sp: 170, dmg: 0, st, hit: [], left: 300, d0: 400, c: st.color, r: 14, pierce: 1e9, rico: 0, split: 0, al: { hp: 50, ty: T[j % 4], r: j % 4 ? 13 : 18, h0: 60, big: j % 4 ? 0 : 1 } });
                for (; ns < 20; ns++, j++) { const an = j * 2.1; S.bullets.push({ x: 50 + (j * 61) % 300, y: H * (0.2 + 0.5 * ((j * 0.29) % 1)), vx: Math.sin(an) * 800, vy: -Math.cos(an) * 800, dmg: 0, st, hit: [], left: 90, d0: 120, c: st.color, r: 3.5, pierce: 0, rico: 0, split: 0, smg: 1 + j % 2 }); }
                a1 += dt; a2 += dt; a3 += dt; a4 += dt;
                while (a1 >= 0.1) { a1 -= 0.1; j++; for (let g = 1; g <= 2; g++) S.fx.push({ k: 'smx', d: 0.42, t: 0.42, x: 60 + (j * 97) % 280, y: H * (0.2 + 0.4 * ((j * 0.41) % 1)), gen: g, c: st.color, a: [-2.2 + j % 3 * 0.3, -0.9] }); }
                while (a3 >= 0.25) { a3 -= 0.25; j++; const x = ((j % 5) + 0.5) * 100; S.fx.push({ k: 'als', d: 1.05, t: 1.05, w: 0.45, x, y: H - 40, ex: x + 20, ey: H * (0.2 + 0.4 * ((j * 0.43) % 1)), r: 13, c: st.color, big: j % 4 ? 0 : 1, sd: (j * 0.37) % 1 }); }
                while (a4 >= 0.15) { a4 -= 0.15; j++; const bg = j % 4 ? 0 : 1, d = bg ? 0.8 : 0.62; S.fx.push({ k: 'alx', d, t: d, x: 40 + (j * 89) % 320, y: H * (0.3 + 0.5 * ((j * 0.47) % 1)), r: bg ? 18 : 13, ty: T[j % 4], c: st.color, big: bg, sp: 102, f: 0.35 + 0.65 * ((j * 0.61) % 1) }); } }; }''')
        if os.environ.get('DRAW_RALLY'):        # T33n: 결전의 북 발동 연출을 끝나자마자 새로 (1.7초마다) (기준 html 은 그리지 않음)
            await pg.evaluate('''() => { const o = Core.step, S = Core.S; let a = 0; Core.step = (dt) => { o(dt); a += dt; while (a >= 1.7) { a -= 1.7; S.fx.push({ k: 'rally', d: 10, t: 10, x: 250, y: 80 }); } }; }''')
        if os.environ.get('DRAW_HOP'):          # T53c-그림: 과잉 살상의 꺾이는 탄 (0.4초마다 세 번 넘어가는 한 발. 벤치의 적은 죽지 않아 따로 부른다). T82-그림: 증폭 전달의 조각(fr·to·am)과 이중 저격의 색(tw), 잠든 탄이 깨어남도 함께 (예전 html 은 모르는 값을 무시)
            await pg.evaluate('''() => { const o = Core.step, S = Core.S, H = Core.H; let a = 0, j = 0; Core.step = (dt) => { o(dt); a += dt;
              while (a >= 0.4) { a -= 0.4; j++; const c = Core.WEAPONS.rail.color, P = [[250, H - 2], [60 + j * 97 % 380, H * .6], [60 + j * 61 % 380, H * .3], [60 + j * 137 % 380, H * .5], [60 + j * 43 % 380, H * .2]], E = P.map((p, i) => ({ type: ['basic', 'heavy', 'runner', 'swarm'][(i + j) % 4], r: [17, 27, 16, 12][(i + j) % 4], x: p[0], y: p[1], dead: true }));
                S.fx.push({ k: 'wake', d: 0.26, t: 0.26, x: P[4][0], y: P[4][1], e: E[4], w: S.slots[1], i: 0, c }, { k: 'wakeb', d: 0.3, t: 0.3, x0: P[2][0], y0: P[2][1], x1: P[3][0], y1: P[3][1], fr: E[2], to: {}, am: 1, c });
                for (let i = 0; i < 4; i++) S.fx.push({ k: 'rail', d: 0.22, t: 0.22, x0: P[i][0], y0: P[i][1], x1: P[i + 1][0], y1: P[i + 1][1], rc: i ? 0 : 1, ri: i ? 1 : 0, fr: E[i], to: E[i + 1], am: 1, tw: i || j % 2 ? 0 : 1, c }); } }; }''')
        if os.environ.get('DRAW_DARE'):         # T26: 도전 웨이브의 어두운 전장
            await pg.evaluate('(() => { const S = Core.S; S.ch = { c: [], n: S.wn }; S.prep.phase = "wave"; S.prep.rdy = 0; })()')
        if os.environ.get('DRAW_WVA'):          # T68e: 웨이브 중 골동품. 짚 인형, 맞는 허수아비 둘, 돌 아군 넷(네 종류)과 작은 것 넷, 0.7초마다 대신 맞는 빛줄기와 부서지는 돌 (기준 html 은 그리지 않음)
            await pg.evaluate('''() => { const S = Core.S, H = Core.H, E = Core.ANT && Core.ANT.egg && Core.ANT.egg.ty; if (!E) return; const o = Core.step, L = []; let a = 0, j = 0, i = 0;
              S.inv[0] = Object.assign(Core.mkItem('doll'), { out: 1 }); for (const ty in E) L.push({ ty, x: 70 + 120 * i, y: H * (i % 2 ? .6 : .35), u: 1, hp: .3 + .2 * i, h0: 1, r: E[ty].r, sp: 0, wt: 0, w0: 0, t: 1e9, kid: 0, b: i++ * .31 });
              for (let k = 0; k < 4; k++) L.push({ ty: k % 2 ? 'split' : 'summon', x: 60 + 110 * k, y: H * .75, u: 1, hp: 1, h0: 1, r: k % 2 ? 33 : 13, sp: 0, wt: 0, w0: 0, t: 0, kid: 1, b: k * .2 });
              Core.step = (dt) => { S.fa = null; o(dt); S.fa = { sc: [1, 3].map((k) => (S._sc = S._sc || {})[k] || (S._sc[k] = { k, hp: 90, b: 0, ht: 0 })), al: L }; for (const c of S.fa.sc) c.ht = S.t; let n = 0; for (const e of S.enemies) if (n++ < 6) e.hdT = S.t;
                a += dt; while (a >= .7) { a -= .7; j++; S.fx.push({ k: 'dollx', d: .7, t: .7, x: 100 + j * 97 % 300, y: 120, r: 50, c: ['ru', 'sl', 'gh', 'st', 'jb'][j % 5], u: 2 }, { k: 'stx', d: .9, t: .9, x: 60 + j * 83 % 380, y: H * .5, r: j % 2 ? 84 : 33, ty: 'giant', kid: j % 2 ? 0 : 1, sd: j * .37 % 1 }); } }; }''')
        if os.environ.get('DRAW_HATCH'):        # T68-그림3: 알 둘이 쉬지 않고 부화하고(0.9초 뒤 일어서서 0.6초), 1초마다 항아리 둘이 깨진다 (실제로는 한 웨이브에 한두 번. 기준 html 은 항아리를 그리지 않음)
            await pg.evaluate('''() => { const S = Core.S, H = Core.H, E = Core.ANT.egg.ty, o = Core.step, mk = (j) => { const ty = ['giant', 'charge', 'split', 'summon'][j % 4]; return { ty, x: j % 2 ? 340 : 140, y: H - 60, u: 1, hp: 1, h0: 1, r: E[ty].r, sp: 0, wt: .9, w0: .9, t: 1e9, kid: 0, b: S.t }; }; let j = 0, L = [mk(j++), mk(j++)], a = 0, q = 0;
              Core.step = (dt) => { S.fa = null; o(dt); a += dt; q += dt; for (const g of L) if (g.wt > 0) g.wt -= dt; if (a >= 1.5) { a = 0; L = [mk(j++), mk(j++)]; } S.fa = { sc: [], al: L }; while (q >= 1) { q -= 1; S.fx.push({ k: 'jarx', d: 1, t: 1, x: 100 + j * 97 % 300, lv: [2, 4] }); } }; }''')
        if os.environ.get('DRAW_FLUTE'):        # T68d: 준비 시간의 피리 레인 (준비 시간에 머묾. 기준 html 도 같은 장면에서 레인만 없음)
            await pg.evaluate('() => { const o = Core.step, S = Core.S; S.wave.fl = 2; Core.step = (dt) => { S.prep.rdy = 1e6; o(dt); }; S.prep.rdy = 1e6; }')
        if os.environ.get('DRAW_TMAP'):         # T68f: 보물 지도의 임무 표시 셋 (이은 블록 수가 초당 열 번 바뀌게: 실제보다 잦음)
            await pg.evaluate('''() => { const o = Core.step, S = Core.S; ['boss', 'link', 'combo'].forEach((m, i) => { S.inv[i] = Object.assign(Core.mkItem('tmap'), { m }); }); S.prep.phase = 'wave'; S.prep.rdy = 0; let n = 0;
              Core.step = (dt) => { o(dt); S.slots[0].lkN = 1 + (n++ / 6 | 0) % 7; }; }''')
        if os.environ.get('DRAW_REGEN'):        # T11④: 일반 적이 모두 재생 빛 (예전 html 은 그리지 않는다)
            await pg.evaluate('() => { const o = Core.step; Core.step = (dt) => { o(dt); for (const e of Core.S.enemies) if (!e.boss) e.rg = 0.3; }; }')
        if os.environ.get('DRAW_RAIN'):
            await pg.evaluate('''() => { const o = Core.step;
              Core.step = (dt) => { o(dt); const S = Core.S;
                for (const w of S.slots) if (w && Core.stats(w).dpo && !(w.dpT > 0)) w.dpc = Math.min(w.dpc == null ? 9 : w.dpc, 0.3); }; }''')
        cdp = await c.new_cdp_session(pg)
        await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
        await pg.evaluate('() => { for (let i = 0; i < 240; i++) { window.__tick(1); window.__flush(); } }')
        for st in sets:
            names = [] if st == 'none' else st.split(',')
            await pg.evaluate('(n) => window.__off(n, true)', names)
            r = await pg.evaluate('''() => { for (let i = 0; i < 30; i++) { window.__tick(1); window.__flush(); }
              const d = []; for (let i = 0; i < 240; i++) { const t0 = performance.now(); window.__tick(1); window.__flush(); d.push(performance.now() - t0); }
              d.sort((a, b) => a - b); const S = Core.S;
              return { avg: d.reduce((a, b) => a + b, 0) / d.length, p95: d[Math.floor(d.length * 0.95)], bul: S.bullets.length, fx: S.fx.length, mines: S.mines.length, pools: S.pools.length, cor: S.enemies.filter(e => e.cor > 0).length }; }''')
            await pg.evaluate('(n) => window.__off(n, false)', names)
            print('%-6s %-16s %-40s avg %5.1f ms  p95 %5.1f  (bullets %d fx %d mines %d pools %d corroded %d)' % (theme, name, st, r['avg'], r['p95'], r['bul'], r['fx'], r['mines'], r['pools'], r['cor']))
        if errs: print('errs', errs[:2])
        await b.close()
asyncio.run(main())
