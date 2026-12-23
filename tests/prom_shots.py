"""승급(승급석)과 잠금 2배속을 실제로 눌러 가며 확인하고 찍는다.
   실행 (먼저 python build.py): python tests/prom_shots.py [테마,…=paper] [가로 세로=360 640]
   결과: dist/prom/<테마>_sheet.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (360, 640)
OUT = os.path.join(ROOT, 'dist', 'prom'); os.makedirs(OUT, exist_ok=True)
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
            async def tap(s, ms=300): await pg.tap(s); await pg.wait_for_timeout(ms)
            spd = lambda: ev("(()=>{const b=document.querySelector('#speedBtn');return b.textContent+(b.classList.contains('lk')?' 잠금':'')})()")
            await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400); await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(250); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(500)
            check(11 < await ev('Core.readyT()') <= 12 and await ev('Core.S.prep.rdy>10'), f'{th}: 웨이브 1 준비 12초')
            # 배속: 1 → 2 → 잠금 2 → 1, 그냥 2배는 웨이브를 막으면 1배로, 잠금은 그대로
            s = [await spd()]
            for _ in range(3):
                await tap('#speedBtn'); s.append(await spd())
                if len(s) == 3: await shot('speed_lock')
            check(s == ['1배', '2배', '2배 잠금', '1배'], f'{th}: 배속 {s}')
            await ev("Core.S.cheat.god=true"); await tap('#speedBtn'); await ev(END); await pg.wait_for_timeout(2600); check(await spd() == '1배', f'{th}: 2배는 다음 웨이브에 1배로')
            await tap('#speedBtn'); await tap('#speedBtn'); await ev("Core.prepGo()"); await pg.wait_for_timeout(400); await ev(END); await pg.wait_for_timeout(2600); check(await spd() == '2배 잠금', f'{th}: 잠금 2배는 유지')
            await ev("""(()=>{const S=Core.S;S.chOff=null;S.inv.fill(null);S.inv[0]={kind:'i',id:'stone',g:0,n:20};S.inv[1]={kind:'p',id:'heat',g:0};S.inv[2]={kind:'p',id:'heat',g:3};S.inv[3]={kind:'p',id:'wire',g:2};S.inv[4]={kind:'p',id:'hunt',g:1};
              S.slots[1].parts=[{id:'heat',g:1},{id:'hunt',g:0},null];S.slots[2].parts=[{id:'heat',g:2},null,null];S.base.parts[0]={id:'wire',g:1};S.slots.forEach(w=>Core.dirty(w));Core.bdirty();S.invDirty=true;S.slotDirty=true})()"""); await pg.wait_for_timeout(300)
            await tap('[data-inv="0"]'); await shot('stone')
            # 표시 셋 (T55b): ok 승급할 수 있음, lk 승급석이 모자람(보유/필요), no 대상 아님
            pr = lambda c: ev("(c)=>[...document.querySelectorAll('.'+c)].map(e=>e.dataset.inv!=null?'i'+e.dataset.inv:e.dataset.slot!=null?'s'+e.dataset.slot:'b'+e.dataset.bp).sort().join()", c)
            marks = lambda: ev("[...document.querySelectorAll('.pr-lk .prt')].map(e=>e.textContent).join()")
            tg = await pr('pr-ok'); check(tg == 'b0,i1,i3,i4,s1,s2', f'{th}: 승급할 수 있는 곳 {tg}')
            no = await pr('pr-no'); check(no == 'b1,b2,b3,i2,s0,s3,s4' and not await pr('pr-lk'), f'{th}: 대상이 아닌 곳 {no}')
            check(await ev("[...document.querySelectorAll('.pr-ok')].every(e=>e.querySelector('.prt svg'))"), f'{th}: 승급할 수 있는 곳마다 위 화살 표식')
            await tap('[data-inv="0"]'); check(not await pr('pr-ok') and not await pr('pr-no'), f'{th}: 선택을 풀면 표시 없음')
            await ev("Core.S.inv[0].n=1;Core.S.invDirty=true"); await pg.wait_for_timeout(200); await tap('[data-inv="0"]'); await shot('stone_1')
            a, l, m = await pr('pr-ok'), await pr('pr-lk'), await marks(); check(a == 'i1,s1' and l == 'b0,i3,i4,s2' and '1/6' in m and '1/2' in m, f'{th}: 1개: 가능 {a} · 모자람 {l} {m}')
            await tap('[data-inv="0"]'); await ev("(()=>{const S=Core.S;window.__k=[S.inv[1],S.slots[1].parts[1]];S.inv[1]=null;S.slots[1].parts[1]=null;S.invDirty=S.slotDirty=true})()"); await pg.wait_for_timeout(200); await tap('[data-inv="0"]'); await shot('stone_lack')
            check(not await pr('pr-ok') and '모자랍니다' in await ev("document.querySelector('#toast').textContent"), f'{th}: 모두 모자라면 알림')
            await tap('[data-inv="0"]'); await ev("(()=>{const S=Core.S;window.__p=[S.inv.slice(),S.slots.map(w=>w.parts),S.base.parts];S.inv.fill(null,1);S.slots.forEach(w=>w.parts=[null,null,null]);S.base.parts=[null,null,null,null];S.invDirty=S.slotDirty=true})()"); await pg.wait_for_timeout(200); await tap('[data-inv="0"]'); await shot('stone_none')
            check('승급할 파츠가 없습니다' in await ev("document.querySelector('#toast').textContent"), f'{th}: 대상이 없으면 알림')
            await tap('[data-inv="0"]'); await ev("(()=>{const S=Core.S,[i,s,b]=window.__p;i.forEach((x,k)=>S.inv[k]=x);S.slots.forEach((w,k)=>w.parts=s[k]);S.base.parts=b;[S.inv[1],S.slots[1].parts[1]]=window.__k;S.inv[0].n=20;S.slots.forEach(w=>Core.dirty(w));Core.bdirty();S.invDirty=S.slotDirty=true})()"); await pg.wait_for_timeout(200); await tap('[data-inv="0"]')
            # 인벤토리 파츠: 일반 → 희귀 → 영웅 → 전설 이어서
            await tap('[data-inv="1"]', 500); await shot('cmp')
            over = await ev("(()=>{const m=document.querySelector('.prm');return m.scrollHeight>m.clientHeight+1||m.scrollWidth>m.clientWidth+1})()"); check(not over, f'{th}: 승급 창 넘침')
            await pg.tap('[data-act=promOk]')
            for ms in (260, 200, 160, 250): await pg.wait_for_timeout(ms); await shot('fx')
            await pg.wait_for_timeout(1100); await shot('next')
            check(await ev("Core.S.inv[1].g===1&&Core.S.inv[0].n===19&&!!document.querySelector('[data-act=promOk]')"), f'{th}: 승급하고 다음 비교가 이어짐')
            await tap('[data-act=promOk]', 2200); await pg.tap('[data-act=promOk]'); await pg.wait_for_timeout(800); await shot('legend'); await pg.wait_for_timeout(1300); await shot('done')
            check(await ev("Core.S.inv[1].g===3&&Core.S.inv[0].n===11&&document.querySelector('#overlay').hidden"), f'{th}: 전설까지 올리면 닫힘')
            # 장착한 파츠: 여럿이면 고르기, 하나면 바로
            await tap('[data-slot="1"]', 400); await shot('slot_list'); check(await ev("[...document.querySelectorAll('.prm .prow')].filter(e=>{const t=e.querySelector('.prt');if(!t)return false;const a=e.getBoundingClientRect(),b=t.getBoundingClientRect();return b.top>=a.top&&b.bottom<=a.bottom&&b.right<=a.right}).length===2"), f'{th}: 고르는 줄에도 표식'); await tap('[data-prm="1"]', 450); await shot('slot_cmp')
            await tap('[data-act=promOk]', 1900); check(await ev("Core.S.slots[1].parts[1].g===1"), f'{th}: 장착한 파츠 승급'); await tap('[data-act=promNo]'); await tap('[data-act=promNo]') if await pg.query_selector('[data-act=promNo]') else None
            await tap('[data-slot="2"]', 450); check(await ev("!!document.querySelector('.prm .cmp')"), f'{th}: 하나뿐이면 바로 비교 창'); await tap('[data-act=promNo]')
            await tap('[data-act=promBase]', 450); await shot('base'); await tap('[data-act=promOk]', 1900); check(await ev("Core.S.base.parts[0].g===2"), f'{th}: 기지 파츠 승급'); await tap('[data-act=promNo]')
            # 모자랄 때, 파츠 쪽 승급 버튼, 대장간
            await ev("Core.S.inv[0].n=3;Core.S.invDirty=true"); await pg.wait_for_timeout(200); await tap('[data-inv="3"]', 450); await shot('short'); check(await ev("document.querySelector('[data-act=promOk]').disabled"), f'{th}: 모자라면 못 누름'); await tap('[data-act=promNo]')
            await tap('[data-inv="0"]'); await tap('[data-inv="4"]'); await tap('[data-act=promote]', 450); check(await ev("!!document.querySelector('.prm .cmp')"), f'{th}: 파츠의 승급 버튼'); await tap('[data-act=promNo]')
            await tap('[data-inv="4"]'); await tap('[data-act=forge]', 400); await ev("document.querySelector('[data-fw=\"1\"]')?.click()"); await pg.wait_for_timeout(400); await tap('[data-wpart="0"]'); await shot('forge')
            await tap('[data-act=promPart]', 450); await tap('[data-act=promOk]', 2000); await shot('forge_done'); check(await ev("Core.S.slots[1].parts[0].g===2&&!!document.querySelector('.fg')"), f'{th}: 대장간에서 승급하고 대장간으로')
            ims = [Image.open(f).convert('RGB').resize((VW, VH)) for f in fs]; cols = 6; rows = (len(ims) + cols - 1) // cols
            sh = Image.new('RGB', (cols * (VW + 6), rows * (VH + 6)), 'gray')
            for i, im in enumerate(ims): sh.paste(im, ((i % cols) * (VW + 6), (i // cols) * (VH + 6)))
            sh.save(os.path.join(OUT, f'{th}_sheet.png'))
            await c.close()
        check(not errs, f'페이지 오류 {errs[:3]}')
        await b.close()
    print('FAILS', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
