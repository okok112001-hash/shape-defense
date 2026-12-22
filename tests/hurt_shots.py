"""기지 피해 연출(T17h)을 프레임 단위로 찍는다: 화면 가장자리 붉은 기운, 닿은 자리의 빛, 체력이 낮을 때 맥박.
   실행: python tests/hurt_shots.py [테마,…=paper] [rm] [x1]  -> dist/hurt/<테마>_<장면>.png (휴대폰 화면 전체, 360x640)
   rAF 를 가로채 1/60초씩 직접 돌려 같은 프레임을 찍는다(draw_bench 와 같은 방식). 기지 무적, 적은 지운다."""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = [a for a in sys.argv[1:] if a not in ('rm', 'x1')]
RM = 'rm' in sys.argv[1:]
DSF = 1 if 'x1' in sys.argv[1:] else 2
THEMES = (args[0] if args else 'paper').split(',')
OUT = os.path.join(ROOT, 'dist', 'hurt'); os.makedirs(OUT, exist_ok=True)
INIT = '''
(() => {
  const q = []; window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.__ts = 1000;
  window.__tick = (n) => { for (let i = 0; i < n; i++) { window.__ts += 1000 / 60; const run = q.splice(0); for (const cb of run) cb(window.__ts); } };
})();
'''
# (장면 이름, 피해, 맞은 뒤 프레임 수, 체력 비율)
SCENES = [('small_04', 3, 4, 1), ('small_15', 3, 15, 1), ('big_03', 25, 3, 1), ('big_10', 25, 10, 1), ('big_24', 25, 24, 1), ('big_45', 25, 45, 1)]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for th in THEMES:
            c = await b.new_context(viewport={'width': 360, 'height': 640}, device_scale_factor=DSF, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
            await c.add_init_script(INIT)
            pg = await c.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.add_init_script(f"localStorage.setItem('shape-defense-theme', '{th}'); localStorage.setItem('shape-defense-mute', '1');")
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
            ev = pg.evaluate
            await ev("() => window.__tick(5)")
            btn = await pg.query_selector('text=시작')
            if btn: await btn.click()
            await ev("() => { window.__tick(5); const S = Core.S; S.cheat = { god: true }; S.prep.rdy = 0; window.__tick(400); }")   # 준비 시간을 넘기고 적이 조금 나오게
            pre = f'{th}{"_rm" if RM else ""}'
            async def hit(n, x):
                await ev(f"() => {{ const S = Core.S; S.fx.push({{ k: 'leak', d: 0.5, t: 0.5, x: {x}, n: {n} }}); S.hitFlash = 0.3; }}")
            for name, n, fr, hp in SCENES:
                await ev("() => { Core.S.enemies.length = 0; window.__tick(200); }")   # 앞 장면이 다 사라지게 (적이 기지에 닿지 않게 지운다)
                await hit(n, 140 if n < 10 else 330)
                await ev(f"() => window.__tick({fr})")
                await pg.screenshot(path=os.path.join(OUT, f'{pre}_{name}.png'))
            # 잇따라 맞음: 0.12초마다 작은 피해 8번
            await ev("() => window.__tick(200)")
            for i in range(8):
                await hit(3, 60 + i * 37); await ev("() => window.__tick(7)")
            await pg.screenshot(path=os.path.join(OUT, f'{pre}_burst.png'))
            # 체력 낮음: 맥박 (첫 박 꼭대기와 쉼)
            await ev("() => { const S = Core.S; S.hp = S.maxHp * 0.12; window.__tick(240); }")
            T = await ev("() => { const r = Core.S.hp / Core.S.maxHp, low = 0.4 + 0.6 * (0.3 - r) / 0.3; return (1.3 - 0.3 * low) * 1000; }")
            ts = await ev("() => window.__ts")
            to_peak = ((0.1 * T - (ts % T)) % T) / (1000 / 60)
            await ev(f"() => window.__tick({max(1, round(to_peak))})")
            await pg.screenshot(path=os.path.join(OUT, f'{pre}_low_peak.png'))
            print(th, 'peak', await ev("() => document.getElementById('hurt').children[2].style.opacity"))
            await ev(f"() => window.__tick({round(0.45 * T / (1000 / 60))})")
            await pg.screenshot(path=os.path.join(OUT, f'{pre}_low_rest.png'))
            st = await ev("() => ({ hidden: document.getElementById('hurt').hidden, o: [...document.getElementById('hurt').children].map(e => e.style.opacity) })")
            print(th, st)
            await c.close()
        print('errors', errs)
        await b.close()

asyncio.run(main())
