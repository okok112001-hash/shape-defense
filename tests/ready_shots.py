"""웨이브 앞 준비 시간의 설명 카드(T17e)를 웨이브 종류마다 찍는다.
   실행: python tests/ready_shots.py [테마,…=paper] [가로 세로=360 640] [rm]  -> dist/ready/<테마>_<종류>.png (전장 위쪽), <테마>_full.png
   시작 버튼으로 연결 모드 게임을 연 뒤, 준비 시간을 끝냈다가 웨이브 종류를 바꿔 다시 준비 시간을 건다(카드는 다시 뜰 때 종류를 읽는다)."""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = [a for a in sys.argv[1:] if a != 'rm']
RM = 'rm' in sys.argv[1:]
THEMES = (args[0] if args else 'paper').split(',')
VW, VH = (int(args[1]), int(args[2])) if len(args) > 2 else (360, 640)
OUT = os.path.join(ROOT, 'dist', 'ready'); os.makedirs(OUT, exist_ok=True)
IDS = ['mix', 'heavy', 'fast', 'swarm', 'focus', 'line', 'elite']

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for th in THEMES:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
            pg = await c.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.add_init_script(f"localStorage.setItem('shape-defense-theme', '{th}'); localStorage.setItem('shape-defense-mute', '1');")
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(700)
            btn = await pg.query_selector('text=시작')
            if btn: await btn.click()
            await pg.wait_for_timeout(900)
            ev = pg.evaluate
            await ev("() => { Core.S.cheat = { god: true }; }")
            pre = f'{th}{"_rm" if RM else ""}'
            st = await ev("() => { const P = Core.S.prep, el = document.getElementById('readyCard'); return { rdy: +P.rdy.toFixed(2), wt: Core.S.wt, en: Core.S.enemies.length, hidden: el.hidden, txt: el.innerText.split(String.fromCharCode(10)).join(' / ') }; }")
            print(th, 'first', st)
            await pg.screenshot(path=os.path.join(OUT, pre + '_full.png'))
            fr = await ev("() => { const r = document.getElementById('fieldWrap').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }")
            for i, v in enumerate(IDS):
                await ev("() => { Core.S.prep.rdy = 0; }"); await pg.wait_for_timeout(450)
                await ev(f"() => {{ const S = Core.S; S.wave.v = '{v}'; S.wave.n = {i + 2}; S.prep.rdy = 5; }}"); await pg.wait_for_timeout(700)
                await pg.screenshot(path=os.path.join(OUT, f'{pre}_{i}{v}.png'), clip=fr)
            # 바로 시작 버튼을 눌러 본다 (탭)
            await pg.tap('[data-act=readyGo]'); await pg.wait_for_timeout(500)
            print(th, 'after tap', await ev("() => ({ rdy: Core.S.prep.rdy, hidden: document.getElementById('readyCard').hidden })"))
            await c.close()
        print('errors', errs)
        await b.close()

asyncio.run(main())
