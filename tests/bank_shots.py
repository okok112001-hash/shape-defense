"""통장 (T48, 이자 거래) 검사와 캡처: 웨이브를 막으면 이자가 통장에 붙음, 정비 카드의 통장 줄, 통장 창의 넣기·빼기, 웨이브 중에는 못 함.
   실행 (저장소 루트, 먼저 python build.py): python tests/bank_shots.py [테마,…] [가로 세로]
   결과: dist/bank/<테마>_<장면>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'bank'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
async def run(p, TH):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=1, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    async def shot(n): await pg.wait_for_timeout(250); await pg.screenshot(path=os.path.join(OUT, f'{TH}_{VW}x{VH}_{n}.png'))
    async def tap(s, w=250): await pg.tap(s); await pg.wait_for_timeout(w)
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
    await ev("(()=>{const S=Core.S;S.prep.rdy=0;S.pacts=['interest'];S.bank=200;S.gold=1000;})()")
    await pg.wait_for_timeout(1500)
    await ev("""(()=>{const S=Core.S,wv=S.wave;S.hp=S.maxHp;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;for(const e of S.enemies)e.dead=true;S.enemies=[];})()""")
    await pg.wait_for_function("Core.S.prep.phase==='rest'", polling=20)
    s = await ev("[Core.S.intr && Core.S.intr.v, Core.S.bank, Math.floor(Core.S.gold)]")
    check(s[0] == 60 and s[1] == 260, f'{TH}: 이자 60 이 통장에 붙음 {s}')
    await pg.wait_for_timeout(2600)
    t = await ev("(document.querySelector('.wr-bk')||{}).textContent||''")
    check('260' in t and '통장' in t, f'{TH}: 정비 카드 통장 줄 {t!r}')
    await shot('1_prep')
    await tap('.wr-bk')
    check(await ev("!!document.querySelector('.modal.bank')"), f'{TH}: 통장 창')
    await shot('2_bank')
    g0 = await ev("Math.floor(Core.S.gold)")
    await pg.locator('.modal.bank .bk-g').nth(0).locator('.btn').nth(2).tap(); await pg.wait_for_timeout(250)
    s = await ev("[Math.floor(Core.S.gold), Core.S.bank]")
    check(s == [0, 260 + g0], f'{TH}: 전부 넣기 {s}')
    await pg.locator('.modal.bank .bk-g').nth(1).locator('.btn').nth(0).tap(); await pg.wait_for_timeout(250)
    h = (260 + g0) // 2
    s = await ev("[Math.floor(Core.S.gold), Core.S.bank]")
    check(s == [h, 260 + g0 - h], f'{TH}: 절반 빼기 {s}')
    await shot('3_after')
    await tap('[data-act=bankNo]')
    check(await ev("!document.querySelector('.modal.bank')"), f'{TH}: 닫기')
    await ev("Core.prepGo()"); await pg.wait_for_timeout(300)
    check(await ev("!Core.bankOk() && !Core.bankMove(10).ok"), f'{TH}: 웨이브 중에는 못 함')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await b.close()
async def main():
    async with async_playwright() as p:
        for th in THS: await run(p, th)
    print('FAIL' if fails else 'all ok'); sys.exit(1 if fails else 0)
asyncio.run(main())
