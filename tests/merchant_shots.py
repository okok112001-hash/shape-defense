"""찾아오는 상인 (T68a): 웨이브를 막으면 정비 카드에 상인 줄, 다음 웨이브 확인 창, 물물교환 창(고르기·올리기·바꾸기·보자기), 이어하기, 다음 웨이브에 떠남.
   암시장 (T68b): 사기(흠집 난 것 반값), 팔기, 밀수 빈칸, 흠집 표식과 설명, 정비 두 번 머묾(이어하기 포함).
   실행 (먼저 python build.py): python tests/merchant_shots.py [테마,…=paper] [가로 세로=390 844]
   결과: dist/merchant/<테마>_NN_이름.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (390, 844)
OUT = os.path.join(ROOT, 'dist', 'merchant'); os.makedirs(OUT, exist_ok=True)
sys.stdout.reconfigure(encoding='utf-8')
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.enemies=[]})()"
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
            await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
            async def shot(n):
                f = os.path.join(OUT, f'{th}_{len(fs):02d}_{n}.png'); await pg.screenshot(path=f); fs.append(f)
            async def tap(s, t=300): await pg.tap(s); await pg.wait_for_timeout(t)
            await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 900)
            # 웨이브 4 를 막으면 (확률은 1 로) 상인이 온다. 내 물건: 승급석 10, 보급형 파츠 금고 3, 희귀 파츠, 황금 티켓
            await ev("(()=>{Core.seed(5);Core.MERCH.p=1;const S=Core.S;S.hp=S.maxHp;S.wn=4;S.gold=0})()")
            await ev(END); await pg.wait_for_timeout(2800)
            await ev("(()=>{const S=Core.S;S.inv[0]=Core.mkItem('stone');S.inv[0].n=10;S.inv[1]=Core.mkItem('pbox');S.inv[2]={kind:'p',id:'heat',g:1};S.inv[3]={kind:'t'};S.invDirty=true})()")
            await pg.wait_for_timeout(400)
            check(await ev("!!Core.S.mc&&Core.S.mc.id==='barter'&&Core.S.mcMet.join()==='barter'"), f'{th}: 웨이브 4 를 막으면 상인')
            check(await ev("!!document.querySelector('#prepBar .wr-mc.new')"), f'{th}: 정비 카드에 상인 줄 (아직 안 봄)'); await shot('rest')
            await tap('[data-act=prepGo]', 400); check(await ev("!!document.querySelector('[data-ar=mc]')"), f'{th}: 다음 웨이브 확인 창에 상인 줄'); await shot('ask')
            await tap('[data-ar=mc]', 400); await shot('open')
            ov = await ev("(()=>{const m=document.querySelector('.modal.mc');return [m.scrollHeight-m.clientHeight,Math.max(...[...m.querySelectorAll('.mcr,.sh-t,.wm-head,.mc-bar')].map(e=>e.scrollWidth-e.clientWidth)),m.querySelectorAll('.mcr').length,m.querySelectorAll('[data-mci]').length]})()")
            check(ov[1] <= 1 and ov[2] == 5 and ov[3] == 15, f'{th}: 물건 4 + 보자기, 내 칸 15, 가로 넘침 {ov[1]}, 세로 넘침 {ov[0]}')
            check(await ev("Core.S.mc.seen===1&&!document.querySelector('#prepBar .wr-mc.new')"), f'{th}: 열면 본 것으로')
            # 파츠 하나 고르기 → 승급석 올리기 (모자란 만큼 한 번에)
            await tap('[data-mcg="0"]'); need = await ev("Core.S.mc.g[0].v"); await shot('pick')
            await tap('[data-mci="0"]'); n0 = await ev("+(document.querySelector('[data-mci=\"0\"] .mc-n')||{textContent:0}).textContent"); u = await ev("Core.barterVal(Core.S.inv[0],1)")
            check(n0 >= 1 and n0 * u >= min(need, 10 * u) and (n0 - 1) * u < need, f'{th}: 쌓인 승급석은 모자란 만큼 {n0}개 (값 {need}, 하나 {u})'); await shot('offer')
            if n0 * u >= need:
                await tap('[data-act=mcGo]', 500); await shot('traded')
                check(await ev(f"Core.S.mc.g[0].done===1&&Core.S.inv.some(o=>o&&o.kind==='p'&&o.id===Core.S.mc.g[0].id)&&Core.S.inv[0].n==={10 - n0}"), f'{th}: 바꿈: 파츠가 들어오고 승급석 {n0}개 빠짐')
                check(await ev("/교환/.test(document.querySelector('#wmInfo').innerText)"), f'{th}: 교환 알림')
            # 보자기: 황금 티켓을 올리면 넘침 (돌려받지 못함 표시)
            await tap('[data-mcg="b"]'); await tap('[data-mci="3"]'); await shot('bundle')
            check(await ev("/돌려받지/.test(document.querySelector('.mc-ov').innerText)&&!document.querySelector('[data-act=mcGo]').classList.contains('off')"), f'{th}: 넘친 값 알림, 바꾸기 켜짐')
            await tap('[data-act=mcGo]', 500); await shot('bundle_open')
            check(await ev("Core.S.mc.b.done===1&&!Core.S.inv.some(o=>o&&o.kind==='t')&&!!document.querySelector('.mcr.bd .mc-got')"), f'{th}: 보자기를 풀면 나온 것이 보임')
            # 이어하기: 다시 열어도 상인과 바꾼 기록이 남음
            await tap('[data-act=mcNo]'); await ev("window.dispatchEvent(new Event('pagehide'));document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(2300)
            await pg.reload(); await pg.wait_for_timeout(900)
            check(await ev("!!Core.S.mc&&Core.S.mc.b.done===1&&Core.S.mc.g[0].done===1"), f'{th}: 이어하기에 상인이 남음')
            await tap('[data-act=resume]', 600); check(await ev("!!document.querySelector('#prepBar .wr-mc')"), f'{th}: 이어한 뒤에도 정비 카드에 상인 줄')
            await tap('#prepBar .wr-mc', 400); await shot('resumed')
            await tap('[data-act=mcNo]'); await ev("Core.S.prep.up=1;Core.S.shop.seen=1"); await tap('[data-act=prepGo]', 400)
            if await ev("!!document.querySelector('[data-act=prepAskGo]')"): await tap('[data-act=prepAskGo]', 400)
            check(await ev("Core.S.prep.phase==='wave'&&!Core.S.mc"), f'{th}: 다음 웨이브를 시작하면 떠남')
            # 암시장 (T68b): 웨이브 8 을 막으면 (물물교환은 만났으므로) 암시장
            await ev("(()=>{Core.MERCH.p=1;const S=Core.S;S.hp=S.maxHp;S.wn=8;S.mcMet=['barter'];S.gold=4000;S.inv.fill(null);S.inv[0]=Core.mkItem('stone');S.inv[0].n=6;S.inv[1]={kind:'p',id:'heat',g:2};S.inv[2]=Core.mkItem('pbox');S.inv[2].n=2;S.invDirty=true})()")
            await ev(END); await pg.wait_for_timeout(2800)
            check(await ev("!!Core.S.mc&&Core.S.mc.id==='black'&&Core.S.mc.stay===1"), f'{th}: 웨이브 8 을 막으면 암시장')
            check(await ev("/암시장 상인이 찾아왔습니다/.test(document.querySelector('#prepBar .wr-mc').innerText)"), f'{th}: 정비 카드에 암시장 줄'); await shot('bk_rest')
            await ev("(()=>{const M=Core.S.mc;M.g=[{k:'p',id:'reso',g:3,n:1,fl:0,v:2500},{k:'p',id:'coil',g:3,n:1,fl:1,v:1250}]})()")
            await tap('#prepBar .wr-mc', 400); await shot('bk_open')
            ov = await ev("(()=>{const m=document.querySelector('.modal.mc.bk');return [m.scrollHeight-m.clientHeight,Math.max(...[...m.querySelectorAll('.mcr,.sh-t,.wm-head,.mc-bar,.sh-p')].map(e=>e.scrollWidth-e.clientWidth)),m.querySelectorAll('.bkr').length,m.querySelectorAll('[data-bki]').length,m.querySelectorAll('.bkr.fl .flm').length]})()")
            check(ov[1] <= 1 and ov[2] == 2 and ov[3] == 15 and ov[4] == 1, f'{th}: 암시장 상품 2(흠집 표식 1), 내 칸 15, 가로 넘침 {ov[1]}, 세로 넘침 {ov[0]}')
            await tap('[data-bkb="1"]', 500); await shot('bk_buy')
            check(await ev("Core.S.gold===2750&&Core.S.mc.g[1].done===1&&Core.S.inv.some(o=>o&&o.id==='coil'&&o.fl===Core.S.wn+5)"), f'{th}: 흠집 난 것을 반값에 삼')
            check(await ev("!!document.querySelector('[data-bki] .flm b')&&document.querySelector('[data-bki] .flm b').textContent==='5'&&document.querySelector('[data-bki] .flm').closest('.cell').classList.contains('dim')"), f'{th}: 산 흠집 파츠: 남은 웨이브 5, 팔 수 없음(옅게)')
            await tap('[data-bki="0"]'); await tap('[data-bki="0"]'); await tap('[data-bki="1"]'); await shot('bk_sell')
            check(await ev("document.querySelector('[data-bki=\"0\"] .mc-n').textContent==='5'&&/675/.test(document.querySelector('.mc-bar').innerText)"), f'{th}: 쌓인 것은 처음에 모두, 다음에 하나 덜 (승급석 5 + 영웅 파츠)')
            await tap('[data-act=bkSell]', 500); check(await ev("Core.S.gold===2750+375+300&&Core.S.inv[0].n===1&&!Core.S.inv[1]"), f'{th}: 팔기: 상점 값의 50%'); await shot('bk_sold')
            await tap('[data-act=mcNo]')
            # 흠집 파츠 설명 카드
            i = await ev("Core.S.inv.findIndex(o=>o&&o.id==='coil')"); await tap(f'[data-inv="{i}"]', 400); await shot('bk_flinfo')
            check(await ev("/흠집: 5웨이브 뒤 부서짐/.test(document.querySelector('#fInfo').innerText)"), f'{th}: 설명 카드에 남은 웨이브')
            await tap('#field', 200) if await ev("!!document.querySelector('#field')") else None
            # 밀수: 빈칸 모양
            await ev("(()=>{const S=Core.S;S.pacts.push('smuggle');S.mc.g[0]={out:1,n:0};S.invDirty=true})()"); await pg.wait_for_timeout(300)
            await tap('#prepBar .wr-mc', 400); await shot('bk_smuggle')
            check(await ev("!!document.querySelector('.bkr.out .smg')&&/입고 안 됨/.test(document.querySelector('.bkr.out').innerText)&&/할인/.test(document.querySelector('.mc-w').innerText)"), f'{th}: 밀수 빈칸과 할인 표시')
            await tap('[data-act=mcNo]')
            # 정비 두 번: 다음 웨이브 동안 떠나 있다가 돌아옴 (이어하기 포함)
            await ev("Core.S.prep.up=1;Core.S.shop.seen=1;Core.S.mc.seen=1;Core.S.chOff=null"); await tap('[data-act=prepGo]', 400)
            if await ev("!!document.querySelector('[data-act=prepAskGo]')"): await tap('[data-act=prepAskGo]', 400)
            st = await ev("[Core.S.prep.phase,!!Core.S.mc&&Core.S.mc.away,(()=>{const e=document.querySelector('.wr-mc');if(!e)return false;const r=e.getBoundingClientRect();return r.height>0&&getComputedStyle(document.querySelector('#prepBar')).visibility!=='hidden'&&!document.querySelector('#prepBar').hidden})()]"); check(st[0] == 'wave' and st[1] == 1 and not st[2], f'{th}: 웨이브 동안은 떠나 있음 {st}')
            await ev(END); await pg.wait_for_timeout(2800)
            check(await ev("!!Core.S.mc&&Core.S.mc.id==='black'&&!Core.S.mc.away&&/이번 정비까지/.test(document.querySelector('#prepBar .wr-mc').innerText)&&!!document.querySelector('#prepBar .wr-mc.new')"), f'{th}: 다음 정비에 돌아옴'); await shot('bk_back')
            await ev("window.dispatchEvent(new Event('pagehide'));document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(2300)
            await pg.reload(); await pg.wait_for_timeout(900); await tap('[data-act=resume]', 600); await ev('Core.MERCH.p=0')
            check(await ev("!!Core.S.mc&&Core.S.mc.g[1].done===1&&Core.S.inv.some(o=>o&&o.id==='coil'&&o.fl)"), f'{th}: 이어하기에 암시장과 흠집이 남음')
            await tap('#prepBar .wr-mc', 400); await shot('bk_resumed'); await tap('[data-act=mcNo]')
            # 흠집 파츠를 장착하고 4웨이브 더 막으면 부서짐 (알림)
            await ev("(()=>{const S=Core.S,i=S.inv.findIndex(o=>o&&o.id==='coil'),w=S.slots.findIndex(w=>w&&w.parts.includes(null));Core.attachPart(i,w);S.invDirty=true;S.slotDirty=true})()")
            for k in range(4):
                await ev("(()=>{const S=Core.S;S.chOff=null;S.chS=0;Core.prepGo()})()"); await pg.wait_for_timeout(200); await ev(END); await pg.wait_for_timeout(2600 if k == 3 else 1600)
            check(await ev("!Core.S.slots.some(w=>w&&w.parts.some(p=>p&&p.id==='coil'))"), f'{th}: 5웨이브 뒤 장착한 흠집 파츠가 부서짐')
            check(await ev("/부서졌습니다/.test(document.body.innerText)"), f'{th}: 부서짐 알림'); await shot('bk_broke')
            await c.close()
        await b.close()
        check(not errs, f'페이지 오류 {errs[:3]}')
    print('FAIL', len(fails)) if fails else print('모두 통과')
    sys.exit(1 if fails else 0)

asyncio.run(main())
