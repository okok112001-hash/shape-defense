"""이어하기 저장 검사: 게임 중 페이지를 다시 열면 그 판이 일시정지로 이어지고, 뒤로 가기 한 번은 일시정지, 게임이 끝나면 저장이 지워진다.
   실행: python tests/resume_shots.py   (저장소 루트, 빌드 뒤)"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = pathlib.Path(ROOT, 'next/index.html').as_uri()
bad = []
def check(ok, msg): print(('OK  ' if ok else 'FAIL') + ' ' + msg); (None if ok else bad.append(msg))
ST = "({wn: Core.S.wn, ph: Core.S.prep && Core.S.prep.phase, gold: Math.round(Core.S.gold), en: Core.S.enemies.length, hp: Math.round(Core.S.hp), lv: Core.S.slots.map(w => w && w.lv).join(','), inv: Core.S.inv.filter(Boolean).length})"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 760}, has_touch=True, is_mobile=True)
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("try { localStorage.setItem('shape-defense-tut', '1') } catch (e) {}")
        await pg.goto(URL); await pg.wait_for_timeout(600)
        ev = pg.evaluate
        check(await ev("localStorage.getItem('shape-defense-save')") is None, '처음엔 저장 없음')
        await ev("__game.start(false)"); await ev("Core.S.prep.rdy = 0.01")
        await pg.wait_for_timeout(9000)
        a = await ev(ST); print('떠나기 전', a)
        await ev("document.dispatchEvent(new Event('visibilitychange'))")   # hidden 이 아니라 저장만 시험: pagehide 로
        await ev("window.dispatchEvent(new Event('pagehide'))")
        n = await ev("(localStorage.getItem('shape-defense-save') || '').length"); print('저장 크기', n, 'bytes')
        check(n > 0, '저장됨')
        await pg.reload(); await pg.wait_for_timeout(800)
        r = await ev(ST); print('다시 연 뒤', r)
        check(await ev("__game.mode") == 'pause', '다시 열면 일시정지')
        check(r['wn'] == a['wn'] and r['ph'] == a['ph'] and r['lv'] == a['lv'] and abs(r['en'] - a['en']) <= 3, '같은 판')
        await pg.screenshot(path=ROOT + '/dist/resume.png')
        await pg.click('[data-act=resume]'); await pg.wait_for_timeout(6000)
        check(await ev("__game.mode") == 'play', '계속하면 진행')
        await pg.go_back(); await pg.wait_for_timeout(400)
        check(await ev("__game.mode") == 'pause' and pg.url.startswith('file:'), '뒤로 가기 한 번은 일시정지')
        await pg.click('[data-act=resume]'); await pg.wait_for_timeout(1500)
        await ev("Core.S.hp = 0"); await pg.wait_for_timeout(800)
        check(await ev("__game.mode") == 'over', '게임 끝')
        check(await ev("localStorage.getItem('shape-defense-save')") is None, '게임이 끝나면 저장 지움')
        await pg.reload(); await pg.wait_for_timeout(600)
        check(await ev("__game.mode") == 'start', '저장 없으면 시작 화면')
        check(not errs, f'페이지 오류 {errs[:3]}')
        await b.close()
    print('실패', len(bad)); sys.exit(1 if bad else 0)
asyncio.run(main())
