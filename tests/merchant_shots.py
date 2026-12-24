"""찾아오는 상인 (T68a): 웨이브를 막으면 정비 카드에 상인 줄, 다음 웨이브 확인 창, 물물교환 창(고르기·올리기·바꾸기·보자기), 이어하기, 다음 웨이브에 떠남.
   암시장 (T68b): 사기(흠집 난 것 반값), 팔기, 밀수 빈칸, 흠집 표식과 설명, 정비 두 번 머묾(이어하기 포함).
   장인 (T68c): 작업 셋, 위험한 작업의 무작위 표시, 형태 바꾸기 → 스킬 창, 파츠 셋 중 하나(닫기·확인 창·이어하기), 맞바꾸기.
   그림 (T68-그림1): 정비 카드 위에 자리를 편 상인(카드·상태 표시줄과 안 겹침, 누르면 창, 물건 설명 카드가 뜨면 비켜 줌, 통장 줄이 있어도),
   무엇을 눌러도 아래 버튼 자리가 그대로, 버튼이 화면 안. 골동품상 (T68d): 셋 중 원하는 만큼 사기, 이어하기.
   실행 (먼저 python build.py): python tests/merchant_shots.py [테마,…=paper] [가로 세로=390 844]
   결과: dist/merchant/<테마>_NN_이름.png, 한눈에 보는 그림 <테마>_sheet_guest.png(찾아온 모습 넷)·<테마>_sheet_win.png(창 넷), 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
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

def sheet(fs, out):   # 가로로 이어 붙임
    im = [Image.open(f).convert('RGB') for f in fs]; g = 24
    o = Image.new('RGB', (sum(i.width for i in im) + g * (len(im) + 1), im[0].height + 2 * g), (112, 120, 134)); x = g
    for i in im: o.paste(i, (x, g)); x += i.width + g
    o.save(out); print('   ', os.path.relpath(out, ROOT))
# 찾아온 상인의 자리: [보임, 카드 윗변과의 틈(+ 는 떠 있음), 전장 위쪽 밖으로 나간 높이, 화면 밖으로 나간 폭]
GUEST = "(()=>{const g=document.querySelector('#mcGuest'),r=g.getBoundingClientRect(),p=document.querySelector('#prepBar').getBoundingClientRect(),f=document.querySelector('#fieldWrap').getBoundingClientRect();return [!g.hidden&&getComputedStyle(g).visibility==='visible'&&getComputedStyle(g).opacity==='1',Math.round(p.top-r.bottom),Math.round(Math.max(0,f.top-r.top)),Math.round(Math.max(0,f.left-r.left,r.right-f.right)),Math.round(r.height)]})()"
YOF = "(s)=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom)]}"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for th in THEMES:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
            pg = await c.new_page(); fs = []; ev = pg.evaluate; wins = {}
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
            async def shot(n):
                f = os.path.join(OUT, f'{th}_{len(fs):02d}_{n}.png'); await pg.screenshot(path=f); fs.append(f)
            async def tap(s, t=300): await pg.tap(s); await pg.wait_for_timeout(t)
            async def yof(s): return await ev(f"({YOF})('{s}')")
            async def same(s, y0, what): y = await yof(s); check(y == y0 and y[1] <= VH, f'{th}: {what}: 버튼 자리 그대로, 화면 안 {y0} → {y}')
            await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 900)
            # 웨이브 4 를 막으면 (확률은 1 로) 상인이 온다. 내 물건: 승급석 10, 보급형 파츠 금고 3, 희귀 파츠, 황금 티켓
            await ev("(()=>{Core.seed(5);Core.MERCH.p=1;Core.MERCH.ids=['barter','black','smith'];const S=Core.S;S.hp=S.maxHp;S.wn=4;S.gold=0})()")
            await ev(END); await pg.wait_for_timeout(2800)
            await ev("(()=>{const S=Core.S;S.inv[0]=Core.mkItem('stone');S.inv[0].n=10;S.inv[1]=Core.mkItem('pbox');S.inv[2]={kind:'p',id:'heat',g:1};S.inv[3]={kind:'t'};S.invDirty=true})()")
            await pg.wait_for_timeout(400)
            check(await ev("!!Core.S.mc&&Core.S.mc.id==='barter'&&Core.S.mcMet.join()==='barter'"), f'{th}: 웨이브 4 를 막으면 상인')
            check(await ev("!!document.querySelector('#prepBar .wr-mc.new')"), f'{th}: 정비 카드에 상인 줄 (아직 안 봄)'); await pg.wait_for_timeout(1300); await shot('rest')
            g = await ev(GUEST); check(g[0] and g[1] <= 0 and g[2] == 0 and g[3] == 0, f'{th}: 카드 위에 자리를 편 상인 {g}')
            await tap('[data-inv="2"]', 400); check(not (await ev(GUEST))[0], f'{th}: 물건 설명이 뜨면 비켜 줌'); await shot('rest_sel'); await tap('[data-inv="2"]', 400)
            check((await ev(GUEST))[0], f'{th}: 고르기를 풀면 다시 보임'); await tap('#mcGuest', 400); check(await ev("!!document.querySelector('.modal.mc')"), f'{th}: 상인을 누르면 창'); await tap('[data-act=mcNo]'); await ev('Core.S.mc.seen=0')
            await tap('[data-act=prepGo]', 400); check(await ev("!!document.querySelector('[data-ar=mc]')"), f'{th}: 다음 웨이브 확인 창에 상인 줄'); await shot('ask')
            await tap('[data-ar=mc]', 400); await shot('open')
            ov = await ev("(()=>{const m=document.querySelector('.modal.mc');return [m.scrollHeight-m.clientHeight,Math.max(...[...m.querySelectorAll('.mcg,.mcg small,.mc-dt,.wm-head,.mc-bar')].map(e=>e.scrollWidth-e.clientWidth)),m.querySelectorAll('.mcg').length,m.querySelectorAll('[data-mci]').length]})()"); y0 = await yof('[data-act=mcGo]')
            check(ov[1] <= 1 and ov[2] == 5 and ov[3] == 15, f'{th}: 물건 4 + 보자기, 내 칸 15, 가로 넘침 {ov[1]}, 세로 넘침 {ov[0]}')
            check(await ev("Core.S.mc.seen===1&&!document.querySelector('#prepBar .wr-mc.new')"), f'{th}: 열면 본 것으로')
            # 파츠 하나 고르기 → 승급석 올리기 (모자란 만큼 한 번에)
            await tap('[data-mcg="0"]'); await same('[data-act=mcGo]', y0, '물건 고르기'); need = await ev("Core.S.mc.g[0].v"); await shot('pick')
            await tap('[data-mci="0"]'); n0 = await ev("+(document.querySelector('[data-mci=\"0\"] .mc-n')||{textContent:0}).textContent"); u = await ev("Core.barterVal(Core.S.inv[0],1)")
            check(n0 >= 1 and n0 * u >= min(need, 10 * u) and (n0 - 1) * u < need, f'{th}: 쌓인 승급석은 모자란 만큼 {n0}개 (값 {need}, 하나 {u})'); await same('[data-act=mcGo]', y0, '물건 올리기'); await pg.wait_for_timeout(400); await shot('offer'); wins['barter'] = fs[-1]
            if n0 * u >= need:
                await tap('[data-act=mcGo]', 500); await shot('traded')
                check(await ev(f"Core.S.mc.g[0].done===1&&Core.S.inv.some(o=>o&&o.kind==='p'&&o.id===Core.S.mc.g[0].id)&&Core.S.inv[0].n==={10 - n0}"), f'{th}: 바꿈: 파츠가 들어오고 승급석 {n0}개 빠짐')
                check(await ev("/교환/.test(document.querySelector('#wmInfo').innerText)"), f'{th}: 교환 알림')
            # 보자기: 황금 티켓을 올리면 넘침 (돌려받지 못함 표시)
            await tap('[data-mcg="b"]'); await tap('[data-mci="3"]', 700); await shot('bundle'); await same('[data-act=mcGo]', y0, '넘친 값')
            check(await ev("/돌려받지/.test(document.querySelector('.mc-ov').innerText)&&!document.querySelector('[data-act=mcGo]').classList.contains('off')"), f'{th}: 넘친 값 알림, 바꾸기 켜짐')
            await tap('[data-act=mcGo]', 3000); await same('[data-act=mcGo]', y0, '보자기를 푼 뒤'); await shot('bundle_open')   # 푸는 연출 (T68-그림3, 최대 약 2.5초) 뒤
            check(await ev("Core.S.mc.b.done===1&&!Core.S.inv.some(o=>o&&o.kind==='t')&&!!document.querySelector('.mcg.bd .mc-got')"), f'{th}: 보자기를 풀면 나온 것이 보임')
            # 이어하기: 다시 열어도 상인과 바꾼 기록이 남음
            await tap('[data-act=mcNo]'); await ev("window.dispatchEvent(new Event('pagehide'));document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(2300)
            await pg.reload(); await pg.wait_for_timeout(900)
            check(await ev("!!Core.S.mc&&Core.S.mc.b.done===1&&Core.S.mc.g[0].done===1"), f'{th}: 이어하기에 상인이 남음')
            await tap('[data-act=resume]', 600); check(await ev("!!document.querySelector('#prepBar .wr-mc')"), f'{th}: 이어한 뒤에도 정비 카드에 상인 줄')
            await tap('#prepBar .wr-mc', 400); await shot('resumed')
            await tap('[data-act=mcNo]'); await ev("Core.S.prep.up=1;Core.S.shop.seen=1"); await tap('[data-act=prepGo]', 400)
            if await ev("!!document.querySelector('[data-act=prepAskGo]')"): await tap('[data-act=prepAskGo]', 400)
            check(await ev("Core.S.prep.phase==='wave'&&!Core.S.mc"), f'{th}: 다음 웨이브를 시작하면 떠남'); await pg.wait_for_timeout(600); check(await ev("document.querySelector('#mcGuest').hidden"), f'{th}: 전장의 상인도 떠남')
            # 암시장 (T68b): 웨이브 8 을 막으면 (물물교환·장인은 만났으므로) 암시장
            await ev("(()=>{Core.MERCH.p=1;const S=Core.S;S.hp=S.maxHp;S.wn=8;S.mcMet=['barter','smith','antique'];S.gold=4000;S.inv.fill(null);S.inv[0]=Core.mkItem('stone');S.inv[0].n=6;S.inv[1]={kind:'p',id:'heat',g:2};S.inv[2]=Core.mkItem('pbox');S.inv[2].n=2;S.invDirty=true})()")
            await ev(END); await pg.wait_for_timeout(2800)
            check(await ev("!!Core.S.mc&&Core.S.mc.id==='black'&&Core.S.mc.stay===1"), f'{th}: 웨이브 8 을 막으면 암시장')
            check(await ev("/암시장 상인이 찾아왔습니다/.test(document.querySelector('#prepBar .wr-mc').innerText)"), f'{th}: 정비 카드에 암시장 줄'); await pg.wait_for_timeout(1300); await shot('bk_rest')
            await ev("(()=>{const M=Core.S.mc;M.g=[{k:'p',id:'reso',g:3,n:1,fl:0,v:2500},{k:'p',id:'coil',g:3,n:1,fl:1,v:1250}]})()")
            await tap('#prepBar .wr-mc', 400); await shot('bk_open'); wins['black'] = fs[-1]; y0 = await yof('[data-act=bkSell]')
            ov = await ev("(()=>{const m=document.querySelector('.modal.mc.bk');return [m.scrollHeight-m.clientHeight,Math.max(...[...m.querySelectorAll('.mcr,.bkr>.sh-d,.wm-head,.sh-p')].map(e=>e.scrollWidth-e.clientWidth)),m.querySelectorAll('.bkr').length,m.querySelectorAll('[data-bki]').length,m.querySelectorAll('.bkr.fl .flm').length]})()")
            check(ov[1] <= 1 and ov[2] == 2 and ov[3] == 15 and ov[4] == 1, f'{th}: 암시장 상품 2(흠집 표식 1), 내 칸 15, 가로 넘침 {ov[1]}, 세로 넘침 {ov[0]}')
            await tap('[data-bkb="1"]', 500); await same('[data-act=bkSell]', y0, '사기'); await shot('bk_buy')
            check(await ev("Core.S.gold===2750&&Core.S.mc.g[1].done===1&&Core.S.inv.some(o=>o&&o.id==='coil'&&o.fl===Core.S.wn+5)"), f'{th}: 흠집 난 것을 반값에 삼')
            check(await ev("!!document.querySelector('[data-bki] .flm b')&&document.querySelector('[data-bki] .flm b').textContent==='5'&&document.querySelector('[data-bki] .flm').closest('.cell').classList.contains('dim')"), f'{th}: 산 흠집 파츠: 남은 웨이브 5, 팔 수 없음(옅게)')
            await tap('[data-bki="0"]'); await tap('[data-bki="0"]'); await tap('[data-bki="1"]'); await same('[data-act=bkSell]', y0, '팔 것 고르기'); await shot('bk_sell')
            check(await ev("document.querySelector('[data-bki=\"0\"] .mc-n').textContent==='5'&&/675/.test(document.querySelector('[data-act=bkSell]').innerText)"), f'{th}: 쌓인 것은 처음에 모두, 다음에 하나 덜 (승급석 5 + 영웅 파츠)')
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
            # 장인 (T68c): 작업 셋, 위험한 작업은 '종류 무작위'가 누르기 전에 보임, 형태 바꾸기 → 스킬 창, 파츠 셋 중 하나(닫기·확인 창·이어하기에도 남음), 맞바꾸기
            SM = "(jobs)=>{const S=Core.S;S.mc={id:'smith',seen:0,jobs,done:'',pend:null};S.invDirty=true;S.slotDirty=true}"
            await ev("(()=>{const S=Core.S,w=S.slots[0];S.gold=3000;w.lv=77;w.hi=77;w.evo=true;w.form=0;w.skp=Core.skEarn(77);w.sk={};w.augs=[{id:'a_dmg',g:0},{id:'a_rate',g:1},null];S.slots[1].augs=[{id:'a_crit',g:2},null,null];S.slots[1].parts=[{id:'heavy',g:2},null,null];S.inv[5]={kind:'p',id:'light',g:1};Core.dirty(w)})()")
            await ev(f"({SM})(['form','part','gamble'])"); await pg.wait_for_timeout(400)
            check(await ev("/장인이 찾아왔습니다/.test(document.querySelector('#prepBar .wr-mc').innerText)"), f'{th}: 정비 카드에 장인 줄'); await pg.wait_for_timeout(1300); await shot('sm_rest')
            await tap('#prepBar .wr-mc', 400); await shot('sm_open'); y0 = await yof('[data-act=smGo]')
            ov = await ev("(()=>{const m=document.querySelector('.modal.mc.sm');return [m.scrollHeight-m.clientHeight,Math.max(...[...m.querySelectorAll('.sm-j,.sm-dl,.wm-head')].map(e=>e.scrollWidth-e.clientWidth)),m.querySelectorAll('.sm-j').length,/종류는 무작위로 바뀜/.test(m.querySelector('.sm-dl[data-smj=gamble]').innerText)&&!!m.querySelector('.sm-j.risk .sm-tag')]})()")
            check(ov[1] <= 1 and ov[2] == 3 and ov[3], f'{th}: 장인 작업 셋, 위험한 작업에 무작위 표시, 가로 넘침 {ov[1]}, 세로 넘침 {ov[0]}')
            await tap('[data-smj=gamble]'); await same('[data-act=smGo]', y0, '작업 고르기'); await tap('[data-sma="0|0"]'); await same('[data-act=smGo]', y0, '대상 고르기'); await shot('sm_gamble')
            check(await ev("!!document.querySelector('.sm-pv.sm-risk')&&/무작위/.test(document.querySelector('.sm-pv').innerText)&&/무작위로 올리기/.test(document.querySelector('[data-act=smGo]').innerText)&&!!document.querySelector('[data-sma=\"1|0\"][disabled]')"), f'{th}: 위험: 미리 보기·버튼에 무작위, 영웅 증강은 막힘')
            await tap('[data-smj=form]'); await tap('[data-smw="0"]'); await same('[data-act=smGo]', y0, '형태 바꾸기'); await shot('sm_form'); wins['smith'] = fs[-1]
            check(await ev("/→/.test(document.querySelector('.sm-pv').innerText)&&!!document.querySelector('[data-smw=\"1\"][disabled]')"), f'{th}: 형태: 지금 → 바뀔 형태, 진화 전 무기는 막힘')
            await tap('[data-act=smGo]', 2000); await shot('sm_form_sk')
            check(await ev("Core.S.slots[0].form===1&&!Object.keys(Core.S.slots[0].sk).length&&Core.S.gold===2700&&Core.S.mc.done==='form'&&!!document.querySelector('.modal.skm')"), f'{th}: 형태를 바꾸면 재화 300, 스킬 창이 이어서 뜸')
            await pg.wait_for_timeout(600); await tap('[data-act=skClose]', 400); await shot('sm_done')
            check(await ev("/오늘 작업은 끝났습니다/.test(document.querySelector('.modal.mc.sm').innerText)&&!!document.querySelector('[data-act=smSk]')"), f'{th}: 스킬 창을 닫으면 장인 창 (끝, 스킬 찍기 버튼)')
            await tap('[data-act=mcNo]')
            # 파츠 셋 중 하나: 값을 낸 뒤 닫아도, 다음 웨이브 확인 창·이어하기에서도 고를 수 있음
            await ev(f"({SM})(['aup','aswap','part'])"); await pg.wait_for_timeout(300); await tap('#prepBar .wr-mc', 400)
            await tap('[data-smj=part]'); await tap('[data-smp="5"]'); y0 = await yof('[data-act=smGo]'); await shot('sm_part')
            check(await ev("!!document.querySelector('[data-smp=\"5\"].mc-on')&&/파츠 셋 중 하나/.test(document.querySelector('.sm-pv').innerText)"), f'{th}: 파츠 고르기와 미리 보기')
            await tap('[data-act=smGo]', 400); await same('[data-act=smPick]', y0, '맡긴 뒤 후보 고르기'); await shot('sm_part_opts')
            check(await ev("Core.S.gold===2400&&!!Core.S.mc.pend&&!Core.S.inv[5]&&document.querySelectorAll('[data-smo]').length===3"), f'{th}: 맡기면 후보 셋')
            await tap('[data-act=mcNo]'); check(await ev("/맡긴 파츠를 고르세요/.test(document.querySelector('#prepBar .wr-mc').innerText)"), f'{th}: 닫으면 정비 카드에 고르라는 줄')
            await ev("Core.S.prep.up=1;Core.S.shop.seen=1"); await tap('[data-act=prepGo]', 400)
            check(await ev("Core.S.prep.phase==='rest'&&/맡긴 파츠를 아직 안 골랐습니다/.test((document.querySelector('[data-ar=mc]')||{innerText:''}).innerText)"), f'{th}: 다음 웨이브 확인 창에 맡긴 파츠'); await shot('sm_ask')
            await tap('[data-ar=mc]', 400); await tap('[data-act=mcNo]')
            await ev("window.dispatchEvent(new Event('pagehide'));document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(2300)
            await pg.reload(); await pg.wait_for_timeout(900); await tap('[data-act=resume]', 600)
            opts = await ev("Core.S.mc&&Core.S.mc.pend?Core.S.mc.pend.opts:null"); check(bool(opts) and len(opts) == 3, f'{th}: 이어하기에도 후보가 남음 {opts}')
            await tap('#prepBar .wr-mc', 400); await tap('[data-smo="1"]'); await shot('sm_part_sel'); await tap('[data-act=smPick]', 2000); await shot('sm_part_done')
            check(bool(opts) and await ev(f"Core.S.inv[5]&&Core.S.inv[5].id==='{opts[1] if opts else ''}'&&Core.S.inv[5].g===1&&Core.S.mc.done==='part'"), f'{th}: 고른 파츠가 원래 칸에')
            await tap('[data-act=mcNo]')
            # 맞바꾸기: 다른 두 무기에서 하나씩
            await ev(f"({SM})(['aswap'])"); await pg.wait_for_timeout(300); await tap('#prepBar .wr-mc', 400)
            await tap('[data-smj=aswap]'); await tap('[data-sma="0|1"]'); await tap('[data-sma="1|0"]'); await shot('sm_swap')
            check(await ev("/⇄/.test(document.querySelector('.sm-pv').innerText)"), f'{th}: 맞바꾸기 미리 보기')
            await tap('[data-act=smGo]', 2000); check(await ev("Core.S.slots[0].augs[1].id==='a_crit'&&Core.S.slots[1].augs[0].id==='a_rate'"), f'{th}: 맞바꿈'); await tap('[data-act=mcNo]')
            # 통장 줄이 있어도 자리가 모자라면 작아지거나 줄만 (겹치지 않음)
            await ev("(()=>{const S=Core.S;S.pacts.push('interest');S.bank=300;S.mc=Object.assign({},S.mc,{done:'',seen:0});S.invDirty=true})()"); await pg.wait_for_timeout(1500); g = await ev(GUEST); await shot('rest_bank')
            check(g[1] <= 0 and g[2] == 0 or not g[0], f'{th}: 통장 줄과 함께 {g}')
            # 골동품상 (T68d): 셋을 보여 주고 원하는 만큼, 이어하기에 그대로. 물건마다의 창은 tests/antique_shots.py
            await ev("(()=>{const S=Core.S,A=Core.ANT;S.pacts=S.pacts.filter(p=>p!=='interest');S.gold=1050;S.inv.fill(null);S.mc={id:'antique',seen:0,g:['jar','cat','key'].map(id=>({id,v:A[id].v}))};S.invDirty=true})()"); await pg.wait_for_timeout(1500); await shot('aq_rest')
            g = await ev(GUEST); check(g[0] and g[1] <= 0 and g[2] == 0 and g[3] == 0, f'{th}: 골동품상의 자리 {g}'); await tap('#mcGuest', 400); await shot('aq_open'); wins['antique'] = fs[-1]
            check(await ev("(()=>{const m=document.querySelector('.modal.aq'),r=m.getBoundingClientRect();return m.querySelectorAll('[data-aqb]').length===3&&r.top>=0&&r.bottom<=innerHeight&&[...m.querySelectorAll('.sh-n b,.sh-d')].every(e=>e.scrollWidth<=e.clientWidth+1)})()"), f'{th}: 골동품 셋, 화면 안')
            y0 = await yof('[data-aqb="2"]'); await tap('[data-aqb="0"]', 400); await shot('aq_sold')
            check(await ev("Core.S.gold===450&&Core.S.mc.g[0].done===1&&Core.S.inv[0].id==='jar'&&!document.querySelector('[data-aqb=\"0\"]')"), f'{th}: 항아리를 삼'); await tap('[data-aqb="1"]', 300)
            check(await ev("Core.S.gold===450&&/부족/.test(document.querySelector('#wmInfo').innerText)"), f'{th}: 재화 부족 알림'); await tap('[data-act=mcNo]')
            await ev("window.dispatchEvent(new Event('pagehide'));document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(2300); await pg.reload(); await pg.wait_for_timeout(900)
            check(await ev("Core.S.mc&&Core.S.mc.id==='antique'&&Core.S.mc.g[0].done===1&&Core.S.inv[0].id==='jar'"), f'{th}: 이어하기에 골동품상과 산 물건이 남음')
            pick = lambda n: next(f for f in fs if f.endswith(f'_{n}.png'))
            sheet([pick('rest'), pick('bk_rest'), pick('sm_rest'), pick('aq_rest')], os.path.join(OUT, f'{th}_sheet_guest.png')); sheet([wins[k] for k in ('barter', 'black', 'smith', 'antique')], os.path.join(OUT, f'{th}_sheet_win.png'))
            await c.close()
        await b.close()
        check(not errs, f'페이지 오류 {errs[:3]}')
    print('FAIL', len(fails)) if fails else print('모두 통과')
    sys.exit(1 if fails else 0)

asyncio.run(main())
