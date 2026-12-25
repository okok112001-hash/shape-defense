"""산성 방울 캡처 (T82j): 실제로 웨이브를 도는 장면과 도움말 무기 카드, 시작 무기 고르기의 애시드.
   python build.py 뒤에 python tests/acid_shots.py [테마,…=paper,navy] [가로 세로]  -> dist/acid/<테마>_<가로>_{play1,play2,help,pick}.png. 오류가 있으면 FAIL"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'acid'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
W, H = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 844)
async def run(b, th):
    c = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}'); localStorage.setItem('shape-defense-mute','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    shot = lambda n: pg.screenshot(path=os.path.join(OUT, f'{th}_{W}_{n}.png'))
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
    if await pg.query_selector('[data-act=pickRnd]'):
        for t in await pg.query_selector_all('[data-pk]'):
            if await t.get_attribute('data-pk') == 'acid': await t.click(); break
        await pg.wait_for_timeout(200); await shot('pick')
        await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]')
    await pg.wait_for_timeout(400)
    await pg.evaluate("""()=>{const S=Core.S;S.cheat.god=true;['blaster','shotgun','acid','laser','pulse'].forEach((t,k)=>{Core.test.give(t,k);S.slots[k].lv=12;Core.dirty(S.slots[k]);});
      S.wn=11;Core.prepGo&&Core.prepGo();if(S.prep)S.prep.rdy=.01;for(let r=0;r<4;r++)for(let k=0;k<5;k++)S.m3.g[r*S.m3.C+k].s=S.slots[k].type;S.slotDirty=true;}""")
    await pg.wait_for_timeout(11000); await shot('play1'); await pg.wait_for_timeout(5000); await shot('play2')
    print('부식 적', await pg.evaluate("Core.S.enemies.filter(e=>e.cor>0).map(e=>e.cor).join('')"), '/', await pg.evaluate("Core.S.enemies.length"))
    print('ok  ' if not errs else 'FAIL', th, W, errs[:3]); await c.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS: await run(b, th)
        await b.close()
asyncio.run(main())
