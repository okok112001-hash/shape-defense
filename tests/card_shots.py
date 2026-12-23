"""도전 보상 카드를 뒤집는 연출(T25d)을 0.1배로 늦춰 찍어 한 장에 모은다.
   실행 (먼저 python build.py): python tests/card_shots.py 테마 등급(0~3) [시각 ms(0.6배로 늦추기 전),…] [가로 세로]. 결과: dist/card/"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[1]
TH, Q = sys.argv[1], int(sys.argv[2])
DEF = {0: [60,130,200,260,330,420,520,700], 1: [130,210,300,420,540,570,620,700,850,1050,1250,1400], 2: [130,210,400,560,700,900,970,1000,1060,1150,1350,1700,2000,2200],
       3: [130,210,400,560,700,900,1050,1300,1600,1780,1850,1880,1920,1980,2080,2250,2600,3300,3750,3900,4100]}
TIMES = [int(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else DEF[Q]
VW, VH = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (360, 640)
(ROOT/'dist/card').mkdir(parents=True, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = await c.new_page(); ev = pg.evaluate; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1')")
        await pg.goto((ROOT/'next/index.html').as_uri()); await pg.wait_for_timeout(500)
        await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
        END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;S.wt=w.t0+95;w.bq=[];S.pendingBoss=null;S.enemies=[]})()"
        await ev("(()=>{const S=Core.S;S.cheat.god=true;S.wn=11;S.wave.n=11;S.wr.n=11})()"); await ev(END); await pg.wait_for_timeout(2600)
        await ev("Core.test.chal(['tide','rubble'])"); await pg.wait_for_timeout(1900); await pg.tap('[data-act=chYes]'); await pg.wait_for_timeout(1800)
        await ev(END); await pg.wait_for_selector('.chrw .cc', timeout=9000); await pg.wait_for_timeout(1100)
        i = await ev(f"Core.S.chRw.cards.findIndex(c=>c.q==={Q})")
        await ev("(()=>{const o=performance.now.bind(performance),b=o();performance.now=()=>b+(o()-b)*0.1})()")
        await pg.tap(f'[data-chc="{i}"]'); await ev("window.__t0=performance.now()")
        ims = []
        for t in TIMES:
            await pg.wait_for_function(f"performance.now()-window.__t0>={t/0.6}", polling=5, timeout=120000)
            f = ROOT/'dist/card/_f.png'; await pg.screenshot(path=str(f)); ims.append(Image.open(f).convert('RGB').resize((VW, VH)))
            if '-full' in sys.argv: f.replace(ROOT/f'dist/card/{TH}_{Q}_{t}.png')
        cols = 7; rows = (len(ims)+cols-1)//cols; sh = Image.new('RGB', (cols*(VW+4), rows*(VH+4)), 'gray')
        for k, im in enumerate(ims): sh.paste(im, ((k%cols)*(VW+4), (k//cols)*(VH+4)))
        sh.save(ROOT/f'dist/card/{TH}_{Q}.png'); print('errs', errs); await b.close()
asyncio.run(main())
