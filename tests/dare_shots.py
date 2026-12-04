"""도전을 받는 순간의 연출(T24)을 0.1배로 늦춰 찍어 한 장에 모은다.
   실행 (먼저 python build.py): python tests/dare_shots.py [테마,…=paper] [후보 0~4] [시각 ms,…] [가로 세로]. 결과: dist/dare/<테마>_<후보>.png"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[1]; A = sys.argv[1:]
THEMES = (A[0] if A else 'paper').split(','); K = int(A[1]) if len(A) > 1 else 0
TIMES = [int(x) for x in A[2].split(',')] if len(A) > 2 else [0, 100, 250, 400, 550, 700, 850, 1000, 1150, 1300, 1400, 1500, 1600, 1700, 1850, 2600]
VW, VH = (int(A[3]), int(A[4])) if len(A) > 4 else (360, 640)
OUT = ROOT/'dist/dare'; OUT.mkdir(parents=True, exist_ok=True); SLOW = 0.1
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); errs = []
        for th in THEMES:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
            pg = await c.new_page(); ev = pg.evaluate; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1')")
            await pg.goto((ROOT/'index.html').as_uri()); await pg.wait_for_timeout(500)
            await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
            await ev("(()=>{const S=Core.S,w=S.wave;S.cheat.god=true;S.wn=11;w.n=11;S.wr.n=11;S.prep.rdy=0;S.wt=w.t0+95;w.bq=[];S.pendingBoss=null;S.enemies=[]})()"); await pg.wait_for_timeout(2600)
            await ev(f"window.__dvk={K-1}"); await ev("Core.test.chal(['tide','rubble'])"); await pg.wait_for_timeout(2100)
            # 시계와 CSS 애니메이션을 함께 늦춘다 (지운 시간은 setTimeout 도 늘린다)
            await ev(f"""(()=>{{const o=performance.now.bind(performance),b=o();performance.now=()=>b+(o()-b)*{SLOW};
              const st=window.setTimeout;window.setTimeout=(f,t,...a)=>st(f,(t||0)/{SLOW},...a);
              const sl=()=>{{document.getAnimations().forEach(a=>{{if(a.playbackRate===1)a.playbackRate={SLOW}}});if(Core.S.prep.rdy>0)Core.S.prep.rdy=5.5;requestAnimationFrame(sl)}};sl();
              const d=document.querySelector('[data-act=chYes]');d.addEventListener('click',()=>{{window.__t0=performance.now()}},true)}})()""")
            await pg.wait_for_timeout(100); await pg.tap('[data-act=chYes]'); ims = []
            for t in TIMES:
                await pg.wait_for_function(f"performance.now()-window.__t0>={t}", polling=5, timeout=120000)
                f = OUT/'_f.png'; await pg.screenshot(path=str(f)); ims.append(Image.open(f).convert('RGB').resize((VW, VH)))
            cols = 8; rows = (len(ims)+cols-1)//cols; sh = Image.new('RGB', (cols*(VW+4), rows*(VH+4)), 'gray')
            for k, im in enumerate(ims): sh.paste(im, ((k%cols)*(VW+4), (k//cols)*(VH+4)))
            sh.save(OUT/f'{th}_{K}.png'); await c.close()
        print('errs', errs); await b.close()
asyncio.run(main())
