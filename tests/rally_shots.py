"""T33n 결전의 북 발동 연출 확인: 기지 파츠에 결전의 북을 달고 보스를 불러, 나타나는 순간부터 게임 시간을 늦춰 찍는다.
   python tests/rally_shots.py [테마,…] [늦춤 배수 0.15] [장수 14] -> dist/t33n/r_<테마>_<n>.png, 모아 본 sheet_<테마>.png, 켜진 동안 칸 아래 띠 bar_<테마>.png"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 't33n'); THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
SLOW = float(sys.argv[2]) if len(sys.argv) > 2 else 0.15; N = int(sys.argv[3]) if len(sys.argv) > 3 else 14
VW, VH = 390, 760

async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=1, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
    if await pg.query_selector('[data-act=pickGo]'):
        await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100)
        if await pg.query_selector('[data-act=pickGo].off'): await pg.click('[data-act=pickRnd]')
        await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(500)
    ev = pg.evaluate
    await ev("""(()=>{const S=Core.S;S.cheat.god=true;S.base.parts[0]={kind:'p',id:'rally',g:3};Core.bdirty();S.slotDirty=true;if(S.prep&&S.prep.rdy)S.prep.rdy=0.01;
      const st=Core.step;Core.step=function(dt){const r=Core.S.fx.some(f=>f.k==='rally');if(r&&window.__slow)dt*=window.__slow;st(dt);};})()""")
    await ev(f"window.__slow={SLOW}")
    await pg.wait_for_timeout(1500)
    await ev("Core.test.boss('giant')")
    for _ in range(200):
        if await ev("Core.S.fx.some(f=>f.k==='rally')"): break
        await pg.wait_for_timeout(30)
    shots = []
    for i in range(N):
        pth = os.path.join(OUT, f'r_{TH}_{i:02d}.png'); await pg.screenshot(path=pth); shots.append(pth)
        await pg.wait_for_timeout(int(0.12 / SLOW * 1000 * 0.9))
    await ev("window.__slow=1"); await pg.wait_for_timeout(2500)
    await pg.screenshot(path=os.path.join(OUT, f'bar_{TH}.png'))
    print(TH, 'rlOn', await ev("Core.S.rlOn"), 'errs', errs)
    ims = [Image.open(p) for p in shots]; cols = 7; rows = (len(ims) + cols - 1) // cols; s = 0.5
    sh = Image.new('RGB', (int(VW * s) * cols, int(VH * s) * rows), 'white')
    for k, im in enumerate(ims): sh.paste(im.resize((int(VW * s), int(VH * s))), ((k % cols) * int(VW * s), (k // cols) * int(VH * s)))
    sh.save(os.path.join(OUT, f'sheet_{TH}.png'))
    await c.close()

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS: await run(b, TH)
        await b.close()
asyncio.run(main())
