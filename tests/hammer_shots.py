"""석화체의 돌과 망치 블록 (T34, T34-그림): 돌이 굳으며 망치가 튀어나와 박힘, 망치 표식(돌 쪽으로 톡톡), 망치를 집으면 돌이 빛남,
   망치를 돌 쪽으로 밀어 깸. 연출을 SLOW 배로 늦춰 판 부분만 찍고 한 장에 모은다.
   실행: python tests/hammer_shots.py [테마=paper] [rm]   -> dist/hammer/<테마>[_rm]_*.png, 모음 <테마>[_rm]_sheet.png"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEME = sys.argv[1] if len(sys.argv) > 1 else 'paper'
RM = 'rm' in sys.argv[2:]
SLOW = 0.2
OUT = os.path.join(ROOT, 'dist', 'hammer'); os.makedirs(OUT, exist_ok=True)
TAG = f'{THEME}{"_rm" if RM else ""}'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, reduced_motion='reduce' if RM else 'no-preference')
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.add_init_script(f"localStorage.setItem('shape-defense-theme', '{THEME}'); localStorage.setItem('shape-defense-mute', '1');")
        await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(700)
        btn = await pg.query_selector('text=시작')
        if btn: await btn.click()
        await pg.wait_for_timeout(600)
        ev = pg.evaluate
        await ev("() => { const S = Core.S; S.cheat = { god: true }; S.spawnAcc = -1e9; S.bossOnly = 'stone'; Core.test.boss(); }")
        await pg.wait_for_timeout(3400)
        boss = "Core.S.enemies.find(e => e.type === 'stone' && !e.dead)"
        await ev(f"() => {{ const e = {boss}; e.hp = e.maxHp = 1e15; e.speed = 0; e.abT = 1e9; }}")
        box = await ev("() => { const q = document.querySelector('#m3cv').getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; }")
        clip = {'x': box['x'], 'y': box['y'], 'width': box['w'], 'height': box['h']}
        def cell(i):
            N, R = 5, 5; cw = box['w'] / N; ch = (box['h'] - 6) / R
            return box['x'] + (i % N + 0.5) * cw, box['y'] + 6 + (i // N + 0.5) * ch
        shots = []
        async def shot(name):
            path = os.path.join(OUT, f'{TAG}_{name}.png'); await pg.screenshot(path=path, clip=clip); shots.append((name, path))
        # 시간을 늦춘다 (판 연출은 performance.now, 게임은 requestAnimationFrame 의 시각)
        await ev(f"""() => {{ const o = performance.now.bind(performance), b0 = o(); performance.now = () => b0 + (o() - b0) * {SLOW};
          const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf((t) => f(performance.now()));
          const st = window.setTimeout; window.setTimeout = (f, d, ...a) => st(f, (d || 0) / {SLOW}, ...a); }}""")
        # 석화 예고를 바로 걸고, 굳는 순간부터 찍는다
        await ev(f"() => {{ const e = {boss}; e.abT = 0.01; }}")
        await pg.wait_for_function("Core.S.m3.sw && Core.S.m3.sw.length > 0", polling=10)
        await ev(f"() => {{ const e = {boss}; e.abT = 1e9; Core.S.m3.sw.forEach(w => w.t = 0.02); }}")
        await pg.wait_for_function("Core.S.m3.g.some(o => o && o.hm)", polling=5)
        born = await ev("() => [Core.S.m3.g.findIndex(o => o.pt && o.st), Core.S.m3.g.findIndex(o => o.hm)]")
        for k, ms in enumerate([150, 330, 450, 560, 670, 780, 890, 1000, 1150]):
            await pg.wait_for_timeout(int((ms - (0 if k == 0 else [150, 330, 450, 560, 670, 780, 890, 1000, 1150][k - 1])) / SLOW))
            await shot(f'1_born{k}')
        # 톡톡: 한 주기 안에서 몇 장
        for k in range(6):
            await pg.wait_for_timeout(int(140 / SLOW)); await shot(f'2_tap{k}')
        # 망치를 돌 옆으로 옮겨 놓고(판 모형을 직접), 집어 들면 돌이 빛남
        r = await ev("""() => { const b = Core.S.m3, N = b.C, s = b.g.findIndex(o => o.pt && o.st), h = b.g.findIndex(o => o.hm);
          const nb = [s - N, s + N, s % N ? s - 1 : -1, s % N < N - 1 ? s + 1 : -1].filter(i => i >= 0 && i < b.g.length && !b.g[i].st && i !== h)[0];
          const t = b.g[nb]; b.g[nb] = b.g[h]; b.g[h] = t; return [s, nb]; }""")
        await pg.wait_for_timeout(int(500 / SLOW)); await shot('3_next')
        hx, hy = cell(r[1])
        await pg.mouse.move(hx, hy); await pg.mouse.down()
        await pg.wait_for_timeout(int(300 / SLOW)); await shot('4_hold')
        sx, sy = cell(r[0])
        await pg.mouse.move(hx + (sx - hx) * 0.5, hy + (sy - hy) * 0.5, steps=3)
        t0 = 0
        for k, ms in enumerate([40, 90, 130, 160, 185, 215, 260, 330, 430, 560]):
            await pg.wait_for_timeout(int((ms - t0) / SLOW)); t0 = ms; await shot(f'5_smash{k}')
        await pg.mouse.up()
        await pg.wait_for_timeout(int(400 / SLOW)); await shot('6_after')
        print('errors:', errs or 'none')
        await b.close()
    # 돌과 망치 둘레만 잘라 모은다
    W, H = Image.open(shots[0][1]).size; cw, ch = W / 5, (H - 12) / 5
    idx = born + r; c0 = max(0, min(i % 5 for i in idx) - 1); c1 = min(4, max(i % 5 for i in idx) + 1); r0 = max(0, min(i // 5 for i in idx) - 1); r1 = min(4, max(i // 5 for i in idx) + 1)
    box2 = (int(c0 * cw), int(12 + r0 * ch), int((c1 + 1) * cw), int(12 + (r1 + 1) * ch))
    ims = [Image.open(p).crop(box2) for _, p in shots]
    w, h = ims[0].size; cols = 6; rows = (len(ims) + cols - 1) // cols
    sh = Image.new('RGB', (w * cols, h * rows), 'white')
    for k, im in enumerate(ims): sh.paste(im, ((k % cols) * w, (k // cols) * h))
    sh.save(os.path.join(OUT, f'{TAG}_sheet.png'))
asyncio.run(main())
