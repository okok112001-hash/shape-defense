"""금고 열기 연출(T25c)을 0.1배로 늦춰 찍어 한 장에 모은다.
   실행 (먼저 python build.py): python tests/vault_shots.py safe|vault 테마 등급(1~3) [시각 ms,…]. 결과: dist/vault/"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[1]
ID, TH, Q = sys.argv[1], sys.argv[2], int(sys.argv[3])
VW, VH = 360, 640
(ROOT/'dist/vault').mkdir(exist_ok=True)
TIMES = [80,200,330,700,1300,2300,2900,3250,3500,3700,3900,4020,4120,4250,4400,4600,5000,5800,6300,6500,6650,7000] if len(sys.argv)<5 else [int(x) for x in sys.argv[4].split(',')]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = await c.new_page(); ev = pg.evaluate; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1')")
        await pg.goto((ROOT/'next/index.html').as_uri()); await pg.wait_for_timeout(500)
        await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
        await pg.tap('[data-act=pickRnd]'); await pg.wait_for_timeout(200); await pg.tap('[data-act=pickGo]'); await pg.wait_for_timeout(500)
        await ev("(()=>{const S=Core.S;S.cheat.god=true;S.wn=11;S.wave.n=11;S.wr.n=11;S.bossN=3;S.prep.rdy=0;const w=S.wave;S.wt=w.t0+95;w.bq=[];S.pendingBoss=null;S.enemies=[]})()")
        await pg.wait_for_timeout(2900)
        await ev(f"(()=>{{const S=Core.S;S.chOff=null;S.inv.fill(null);Core.test.items();Core.ITEM.safeW=[{1 if Q==1 else 0},{1 if Q==2 else 0},{1 if Q==3 else 0}]}})()"); await pg.wait_for_timeout(400)
        i = await ev(f"Core.S.inv.findIndex(o=>o&&o.id==='{ID}')"); await pg.tap(f'[data-inv="{i}"]'); await pg.wait_for_timeout(300)
        await ev("(()=>{const o=performance.now.bind(performance),b=o();performance.now=()=>b+(o()-b)*0.1})()")
        await pg.tap('[data-act=useItem]'); await ev("window.__t0=performance.now()")
        ims = []
        for t in TIMES:
            await pg.wait_for_function(f"performance.now()-window.__t0>={t}", polling=5, timeout=120000)
            f = ROOT/'dist/vault/_f.png'; await pg.screenshot(path=str(f)); ims.append(Image.open(f).convert('RGB').resize((VW, VH)))
        cols = 8; rows = (len(ims)+cols-1)//cols; sh = Image.new('RGB', (cols*(VW+4), rows*(VH+4)), 'gray')
        for k, im in enumerate(ims): sh.paste(im, ((k%cols)*(VW+4), (k//cols)*(VH+4)))
        sh.save(ROOT/f'dist/vault/{ID}_{TH}_{Q}.png'); print('errs', errs); await b.close()
asyncio.run(main())
