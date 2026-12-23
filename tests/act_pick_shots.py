"""액티브 고르기 (2026-12-11): 한 무기에 액티브가 둘(핵탄두 + 사신의 서약)이면 두 번째 누름에서 칸 위에 고르기 칸이 뜨고, 누른 것 하나만 켜진다.
   실행 (저장소 루트, 먼저 python build.py): python tests/act_pick_shots.py [테마들 쉼표로, 기본 paper,navy]
   결과: dist/actpick/<테마>_<이름>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'actpick'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = 390, 760
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
    if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(700)
    ev, wait = pg.evaluate, pg.wait_for_timeout
    y0 = await ev("document.getElementById('weapons').getBoundingClientRect().top") - 150
    async def shot(tag):
        await pg.screenshot(path=os.path.join(OUT, f'{TH}_{tag}.png'), clip={'x': 0, 'y': y0, 'width': VW, 'height': VH - y0})
    async def setup(k):
        await ev(f"""(()=>{{const S=Core.S;S.cheat.god=true;S.gold=1e9;
          const w=Core.newWeapon('mortar');w.lv=100;S.slots[{k}]=w;Core.evolve({k},0);w.sk={{nukeb:3}};w.parts[0]={{kind:'p',id:'clutch',g:3}};w.nkT=0;w.cb=0;Core.dirty(w);S.slotDirty=true;
          if(S.prep.phase!=='wave')Core.prepGo(); S.prep.rdy=0;for(let r=0;r<3;r++){{const o=S.m3.g[r*S.m3.C+{k}];o.s='mortar';o.st=0;}}}})()""")
    await setup(4); await wait(200)
    # 적이 하나 있어야 핵탄두를 겨눈다: 잠깐 흘려 적을 부른다
    for _ in range(40):
        if await ev("Core.actList(4).length===2"): break
        await wait(150)
    await ev("Core.S.enemies.forEach(e=>{e.hp=e.maxHp=1e12;e.speed=0;})")   # 핵탄두가 겨눌 적이 사라지지 않게
    check(await ev("Core.actList(4).join()") == 'clutch,nk', f'{TH}: 액티브 둘 준비')
    slot = "[data-slot='4']"
    await pg.tap(slot); await wait(250)
    await pg.tap(slot); await wait(300); await shot('1_pick')
    check(await ev("!document.getElementById('actPk').hidden && document.querySelectorAll('#actPk .ap').length===2"), f'{TH}: 고르기 칸')
    r = await ev("(()=>{const a=document.getElementById('actPk').getBoundingClientRect(),q=document.querySelector(\"[data-slot='4']\").getBoundingClientRect();return [a.left,a.right,a.bottom,q.top]})()")
    check(r[0] >= 0 and r[1] <= VW and r[2] <= r[3], f'{TH}: 칸 위, 화면 안 {r}')
    await pg.tap("#actPk [data-ap='nk']"); await wait(250); await shot('2_nuke')
    check(await ev("Core.S.slots[4].nkT>0 && !Core.S.slots[4].cb && document.getElementById('actPk').hidden"), f'{TH}: 핵탄두만 켜짐, 닫힘')
    # 하나만 남으면 바로 켜짐
    await pg.tap(slot); await wait(250); await pg.tap(slot); await wait(300)
    check(await ev("Core.S.slots[4].cb===1 && document.getElementById('actPk').hidden"), f'{TH}: 하나면 바로 켬')
    # 다른 곳을 누르면 닫힘
    await ev("(()=>{const w=Core.S.slots[4];w.nkT=0;w.cb=0;w.cbT=0;Core.dirty(w);})()"); await wait(100)
    await pg.tap(slot); await wait(250); await pg.tap(slot); await wait(250)
    await pg.tap('#field', position={'x': 100, 'y': 100}); await wait(200)
    check(await ev("document.getElementById('actPk').hidden && !(Core.S.slots[4].nkT>0) && !Core.S.slots[4].cb"), f'{TH}: 다른 곳 누르면 닫히고 아무것도 안 켬')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:2]}')
    await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS: await run(b, th)
        await b.close()
    print('FAIL' if fails else 'all ok'); sys.exit(1 if fails else 0)
asyncio.run(main())
