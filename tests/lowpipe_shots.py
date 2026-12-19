"""T49: 이음 1·2개 물길(부실한 물길)과 공속 숫자가 떠오르는 모습을 시간 순서로 찍어 한 장에 모은다.
   실행: python tests/lowpipe_shots.py [테마=paper] [rm]   -> dist/lowpipe/<테마>_flow.png, <테마>_float.png
   줄 배치: 1번 칸 1개, 2번 칸 2개, 3번 칸 3개, 4번 칸 5개, 5번 칸 1개 이음"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEME = sys.argv[1] if len(sys.argv) > 1 else 'paper'
RM = 'rm' in sys.argv[2:]
OUT = os.path.join(ROOT, 'dist', 'lowpipe'); os.makedirs(OUT, exist_ok=True)
LAYOUT = ['01234', '.123.', '..23.', '...3.', '...3.']

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.add_init_script(f"localStorage.setItem('shape-defense-theme', '{THEME}'); localStorage.setItem('shape-defense-mute', '1');")
        await pg.goto(pathlib.Path(ROOT, 'index.html').as_uri()); await pg.wait_for_timeout(1500)
        btn = await pg.query_selector('text=시작')
        if btn: await btn.click()
        await pg.wait_for_timeout(1500)
        if await pg.query_selector('[data-act=pickRnd]'):
            await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(1250); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(3000)
        await pg.wait_for_function("() => Core.S.wave", timeout=60000)
        ev = pg.evaluate
        n = await ev("""(lay) => { const S = Core.S; S.cheat = { god: true }; S.prep.rdy = 0; S.wave.bq = [];
          const T = ['blaster', 'shotgun', 'laser', 'pulse', 'tesla']; T.forEach((t, k) => { S.slots[k] = Core.newWeapon(t); }); S.slotDirty = true;
          const b = S.m3; lay.forEach((row, r) => [...row].forEach((ch, c) => { const o = b.g[r * b.C + c]; o.s = ch === '.' ? 'mortar' : T[+ch]; o.st = 0; o.ru = 0; o.sl = 0; o.gh = 0; }));
          return Core.pipeLinks().map(l => l[0]); }""", LAYOUT)
        print('연결 수', n)
        await ev("() => { setInterval(() => { Core.S.enemies = []; }, 50); }")
        await pg.wait_for_timeout(1500)
        box = await (await pg.query_selector('#m3cv')).bounding_box()
        clip = {'x': box['x'], 'y': box['y'] - 150, 'width': box['width'], 'height': box['height'] + 150}
        clip3 = dict(clip, width=box['width'] * 0.6)   # 왼쪽 세 줄 (1개, 2개, 3개)

        def sheet(paths, labels, name, cols):
            ims = [Image.open(q) for q in paths]; w, h = ims[0].width // 2, ims[0].height // 2
            rows = (len(ims) + cols - 1) // cols
            sh = Image.new('RGB', (cols * w, rows * (h + 26)), 'white'); d = ImageDraw.Draw(sh)
            for i, im in enumerate(ims):
                sh.paste(im.resize((w, h)), ((i % cols) * w, (i // cols) * (h + 26) + 26)); d.text(((i % cols) * w + 6, (i // cols) * (h + 26) + 7), labels[i], fill='black')
            for q in paths: os.remove(q)
            sh.save(os.path.join(OUT, f'{THEME}{"_rm" if RM else ""}_{name}.png'))

        paths, labels = [], []
        for look in ['surge', 'flick']:
            await ev(f"() => {{ PIPE_LOOK = '{look}'; }}"); await pg.wait_for_timeout(800)
            for i in range(10):
                q = os.path.join(OUT, f'_{look}{i}.png'); await pg.screenshot(path=q, clip=clip3); paths.append(q); labels.append(f'{look} {i * 120}ms')
                await pg.wait_for_timeout(120)
        sheet(paths, labels, 'flow', 10)

        # 공속 숫자: 1번 칸 1개 -> 2개 (+25%), 3번 칸 3개 -> 2개 (-25%), 그 뒤 1번 칸 2개 -> 3개
        await ev("() => { PIPE_LOOK = 'surge'; }")
        paths, labels = [], []
        await ev("() => { const b = Core.S.m3; b.g[5].s = 'blaster'; b.g[12].s = 'mortar'; }")
        for ms in [80, 250, 500, 850]:
            await pg.wait_for_timeout(ms - (0 if not labels else int(labels[-1].split()[-1][:-2])))
            q = os.path.join(OUT, f'_fl{len(paths)}.png'); await pg.screenshot(path=q, clip=clip); paths.append(q); labels.append(f'change {ms}ms')
        await pg.wait_for_timeout(600)
        await ev("() => { const b = Core.S.m3; b.g[10].s = 'blaster'; }")
        for ms in [80, 400]:
            await pg.wait_for_timeout(ms if ms == 80 else 320)
            q = os.path.join(OUT, f'_fl{len(paths)}.png'); await pg.screenshot(path=q, clip=clip); paths.append(q); labels.append(f'1번 2->3 {ms}ms')
        sheet(paths, labels, 'float', 3)
        print('links', await ev("() => Core.pipeLinks().map(l => l[0])"))
        print('오류', errs or '없음')
        await b.close()

asyncio.run(main())
