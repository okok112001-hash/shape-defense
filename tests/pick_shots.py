"""시작 무기 고르기 검사와 캡처: 시작 → 고르기 창, 누른 순서 번호, 다시 누르면 빠짐, 다 고르면 나머지 흐림,
   무작위, 뒤로, 시작하면 무기 칸이 고른 순서인지, 다시 열면 지난번 고른 것이 골라져 있는지, 테스트 모드도 고르기를 거치는지.
   실행 (저장소 루트, 먼저 python build.py): python tests/pick_shots.py [테마들 쉼표로, 기본 paper,navy] [가로 세로, 기본 360 640]
   결과: dist/pick/<테마>_<장면>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'pick'); os.makedirs(OUT, exist_ok=True)
args = sys.argv[1:]
THS = (args[0] if args else 'paper,navy').split(',')
VW, VH = (int(args[1]), int(args[2])) if len(args) > 2 else (360, 640)
fails = []
sys.stdout.reconfigure(encoding='utf-8')
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def run(b, TH, first):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1'); localStorage.setItem('shape-defense-tut','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    async def tap(s):
        await pg.tap(s); await pg.wait_for_timeout(200)
    shot = lambda n: pg.screenshot(path=os.path.join(OUT, f'{TH}_{n}.png'))
    picked = lambda: ev("[...document.querySelectorAll('.wpb.on')].map(e => [e.dataset.pw, e.querySelector('em').textContent]).sort((a, b) => a[1] - b[1]).map(a => a[0])")
    await tap('[data-act=start]')
    check(await ev("!!document.querySelector('.modal.wpk')"), f'{TH}: 시작을 누르면 무기 고르기')
    check(await picked() == [], f'{TH}: 처음엔 아무것도 안 골라짐')
    await shot('0_empty')
    for t in ['acid', 'blaster', 'rail']: await tap(f'[data-pw={t}]')
    check(await picked() == ['acid', 'blaster', 'rail'], f'{TH}: 누른 순서대로 번호')
    await tap('[data-act=pickGo]')
    check(await ev("!!document.querySelector('.modal.wpk')"), f'{TH}: 5개 전에는 시작 안 됨')
    await tap('[data-pw=acid]')
    check(await picked() == ['blaster', 'rail'], f'{TH}: 다시 누르면 빠지고 번호 당김')
    for t in ['laser', 'pulse', 'mortar']: await tap(f'[data-pw={t}]')
    check(await picked() == ['blaster', 'rail', 'laser', 'pulse', 'mortar'], f'{TH}: 다섯 고름')
    await tap('[data-pw=tesla]')
    check(len(await picked()) == 5 and await ev("document.querySelectorAll('.wpb.x').length === Core.WEAPON_IDS.length - 5"), f'{TH}: 다 고르면 나머지 흐림·더 안 골라짐')
    ov = await ev("(() => { const m = document.querySelector('.modal.wpk'); return [m.scrollHeight - m.clientHeight, m.scrollWidth - m.clientWidth]; })()")
    check(ov[1] <= 0 and ov[0] <= 0, f'{TH}: 가로·세로 넘침 없음 {ov}')
    await shot('1_full')
    await tap('[data-act=pickBack]')
    check(await ev("!document.querySelector('.modal.wpk') && !!document.querySelector('.modal.start')"), f'{TH}: 뒤로 → 시작 화면')
    await tap('[data-act=start]')
    await tap('[data-act=pickRnd]')
    r = await picked()
    check(len(r) == 5 and len(set(r)) == 5, f'{TH}: 무작위 다섯 {r}')
    await tap('[data-act=pickGo]')
    sl = await ev("__game.mode === 'play' && Core.S.slots.map(w => w && w.type)") if await ev("typeof Core !== 'undefined'") else None
    if sl is None: sl = await ev("[...document.querySelectorAll('.slot')].length")
    check(await ev("__game.mode") == 'play', f'{TH}: 시작하면 게임')
    if isinstance(sl, list): check(sl == r, f'{TH}: 무기 칸이 고른 순서 {sl}')
    await pg.wait_for_timeout(500); await shot('2_play')
    # 다시 열면 지난번 고른 것
    await tap('#pauseBtn'); await tap('[data-act=restart]'); await tap('[data-act=restartOk]')
    check(await picked() == r, f'{TH}: 다시 하면 지난번 고른 것이 골라져 있음')
    await tap('[data-act=pickBack]')
    check(await ev("!!document.querySelector('.modal') && !document.querySelector('.modal.wpk')"), f'{TH}: 뒤로 → 확인 창')
    if first:   # 테스트 모드
        await tap('[data-act=resume]') if await ev("!!document.querySelector('[data-act=resume]')") else None
        await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
        st = await ev("!!document.querySelector('[data-act=start]')")
        if st:
            await tap('[data-act=opts]'); await tap('[data-act=testStart]')
            check(await ev("!!document.querySelector('.modal.wpk')"), f'{TH}: 테스트 모드도 고르기')
            await tap('[data-act=pickGo]')
            check(await ev("__game.mode") == 'play' and await ev("!!document.querySelector('#testBtn:not([hidden])')"), f'{TH}: 테스트 게임 시작')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for i, TH in enumerate(THS): await run(b, TH, i == 0)
        await b.close()
    print('FAIL', len(fails) if fails else 'none')
    sys.exit(1 if fails else 0)
asyncio.run(main())
