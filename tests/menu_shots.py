"""시작·일시정지 창 검사와 캡처 (T60~T61b): 같은 크기 버튼, 맨 아래 아이콘 한 줄(도움말·화면 테마·소리·설정), 화면 테마 창, 그만하기 확인, 설정 안의 테스트 모드, 처음 켤 때 휴대폰 다크 모드.
   실행 (저장소 루트, 먼저 python build.py): python tests/menu_shots.py [테마,…] [가로 세로]
   결과: dist/menu/<테마>_<가로>_<장면>.png"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'menu'); os.makedirs(OUT, exist_ok=True)
URL = pathlib.Path(ROOT, 'next/index.html').as_uri()
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
LIGHT = ['paper', 'sand', 'sky']; DARK = ['navy', 'charcoal']
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"if(!sessionStorage.x){{sessionStorage.x=1;localStorage.setItem('shape-defense-theme','{TH}');}}localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');localStorage.setItem('shape-defense-best',JSON.stringify({{wave:14,t:1500,kills:912,boss:9}}))")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(URL); await pg.wait_for_timeout(700)
    ev = pg.evaluate
    async def shot(n): await pg.screenshot(path=os.path.join(OUT, f'{TH}_{VW}_{n}.png'))
    async def tap(s, w=350): await pg.tap(s); await pg.wait_for_timeout(w)
    has = lambda s: ev(f"!!document.querySelector('{s}')")
    cur = lambda: ev("localStorage.getItem('shape-defense-theme')")
    on = lambda: ev("[...document.querySelectorAll('.tile')].map(e=>e.dataset.theme+(e.classList.contains('on')?'*':'')).join(',')")
    fit = lambda: ev("(()=>{const m=document.querySelector('.modal');return m.scrollHeight<=m.clientHeight+1&&m.scrollWidth<=m.clientWidth+1})()")
    area = lambda s: ev(f"(()=>{{const r=document.querySelector('{s}').getBoundingClientRect();return r.width*r.height}})()")
    async def body(nm, go):
        mine, other = (LIGHT, DARK) if TH in LIGHT else (DARK, LIGHT)
        want = lambda L, k: ','.join(t + ('*' if t == k else '') for t in L)
        await shot(nm); check(await fit(), f'{TH}: {nm} 창이 스크롤 없이 다 보임')
        check(len(set([round(await area(f'[data-act={a}]')) for a in ([go] if nm == 'start' else [go, 'quit', 'restart'])])) == 1, f'{TH}: {nm} 버튼 크기 같음')
        check(await ev("[...document.querySelectorAll('.mst button')].map(e=>e.textContent.replace('?','')).join()") == '도움말,화면 테마,소리,설정', f'{TH}: {nm} 아이콘 한 줄')
        check(await ev("[...document.querySelectorAll('.modal button')].every(e=>e.getBoundingClientRect().height>=40)"), f'{TH}: {nm} 누르는 곳 높이 40 이상')
        await tap('[data-act=theme]'); await shot(nm + '_theme')
        check(await fit() and await on() == want(mine, TH), f'{TH}: {nm} 화면 테마 창 ({await on()})')
        h0 = await ev("document.querySelector('.modal').offsetHeight")
        k, k0 = ('dark', 'light') if TH in LIGHT else ('light', 'dark')
        await tap(f'[data-sch={k}]')
        e = other[0] if nm == 'start' else other[-1]   # 두 번째부터는 그 밝기에서 마지막에 고른 색
        check(await on() == want(other, e) and await cur() == e, f'{TH}: {nm} 스위치로 {k} ({await on()})')
        check(await ev("document.querySelector('.modal').offsetHeight") == h0, f'{TH}: {nm} 스위치를 눌러도 창 높이 같음')
        await tap(f'[data-theme={other[-1]}]'); await shot(nm + '_theme2'); check(await cur() == other[-1], f'{TH}: {nm} 색 고르기')
        await tap(f'[data-sch={k0}]'); check(await cur() == TH, f'{TH}: {nm} 되돌리면 쓰던 테마로')
        await tap('[data-act=optsBack]'); check(await has(f'[data-act={go}]'), f'{TH}: {nm} 뒤로')
        lb = "document.querySelector('[data-act=mute]').getAttribute('aria-label')"
        a = await ev(lb); await tap('[data-act=mute]'); z = await ev(lb); check(a == '소리 켜기' and z == '소리 끄기', f'{TH}: {nm} 소리'); await tap('[data-act=mute]')
        await tap('[data-act=opts]'); check(await has('.optm') and await fit(), f'{TH}: {nm} 설정 열림')
        check(await has('[data-act=testStart]') == (nm == 'start'), f'{TH}: {nm} 테스트 모드는 시작 화면에서 연 설정에만'); await shot(nm + '_opts'); await tap('[data-act=optsBack]')
        await tap('[data-act=help]'); check(await has('.modal.help'), f'{TH}: {nm} 도움말 열림'); await tap('[data-act=helpBack]')
    await body('start', 'start')
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 900); await tap('#pauseBtn')
    await body('pause', 'resume')
    await tap('[data-act=restart]'); check(await has('[data-act=restartOk]'), f'{TH}: 처음부터 다시는 한 번 더 물음'); await tap('[data-act=pauseBack]')
    await tap('[data-act=quit]'); check(await has('[data-act=quitOk]') and not await ev("Core.S.over"), f'{TH}: 그만하기도 한 번 더 물음'); await shot('quit')
    await tap('[data-act=pauseBack]'); await ev("document.querySelector('[data-act=quit]').click();document.querySelector('[data-act=quitOk]').click()"); check(not await ev("Core.S.over") and await has('[data-act=quitOk]'), f'{TH}: 빠르게 두 번 눌러도 그만두지 않음')
    await pg.wait_for_timeout(400); await pg.touchscreen.tap(4, VH / 2); await pg.wait_for_timeout(350); check(await has('.pausem') and not await ev("Core.S.over"), f'{TH}: 바깥을 누르면 일시정지 창으로')
    await tap('[data-act=resume]'); check(await ev("document.getElementById('overlay').hidden"), f'{TH}: 뒤로 → 계속하기')
    await tap('#pauseBtn'); await tap('[data-act=quit]'); await tap('[data-act=quitOk]', 700); check(await ev("Core.S.over") and await has('[data-act=home]'), f'{TH}: 그만하기 → 결과 화면')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:2]}'); await c.close()
async def first(b):   # 처음 켤 때만 휴대폰의 다크 모드를 따른다
    async def th(sch, init):
        c = await b.new_context(viewport={'width': VW, 'height': VH}, color_scheme=sch); pg = await c.new_page()
        await pg.goto(URL); await pg.evaluate("s=>{localStorage.clear();for(const k in s)localStorage.setItem(k,s[k])}", init)
        await pg.evaluate("window.onpagehide=null"); await pg.reload(); await pg.wait_for_timeout(300)
        r = [await pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()")]
        await pg.emulate_media(color_scheme='light' if sch == 'dark' else 'dark'); await pg.reload(); await pg.wait_for_timeout(300)
        r.append(await pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()")); await c.close(); return r
    P, N, S = '#eef1f5', '#0e1c3a', '#f3ecdd'
    for sch, init, want, m in [('dark', {}, [N, N], '다크 모드로 처음 켜면 짙은 남색, 그 뒤로 그대로'), ('light', {}, [P, P], '밝은 모드로 처음 켜면 밝은 종이, 그 뒤로 그대로'),
                               ('dark', {'shape-defense-tut': '1'}, [P, P], '이미 해 본 사람은 안 바뀜'), ('dark', {'shape-defense-theme': 'sand'}, [S, S], '고른 테마는 안 바뀜')]:
        r = await th(sch, init); check(r == want, f'{m} {r}')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await first(b)
        for t in THS: await run(b, t)
        await b.close()
    print('실패', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
