"""석화체의 돌과 망치 블록 (2026-12-10): 돌이 굳으며 망치가 날아가 박힘, 망치 표식, 망치를 돌 쪽으로 밀어 깸.
   실행: python tests/hammer_shots.py [테마=paper] [rm]   -> dist/hammer/<테마>_*.png (판 부분만)"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEME = sys.argv[1] if len(sys.argv) > 1 else 'paper'
RM = 'rm' in sys.argv[2:]
OUT = os.path.join(ROOT, 'dist', 'hammer'); os.makedirs(OUT, exist_ok=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.add_init_script(f"localStorage.setItem('shape-defense-theme', '{THEME}'); localStorage.setItem('shape-defense-mute', '1');")
        await pg.goto(pathlib.Path(ROOT, 'index.html').as_uri()); await pg.wait_for_timeout(700)
        btn = await pg.query_selector('text=시작')
        if btn: await btn.click()
        await pg.wait_for_timeout(600)
        ev = pg.evaluate
        box = await ev("() => { const r = document.querySelector('#m3') || [...document.querySelectorAll('canvas')].pop(); const q = r.getBoundingClientRect(); return { x: q.x, y: q.y, width: q.width, height: q.height }; }")
        async def shot(name, w=0):
            if w: await pg.wait_for_timeout(w)
            await pg.screenshot(path=os.path.join(OUT, f'{THEME}{"_rm" if RM else ""}_{name}.png'))
        await ev("() => { const S = Core.S; S.cheat = { god: true }; S.spawnAcc = -1e9; S.bossOnly = 'stone'; Core.test.boss(); }")
        await pg.wait_for_timeout(3400)
        boss = "Core.S.enemies.find(e => e.type === 'stone' && !e.dead)"
        await ev(f"() => {{ const e = {boss}; e.hp = e.maxHp = 1e15; e.speed = 0; e.abT = 0.05; }}")
        await shot('1_warn', 2000)
        await pg.wait_for_timeout(1950 - 1650)
        for k, w in enumerate([120, 160, 160, 200, 500]):
            await shot(f'2_fly{k}', w)
        await ev(f"() => {{ const e = {boss}; e.abT = 1e9; }}")
        await shot('3_idle', 1500)
        # 망치를 돌 옆으로 옮겨 놓고(판 모형을 직접) 돌 쪽으로 민다
        r = await ev("""() => { const b = Core.S.m3, N = b.C, s = b.g.findIndex(o => o.pt && o.st), h = b.g.findIndex(o => o.hm);
          const nb = [s - N, s + N, s % N ? s - 1 : -1, s % N < N - 1 ? s + 1 : -1].filter(i => i >= 0 && i < b.g.length && !b.g[i].st && i !== h)[0];
          const t = b.g[nb]; b.g[nb] = b.g[h]; b.g[h] = t; return [s, nb]; }""")
        await shot('4_next', 600)
        print('smash', await ev(f"() => JSON.stringify(Core.m3Swap({r[1]}, {r[0]}))"))
        for k, w in enumerate([60, 120, 150, 400]):
            await shot(f'5_smash{k}', w)
        print('errors:', errs or 'none')
        await b.close()
asyncio.run(main())
