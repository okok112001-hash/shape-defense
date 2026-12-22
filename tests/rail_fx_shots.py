"""저격포 진화 연출 캡처 (2026-12-11): 다중 조준(꺾쇠가 붙음 → 차례의 조준 → 일제 사격)과 이중 저격의 때(주 저격 → 이중 저격 → 점사).
   시간을 늦춰(requestAnimationFrame·performance.now 배율) 찍고 한 장에 모은다.
   python tests/rail_fx_shots.py [테마,…] -> dist/railfx/<테마>_lock.png, <테마>_volley.png, <테마>_twin.png"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'railfx'); THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
SLOW = """(()=>{const o=performance.now.bind(performance);let rb=o(),sb=rb,k=1;const S=t=>sb+(t-rb)*k;performance.now=()=>S(o());
  const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>raf(t=>cb(S(t)));window.__slow=nk=>{const t=o();sb=S(t);rb=t;k=nk;};})()"""
def sheet(fs, name, crop=(0, 60, 780, 1100), scale=0.5):
    ims = [Image.open(f).crop(crop) for f in fs]
    ims = [im.resize((int(im.width * scale), int(im.height * scale))) for im in ims]
    per = 6; rows = [ims[i:i + per] for i in range(0, len(ims), per)]
    W = max(sum(im.width for im in r) + 8 * (len(r) - 1) for r in rows); Hh = sum(r[0].height for r in rows) + 8 * (len(rows) - 1)
    sh = Image.new('RGB', (W, Hh), 'white'); y = 0
    for r in rows:
        x = 0
        for im in r: sh.paste(im, (x, y)); x += im.width + 8
        y += r[0].height + 8
    p = os.path.join(OUT, name); sh.save(p); print(p)
async def setup(b, TH, SK):
    c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    await c.add_init_script(SLOW)
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
    if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]')
    await pg.wait_for_timeout(500)
    await pg.evaluate(f"""(()=>{{const S=Core.S;S.cheat.god=true;const w=S.slots[2];w.type='rail';w.evo=true;w.lv=100;w.hi=100;w.skp=20;w.sk={SK};w.augs=[];w.parts=[null,null,null];const b=S.m3;for(let r=0;r<4;r++){{const o=b.g[r*b.C+2];if(o){{o.s='rail';o.st=0;}}}}Core.dirty(w);S.slotDirty=true;if(S.prep&&S.prep.rdy)S.prep.rdy=0.01;setInterval(()=>{{for(const e of Core.S.enemies)if(!e.__b){{e.__b=1;e.maxHp*=1e6;e.hp=e.maxHp;e.speed*=0.5;}}}},30);
      for(let k=0;k<5;k++)if(k!==2&&S.slots[k])S.slots[k].cd=1e9;}})()""")   # 다른 무기는 쏘지 않게 (적이 남아 있게)
    return c, pg, errs
async def wait(pg, cond, ms=20000):
    for _ in range(ms // 20):
        if await pg.evaluate(cond): return True
        await pg.wait_for_timeout(20)
    return False
async def run(b, TH):
    # 1) 다중 조준: 꺾쇠가 붙는 동안 (보통 빠르기의 0.25배), 차례의 조준과 일제 사격 (0.06배)
    c, pg, errs = await setup(b, TH, "{burst:3,twinsn:2,multiaim:1}")
    await pg.wait_for_timeout(4000)
    ok = await wait(pg, "(()=>{const w=Core.S.slots[2];return w.maT&&w.maT.length>=3&&w.n%4===3;})()")
    await pg.evaluate("__slow(0.25)"); fs = []
    for i in range(12):
        f = os.path.join(OUT, f'_{TH}_l{i}.png'); await pg.screenshot(path=f); fs.append(f); await pg.wait_for_timeout(150)
    sheet(fs, f'{TH}_lock.png')
    await pg.evaluate("__slow(1)")
    await wait(pg, "(()=>{const w=Core.S.slots[2];return w.aimT>0&&w.n%4===0;})()")
    await pg.evaluate("__slow(0.06)"); fs = []
    for i in range(18):
        f = os.path.join(OUT, f'_{TH}_v{i}.png'); await pg.screenshot(path=f); fs.append(f); await pg.wait_for_timeout(260)
    sheet(fs, f'{TH}_volley.png')
    print('lock', ok, 'errs', errs); await c.close()
    # 2) 이중 저격 + 점사: 주 저격 → 이중 저격 → 점사 (0.06배)
    c, pg, errs = await setup(b, TH, "{burst:3,twinsn:2}")
    await pg.wait_for_timeout(4000)
    await wait(pg, "(()=>{const w=Core.S.slots[2];return w.aimT>0;})()")
    await pg.evaluate("__slow(0.06)"); fs = []
    for i in range(18):
        f = os.path.join(OUT, f'_{TH}_t{i}.png'); await pg.screenshot(path=f); fs.append(f); await pg.wait_for_timeout(260)
    sheet(fs, f'{TH}_twin.png')
    print('errs', errs); await c.close()
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS: await run(b, th)
        await b.close()
if __name__ == "__main__": asyncio.run(main())
