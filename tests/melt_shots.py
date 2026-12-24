"""용해로 탭의 분해와 인벤토리 분해의 녹는 연출(T55a, ui meltFx)을 시각마다 멈춰 찍는다.
   실행 (먼저 python build.py): python tests/melt_shots.py [테마=paper] [가로 세로=360 640] [rm]. 결과: dist/melt/<테마>[_rm].png (위 줄 용해로, 아래 줄 인벤토리)"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT/'dist/melt'; OUT.mkdir(parents=True, exist_ok=True)
A = sys.argv[1:]; RM = 'rm' in A; A = [x for x in A if x != 'rm']
TH = A[0] if A else 'paper'; W, H = (int(A[1]), int(A[2])) if len(A) > 2 else (360, 640); TS = (0, 90, 180, 260, 340, 430, 520, 640, 900)
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.enemies=[]})()"
AT = "(t)=>{for(const a of document.getAnimations()){const e=a.effect&&a.effect.target;if(e&&e.closest('.meltfx')){a.pause();a.currentTime=t}}}"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); c = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
        g = await c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
        await g.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');(()=>{{const r=Element.prototype.remove;Element.prototype.remove=function(){{if(!this.classList.contains('meltfx'))r.call(this)}}}})()")
        await g.goto((ROOT/'next/index.html').as_uri()); await g.wait_for_timeout(500)
        for s in ('start', 'pickRnd', 'pickGo'): await g.tap(f'[data-act={s}]'); await g.wait_for_timeout(400)
        await g.wait_for_timeout(400); await g.evaluate("Core.S.bossN=2"); await g.evaluate(END); await g.wait_for_timeout(2800)
        async def strip(js):
            out = []; await g.evaluate(f"()=>{{{js};({AT})(0)}}")
            for t in TS:
                await g.evaluate(AT, t); f = OUT/'_t.png'; await g.screenshot(path=str(f)); out.append(Image.open(f).convert('RGB')); f.unlink()
            await g.evaluate("document.querySelector('#mlLayer').innerHTML=''"); return out
        await g.evaluate("(()=>{const S=Core.S,w=Core.BOX_W.pbox;S.chOff=null;S.melt=30;Core.seed(4);w._=w.slice();w[0]=80;w[1]=20;w[2]=w[3]=0;S.inv[0]={kind:'i',id:'pbox',g:0,n:6}})()"); await g.wait_for_timeout(200)
        await g.tap('[data-inv="1"]'); await g.tap('[data-inv="0"]'); await g.wait_for_timeout(200); await g.tap('[data-act=useItem]'); await g.wait_for_timeout(300); await g.tap('[data-act=pouchOk]')
        await g.wait_for_function("document.querySelector('#vlt').hidden&&document.querySelector('.boxr')", timeout=9000); await g.wait_for_timeout(300)
        await g.wait_for_timeout(200); await g.tap('[data-act=boxFur]'); await g.wait_for_timeout(300); await g.tap('[data-act=meltSel]'); await g.wait_for_timeout(300)
        r1 = await strip("document.querySelector('[data-act=meltBulk]').click()"); await g.tap('[data-act=wclose]'); await g.wait_for_timeout(300)
        await g.evaluate("(()=>{const S=Core.S;S.inv.fill(null);S.inv[7]={kind:'p',id:'light',g:2};S.invDirty=true})()"); await g.wait_for_timeout(200)
        await g.tap('[data-inv="7"]'); await g.wait_for_timeout(200); await g.tap('[data-act=meltOne]'); await g.wait_for_timeout(200)
        r2 = await strip("document.querySelector('[data-act=meltOne]').click()")
        y0 = int(H * 2 * .7); r2 = [x.crop((0, y0, W * 2, H * 2)) for x in r2]; w, h, h2 = W, H, (H * 2 - y0) // 2
        s = Image.new('RGB', (w * len(TS), h + h2))
        for i, x in enumerate(r1): s.paste(x.resize((w, h), Image.LANCZOS), (i * w, 0))
        for i, x in enumerate(r2): s.paste(x.resize((w, h2), Image.LANCZOS), (i * w, h))
        f = OUT/f"{TH}{'_rm' if RM else ''}.png"; s.save(f); print('errs', errs, f); await b.close(); sys.exit(1 if errs else 0)
asyncio.run(main())
