"""테스트 모드 수치 조절 페이지를 찍고 점검한다 (T17d).
   실행: python tests/tune_shots.py [테마,…=paper,navy,charcoal,sand,sky] [가로 세로=360 640]   -> dist/tune/<테마>_*.png
   테스트 게임 시작 -> 테스트 창 -> 수치 조절: + 를 눌러 값이 바뀌고 저장되는지, 스크롤이 그대로인지, 새로 고침 뒤 다시 들어가는지,
   일반 게임은 기본값인지, 두 번 눌러 기본값으로, 내보내기 글."""
import asyncio, os, pathlib, sys, json
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEMES = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy,charcoal,sand,sky').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (360, 640)
OUT = os.path.join(ROOT, 'dist', 'tune'); os.makedirs(OUT, exist_ok=True)
fails = []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

async def run(p, theme, first):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.grant_permissions(['clipboard-read', 'clipboard-write'])
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.add_init_script(f"localStorage.setItem('shape-defense-theme', '{theme}'); localStorage.setItem('shape-defense-mute', '1'); localStorage.removeItem('shape-defense-save');")
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    async def tap(sel):
        await pg.locator(sel).first.tap(); await pg.wait_for_timeout(120)
    async def shot(name):
        await pg.screenshot(path=os.path.join(OUT, f'{theme}_{VW}x{VH}_{name}.png'))
    await ev("() => localStorage.removeItem('shape-defense-tune')")
    async def test():   # 테스트 게임 시작 (시작 무기는 무작위)
        await pg.click('[data-act=opts]'); await tap('[data-act="testStart"]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]'); await pg.wait_for_timeout(300)
    d = await ev("() => [Core.JUMBLE.every, Core.GHOST.warn]"); J, G = d[0] + 2, d[1] - 0.5   # 기본값과 바꿀 값
    await test(); await tap('#testBtn'); await shot('test')
    await tap('[data-act="tuneOpen"]'); await shot('tune')
    if not first:
        check(not errs, f'{theme}: 페이지 오류 없음 {errs[:2]}'); await b.close(); return
    # + 를 눌러 교란 간격 +2, 망령 예고 -0.5 (아래로 스크롤한 뒤)
    await tap('[data-tv="JUMBLE.every|1"]'); await tap('[data-tv="JUMBLE.every|1"]')
    await pg.locator('[data-tv="GHOST.warn|-1"]').scroll_into_view_if_needed()
    top0 = await ev("() => document.querySelector('.tlist').scrollTop")
    await tap('[data-tv="GHOST.warn|-1"]')
    st = await ev("() => ({ j: Core.JUMBLE.every, g: Core.GHOST.warn, top: document.querySelector('.tlist').scrollTop, save: localStorage.getItem('shape-defense-tune'), btn: document.querySelector('.tbtns').textContent })")
    check(st['j'] == J and st['g'] == G, f"값이 바뀜 {st['j']} {st['g']}")
    check(top0 > 50 and abs(st['top'] - top0) < 2, f"스크롤 그대로 {top0} {st['top']}")
    check(json.loads(st['save']) == {'JUMBLE.every': J, 'GHOST.warn': G}, f"저장 {st['save']}")
    check('내보내기 2' in st['btn'], f"아래 버튼 수 {st['btn']}")
    await shot('changed')
    await tap('[data-act="tuneExport"]'); await pg.wait_for_timeout(200)
    clip = await ev("() => navigator.clipboard.readText()")
    check(f'JUMBLE.every = {J}' in clip and f'GHOST.warn = {G}' in clip, ' 내보내기 글: ' + clip.replace('\n', ' / '))
    await shot('export')
    # 새로 고침: 테스트 게임 이어하기면 다시 들어감 / 새 테스트 게임도 / 일반 게임은 기본값
    await tap('[data-act="tuneBack"]'); await tap('[data-act="testClose"]')
    await tap('[data-act="testExit"]') if await pg.locator('[data-act="testExit"]').count() else None
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
    if await pg.locator('[data-act=start]').count(): await test()
    v = await ev("() => [Core.JUMBLE.every, Core.GHOST.warn, !!Core.S.cheat]")
    check(v == [J, G, True], f'새 테스트 게임에도 들어감 {v}')
    await ev("() => Core.newGame(undefined, 'pipe')")
    v = await ev("() => [Core.JUMBLE.every, Core.GHOST.warn]")
    check(v == d, f'일반 게임은 기본값 {v}')
    # 두 번 눌러 기본값으로
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
    if await pg.locator('[data-act=start]').count(): await test()
    await tap('#testBtn'); await tap('[data-act="tuneOpen"]')
    await tap('[data-act="tuneReset"]'); await shot('arm')
    v = await ev("() => Core.JUMBLE.every"); check(v == J, f'한 번 눌러서는 그대로 {v}')
    await tap('[data-act="tuneReset"]')
    v = await ev("() => [Core.JUMBLE.every, Core.GHOST.warn, localStorage.getItem('shape-defense-tune')]")
    check(v == d + ['{}'], f'두 번 눌러 기본값 {v}')
    check(not errs, f'{theme}: 페이지 오류 없음 {errs[:2]}')
    await b.close()

async def main():
    async with async_playwright() as p:
        for i, t in enumerate(THEMES): await run(p, t, i == 0)
    print('실패 ' + str(len(fails)) if fails else '모두 통과')
    sys.exit(1 if fails else 0)
asyncio.run(main())
