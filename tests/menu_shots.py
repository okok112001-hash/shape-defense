"""시작·일시정지 창 검사와 캡처 (T60): 도움말 버튼, 화면 테마의 해·달 스위치와 작은 게임 화면, 소리·설정.
   실행 (저장소 루트, 먼저 python build.py): python tests/menu_shots.py [테마,…] [가로 세로]
   결과: dist/menu/<테마>_<가로>_<장면>.png"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'menu'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
LIGHT = ['paper', 'sand', 'sky']; DARK = ['navy', 'charcoal']
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
async def run(p, TH):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"if(!sessionStorage.x){{sessionStorage.x=1;localStorage.setItem('shape-defense-theme','{TH}');}}localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');localStorage.setItem('shape-defense-best',JSON.stringify({{wave:14,t:1500,kills:912,boss:9}}))")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    url = pathlib.Path(ROOT, 'next/index.html').as_uri()
    await pg.goto(url); await pg.wait_for_timeout(700)
    ev = pg.evaluate
    async def shot(n): await pg.screenshot(path=os.path.join(OUT, f'{TH}_{VW}_{n}.png'))
    async def tap(s, w=350): await pg.tap(s); await pg.wait_for_timeout(w)
    cur = lambda: ev("localStorage.getItem('shape-defense-theme')")
    on = lambda: ev("[...document.querySelectorAll('.tile')].map(e=>e.dataset.theme+(e.classList.contains('on')?'*':'')).join(',')")
    fit = lambda: ev("(()=>{const m=document.querySelector('.modal');return m.scrollHeight<=m.clientHeight+1&&m.scrollWidth<=m.clientWidth+1})()")
    async def body(nm):
        mine, other = (LIGHT, DARK) if TH in LIGHT else (DARK, LIGHT)
        want = lambda L, k: ','.join(t + ('*' if t == k else '') for t in L)
        check(await fit(), f'{TH}: {nm} 창이 스크롤 없이 다 보임')
        check(await ev("document.querySelector('[data-act=help]').textContent.includes('도움말')"), f'{TH}: {nm} 도움말 이름이 보임')
        check(await on() == want(mine, TH), f'{TH}: {nm} 지금 밝기의 테마만 ({await on()})')
        h0 = await ev("document.querySelector('.modal').offsetHeight")
        k = 'dark' if TH in LIGHT else 'light'
        await tap(f'[data-sch={k}]'); check(await on() == want(other, other[0]) and await cur() == other[0], f'{TH}: {nm} 스위치로 {k} ({await on()})')
        check(await ev("document.querySelector('.modal').offsetHeight") == h0, f'{TH}: {nm} 스위치를 눌러도 창 높이 같음')
        await tap(f'[data-theme={other[-1]}]'); check(await cur() == other[-1], f'{TH}: {nm} 색 고르기')
        await shot(nm + '_other')
        await tap(f'[data-sch={"light" if TH in LIGHT else "dark"}]'); check(await cur() == TH, f'{TH}: {nm} 되돌리면 쓰던 테마로')
        await tap(f'[data-sch={k}]'); check(await cur() == other[-1], f'{TH}: {nm} 다시 누르면 마지막에 고른 색')
        await tap(f'[data-theme={other[0]}]'); await tap(f'[data-sch={"light" if TH in LIGHT else "dark"}]')
        a = await ev("document.querySelector('[data-act=mute]').textContent"); await tap('[data-act=mute]'); z = await ev("document.querySelector('[data-act=mute]').textContent")
        check('끔' in a and '켬' in z, f'{TH}: {nm} 소리 {a} → {z}'); await tap('[data-act=mute]')
        await tap('[data-act=opts]'); check(await ev("!!document.querySelector('.optm')"), f'{TH}: {nm} 설정 열림'); await tap('[data-act=optsBack]')
        await tap('[data-act=help]'); check(await ev("!!document.querySelector('.modal.help')"), f'{TH}: {nm} 도움말 열림'); await tap('[data-act=helpBack]')
    await shot('start'); await body('start')
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 900); await tap('#pauseBtn')
    await shot('pause'); await body('pause')
    await tap('[data-act=restart]'); check(await ev("!!document.querySelector('[data-act=restartOk]')"), f'{TH}: 처음부터 다시는 한 번 더 물음'); await tap('[data-act=pauseBack]')
    await tap('[data-act=resume]'); check(await ev("document.getElementById('overlay').hidden"), f'{TH}: 계속하기')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:2]}'); await b.close()
async def main():
    async with async_playwright() as p:
        for t in THS: await run(p, t)
    print('실패', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
