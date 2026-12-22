"""도전을 막은 뒤(건너뛰는 연출 → 보상 카드) 집중 막(#chDim) 검사: 그동안 생성·대장간·무기 칸이 눌리지 않고 일시정지는 되는지, 카드를 받으면 다시 눌리는지.
   실행 (먼저 python build.py): python tests/chal_focus.py [테마,…=paper] [가로 세로=360 640] [rm]
   결과: dist/focus/<테마>_sheet.png (연출 → 카드 → 받은 뒤)"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.environ.get('SD_ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RM = 'rm' in sys.argv; A = [a for a in sys.argv[1:] if a != 'rm']
THEMES = (A[0] if A else 'paper').split(','); VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (360, 640)
OUT = os.path.join(ROOT, 'dist', 'focus'); os.makedirs(OUT, exist_ok=True)
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;S.wt=w.t0+95;w.bq=[];S.pendingBoss=null;S.enemies=[]})()"
ST = "JSON.stringify({gen:Core.S.gen??Core.S.genN??null,gold:Math.round(Core.S.gold),inv:Core.S.inv.filter(Boolean).length,forge:!!document.querySelector('#overlay .fg, #overlay .forge, #overlay [data-act=fgTab], #overlay .modal:not(.chrw)')})"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []; bad = []
        for th in THEMES:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
            pg = await c.new_page(); ims = []; pre = th + ('_rm' if RM else '')
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1')")
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
            async def shot(n):
                f = os.path.join(OUT, f'{pre}_{n}.png'); await pg.screenshot(path=f); ims.append(f)
            def ok(n, v):
                print(' ', 'ok ' if v else 'BAD', n); v or bad.append(th + ' ' + n)
            mid = lambda q: pg.evaluate("q=>{const e=document.querySelector(q);if(!e)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}", q)
            async def clear():                              # 도전 웨이브를 시작해 바로 막는다
                await pg.evaluate(END); await pg.wait_for_timeout(2600)
                await pg.evaluate("Core.test.chal(['tide','rubble'])"); await pg.wait_for_timeout(1500)
                await pg.tap('[data-act=chYes]'); await pg.wait_for_timeout(2400); await pg.tap('[data-act=readyGo]'); await pg.evaluate("Core.S.wt+=20"); await pg.wait_for_timeout(2000)
                await pg.evaluate(END)
            print(th)
            await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
            if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(300)
            await pg.evaluate("(()=>{const S=Core.S;S.cheat.god=true;S.wn=11;S.wave.n=11;S.wr.n=11})()")
            await clear()
            for i, t in enumerate([250, 450, 500]): await pg.wait_for_timeout(t); await shot(f'1leap{i}')
            g, f = await mid('[data-act=gen]'), await mid('[data-act=forge]'); w = await mid('#weapons .slot'); n0 = await pg.evaluate("Core.S.genN")
            s0 = await pg.evaluate(ST)
            if g: await pg.touchscreen.tap(*g); await pg.touchscreen.tap(*g)
            await pg.wait_for_timeout(60); s1 = await pg.evaluate(ST); ok('연출 중 생성 안 눌림', s0 == s1)
            if f: await pg.touchscreen.tap(*f)
            await pg.wait_for_timeout(60); ok('연출 중 대장간 안 열림', await pg.evaluate("document.querySelector('#overlay').hidden"))
            if not await pg.evaluate("document.querySelector('#overlay').hidden"): await shot('2bug'); continue
            await pg.touchscreen.tap(*w); await pg.touchscreen.tap(*w); await pg.wait_for_timeout(60)
            ok('연출 중 무기 두 번 눌러도 대장간 안 열림', await pg.evaluate("document.querySelector('#overlay').hidden&&!document.querySelector('#weapons .sel')"))
            await pg.evaluate("document.querySelector('[data-act=forge]')?.click()"); ok('버튼을 바로 불러도 막힘', await pg.evaluate("document.querySelector('#overlay').hidden"))
            await pg.tap('#pauseBtn'); await pg.wait_for_timeout(100); ok('연출 중 일시정지 됨', await pg.evaluate("!document.querySelector('#overlay').hidden&&document.querySelector('#chDim').hidden")); await shot('2pause')
            await pg.tap('[data-act=resume]'); await pg.wait_for_timeout(50); await shot('2back')
            await pg.wait_for_selector('.modal.chrw', timeout=8000); await pg.wait_for_timeout(1100); await shot('3cards')
            if g: await pg.touchscreen.tap(*g); await pg.touchscreen.tap(*f)
            ok('카드 중 생성·대장간 안 눌림', s0 == await pg.evaluate(ST) and bool(await pg.query_selector('.modal.chrw')))
            for i in range(10):
                if await pg.evaluate("Core.S.chRw.done"): break
                await pg.tap(f'[data-chc="{i}"]'); await pg.wait_for_function("document.querySelector('#cx').hidden", timeout=15000)
            await pg.wait_for_selector('[data-act=chRwOk]:not([disabled])'); await pg.wait_for_timeout(900); await shot('4done')
            await pg.tap('[data-act=chRwOk]'); await pg.wait_for_timeout(120); await shot('5out'); await pg.wait_for_timeout(700); await shot('5after')
            ok('받은 뒤 막이 사라짐', await pg.evaluate("document.querySelector('#chDim').hidden"))
            s2 = await pg.evaluate("Core.S.genN+'|'+JSON.stringify([Core.S.shards,Core.S.inv])"); await pg.tap('[data-act=gen]'); await pg.wait_for_timeout(200); ok('받은 뒤 생성 됨', s2 != await pg.evaluate("Core.S.genN+'|'+JSON.stringify([Core.S.shards,Core.S.inv])"))
            await pg.tap('[data-act=forge]'); await pg.wait_for_timeout(300); ok('받은 뒤 대장간 열림', not await pg.evaluate("document.querySelector('#overlay').hidden"))
            L = [Image.open(x).convert('RGB').resize((VW, VH)) for x in ims]; cols = 5; rows = (len(L) + cols - 1) // cols
            sh = Image.new('RGB', (cols * (VW + 6), rows * (VH + 6)), 'gray')
            for i, im in enumerate(L): sh.paste(im, ((i % cols) * (VW + 6), (i // cols) * (VH + 6)))
            sh.save(os.path.join(OUT, pre + '_sheet.png')); await c.close()
        print('bad', bad, 'errors', errs); await b.close()

asyncio.run(main())
