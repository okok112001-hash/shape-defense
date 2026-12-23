"""도전 웨이브 화면(T11④ ②)을 실제로 눌러 가며 차례로 찍는다: 도전 창, 받기, 준비 카드, 웨이브 중, 건너뛰는 연출, 보상 카드.
   실행 (먼저 python build.py): python tests/chal_shots.py [테마,…=paper] [가로 세로=360 640] [rm] [c=조건1,조건2]
   결과: dist/chal/<테마>_<이름>.png, 한 장에 모은 <테마>_sheet.png"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RM = 'rm' in sys.argv
CO = [a[2:] for a in sys.argv[1:] if a.startswith('c=')]
A = [a for a in sys.argv[1:] if a != 'rm' and not a.startswith('c=')]
CONDS = (CO[0] if CO else 'tide,rubble').split(',')
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (360, 640)
OUT = os.path.join(ROOT, 'dist', 'chal'); os.makedirs(OUT, exist_ok=True)
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;S.wt=w.t0+95;w.bq=[];S.pendingBoss=null;S.enemies=[]})()"   # 웨이브를 바로 막는다

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); errs = []
        for th in THEMES:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
            pg = await c.new_page(); fs = []; pre = th + ('_rm' if RM else '')
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1')")
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
            async def shot(n):
                f = os.path.join(OUT, f'{pre}_{n}.png'); await pg.screenshot(path=f); fs.append(f)
            await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
            if await pg.query_selector('[data-act=pickRnd]'): await pg.tap('[data-act=pickRnd]'); await pg.tap('[data-act=pickGo]'); await pg.wait_for_timeout(600)   # 시작 무기 고르기 (T 2026-12-13)
            await pg.evaluate("(()=>{const S=Core.S;S.cheat.god=true;S.wn=11;S.wave.n=11;S.wr.n=11})()")
            await pg.evaluate(END); await pg.wait_for_timeout(2600)
            await pg.evaluate(f"Core.test.chal({CONDS})"); await pg.wait_for_timeout(450); await shot('1in0'); await pg.wait_for_timeout(300); await shot('1in1'); await pg.wait_for_timeout(1500); await shot('1offer')
            await pg.tap('[data-act=chYes]'); await pg.wait_for_timeout(250); await shot('2go0'); await pg.wait_for_timeout(350); await shot('2go1'); await pg.wait_for_timeout(600); await shot('3ready0'); await pg.wait_for_timeout(900); await shot('3ready1')
            await pg.tap('[data-act=readyGo]'); await pg.evaluate("Core.S.wt+=20"); await pg.wait_for_timeout(2500)
            await pg.evaluate("Core.S.enemies.forEach((e,i)=>{if(i%2)e.hp*=.4})"); await pg.wait_for_timeout(3600); await shot('4wave')
            await pg.evaluate(END)
            for i, t in enumerate([700, 350, 350, 500]): await pg.wait_for_timeout(t); await shot(f'5leap{i}')
            await pg.wait_for_selector('.chrw', timeout=6000); await pg.wait_for_timeout(150); await shot('6deal')
            await pg.wait_for_timeout(900); await shot('6cards')
            pi = await pg.evaluate("Core.S.chRw.cards.findIndex(c=>c.q===3)")
            oth = [i for i in range(10) if i != pi][:2]
            await pg.tap(f'[data-chc="{oth[0]}"]'); await pg.wait_for_timeout(230); await shot('7flip'); await pg.wait_for_function("document.querySelector('#cx').hidden")
            await pg.tap(f'[data-chc="{pi}"]'); await pg.wait_for_function("document.querySelector('#cx').hidden"); await shot('7part')
            await pg.tap(f'[data-chc="{oth[1]}"]'); await pg.wait_for_selector('[data-act=chRwOk]:not([disabled])'); await pg.wait_for_timeout(1300); await shot('8done')
            print(th, 'wave, picked, done, items:', await pg.evaluate("JSON.stringify([Core.S.wn,Core.S.chRw.picked,Core.S.chRw.done,Core.S.inv.filter(Boolean).length])"))
            await pg.tap('[data-act=chRwOk]'); await pg.wait_for_timeout(900); await shot('9after')
            await pg.evaluate("Core.S.prep.up=1"); await pg.tap('[data-act=prepGo]'); await pg.wait_for_timeout(300)
            print(th, 'next wave, challenge:', await pg.evaluate("Core.S.wn+' '+!!Core.S.ch"))
            ims = [Image.open(f).convert('RGB').resize((VW, VH)) for f in fs]; cols = 6; rows = (len(ims) + cols - 1) // cols
            sh = Image.new('RGB', (cols * (VW + 6), rows * (VH + 6)), 'gray')
            for i, im in enumerate(ims): sh.paste(im, ((i % cols) * (VW + 6), (i // cols) * (VH + 6)))
            sh.save(os.path.join(OUT, pre + '_sheet.png')); await c.close()
        print('errors', errs); await b.close()

asyncio.run(main())
