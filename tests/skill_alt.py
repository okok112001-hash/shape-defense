"""T33a 택일 확인 창 동작 검사: 시험용 나무로 택일 노드에 찍기 -> 확인 창 -> 취소(안 찍힘) -> 다시 찍기 -> 찍기(찍힘, 다른 쪽 잠김)"""
import asyncio, pathlib, os
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); c = await b.new_context(viewport={'width': 390, 'height': 760}, has_touch=True, is_mobile=True)
        pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto((ROOT / 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
        await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500); ev = pg.evaluate
        await ev("""(()=>{const S=Core.S,wv=S.wave;S.cheat.god=true;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;S.enemies=[];
          Core.SKILLS.acid=Core.TREE([Core.LINE('A',[Core.SN('holdb',1),Core.SN('always',1,3,{alt:'x'}),Core.SN('prismb',2,1,{par:'holdb',alt:'x'}),Core.SN('mirror',1)]),Core.LINE('B',[Core.SN('meltb',1)])]);
          const w=S.slots[0];w.type='acid';w.evo=true;w.lv=60;w.hi=60;w.skp=12;w.sk={holdb:1};w.augs=[];Core.dirty(w);S.slotDirty=true;})()""")
        await pg.wait_for_timeout(2600); await pg.tap('#fieldWrap', position={'x': 30, 'y': 30}); await pg.wait_for_timeout(200)
        await pg.tap('#forgeBtn'); await pg.wait_for_timeout(300); await pg.tap('[data-fw="0"]'); await pg.wait_for_timeout(250)
        await pg.tap('[data-act=skOpen]'); await pg.wait_for_timeout(800)
        await pg.tap('[data-skc="0"]'); await pg.wait_for_timeout(250)   # T37: 첫 화면에서 가지 A 를 골라 스킬 보기
        if await ev("!!document.querySelector('[data-act=skGo]')"): await pg.tap('[data-act=skGo]'); await pg.wait_for_timeout(300)
        sk = lambda: ev("JSON.stringify(Core.S.slots[0].sk)")
        fails = []
        def chk(c, m): print('ok ' if c else 'FAIL', m); (None if c else fails.append(m))
        await pg.tap('[data-sk="prismb"]'); await pg.wait_for_timeout(300)
        await pg.tap('[data-act=skUp]'); await pg.wait_for_timeout(300)
        chk(await ev("!!document.querySelector('.skask')"), '택일 노드 찍기 -> 확인 창')
        chk(await sk() == '{"holdb":1}', '확인 전에는 안 찍힘')
        await pg.tap('[data-act=skAltNo]'); await pg.wait_for_timeout(300)
        chk(await ev("!document.querySelector('.skask') && !!document.querySelector('.modal.skm')"), '취소 -> 창 닫히고 스킬 창 그대로')
        chk(await sk() == '{"holdb":1}', '취소하면 안 찍힘')
        await pg.tap('[data-act=skUp]'); await pg.wait_for_timeout(300); await pg.tap('[data-act=skAltGo]'); await pg.wait_for_timeout(400)
        chk(await sk() == '{"holdb":1,"prismb":1}', '찍기 -> 찍힘 ' + await sk())
        chk(await ev("document.querySelector('[data-sk=\"always\"]').classList.contains('gone')"), '다른 쪽은 옅어짐(잠김)')
        await pg.tap('[data-act=skUp]'); await pg.wait_for_timeout(300)
        chk(await ev("!document.querySelector('.skask')") and await sk() == '{"holdb":1,"prismb":2}', '이미 고른 쪽은 확인 없이 찍힘')
        chk(await ev("document.querySelector('.sknd.sel').dataset.sk") == 'mirror', '다 찍으면 다음 노드로 고름 이동')
        await pg.tap('[data-sk="always"]'); await pg.wait_for_timeout(300)
        chk('골라' in await ev("document.querySelector('.skrows').textContent"), '잠긴 쪽 설명: ~를 골라 찍을 수 없음')
        chk(await ev("document.querySelector('[data-act=skUp]').disabled"), '잠긴 쪽 찍기 버튼 꺼짐')
        print('errors', errs, 'FAILS', len(fails)); await b.close()
asyncio.run(main())
