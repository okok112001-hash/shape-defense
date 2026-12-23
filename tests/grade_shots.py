"""영웅 이상 제조 연출(T36)을 4배 늦춰 찍는다. 등급은 Core.craftPart 를 감싸 고정한다. (생성은 T53b2 에서 상점으로 바뀜)
   실행 (먼저 python build.py): python tests/grade_shots.py [테마=paper]
   결과: dist/grade/<테마>_sheet.png (줄: 등급, 칸: 시간)"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TH = sys.argv[1] if len(sys.argv) > 1 else 'paper'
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
        await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
        await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400); await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(200); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(400)
        await ev("(()=>{const S=Core.S;S.cheat.god=true;S.cheat.gold=true;S.cheat.melt=true})()")
        await ev(END); await pg.wait_for_timeout(2800)
        cdp = await c.new_cdp_session(pg); await cdp.send('Animation.enable')
        await ev(f"(()=>{{const st=window.setTimeout;window.__slow=1;window.setTimeout=(f,d,...a)=>st(f,(d||0)*window.__slow,...a)}})()")
        rows = []
        await ev("(()=>{const oc=Core.craftPart;Core.craftPart=()=>{const r=oc();if(r.ok)r.item.g=window.__g;return r}})()")
        for g in (2, 3):
            await ev(f"window.__g={g};Core.S.inv.fill(null);Core.S.invDirty=true")
            await pg.tap('#forgeBtn'); await pg.wait_for_timeout(300)
            await pg.tap('[data-ft=m]'); await pg.wait_for_timeout(300)
            await ev(f"window.__slow={SLOW}"); await cdp.send('Animation.setPlaybackRate', {'playbackRate': 1 / SLOW})
            await pg.tap('[data-act=craft]'); t0 = await ev("performance.now()"); fs = []
            for t in TIMES:
                now = await ev("performance.now()"); w = t * SLOW - (now - t0)
                if w > 0: await pg.wait_for_timeout(w)
                f = os.path.join(OUT, f'{TH}_{g}_{t}.png'); await pg.screenshot(path=f); fs.append(f)
            await pg.wait_for_timeout(1500 * SLOW)
            await ev("window.__slow=1"); await cdp.send('Animation.setPlaybackRate', {'playbackRate': 1})
            print('제조', g, await ev("Core.S.inv.filter(Boolean).map(o=>o.g).join()"))
            await ev("document.querySelector('[data-act=wclose]')?.click()"); await pg.wait_for_timeout(300)
            rows.append(fs)
        await b.close()
        ims = [[Image.open(f) for f in r] for r in rows]
        y0, y1 = 0, 640
        W, H = ims[0][0].width, y1 - y0
        sh = Image.new('RGB', (W * len(TIMES), H * len(ims)), 'white')
        for i, r in enumerate(ims):
            for j, im in enumerate(r): sh.paste(im.crop((0, y0, W, y1)), (j * W, i * H))
        sh.save(os.path.join(OUT, f'{TH}_sheet.png'))
        print('errors:', errs[:5])

asyncio.run(main())
