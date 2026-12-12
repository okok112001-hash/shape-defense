"""영웅 이상 생성·제조 연출(임시 세 안 A·B·C)을 4배 늦춰 찍는다.
   실행 (먼저 python build.py): python tests/grade_shots.py [테마=paper] [안=ABC]
   결과: dist/grade/<테마>_sheet.png (줄: 안·등급, 칸: 시간)"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TH = sys.argv[1] if len(sys.argv) > 1 else 'paper'
STY = sys.argv[2] if len(sys.argv) > 2 else 'ABC'
OUT = os.path.join(ROOT, 'dist', 'grade'); os.makedirs(OUT, exist_ok=True)
sys.stdout.reconfigure(encoding='utf-8')
SLOW = 4
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;S.wt=w.t0+95;w.bq=[];S.pendingBoss=null;S.enemies=[]})()"
TIMES = [60, 150, 260, 380, 520, 700, 900]   # 실제 시간 기준 ms (찍을 때는 SLOW 배)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        c = await b.new_context(viewport={'width': 360, 'height': 640}, device_scale_factor=1, has_touch=True, is_mobile=True)
        pg = await c.new_page(); ev = pg.evaluate
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1')")
        await pg.goto(pathlib.Path(ROOT, 'index.html').as_uri()); await pg.wait_for_timeout(500)
        await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
        await ev("(()=>{const S=Core.S;S.cheat.god=true;S.cheat.gold=true;S.cheat.melt=true})()")
        await ev(END); await pg.wait_for_timeout(2800)
        cdp = await c.new_cdp_session(pg); await cdp.send('Animation.enable')
        await ev(f"(()=>{{const st=window.setTimeout;window.__slow=1;window.setTimeout=(f,d,...a)=>st(f,(d||0)*window.__slow,...a)}})()")
        rows = []
        for sty in STY:
            for g in (2, 3):
                for src in ('gen', 'craft'):
                    await pg.tap('#testBtn'); await pg.wait_for_timeout(250)
                    await pg.tap(f'[data-gfx="{sty}"]'); await pg.wait_for_timeout(100)
                    await pg.tap(f'[data-gg="{g}"]'); await pg.wait_for_timeout(100)
                    await pg.tap('[data-act=testClose]'); await pg.wait_for_timeout(300)
                    await ev("Core.S.inv.fill(null)")
                    if src == 'craft':
                        await pg.tap('#forgeBtn'); await pg.wait_for_timeout(300)
                        await ev("document.querySelector('[data-ft=m]')?.click()"); await pg.wait_for_timeout(300)
                        btn = '[data-act=craft]'
                    else:
                        btn = '#genBtn'
                    if not await pg.query_selector(btn): print('없음', btn); continue
                    await ev(f"window.__slow={SLOW}"); await cdp.send('Animation.setPlaybackRate', {'playbackRate': 1 / SLOW})
                    await pg.tap(btn); t0 = await ev("performance.now()"); fs = []
                    for t in TIMES:
                        now = await ev("performance.now()"); w = t * SLOW - (now - t0)
                        if w > 0: await pg.wait_for_timeout(w)
                        f = os.path.join(OUT, f'{TH}_{sty}{g}{src}_{t}.png'); await pg.screenshot(path=f); fs.append(f)
                    await pg.wait_for_timeout(1500 * SLOW)
                    await ev("window.__slow=1"); await cdp.send('Animation.setPlaybackRate', {'playbackRate': 1})
                    if src == 'craft': await ev("document.querySelector('[data-act=wclose]')?.click()"); await pg.wait_for_timeout(300)
                    rows.append(fs)
        await b.close()
        ims = [[Image.open(f) for f in r] for r in rows]
        y0, y1 = 250, 640
        W, H = ims[0][0].width, y1 - y0
        sh = Image.new('RGB', (W * len(TIMES), H * len(ims)), 'white')
        for i, r in enumerate(ims):
            for j, im in enumerate(r): sh.paste(im.crop((0, y0, W, y1)), (j * W, i * H))
        sh.save(os.path.join(OUT, f'{TH}_sheet.png'))
        print('errors:', errs[:5])

asyncio.run(main())
