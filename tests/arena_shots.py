"""도전 웨이브의 전장(T26)을 차례로 찍는다: 어둠이 타서 걷힘, 눈을 뜸, 보스전(진화 무기 다섯), 막은 뒤 어둠이 사라짐.
   실행 (먼저 python build.py): python tests/arena_shots.py [테마=paper]. 결과: dist/arena/seq_<테마>.png"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
R = pathlib.Path(__file__).resolve().parents[1]; O = R/'dist/arena'; O.mkdir(parents=True, exist_ok=True); th = sys.argv[1] if len(sys.argv) > 1 else 'paper'; VW, VH = 360, 640
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;S.wt=w.t0+95;w.bq=[];S.pendingBoss=null;S.enemies=[]})()"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); er = []; ims = []
        c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = await c.new_page(); pg.on('pageerror', lambda e: er.append(str(e)))
        async def shot():
            f = O/'_s.png'; await pg.screenshot(path=str(f)); ims.append(Image.open(f).convert('RGB').resize((VW, VH), Image.LANCZOS))
        async def seq(ts):   # 시계를 늦춰 ts(ms)마다 찍는다
            await pg.evaluate("window.__m0=performance.now()")
            for t in ts:
                await pg.wait_for_function(f"performance.now()-window.__m0>={t}", polling=5, timeout=90000); await shot()
        await pg.add_init_script(f"""localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');
          (()=>{{const o=performance.now.bind(performance);let b=o(),v=b,k=1;performance.now=()=>{{const n=o();v+=(n-b)*k;b=n;return v}};window.__sp=(x)=>{{performance.now();k=x}};
          const r=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=(f)=>r(()=>f(performance.now()));const st=window.setTimeout;window.setTimeout=(f,t,...a)=>st(f,(t||0)/k,...a);
          const s=()=>{{document.getAnimations&&document.getAnimations().forEach(a=>{{if(a.playbackRate!==k)a.playbackRate=k}});r(s)}};s()}})()""")
        await pg.goto((R/'next/index.html').as_uri()); await pg.wait_for_timeout(500)
        await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
        if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(700)
        await pg.evaluate("(()=>{Core.seed(5);const S=Core.S;S.cheat.god=true;S.wn=11;S.wave.n=11;S.wr.n=11})()")
        await pg.evaluate(END); await pg.wait_for_timeout(2600)
        await pg.evaluate("(()=>{['blaster','rail','laser','tesla','pulse'].forEach((t,k)=>Core.test.give(t,k));Core.test.evolveAll();Core.S.slots.forEach(w=>{Core.skLines(w,[[5,5,1],[5,2,0],[0,0,0]]);Core.dirty(w)})})()"); await pg.evaluate("Core.test.chal(['tide','resist'])"); await pg.wait_for_timeout(1500)
        await pg.evaluate("__sp(.12)"); await pg.tap('[data-act=chYes]'); await seq([900, 1200, 1500, 1800]); await pg.evaluate("__sp(1)"); await pg.wait_for_timeout(700)
        await pg.evaluate("__sp(.12)"); await pg.tap('[data-act=readyGo]'); await seq([150, 350, 700, 1300]); await pg.evaluate("__sp(1)")
        # 다섯 무기가 다 쏘게 판을 잇고 보스를 부른다
        await pg.evaluate("""(()=>{const S=Core.S,b=S.m3;b.g.forEach((o,i)=>{o.s=S.slots[i%5].type;o.st=0});S.enemies.forEach(e=>{e.hp=e.maxHp=1e7})})()""")
        await pg.evaluate("Core.S.wt+=38;window.__hp=setInterval(()=>Core.S.enemies.forEach(e=>{if(e.maxHp<1e6)e.hp=e.maxHp=1e7}),30)"); await pg.wait_for_timeout(5000); await shot(); await pg.wait_for_timeout(5500); await shot(); await pg.wait_for_timeout(1500); await shot(); await pg.wait_for_timeout(1500); await shot()
        await pg.evaluate("__sp(.12)"); await pg.evaluate(END); await seq([60, 250, 450, 700, 950, 1200, 1700, 2600])
        n = 8; sh = Image.new('RGB', (n*(VW+4), -(-len(ims)//n)*(VH+4)), 'gray')
        for i, im in enumerate(ims): sh.paste(im, (i%n*(VW+4), i//n*(VH+4)))
        sh.save(O/f'seq_{th}.png'); print('errs', er); await b.close()
asyncio.run(main())
