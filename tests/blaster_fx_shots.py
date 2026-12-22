"""블래스터 진화 연출 캡처 (2026-12-11): 열파(재장전 중 흐름)와 일제 포화 지원 포탑이 떠나며 옅어지는 모습.
   python tests/blaster_fx_shots.py [테마,…] -> dist/blfx/<테마>_heat.png, <테마>_vol.png (시간 순)"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'blfx'); THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
SK = "{gatling:3,spray:1,heatw:1,turret:3,twinturr:1,volley:1}"
def sheet(fs, name, box=(0, 300, 780, 800)):
    ims = [Image.open(f).crop(box) for f in fs]
    sh = Image.new('RGB', (sum(im.width for im in ims) + 10 * (len(ims) - 1), ims[0].height), 'white'); x = 0
    for im in ims: sh.paste(im, (x, 0)); x += im.width + 10
    sh.save(name); print(name)
async def run(b, TH):
    c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
    if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]')
    await pg.wait_for_timeout(500)
    ev = pg.evaluate
    await ev(f"""(()=>{{const S=Core.S;S.cheat.god=true;const w=S.slots[2];w.type='blaster';w.evo=true;w.lv=100;w.hi=100;w.skp=20;w.sk={SK};w.augs=[];w.vt=99;const b=S.m3;for(let r=0;r<4;r++){{const o=b.g[r*b.C+2];if(o)o.s='blaster';}}Core.dirty(w);S.slotDirty=true;if(S.prep&&S.prep.rdy)S.prep.rdy=0.01;}})()""")
    await pg.wait_for_timeout(4000)
    await ev("(()=>{const w=Core.S.slots[2];w.rl=true;w.cd=30;})()"); await pg.wait_for_timeout(700)
    fs = []
    for i in range(5):
        f = os.path.join(OUT, f'_{TH}_h{i}.png'); await pg.screenshot(path=f); fs.append(f); await pg.wait_for_timeout(150)
    sheet(fs, os.path.join(OUT, f'{TH}_heat.png'))
    await ev("(()=>{const w=Core.S.slots[2];w.cd=0.2;})()"); await pg.wait_for_timeout(3000)
    await ev("Core.S.slots[2].vt=0")
    for _ in range(100):
        if await ev("(()=>{const v=Core.S.slots[2].vs;return !!(v&&v.ph===2)})()"): break
        await pg.wait_for_timeout(20)
    fs = []
    for i in range(7):
        f = os.path.join(OUT, f'_{TH}_v{i}.png'); await pg.screenshot(path=f); fs.append(f); await pg.wait_for_timeout(90)
    sheet(fs, os.path.join(OUT, f'{TH}_vol.png'), (150, 300, 630, 800))
    print('errs', errs); await c.close()
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS: await run(b, th)
        await b.close()
asyncio.run(main())
