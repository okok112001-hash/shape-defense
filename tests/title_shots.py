"""첫 화면 그림 검사와 캡처 (T65): 여러 화면 크기, 기록 없음, 오래 켜 둠(적이 성벽을 넘지 않고 쌓이지 않음), 크기 바뀜, 움직임 줄이기, 게임으로 넘어감, 처음으로.
   실행 (저장소 루트, 먼저 python build.py): python tests/title_shots.py [테마,…] [무기+무기+… 다섯]
   결과: dist/title/<테마>_<가로>x<세로>.png, seq.png (싸우는 모습 여섯 장)"""
import asyncio, io, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT / 'dist' / 'title'; OUT.mkdir(parents=True, exist_ok=True)
URL = (ROOT / 'next/index.html').as_uri()
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
WS = sys.argv[2].split('+') if len(sys.argv) > 2 else None
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
async def page(b, th, w, h, best=True, rm=False, ws=None):
    c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if rm else 'no-preference')
    js = f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');"
    if best: js += "localStorage.setItem('shape-defense-best',JSON.stringify({wave:14,t:1500,kills:912,boss:9}));"
    if ws: js += f"localStorage.setItem('shape-defense-pick',JSON.stringify({ws}));"
    await c.add_init_script(js); g = await c.new_page(); g.errs = []
    g.on('pageerror', lambda e: g.errs.append(str(e))); g.on('console', lambda m: g.errs.append(m.text) if m.type == 'error' else None)
    await g.goto(URL); await g.wait_for_timeout(1000); return c, g
FIT = """() => { const R = s => document.querySelector(s).getBoundingClientRect(), a = R('#app'), m = R('.modal.start'), h = R('#ttl h1'), sp = [...document.querySelectorAll('#ttl h1 span')].map(e => e.getBoundingClientRect()), l = document.querySelector('.modal.start').firstElementChild.getBoundingClientRect(), w = [...document.querySelectorAll('.tt-w')].map(e => e.getBoundingClientRect());
  const u = a.width / 374, lip = m.top - (500 - 464) * u;
  return { title: sp[0].left >= a.left + 4 && sp[1].right <= a.right - 4 && h.top >= 4, wall: Math.max(...w.map(r => Math.abs(r.bottom - lip))) < 14 * u, below: l.top > lip + 16 * u, n: w.length, over: document.querySelector('.modal.start').scrollHeight <= document.querySelector('.modal.start').clientHeight + 1 }; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS:
            for w, h, best in [(390, 760, True), (360, 640, True), (320, 568, True), (412, 892, True), (390, 760, False), (900, 800, True)]:
                c, g = await page(b, th, w, h, best, ws=WS); r = await g.evaluate(FIT)
                await g.screenshot(path=str(OUT / f"{th}_{w}x{h}{'' if best else '_none'}.png"))
                check(r['title'] and r['wall'] and r['below'] and r['over'] and r['n'] == 5 and not g.errs, f"{th} {w}x{h}{'' if best else ' 기록 없음'}: 제목·성벽·조작부 자리 {r} {g.errs[:1]}"); await c.close()
        c, g = await page(b, THS[0], 390, 760, ws=WS); ev = g.evaluate
        im = []
        for _ in range(6): im.append(Image.open(io.BytesIO(await g.screenshot(clip={'x': 0, 'y': 270, 'width': 390, 'height': 240})))); await g.wait_for_timeout(150)
        S = Image.new('RGB', (im[0].width * 2, im[0].height * 3)); [S.paste(m, (i % 2 * m.width, i // 2 * m.height)) for i, m in enumerate(im)]; S.save(OUT / 'seq.png')
        r = await ev("""() => { let mn = 9, mx = 0, lo = 99, sh = 0; for (let i = 0; i < 600; i++) { __ttl.tick(1); const L = __ttl.s.L, n = L.reduce((a, l) => a + l.en.length, 0); mx = Math.max(mx, n); lo = Math.min(lo, n); sh = Math.max(sh, __ttl.s.sh.length + __ttl.s.fx.length); for (const l of L) for (const e of l.en) mn = Math.min(mn, e.d); } return { mn: +mn.toFixed(2), mx, lo, sh }; }""")
        check(r['mn'] > 0.1 and r['mx'] < 60 and r['lo'] > 10 and r['sh'] < 30, f'10분 켜 둠: 가장 가까운 거리 {r["mn"]} (0 이 성벽), 적 {r["lo"]}~{r["mx"]}, 탄·조각 최대 {r["sh"]}')
        t = await ev("() => { const a = performance.now(); for (let i = 0; i < 300; i++) __ttl.draw(); return (performance.now() - a) / 300; }"); check(t < 4, f'한 번 그리기 {t:.2f}ms')
        await g.set_viewport_size({'width': 360, 'height': 660}); await g.wait_for_timeout(400); r = await ev(FIT); check(r['title'] and r['wall'] and r['below'], f'크기를 바꿔도 자리 맞음 {r}')
        await g.set_viewport_size({'width': 390, 'height': 760}); await g.wait_for_timeout(300)
        bar = lambda: ev("(document.querySelector('meta[name=\"theme-color\"]')||{}).content")
        check(await bar() == '#10162a', '주소창 색은 밤하늘')
        await g.tap('[data-act=opts]'); await g.wait_for_timeout(300); check(await ev("!!__ttl.s && !!document.querySelector('.optm')"), '설정 창 뒤에도 그림이 남음'); await g.tap('[data-act=optsBack]'); await g.wait_for_timeout(300)
        for s in ('start', 'pickRnd', 'pickGo'): await g.tap(f'[data-act={s}]'); await g.wait_for_timeout(120)
        await g.screenshot(path=str(OUT / 'go.png')); await g.wait_for_timeout(700)
        check(await ev("!__ttl.s && document.querySelector('#ttl').hidden && __game.mode === 'play'") and await bar() != '#10162a', '게임이 시작되면 그림이 사라지고 주소창 색이 돌아옴')
        await g.tap('#pauseBtn'); await g.wait_for_timeout(200); check(await ev("document.querySelector('#ttl').hidden"), '일시정지에는 그림 없음')
        for s in ('quit', 'quitOk', 'home'): await g.tap(f'[data-act={s}]'); await g.wait_for_timeout(700)
        check(await ev("!!__ttl.s && !document.querySelector('#ttl').hidden && !!document.querySelector('.modal.start')"), '처음으로: 다시 첫 화면'); await g.screenshot(path=str(OUT / 'home.png'))
        check(not g.errs, f'페이지 오류 없음 {g.errs[:2]}'); await c.close()
        c, g = await page(b, THS[0], 390, 760, rm=True, ws=WS); a = await g.screenshot(); await g.wait_for_timeout(700); z = await g.screenshot(path=str(OUT / 'rm.png'))
        check(a == z, '움직임 줄이기: 멈춘 그림'); await c.close(); await b.close()
asyncio.run(main())
print('실패 ' + str(len(fails)) if fails else '모두 통과'); sys.exit(1 if fails else 0)
