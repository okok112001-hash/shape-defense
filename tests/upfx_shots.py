"""대장간 강화 결과 연출 캡처 (ui forgeUpFx): 무기·기지 강화 성공·실패를 몇 순간 멈춰 찍는다.
   실행 (저장소 루트, 먼저 python build.py): python tests/upfx_shots.py [테마들 쉼표로, 기본 paper,navy] [rm]
   결과: dist/upfx/<테마>_<무기|기지>_<성공|실패>_<ms>.png, 페이지 오류가 있으면 FAIL"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'upfx')
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
RMO = 'rm' in sys.argv[2:]
TS = [120, 260, 450, 700]
fails = []

async def run(b, TH):
    c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=1, has_touch=True, is_mobile=True,
                            reduced_motion='reduce' if RMO else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}')")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
    if await pg.query_selector('[data-act=pickRnd]'):
        await pg.tap('[data-act=pickRnd]'); await pg.wait_for_timeout(250); await pg.tap('[data-act=pickGo]'); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    await ev("""(()=>{const S=Core.S,wv=S.wave;S.prep.rdy=0;S.cheat=S.cheat||{};S.cheat.god=true;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;S.enemies=[];S.gold=1e6;
      const w=S.slots[0];w.lv=41;w.hi=100;Core.dirty(w);S.base.lv=41;S.base.hi=100;S.slotDirty=true;})()""")
    await pg.wait_for_timeout(2600)
    await pg.tap('#fieldWrap', position={'x': 30, 'y': 30}); await pg.wait_for_timeout(200)
    await pg.tap('#forgeBtn'); await pg.wait_for_timeout(300)
    for tab, act in (('무기', 'wup'), ('기지', 'bup')):
        if tab == '기지': await pg.tap('[data-ft=b]'); await pg.wait_for_timeout(300)
        for ok in (True, False):
            if not ok: await ev("(()=>{const S=Core.S;S.slots[0].lv=94;Core.dirty(S.slots[0]);S.base.lv=94;S.slotDirty=true;})()")   # 실패가 잘 나오는 단계
            for T in TS:
                await pg.wait_for_timeout(1300)
                # 실패는 나올 때까지 (기록용으로 단계를 되돌려 같은 장면)
                for _ in range(60):
                    await ev(f"Core.S.cheat.succ={'true' if ok else 'false'}")
                    lv0 = await ev(f"{'Core.S.slots[0]' if act == 'wup' else 'Core.S.base'}.lv")
                    await pg.tap(f'[data-act={act}]')
                    lv1 = await ev(f"{'Core.S.slots[0]' if act == 'wup' else 'Core.S.base'}.lv")
                    if (lv1 > lv0) == ok: break
                    await pg.wait_for_timeout(1300)
                await ev(f"document.getAnimations().forEach(a=>{{a.pause();a.currentTime={T};}})")
                await pg.screenshot(path=os.path.join(OUT, f"{TH}_{tab}_{'성공' if ok else '실패'}_{T}.png"), clip={'x': 0, 'y': 170, 'width': 390, 'height': 300})
                await ev("document.getAnimations().forEach(a=>a.play())")
    if errs: fails.append(f'{TH}: ' + ' / '.join(errs[:3]))
    await c.close()

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS: await run(b, TH)
        await b.close()
    for f in fails: print('FAIL', f)
    print('ok' if not fails else 'FAIL'); sys.exit(1 if fails else 0)
asyncio.run(main())
