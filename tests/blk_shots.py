"""대처가 필요한 보스 블록 알림 (T45): 보스마다(부식체·봉쇄체·망령체·석화체)
   ① 보스 → 블록 빛줄기 (시간을 SLOW 배로 늦춰 화면 전체), ② 물길 맥박과 블록을 떼면 풀리는 연출, ③ 그냥 두면 기울기 → 손가락 시범 (판만).
   실행: python tests/blk_shots.py [테마=paper] [rm] [보스,…]   -> dist/blk/<테마>[_rm]_<보스>_*.png, 판 장면 모음 <테마>[_rm]_<보스>_sheet.png"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[1:]
THEME = ARGS[0] if ARGS and ARGS[0] != 'rm' else 'paper'
RM = 'rm' in ARGS
BOSSES = next((a.split(',') for a in ARGS[1:] if a != 'rm'), ['corrode', 'jammer', 'ghost', 'stone'])
SLOW = 0.2
OUT = os.path.join(ROOT, 'dist', 'blk'); os.makedirs(OUT, exist_ok=True)
TAG = f'{THEME}{"_rm" if RM else ""}'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, reduced_motion='reduce' if RM else 'no-preference')
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.add_init_script(f"""localStorage.setItem('shape-defense-theme', '{THEME}'); localStorage.setItem('shape-defense-mute', '1');
          (() => {{ const o = performance.now.bind(performance); let last = o(), acc = last; window._slow = 1;   // 늦출 수 있는 시계 (판 연출은 performance.now, 게임은 rAF 시각)
            performance.now = () => {{ const t = o(); acc += (t - last) * window._slow; last = t; return acc; }};
            const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf(() => f(performance.now())); }})();""")
        await pg.goto(pathlib.Path(ROOT, 'index.html').as_uri()); await pg.wait_for_timeout(700)
        btn = await pg.query_selector('text=시작')
        if btn: await btn.click()
        await pg.wait_for_timeout(600)
        for t in ['무작위', '시작']:            # 시작 무기 고르기 창이 뜨면
            q = await pg.query_selector(f'#overlay button:has-text("{t}")')
            if q: await q.click(); await pg.wait_for_timeout(300)
        ev = pg.evaluate
        await ev("() => { const S = Core.S; S.cheat = { god: true }; S.spawnAcc = -1e9; Core.readyGo(); }")
        box, clip = {}, {}
        def cell(i):
            N, R = 5, 5; cw = box['w'] / N; ch = (box['h'] - 6) / R
            return box['x'] + (i % N + 0.5) * cw, box['y'] + 6 + (i // N + 0.5) * ch
        boss = "(t) => Core.S.enemies.find(e => e.type === t && !e.dead)"
        for B in BOSSES:
            shots = []
            async def shot(name, full=False):
                path = os.path.join(OUT, f'{TAG}_{B}_{name}.png')
                await pg.screenshot(path=path, clip=None if full else clip); (None if full else shots.append((name, path)))
            await ev(f"""() => {{ const S = Core.S; for (const e of S.enemies) if (e.boss) e.dead = true; S.enemies = S.enemies.filter(e => !e.dead);
                const b = S.m3; for (const o of b.g) {{ delete o.ru; delete o.rs; delete o.ruw; delete o.sl; delete o.gh; delete o.ghw; delete o.st; delete o.pt; delete o.hm; }} b.sw = null;
                const k = 2, t = S.slots[k].type; for (const r of [0, 1, 2, 3]) b.g[r * b.C + k].s = t;
                S.bossOnly = '{B}'; S.pendingBoss = null; Core.test.boss(); }}""")
            await pg.wait_for_function(f"!!({boss})('{B}')", polling=50, timeout=15000)
            await pg.wait_for_timeout(300)
            await ev(f"() => {{ const e = ({boss})('{B}'); e.hp = e.maxHp = 1e15; e.speed = 0; e.y = Math.max(e.y, 150); e.abT = 1e9; if (e.x < 120) e.x = 140; }}")
            await pg.wait_for_timeout(400)
            box.update(await ev("() => { const q = document.querySelector('#m3cv').getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; }"))   # 웨이브 중의 판 자리
            clip.update({'x': box['x'], 'y': box['y'] - 4, 'width': box['w'], 'height': box['h'] + 4})
            # ① 빛줄기: 능력을 바로 쓰게 하고 시간을 늦춰 화면 전체를 찍는다
            await ev(f"() => {{ window._slow = {SLOW}; const e = ({boss})('{B}'); e.abT = 0.01; }}")
            await pg.wait_for_function("__blk.cast.length > 0", polling=5, timeout=15000)
            await ev(f"() => {{ const e = ({boss})('{B}'); e.abT = 1e9; }}")
            for k, ms in enumerate([90, 200, 300, 400, 520]):
                await pg.wait_for_timeout(int((ms - ([0, 90, 200, 300, 400][k])) / SLOW)); await shot(f'1_beam{k}', True)
            await ev("() => { window._slow = 1; }")
            if B == 'stone':   # 석화: 굳을 칸의 열을 그 무기 블록으로 이어 두어 돌이 줄을 막게 한다
                await ev("() => { const S = Core.S, b = S.m3, w = b.sw[0].i, c = w % b.C, t = S.slots[c].type; for (let r = 0; r <= Math.min(b.R - 1, Math.floor(w / b.C) + 1); r++) { const o = b.g[r * b.C + c]; if (!o.hm) o.s = t; } }")
            await pg.wait_for_function("Core.S.m3.g.some(o => o && (o.ru > 0 || o.sl > 0 || o.gh > 0 || (o.st && o.pt)))", polling=50, timeout=15000)
            await ev(f"() => {{ const e = ({boss})('{B}'); e.abT = 1e9; }}")
            # ② 물길 맥박
            await pg.wait_for_timeout(1300); await shot('2_pulse0')
            await pg.wait_for_timeout(350); await shot('2_pulse1')
            # ③ 그냥 두면: 기울기, 손가락 시범
            await pg.wait_for_function("__blk.ep.tl === 1", polling=20, timeout=15000)
            for k in range(3): await pg.wait_for_timeout(150); await shot(f'3_tilt{k}')
            try: await pg.wait_for_function("!!__blk.dm", polling=20, timeout=25000)
            except Exception:
                print(B, 'no demo', await ev("() => JSON.stringify({ ep: __blk.ep, list: __blk.list, opt: 1, g: Core.S.m3.g.map(o => o.s[0] + (o.sl > 0 ? 'L' : '') + (o.gh > 0 ? 'G' : '')).join(' '), e: Core.S.enemies.filter(e => e.boss).map(e => [e.type, e.abT]) })")); raise
            for k, ms in enumerate([250, 550, 800, 1050, 1300]):
                await pg.wait_for_timeout(ms - [0, 250, 550, 800, 1050][k]); await shot(f'4_demo{k}')
            # 고치기: 시범이 보인 한 수를 손가락으로 (부식·봉쇄·망령은 풀리는 연출)
            mv = await ev("() => { const p = __blk.list[0]; return p ? __blk.fix(Core.S.m3, p) : null; }")
            await pg.wait_for_timeout(1200)
            if mv:
                x0, y0 = cell(mv['from']); x1, y1 = x0 + mv['dx'] * box['w'] / 5 * 0.8, y0 + mv['dy'] * (box['h'] - 6) / 5 * 0.8
                await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.mouse.move(x1, y1, steps=4); await pg.mouse.up()
                for k, ms in enumerate([70, 200, 340, 520]):
                    await pg.wait_for_timeout(ms - [0, 70, 200, 340][k]); await shot(f'5_fix{k}')
            if shots:   # 판 장면 모음
                ims = [Image.open(q[1]) for q in shots]; w, h = ims[0].size; n = 5; rows = (len(ims) + n - 1) // n
                sh = Image.new('RGB', (w * n, h * rows), 'white')
                for j, im in enumerate(ims): sh.paste(im, ((j % n) * w, (j // n) * h))
                sh.save(os.path.join(OUT, f'{TAG}_{B}_sheet.png'))
        print('errors', len(errs), errs[:3]); await b.close()
asyncio.run(main())
