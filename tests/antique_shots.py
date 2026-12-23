"""골동품 (T68d): 물건마다의 창과 정비 카드의 앞날 줄, 피리 레인, 준비 시간, 항아리·고양이 칸 표시, 복제품, 소식 알림, 테스트 창.
   실행 (먼저 python build.py): python tests/antique_shots.py [테마,…=paper] [가로 세로=390 844]
   결과: dist/antique/<테마><가로>_NN_이름.png, 한눈에 보는 그림 <테마>_<가로>_sheet.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (390, 844)
OUT = os.path.join(ROOT, 'dist', 'antique'); os.makedirs(OUT, exist_ok=True)
sys.stdout.reconfigure(encoding='utf-8')
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.crF=null;S.crate=null;S.enemies=[]})()"
FIT = "(()=>{const m=document.querySelector('.modal.aqw,.modal.boxr');if(!m)return 'none';const r=m.getBoundingClientRect(),o=[...m.querySelectorAll('small,b,h2,.aq-pv,.aq-j,.aq-f,.btn')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline');return [r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,o.length,m.scrollHeight-m.clientHeight]})()"
CARD = "(()=>{const p=document.querySelector('#prepBar').getBoundingClientRect(),f=document.querySelector('#fieldWrap').getBoundingClientRect(),w=document.querySelector('.wr-ft');return [p.top>=f.top&&p.bottom<=f.bottom,w?w.scrollWidth-w.clientWidth:0]})()"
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
                f = os.path.join(OUT, f'{th}{VW}_{len(fs):02d}_{n}.png'); await pg.screenshot(path=f); fs.append(f)
            async def tap(s, t=420): await pg.tap(s); await pg.wait_for_timeout(t)
            async def pick(id_): i = await ev(f"Core.S.inv.findIndex(o=>o&&o.id==='{id_}'&&!o.cp)"); await tap(f'[data-inv="{i}"]', 350)
            async def use(id_):
                if not await ev(f"!!document.querySelector('.cell.sel')&&Core.S.inv[+document.querySelector('.cell.sel').dataset.inv].id==='{id_}'"): await pick(id_)
                await tap('[data-act=useItem]')
            async def fit(n): r = await ev(FIT); check(r != 'none' and r[0] and r[1] == 0, f'{th}: {n} 창이 화면 안, 넘침 없음 {r}'); await shot(n)
            async def rest(): await ev(END); await pg.wait_for_timeout(2900); await ev("(()=>{const S=Core.S;S.mc=null;S.prep.up=1;if(S.shop)S.shop.seen=1;S.invDirty=true})()"); await pg.wait_for_timeout(200)
            async def go():
                await tap('[data-act=prepGo]', 400)
                if await pg.query_selector('[data-act=prepAskGo]'): await tap('[data-act=prepAskGo]', 400)
            await tap('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 900)
            await ev("(()=>{Core.seed(7);Core.MERCH.p=0;Core.CHAL.p=0;const S=Core.S;S.cheat.god=true;S.wn=11;S.wave.n=11;S.wr.n=11;S.bossN=3;S.lastBoss='giant';S.wLast='fast'})()"); await rest()
            # 테스트 창의 아이템: 골동품 하나씩
            await tap('#testBtn'); await tap('[data-act=testItems]'); await shot('test'); n = await ev("document.querySelectorAll('[data-tan]').length"); check(n == 1 + await ev("Core.ANT_IDS.length"), f'{th}: 테스트 창 목록 {n}')
            await tap('[data-tan=jar]'); check(await ev("Core.S.inv.some(o=>o&&o.id==='jar')"), f'{th}: 테스트 창에서 항아리'); await tap('[data-act=testClose]')
            await ev("(()=>{const S=Core.S;S.inv.fill(null);for(const id of Core.ANT_IDS)Core.test.antique(id);S.inv[10]={kind:'p',id:'heat',g:3};S.inv[11]={kind:'p',id:'lone',g:0};S.inv[12]={kind:'p',id:Core.SP_IDS[0],g:3};S.slots[1].parts[0]={id:'heat',g:2};S.base.parts[0]={id:Core.BASE_PART_IDS[0],g:2};S.inv[0].lv=2;const k=S.inv.find(o=>o&&o.id==='cat');k.t=3;k.st=['heat'];k.ev=['gift','stone',1];S.invDirty=true})()"); await pg.wait_for_timeout(400); await shot('inv')
            for id_ in ['jar', 'key', 'cat']:
                await pick(id_); await shot('sel_' + id_); await pick(id_)
            for id_ in ['key', 'cat']:
                await pick(id_); check(await ev("!document.querySelector('[data-act=useItem]')&&!!document.querySelector('[data-act=dropItem]')&&!document.querySelector('[data-act=meltOne]')"), f'{th}: {id_} 는 저절로 (사용 버튼 없음)'); await pick(id_)
            # 거울
            await use('twin'); await fit('twin'); check(await ev("!!document.querySelector('[data-aqs=\\'12\\'][disabled]')"), f'{th}: 특별 파츠는 복제 못 함'); await tap('[data-act=aqOk]'); check(await ev("Core.S.inv.some(o=>o&&o.id==='twin')&&/고르세요/.test(document.querySelector('#toast').innerText)"), f'{th}: 고르기 전에는 안 씀')
            await tap("[data-aqs='10']"); await fit('twin_sel'); await tap('[data-act=aqOk]'); await shot('twin_done')
            check(await ev("Core.S.inv.filter(o=>o&&o.id==='heat'&&o.g===3).length===2&&Core.S.inv.some(o=>o&&o.cp)&&!!document.querySelector('[data-act=dropItem]')&&!document.querySelector('[data-act=meltOne]')&&!document.querySelector('[data-act=promote]')&&/복제품/.test(document.querySelector('#fInfo').innerText)"), f'{th}: 복제품: 분해·승급 버튼 없음, 버리기만')
            # 가면
            await use('mask'); await fit('mask'); await tap("[data-aqs='\"elite\"']"); await fit('mask_sel'); await tap('[data-act=aqOk]'); check(await ev("Core.S.mask==='elite'&&!!document.querySelector('.wr-ft')"), f'{th}: 가면'); await shot('mask_row')
            # 예언서: 바로 보임, 가면이 반영됨
            await use('book'); await fit('book'); check(await ev("document.querySelectorAll('.aq-f').length===3&&/정예/.test(document.querySelector('.aq-f').innerText)"), f'{th}: 예언 셋, 첫 웨이브는 가면대로'); await tap('[data-act=aqNo]'); await shot('book_row')
            # 피리, 초대장
            await use('flute'); await fit('flute'); await tap("[data-aqs='3']"); await fit('flute_sel'); await tap('[data-act=aqOk]'); await shot('flute_lane'); check(await ev("Core.S.flute===3"), f'{th}: 피리')
            await use('invite'); check(await ev("!!Core.S.chOff&&Core.S.chOff.iv===1&&!!document.querySelector('.aqon')&&/거두기/.test(document.querySelector('[data-act=useItem]').innerText)"), f'{th}: 초대장 예약, 다시 누르면 거두기'); await shot('invite'); await pick('invite'); await pg.wait_for_timeout(300)
            r = await ev(CARD); check(r[0] and r[1] <= 1, f'{th}: 앞날 줄이 든 정비 카드 {r}'); await shot('row_all')
            await tap('[data-act=fateOpen]'); await fit('see_all'); await tap('[data-act=aqNo]')
            # 사냥철이면 보스 셋씩
            await ev("(()=>{const S=Core.S;S.pacts.push('hunt');S.invDirty=true})()"); await pg.wait_for_timeout(300); r = await ev(CARD); check(r[0] and r[1] <= 1, f'{th}: 사냥철 앞날 줄 {r}'); await shot('row_hunt'); await tap('[data-act=fateOpen]'); await fit('see_hunt'); await tap('[data-act=aqNo]'); await ev("Core.S.pacts=[]")
            # 상인 줄·통장 줄까지 있을 때
            await ev("(()=>{const S=Core.S;S.pacts=['interest'];S.bank=300;Core.test.merchant('antique');S.invDirty=true})()"); await pg.wait_for_timeout(1500); r = await ev(CARD); check(r[0], f'{th}: 줄이 모두 있는 정비 카드 {r}'); await shot('row_max'); await ev("(()=>{const S=Core.S;S.pacts=[];S.mc=null;S.invDirty=true})()"); await pg.wait_for_timeout(300)
            # 항아리 열기
            await use('jar'); await fit('jar'); await tap('[data-act=aqNo]'); check(await ev("Core.S.inv.some(o=>o&&o.id==='jar')"), f'{th}: 더 두기'); await use('jar'); await tap('[data-act=aqOk]'); await fit('jar_open'); check(await ev("!Core.S.inv.some(o=>o&&o.id==='jar')"), f'{th}: 항아리를 엶'); await tap('[data-act=boxNo]')
            # 도전 창을 거절: 보통 웨이브, 초대장은 남음. 준비 시간에 레인이 보임
            see = await ev("Core.fateSee()[0]"); await go(); check(await ev("Core.chalOpen()"), f'{th}: 초대장으로 도전 창'); await pg.wait_for_timeout(900); await shot('dare')
            await ev("Core.chalAnswer(false)"); await pg.wait_for_timeout(500); await shot('ready'); check(await ev(f"!Core.S.ch&&Core.S.inv.some(o=>o&&o.id==='invite')&&Core.S.wave.v==='{see['v']}'&&Core.S.wave.fl===3&&/그대로/.test(document.querySelector('#toast').innerText)"), f'{th}: 거절해도 초대장이 남고 가면·피리는 그 웨이브에')
            await ev("(()=>{const S=Core.S;S.prep.rdy=0;Core.test.antique('jar');Core.test.antique('jar')})()"); await pg.wait_for_timeout(200); await ev("(()=>{const e=Core.spawn('basic',1);e.y=Core.H-2})()"); await pg.wait_for_timeout(500); await shot('jar_break')
            check(await ev("!Core.S.inv.some(o=>o&&o.id==='jar')&&/항아리/.test(document.querySelector('#toast').innerText)"), f'{th}: 기지가 맞으면 항아리가 깨지고 알림')
            # 열쇠: 상자를 깨면 재화 + 물건 둘
            await ev("(()=>{const S=Core.S;S.enemies=[];Core.test.antique('key');S.inv=S.inv.map((o,i)=>o);const n=S.inv.filter(o=>o&&o.id==='key').length;window._k=[n,S.gold];Core.crateOpen({x:250,y:200,r:22,cr:{t:1,id:1}})})()"); await pg.wait_for_timeout(500); await shot('key')
            check(await ev("Core.S.inv.filter(o=>o&&o.id==='key').length===_k[0]-1&&Core.S.gold>_k[1]&&document.querySelectorAll('.rw').length===2&&/열쇠/.test(document.querySelector('#toast').innerText)"), f'{th}: 열쇠로 상자의 셋 모두'); await pg.wait_for_timeout(2600)
            await ev(END); await pg.wait_for_timeout(900); await shot('cat_news'); check(await ev("/도둑고양이/.test(document.querySelector('#toast').innerText)"), f'{th}: 고양이 소식'); await pg.wait_for_timeout(2200); await ev("(()=>{const S=Core.S;S.mc=null;S.prep.up=1;S.shop.seen=1})()")
            L = await ev("Core.fateSee()"); check(len(L) == 2 and L[0]['n'] == await ev("Core.S.wn+1"), f'{th}: 남은 예언 {len(L)}')
            # 이어하기
            await ev("window.dispatchEvent(new Event('pagehide'));document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(2300); await pg.reload(); await pg.wait_for_timeout(900)
            check(await ev("JSON.stringify(Core.fateSee())") == await ev(f"JSON.stringify({__import__('json').dumps(L)})"), f'{th}: 이어하기에 예언이 그대로'); await tap('[data-act=resume]', 600); await shot('resumed'); check(await ev("!!document.querySelector('.wr-ft')&&Core.S.inv.some(o=>o&&o.cp)"), f'{th}: 이어한 뒤 앞날 줄과 복제품')
            im = [Image.open(f).convert('RGB').resize((VW, VH)) for f in fs]; w = 7; h = (len(im) + w - 1) // w
            o = Image.new('RGB', (w * (VW + 8), h * (VH + 8)), (112, 120, 134))
            for i, x in enumerate(im): o.paste(x, ((i % w) * (VW + 8), (i // w) * (VH + 8)))
            o.save(os.path.join(OUT, f'{th}_{VW}_sheet.png')); await c.close()
        await b.close()
        check(not errs, f'페이지 오류 {errs[:3]}')
    print('FAIL', len(fails)) if fails else print('모두 통과')
    sys.exit(1 if fails else 0)

asyncio.run(main())
