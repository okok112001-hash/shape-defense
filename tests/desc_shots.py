"""설명 강조(T46): 증강 고르기와 적용 창(지금 → 바뀐 값), 파츠 설명 카드, 파츠 고르기, 승급 비교, 아이템, 스킬, 거래를 찍는다.
   실행 (먼저 python build.py): python tests/desc_shots.py [테마,…=paper] [가로 세로=360 640]
   결과: dist/desc/<테마>_sheet.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (360, 640)
OUT = os.path.join(ROOT, 'dist', 'desc'); os.makedirs(OUT, exist_ok=True)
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
            async def tap(s, ms=350): await pg.tap(s); await pg.wait_for_timeout(ms)
            async def aug(js):   # 테스트 창을 열고 증강 차례를 건 뒤 닫아 화면이 증강 창을 그리게 한다
                await ev("Core.S.pendingAug=null;document.querySelector('[data-act=testOpen]').click()"); await pg.wait_for_timeout(250)
                await ev(js); await ev("document.querySelector('[data-act=testClose]').click()"); await pg.wait_for_timeout(500)
            await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
            if await ev("!!document.querySelector('[data-act=pickGo]')"): await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
            await ev("Core.S.cheat.god=true"); await ev(END); await pg.wait_for_timeout(2600)
            await ev("""(()=>{const S=Core.S;S.chOff=null;S.inv.fill(null);
              S.inv[0]={kind:'p',id:'light',g:1};S.inv[1]={kind:'p',id:'clutch',g:3};S.inv[2]={kind:'p',id:'mold',g:2};S.inv[3]={kind:'i',id:'deal',g:0,n:1};S.inv[4]={kind:'p',id:'frost',g:2};S.inv[5]={kind:'i',id:'stone',g:0,n:9};S.inv[6]={kind:'p',id:'core',g:3};
              const w=S.slots[0];w.lv=20;w.hi=20;w.augs=[{id:'a_crit',g:1},null,null];w.parts=[{id:'hunt',g:0},null,null];S.slots.forEach(w=>Core.dirty(w));S.invDirty=true;S.slotDirty=true})()""")
            await pg.wait_for_timeout(300)
            # 1. 무기 증강 고르기: 바뀐 값 (조건부 증강은 없음)
            await aug("Core.S.pendingAug={slot:0,lv:20,options:[{id:'a_rate',g:2},{id:'a_first',g:3},{id:'a_bal',g:3}]}"); await pg.wait_for_timeout(700); await shot('aug_pick')
            pv = await ev("[...document.querySelectorAll('.aug')].map(e=>!!e.querySelector('.augpv'))")
            check(pv == [False, False, False], f'{th}: 고르는 카드에는 바뀐 값 없음 {pv}')
            check(await ev("[...document.querySelectorAll('.aug .fx')].length>=6"), f'{th}: 증강 카드에 칩')
            await tap('[data-aug="0"]'); await shot('aug_ok'); check(await ev("!!document.querySelector('.sdelta .augpv')"), f'{th}: 적용 창에 바뀐 값')
            await tap('[data-act=augBack]')
            # 칸이 가득: 같은 증강은 바로 보이고, 다른 것은 교체 칸을 고른 뒤
            await ev("(()=>{const w=Core.S.slots[0];w.augs=[{id:'a_crit',g:1},{id:'a_dmg',g:0},{id:'a_range',g:0}];Core.dirty(w)})()")
            await aug("Core.S.pendingAug={slot:0,lv:20,options:[{id:'a_crit',g:3},{id:'a_rate',g:3},{id:'a_mob',g:2}]}"); await pg.wait_for_timeout(700); await shot('aug_full')
            pv = await ev("[...document.querySelectorAll('[data-aug]')].map(e=>!!e.querySelector('.augpv'))")
            check(not any(pv), f'{th}: 가득 찼을 때도 카드에는 없음 {pv}')
            await tap('[data-aug="1"]'); await tap('[data-rep="1"]'); await shot('aug_rep'); check(await ev("!!document.querySelector('.sdelta .augpv')"), f'{th}: 교체 칸을 고르면 바뀐 값')
            await tap('[data-act=augBack]'); await ev("Core.S.pendingAug=null"); await pg.wait_for_timeout(300)
            # 2. 기지 증강
            await aug("Core.S.pendingAug={base:true,slot:-1,lv:20,options:[{id:'h_shield',g:3},{id:'h_command',g:2},{id:'h_melt',g:3}]}"); await pg.wait_for_timeout(700); await shot('base_aug')
            await tap('[data-aug="0"]'); await shot('base_ok'); check(await ev("!!document.querySelector('.sdelta .augpv')"), f'{th}: 기지 증강 적용 창에 바뀐 값'); await tap('[data-act=augBack]')
            hp0 = await ev("Core.S.hp"); await aug("0")
            check(await ev(f"Core.S.hp==={hp0}&&Core.S.base.augs.every(a=>!a)"), f'{th}: 미리 보기가 기지 상태를 안 바꿈')
            # 3. 인벤토리 설명 카드
            for i, n in ((0, 'inf_light'), (1, 'inf_clutch'), (2, 'inf_mold'), (3, 'inf_item')):
                await tap(f'[data-inv="{i}"]'); await shot(n)
                await pg.tap('#fieldWrap', position={'x': 20, 'y': 20}); await pg.wait_for_timeout(200)
            # 4. 대장간 파츠 고르기, 교체 비교, 승급
            await tap('#forgeBtn', 400); await tap('[data-fw="0"]', 300); await tap('[data-wpart="1"]', 400); await shot('part_pick')
            check(await ev("document.querySelectorAll('.prow .fx').length>0"), f'{th}: 파츠 고르기 칩')
            await pg.tap('[data-wpickback], [data-act=wpickBack]'); await pg.wait_for_timeout(300)
            await tap('[data-wpart="0"]', 400); await shot('part_cur')
            await pg.tap('[data-act=promPart]') if await ev("!!document.querySelector('[data-act=promPart]')") else None
            await pg.wait_for_timeout(400); await shot('prom')
            await ev("document.querySelector('[data-act=promNo]')?.click()"); await pg.wait_for_timeout(300)
            # 5. 스킬: 전격기 진화, 갈래 번개 1랭크 찍음 → 지금/다음
            await ev("""(()=>{const S=Core.S,w=S.slots[1];w.type='tesla';w.evo=true;w.lv=60;w.hi=60;w.skp=12;w.sk={};w.augs=[];const T=Core.SKILLS.tesla;const id=T.br.find(b=>b.ids.includes('chainb'));Core.dirty(w);S.slotDirty=true})()""")
            await ev("(()=>{const w=Core.S.slots[1];const ids=[];let n=Core.SKILLS.tesla.by.chainb;while(n){ids.unshift(n.id);n=n.par!=null?Core.SKILLS.tesla.by[n.par]:null}ids.forEach(id=>{w.sk[id]=id==='chainb'?1:Core.SKILLS.tesla.by[id].max});Core.dirty(w)})()")
            await ev("document.querySelector('[data-act=wpickBack]')?.click()"); await pg.wait_for_timeout(300); await ev("document.querySelector('[data-act=wclose]')?.click()"); await pg.wait_for_timeout(300)
            await tap('#forgeBtn', 400); await tap('[data-fw="1"]', 300); await tap('[data-act=skOpen]', 700)
            bi = await ev("Core.SKILLS.tesla.by.chainb.br"); await tap(f'[data-skc="{bi}"]', 300)
            if await ev("!!document.querySelector('[data-act=skGo]')"): await tap('[data-act=skGo]', 400)
            await ev("document.querySelector('[data-sk=\"chainb\"]')?.dispatchEvent(new MouseEvent('click',{bubbles:true}))"); await pg.wait_for_timeout(300)
            await shot('skill'); check(await ev("!!document.querySelector('.skrows .fx')"), f'{th}: 스킬 설명 칩')
            check(await ev("!!document.querySelector('.skrows dd.nx .chg')"), f'{th}: 다음 랭크의 바뀐 값 표시')
            ims = [Image.open(f).convert('RGB').resize((VW, VH)) for f in fs]; cols = 6; rows = (len(ims) + cols - 1) // cols
            sh = Image.new('RGB', (cols * (VW + 6), rows * (VH + 6)), 'gray')
            for i, im in enumerate(ims): sh.paste(im, ((i % cols) * (VW + 6), (i // cols) * (VH + 6)))
            sh.save(os.path.join(OUT, f'{th}_sheet.png'))
            await c.close()
        check(not errs, f'페이지 오류 {errs[:3]}')
        await b.close()
    print('FAILS', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
