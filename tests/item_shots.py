"""아이템(T25)을 실제로 눌러 가며 확인하고 찍는다: 설명, 사용, 보스 고르기, 증강 다시 고르기, 승급, 금고.
   실행 (먼저 python build.py): python tests/item_shots.py [테마,…=paper] [가로 세로=360 640]
   결과: dist/item/<테마>_sheet.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (360, 640)
OUT = os.path.join(ROOT, 'dist', 'item'); os.makedirs(OUT, exist_ok=True)
sys.stdout.reconfigure(encoding='utf-8')
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;S.wt=w.t0+95;w.bq=[];S.pendingBoss=null;S.enemies=[]})()"
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for th in THEMES:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
            pg = await c.new_page(); fs = []; ev = pg.evaluate
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1')")
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
            async def shot(n):
                f = os.path.join(OUT, f'{th}_{len(fs):02d}_{n}.png'); await pg.screenshot(path=f); fs.append(f)
            await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400); await pg.click('[data-act=pickRnd]'); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(500)
            await ev("(()=>{const S=Core.S;S.cheat.god=true;S.wn=11;S.wave.n=11;S.wr.n=11;S.bossN=3;S.slots[1].lv=47})()")
            await ev(END); await pg.wait_for_timeout(2800)
            await ev("(()=>{const S=Core.S;S.chOff=null;S.inv.fill(null);Core.test.items();S.inv[12]={kind:'p',id:'heat',g:2};S.inv[13]={kind:'p',id:'heat',g:0};S.inv[14]={kind:'t'}})()")
            await pg.wait_for_timeout(500)
            at = lambda id_: ev(f"Core.S.inv.findIndex(o=>o&&o.id==='{id_}')")
            async def pick(id_):
                await pg.tap(f'[data-inv="{await at(id_)}"]'); await pg.wait_for_timeout(250)
            for id_ in ['deal', 'stone', 'reaug']:
                await pick(id_); await shot(id_)
            await pg.tap('[data-slot="1"]'); await pg.wait_for_timeout(400); await shot('reaug_pick')
            check(await ev("Core.S.pendingAug&&Core.S.pendingAug.lv===40&&Core.S.pendingAug.slot===1"), f'{th}: 증강 재선택 40강')
            await pg.tap('[data-act=skipAug]'); await pg.wait_for_timeout(600); await pg.tap('[data-act=skipOk]'); await pg.wait_for_timeout(400)
            await pick('wanted'); await pg.tap('[data-act=useItem]'); await pg.wait_for_timeout(400); await shot('want')
            for t in await ev("Core.WANTED"):      # 보스마다 벽보가 화면 안에 들고 넘치지 않는지
                await pg.tap(f'[data-wsel="{t}"]'); await pg.wait_for_timeout(120); await shot('want_' + t)
                over = await ev("(()=>{const m=document.querySelector('.want');return [m.scrollHeight-m.clientHeight,m.getBoundingClientRect().top,...[...m.querySelectorAll('.in,.in p,.wpay,.tx,.wfs')].map(e=>e.scrollWidth-e.clientWidth)]})()")
                check(over[0] <= 1 and over[1] >= 0 and max(over[2:]) <= 1, f'{th}: 수배서 {t} 넘침 {over}')
            await pg.tap('[data-wsel="stone"]'); await pg.wait_for_timeout(150); check(await ev("!Core.S.wd"), f'{th}: 얼굴은 보기만')
            await pg.tap('[data-want="stone"]'); await pg.wait_for_timeout(300); check(await ev("Core.S.wd==='stone'"), f'{th}: 수배서'); await shot('wanted')
            await pick('flare'); await pg.tap('[data-act=useItem]'); await pg.wait_for_timeout(250); check(await ev("Core.S.flr===1"), f'{th}: 신호탄')
            n0 = await ev("Core.S.inv.find(o=>o&&o.id==='pouch').n"); mx = min(n0, 25)
            await pick('pouch'); await shot('pouch'); await pg.tap('[data-act=useItem]'); await pg.wait_for_timeout(250); await shot('pouch_qty')   # 개수 묻는 창 (가진 만큼)
            check(await ev("document.querySelector('.qty b').textContent") == '1', f'{th}: 주머니 창 1개부터')
            await pg.tap('[data-qty="max"]'); await pg.wait_for_timeout(150); await pg.tap('[data-qty="-1"]'); await pg.wait_for_timeout(150); await pg.tap('[data-act=pouchOk]'); await pg.wait_for_timeout(300)
            check(await ev("[Core.S.pch,(Core.S.inv.find(o=>o&&o.id==='pouch')||{n:0}).n]") == [mx - 1, n0 - mx + 1], f'{th}: 주머니 {mx - 1}개 사용, {n0 - mx + 1}개 남음')
            await pg.tap('[data-inv="12"]'); await pg.wait_for_timeout(250); await shot('promote'); await pg.tap('[data-act=promote]'); await pg.wait_for_timeout(450); await pg.tap('[data-act=promOk]'); await pg.wait_for_timeout(1900); await shot('promoted')
            check(await ev("Core.S.inv[12].g===3&&!Core.S.inv.some(o=>o&&o.id==='stone')"), f'{th}: 승급 (6개)')
            for id_ in ['safe', 'vault']:
                await pick(id_); await shot(id_); await pg.tap('[data-act=useItem]'); await pg.wait_for_timeout(1500); await shot(id_ + '_roll')   # 금고 연출 (T25c)
                check(await ev("!document.querySelector('#vlt').hidden"), f'{th}: {id_} 연출')
                if id_ == 'safe': await pg.touchscreen.tap(VW * .75, VH - 20)                     # 도는 중에 누르면 건너뛴다 (아래의 대장간 버튼은 안 눌림)
                await pg.wait_for_function("document.querySelector('#vlt.open .v-n') && +document.querySelector('.v-n').style.opacity > .95"); await shot(id_ + '_open')
                await pg.wait_for_function("document.querySelector('#vlt').hidden"); await pg.wait_for_timeout(250); await shot(id_ + '_got')
                check(await ev("document.querySelector('#overlay').hidden && !document.querySelector('.cell.incoming') && !!document.querySelector('.cell.sel')"), f'{th}: {id_} 받은 것이 골라져 있음')
            check(await ev("Core.S.inv.some(o=>o&&o.kind==='p'&&Core.PARTS[o.id].sp==='boss')"), f'{th}: 파츠 금고')
            await pick('deal'); await pg.tap('[data-act=useItem]'); await pg.wait_for_timeout(250); check(await ev("!Core.S.dT"), f'{th}: 수배한 보스가 있으면 거래 티켓은 못 씀')
            await ev("Core.S.wd=null"); await pg.tap('[data-act=useItem]'); await pg.wait_for_timeout(250); check(await ev("Core.S.dT===1"), f'{th}: 거래 티켓'); await shot('deal_used')
            ims = [Image.open(f).convert('RGB').resize((VW, VH)) for f in fs]; cols = 6; rows = (len(ims) + cols - 1) // cols
            sh = Image.new('RGB', (cols * (VW + 6), rows * (VH + 6)), 'gray')
            for i, im in enumerate(ims): sh.paste(im, ((i % cols) * (VW + 6), (i // cols) * (VH + 6)))
            sh.save(os.path.join(OUT, f'{th}_sheet.png'))
            await c.close()
        check(not errs, f'페이지 오류 {errs[:3]}')
        await b.close()
    print('FAILS', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
