"""설계 도면(T62)의 만들 파츠 고르기, 강화 공명기·설계 도면·단골 장부 설명 글 검사와 캡처.
   실행 (저장소 루트, 먼저 python build.py): python tests/draft_shots.py [테마,…] [가로 세로]
   결과: dist/draft/<테마>_<이름>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'draft'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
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
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
    await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(250); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(700)
    ev, wait = pg.evaluate, pg.wait_for_timeout
    async def shot(tag): await pg.screenshot(path=os.path.join(OUT, f'{TH}_{VW}_{tag}.png'))
    await ev("""(()=>{const S=Core.S;S.cheat.god=true;S.spawnAcc=-1e9;S.enemies=[];if(S.prep.rdy)S.prep.rdy=0.01;})()"""); await wait(300)
    await ev("Core.test.endWave()"); await wait(2600)
    await ev("(()=>{const S=Core.S;S.inv.fill(null);S.inv[0]={kind:'p',id:'reso',g:3};S.invDirty=true;S.base.bld={smelt:1};S.base.augs=[{id:'h_gen',g:2},null,null];Core.bdirty();})()"); await wait(200)
    await pg.tap('[data-inv="0"]'); await wait(400); await shot('1_reso')
    await ev("Core.S.melt=1e6"); await pg.tap('[data-inv="0"]'); await wait(300)
    await pg.tap('[data-act=forge]'); await wait(400); await pg.tap('[data-ft=m]'); await wait(400); await shot('2_melt')
    n0 = await ev("Core.S.inv.filter(Boolean).length")
    await pg.tap('[data-act=craft]')
    for i in range(4): await wait(60); await shot(f'3_open{i}')
    await wait(1300); await shot('3_pick')
    check(await ev("document.querySelectorAll('[data-crp]').length") == 3, f'{TH}: 후보 3개')
    check(await ev("document.querySelector('[data-act=crOk]').disabled"), f'{TH}: 고르기 전에는 못 만듦')
    box = await ev("(()=>{const r=document.querySelector('.crw').getBoundingClientRect(),b=document.querySelector('[data-act=crOk]').getBoundingClientRect();return [r.top,b.bottom,document.querySelector('.crw').scrollWidth-document.querySelector('.crw').clientWidth]})()")
    check(box[0] >= 0 and box[2] <= 0, f'{TH}: 창이 화면 안 {box}')
    await pg.tap('[data-crp="1"]'); await wait(500); await shot('4_sel')
    want = await ev("Core.S.crP.ids[1]")
    await pg.locator('[data-act=crOk]').scroll_into_view_if_needed(); await pg.tap('[data-act=crOk]'); await wait(120); await shot('4_roll'); await wait(1100); await shot('5_done')
    check(await ev("Core.S.inv.filter(Boolean).length") >= n0 + 1 and want in await ev("Core.S.inv.filter(Boolean).map(p=>p.id)"), f'{TH}: 고른 파츠를 만듦')
    check(await ev("!!document.querySelector('[data-act=craft]') && !Core.S.crP"), f'{TH}: 용해로로 돌아옴')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:2]}')
    await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for t in THS: await run(b, t)
        await b.close()
    print('실패', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
