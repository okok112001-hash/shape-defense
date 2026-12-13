import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT=os.getcwd(); VW,VH=390,760
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for TH in sys.argv[1].split(','):
            c=await b.new_context(viewport={'width':VW,'height':VH},device_scale_factor=2,has_touch=True,is_mobile=True)
            await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
            pg=await c.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
            await pg.goto(pathlib.Path(ROOT,'index.html').as_uri()); await pg.wait_for_timeout(600)
            await pg.click('text=테스트 모드'); await pg.wait_for_timeout(2600)
            await pg.evaluate("""(()=>{Core.S.cheat.god=true;Core.test.endWave();})()""")
            await pg.evaluate("""(()=>{const S=Core.S;const P=(id,g)=>({kind:'p',id,g});S.inv=Array(15).fill(null);
              [P('bturret',3),P('bshock',2),P('bfence',3),P('bfreeze',2),P('bbomb',3),P('bvein',0),P('alarm',1),P('loot',2),P('jam',3),P('rally',3),P('ext',1),P('mold',2),P('filter',1),P('barrier',2),P('heal',0)].forEach((it,i)=>S.inv[i]=it);S.invDirty=true;})()""")
            await pg.wait_for_timeout(2600)
            y0=await pg.evaluate("document.getElementById('weapons').getBoundingClientRect().top")
            await pg.screenshot(path=f'dist/t33mg/inv_{TH}.png',clip={'x':0,'y':y0-6,'width':VW,'height':VH-y0+6}); print(TH,errs)
        await b.close()
asyncio.run(main())
