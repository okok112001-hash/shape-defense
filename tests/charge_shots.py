"""돌격체(황소) 연출 캡처: 시간을 늦춰(SLOW) 콧김, 옮기기 전 땅 긁기, 돌진, 멈춤을 차례로 찍고 한 장에 모은다.
   실행: python tests/charge_shots.py [테마=paper] [rm]   -> dist/charge/<테마>_sheet.png"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEME = sys.argv[1] if len(sys.argv) > 1 else 'paper'
RM = 'rm' in sys.argv[2:]
SLOW = float(os.environ.get('SLOW', '0.2'))
OUT = os.path.join(ROOT, 'dist', 'charge'); os.makedirs(OUT, exist_ok=True)
SLOWJS = f"""(()=>{{const S={SLOW},o=performance.now.bind(performance),b=o();performance.now=()=>b+(o()-b)*S;
  const r=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=(f)=>r((ts)=>f(b+(ts-b)*S));}})()"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.add_init_script(f"localStorage.setItem('shape-defense-theme', '{THEME}'); localStorage.setItem('shape-defense-mute', '1'); localStorage.setItem('shape-defense-tut', '1');" + SLOWJS)
        await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(1500)
        btn = await pg.query_selector('text=시작')
        if btn: await btn.click()
        await pg.wait_for_timeout(1500)
        if await pg.query_selector('[data-act=pickRnd]'):   # 시작 무기 고르기
            await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(1250); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(3000)
        await pg.wait_for_function("() => Core.S.wave", timeout=60000)
        ev = pg.evaluate
        await ev("() => { const S = Core.S; S.cheat = { god: true }; S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = 0; const T = ['blaster', 'shotgun', 'laser', 'mortar', 'tesla']; T.forEach((t, k) => { S.slots[k] = Core.newWeapon(t); }); for (let i = 0; i < 25; i++) S.m3.g[i].s = 'pulse'; S.m3.pool = T; S.slotDirty = true; }")
        await ev("() => { const S = Core.S; S.enemies = []; S.pendingBoss = null; Core.test.boss('charge'); }")
        await pg.wait_for_function("() => Core.S.enemies.some(e => e.type === 'charge')", timeout=60000)
        hold = "const S = Core.S, e = S.enemies.find(e => e.type === 'charge'); S.enemies = [e]; e.hp = e.maxHp = 1e9; e.speed = 0; e.y = 230; e.abT = 99;"
        await ev(f"() => {{ {hold} e.x = 250; e.lane = 2; e.ch = {{ pw: 1, ph: 0, t: 99, to: 2 }}; e._snT = 0.02; }}")
        frames = []
        async def snap(label):
            cx = await ev("() => { const e = Core.S.enemies.find(e => e.type === 'charge'), cv = document.querySelector('canvas'), r = cv.getBoundingClientRect(); return [r.left + e.x * r.width / 500, r.top + e.y * r.width / 500]; }")
            path = os.path.join(OUT, f'_f{len(frames)}.png'); await pg.screenshot(path=path)
            frames.append((path, cx, label))
        async def at(ms):
            await pg.wait_for_timeout(ms / SLOW)
        # 콧김
        for i, ms in enumerate([60, 120, 150, 200]): await at(ms); await snap(f'snort {sum([60, 120, 150, 200][:i + 1])}ms')
        # 옮기기 전: 가장 많이 때린 무기가 2번, 가장 적게 때린 무기가 0번이 되게
        await ev(f"() => {{ {hold} e._pf = []; e._snT = 9; e.shD = new Map(Core.S.slots.map((w, k) => [w, k === 0 ? 0 : 100 + k])); e.ch = {{ pw: 1, ph: 0, t: 1.6, to: 2 }}; }}")
        for ms in [400, 400, 400]: await at(ms); await snap('paw')
        await at(330)
        for i in range(5): await snap('charge'); await at(90)
        for i in range(3): await at(120); await snap('stop')
        W, H, cell = 760, 1520, 300
        cols = 4; rows = (len(frames) + cols - 1) // cols
        sheet = Image.new('RGB', (cols * cell, rows * (cell + 30)), 'white'); d = ImageDraw.Draw(sheet)
        for i, (path, (x, y), lab) in enumerate(frames):
            im = Image.open(path); x, y = int(x * 2), int(y * 2)
            x = min(max(x, cell // 2 + 120), im.width - cell // 2 - 120)
            crop = im.crop((x - cell // 2 - 120, y - cell // 2 - 40, x + cell // 2 + 120, y + cell // 2 + 80)).resize((cell, cell))
            sheet.paste(crop, ((i % cols) * cell, (i // cols) * (cell + 30) + 30)); d.text(((i % cols) * cell + 6, (i // cols) * (cell + 30) + 8), f'{i} {lab}', fill='black')
            os.remove(path)
        sheet.save(os.path.join(OUT, f'{THEME}{"_rm" if RM else ""}_sheet.png'))
        print('errors', errs)
        await b.close()
asyncio.run(main())
