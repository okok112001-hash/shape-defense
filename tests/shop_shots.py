"""상점(T53b2)을 실제로 눌러 가며 확인하고 찍는다: 사기, 품절, 찜, 새로고침, 다음 웨이브, 파츠 금고 여러 개 열기, 다음 웨이브 확인 창, 강화 비용.
   실행 (먼저 python build.py): python tests/shop_shots.py [테마,…=paper] [가로 세로=390 844]
   결과: dist/shop/<테마>_NN_이름.png 와 <테마>_sheet.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (390, 844)
OUT = os.path.join(ROOT, 'dist', 'shop'); os.makedirs(OUT, exist_ok=True)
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
            await ev("(()=>{Core.seed(5);const S=Core.S;S.hp=S.maxHp;S.bossN=2;S.gold=0})()")
            check(await ev("!document.querySelector('#shopBtn')"), f'{th}: 웨이브 중에는 상점 버튼 없음')
            await ev(END); await pg.wait_for_timeout(2800)
            await ev("(()=>{const S=Core.S;S.chOff=null;S.gold=1080})()"); await pg.wait_for_timeout(300); await shot('rest')
            check(await ev("document.querySelector('#goldHave').textContent==='◆ 1080'&&document.querySelector('#shopBtn').classList.contains('hint')"), f'{th}: 상점 버튼에 재화와 새 상품 빛')
            await tap('[data-act=prepGo]', 400); await shot('ask')
            check(await ev("!!document.querySelector('[data-ar=gen]')"), f'{th}: 확인 창에 상점 줄'); await tap('[data-ar=gen]', 400); await shot('shop')
            over = await ev("(()=>{const m=document.querySelector('.modal.shop'),l=m.querySelector('.sh-l');return [l.scrollHeight-l.clientHeight,Math.max(...[...m.querySelectorAll('.shr,.sh-t,.wm-head')].map(e=>e.scrollWidth-e.clientWidth)),m.querySelectorAll('.shr').length]})()")
            check(over[1] <= 1 and over[2] == 5, f'{th}: 상점 5칸, 가로 넘침 {over[1]}, 목록 스크롤 {over[0]}')
            # 사기
            POS = "[...document.querySelectorAll('[data-shb=\"1\"],[data-shb=\"4\"],[data-act=shopRr]')].map(e=>Math.round(e.getBoundingClientRect().top))"; p0 = await ev(POS)
            pr = await ev("Core.shopPrice(0)"); await tap('[data-shb="0"]'); await shot('bought')
            check(await ev(f"Core.S.gold===1080-{pr}&&Core.S.shop.it[0].n===0&&Core.S.inv.filter(Boolean).length===1&&!document.querySelector('[data-shb=\"0\"]')"), f'{th}: 파츠 사기 ◆{pr}, 품절')
            p1 = await ev(POS); check(p1 == p0, f'{th}: 품절이 되어도 버튼 자리 그대로 {p0} {p1}')
            # 찜하고 새로고침 두 번
            await tap('[data-shh="1"]'); id1 = await ev("Core.S.shop.it[1].id"); g0 = await ev("Core.S.gold")
            await tap('[data-act=shopRr]'); await tap('[data-act=shopRr]', 600); await shot('reroll')
            p2 = await ev(POS); check(p2[-1] == p0[-1], f'{th}: 새로고침해도 새로고침 버튼 자리 그대로 {p0[-1]} {p2[-1]}')
            check(await ev(f"Core.S.gold==={g0}-60&&Core.S.shop.it[1].id==='{id1}'&&Core.S.shop.hold===1&&Core.S.shop.it[0].n===1&&document.querySelector('.sh-r b').textContent==='◆ 80'"), f'{th}: 새로고침 20+40, 찜한 것은 남음, 다음 80')
            # 모자라면 못 삼
            await ev("Core.S.gold=10"); await tap('[data-shb="2"]'); check(await ev("Core.S.gold===10&&Core.S.shop.it[2].n===1"), f'{th}: 재화가 모자라면 못 삼'); check(await ev("/재화가 부족/.test(document.querySelector('#wmInfo').innerText)"), f'{th}: 재화 부족 알림'); await shot('poor')
            # 파츠 금고 셋: 몇 개 살지 묻는다 (T55a)
            await ev("(()=>{const S=Core.S;S.gold=5000;S.shop.it[3]={k:'i',id:'pbox',price:150,n:3};S.shop.it[4]={k:'i',id:'sbox',price:450,n:3}})()")
            await ev("Core.S.gold=310"); await tap('[data-shb="3"]', 400); Q = "document.querySelector('.shq .qty b')&&document.querySelector('.shq .qty b').textContent"
            check(await ev(Q) == '1' and await ev("document.querySelectorAll('.sh-lf').length===2&&Core.S.gold===310"), f'{th}: 남은 것이 둘 이상이면 몇 개 살지 묻고, 남은 수 표시')
            await tap('[data-qty="max"]'); check(await ev(Q) == '2' and await ev("document.querySelector('[data-qty=\"1\"]').disabled"), f'{th}: 재화만큼만 (2개)')
            await tap('[data-act=shqNo]', 100); await ev("document.querySelector('[data-act=shopRr]').click()"); check(await ev("Core.S.gold===310&&!document.querySelector('.shq')"), f'{th}: 취소, 바로 이어 누른 것은 무시')
            await pg.wait_for_timeout(400); await ev("(()=>{const S=Core.S;S._i=S.inv.slice();for(let i=0;i<15;i++)if(!S.inv[i])S.inv[i]={kind:'p',id:'light',g:1}})()"); await tap('[data-shb="3"]'); check(await ev("!document.querySelector('.shq')&&/가득/.test(document.querySelector('#wmInfo').innerText)"), f'{th}: 자리가 없으면 묻지 않고 알림')
            await ev("(()=>{const S=Core.S;S.inv=S._i;delete S._i;S.gold=5000})()"); await tap('[data-shb="3"]', 420); await shot('qty1')
            await tap('[data-qty="1"]'); await tap('[data-qty="1"]'); check(await ev(Q) == '3' and await ev("document.querySelector('.qty-s b').textContent==='◆ 450'"), f'{th}: 3개 합계 450'); await shot('qty')
            await ev("document.querySelector('.sh-l').scrollTop=40"); sc = await ev("document.querySelector('.sh-l').scrollTop"); pb = await ev(POS); await tap('[data-act=shqOk]', 500); check(await ev(POS) == pb and await ev("document.querySelector('.sh-l').scrollTop") == sc, f'{th}: 사도 버튼 자리와 내려 본 자리 그대로 {sc}'); await shot('bought3')
            await tap('[data-shb="4"]', 420); await tap('[data-qty="1"]'); await tap('[data-act=shqOk]', 500); check(await ev("Core.S.shop.it[4].n===1&&document.querySelectorAll('.sh-lf').length===2"), f'{th}: 특제형 둘, 하나 남음'); await shot('boxes')
            check(await ev("Core.S.gold===5000-450-900&&Core.S.inv.find(o=>o&&o.id==='pbox').n===3&&Core.S.inv.find(o=>o&&o.id==='sbox').n===2"), f'{th}: 파츠 금고는 한 칸에 쌓임')
            # 밀수 (T69): 칸마다 입고 안 됨 (품절과 다른 빈칸), 산 물건은 모두 들어옴
            await ev("(()=>{const S=Core.S;S._s=JSON.stringify([S.inv,S.gold,S.shop]);S.pacts.push('smuggle');Core.PACT.smuggleOut=.5;Core.seed(3)})()"); await tap('[data-act=shopRr]', 50)
            await ev("(()=>{const it=Core.S.shop.it;it[0]={out:1,n:0};it[2]={out:1,n:0};if(it[1].out)it[1]={k:'i',id:'pouch',price:300,n:1};it[4]={k:'i',id:'stone',price:150,n:3}})()"); await pg.wait_for_timeout(300)
            await tap('[data-shh="1"]'); await shot('smuggle_out')
            check(await ev("(()=>{const r=[...document.querySelectorAll('.modal.shop .shr')],o=Core.S.shop.it;return r.length===5&&r.every((e,i)=>e.classList.contains('out')===!!o[i].out)&&r.filter(e=>e.classList.contains('out')).every(e=>!e.querySelector('[data-shb],[data-shh]')&&/입고 안 됨/.test(e.innerText)&&/밀수/.test(e.innerText)&&e.querySelector('.cell.smg svg'))})()"), f'{th}: 밀수 빈칸 (천칭, 입고 안 됨, 버튼 없음)')
            await tap('[data-shb="4"]', 420); await tap('[data-qty="max"]'); await tap('[data-act=shqOk]', 300); await shot('smuggle')
            n = await ev("(Core.S.inv.find(o=>o&&o.id==='stone')||{n:0}).n"); m = await ev("document.querySelector('#wmInfo').innerText"); check(n == 3 and '획득' in m, f'{th}: 밀수여도 산 3개 모두 받음 {m!r}')
            await ev("(()=>{const S=Core.S,a=JSON.parse(S._s);delete S._s;S.inv=a[0];S.gold=a[1];S.shop=a[2];S.pacts=S.pacts.filter(x=>x!=='smuggle');Core.PACT.smuggleOut=.25})()")
            await tap('[data-act=shopNo]'); check(await ev("document.querySelector('#overlay').hidden&&!document.querySelector('#shopBtn').classList.contains('hint')"), f'{th}: 닫기, 본 뒤에는 빛 없음'); await shot('inv')
            # 한 번에 열기: 연출 뒤 목록
            await tap(f"[data-inv=\"{await ev('Core.S.inv.findIndex(o=>o&&o.id===`sbox`)')}\"]"); await shot('box_sel'); await tap('[data-act=useItem]', 400); await shot('box_qty')
            check(await ev("document.querySelector('.qty b').textContent==='2'"), f'{th}: 몇 개 열지, 기본 모두'); await tap('[data-act=pouchOk]', 700); await shot('box_roll')
            check(await ev("!document.querySelector('#vlt').hidden"), f'{th}: 금고 연출 하나'); await pg.touchscreen.tap(VW / 2, 30); await pg.wait_for_timeout(1300); await shot('box_pop')
            await pg.wait_for_function("document.querySelector('#vlt').hidden", timeout=6000); await pg.wait_for_timeout(300); await shot('box_res')
            check(await ev("document.querySelectorAll('.bx-c').length===2&&!Core.S.inv.some(o=>o&&o.id==='sbox')"), f'{th}: 결과 목록 2개'); await tap('[data-act=boxNo]')
            # 보급형 셋을 모두 일반으로: 모두 녹이기
            await ev("(()=>{const w=Core.BOX_W.pbox;w._=w.slice();w[1]=w[2]=w[3]=0})()"); await pg.wait_for_timeout(200)
            await tap(f"[data-inv=\"{await ev('Core.S.inv.findIndex(o=>o&&o.id===`pbox`)')}\"]"); await tap('[data-act=useItem]', 400); await tap('[data-act=pouchOk]', 500)
            await pg.wait_for_function("document.querySelector('#vlt').hidden", timeout=6000); await pg.wait_for_timeout(300); await shot('box_common')
            n0 = await ev("Core.S.inv.filter(Boolean).length"); await tap('[data-act=boxMelt]'); check(await ev(f"Core.S.inv.filter(Boolean).length==={n0}&&/정말/.test(document.querySelector('[data-act=boxMelt]').innerText)"), f'{th}: 한 번 누르면 묻기만'); await shot('box_ask')
            await tap('[data-bxi="1"]'); check(await ev("!/정말/.test(document.querySelector('[data-act=boxMelt]').innerText)"), f'{th}: 다른 것을 누르면 풀림'); await tap('[data-act=boxMelt]'); H = "document.querySelector('[data-act=boxNo]').getBoundingClientRect().top"; h0 = await ev(H)
            await tap('[data-act=boxMelt]', 900); check(await ev(H) == h0 and await ev("!!document.querySelector('.bx-g')&&!document.querySelector('#mlLayer').children.length"), f'{th}: 녹인 뒤 쇳물 통, 확인 버튼 자리 그대로'); check(await ev(f"Core.S.inv.filter(Boolean).length==={n0}-3&&Core.S.melt===60"), f'{th}: 일반 3개 모두 녹이기'); await shot('box_melted')
            await tap('[data-act=boxNo]'); await ev("(()=>{const w=Core.BOX_W.pbox;for(let i=0;i<4;i++)w[i]=w._[i];delete w._})()")
            # 강화는 재화로
            await ev("Core.S.gold=100"); await tap('#forgeBtn', 400); await shot('forge'); await tap('[data-act=wup]'); check(await ev("Core.S.gold===75&&Core.S.slots.some(w=>w.lv===1)"), f'{th}: 강화 ◆ 25')
            # 꾹 누르기: 재화가 모자라면 멈춤
            await ev("(()=>{const S=Core.S;S.gold=25*6+5;S.wm0=S.slots.reduce((a,w)=>a+w.lv,0)})()"); r = await ev("(()=>{const r=document.querySelector('[data-act=wup]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
            await pg.mouse.move(*r); await pg.mouse.down(); await pg.wait_for_timeout(2600); await pg.mouse.up(); await pg.wait_for_timeout(600)
            check(await ev("Core.S.gold===5&&/강화 6번/.test(document.querySelector('#wmInfo').innerText)&&/재화 부족/.test(document.querySelector('#wmInfo').innerText)"), f'{th}: 꾹 누르기 6번 뒤 재화 부족 {await ev("[Core.S.gold,document.querySelector(`#wmInfo`).innerText]")}')
            await tap('[data-act=wclose]')
            # 찜은 다음 웨이브에도, 새로고침 값은 처음으로
            hid = await ev("(()=>{const S=Core.S;if(S.shop.hold<0)Core.shopHold(1);S.gold=0;return S.shop.it[S.shop.hold].id})()")
            await ev("Core.prepGo()"); await pg.wait_for_timeout(300); await ev(END); await pg.wait_for_timeout(2800); await ev("(()=>{const S=Core.S;S.chOff=null;S.pendingPact=null;S.gold=900})()"); await tap('#shopBtn', 400); await shot('next')
            check(await ev(f"Core.S.shop.hold===1&&Core.S.shop.it[1].id==='{hid}'&&Core.shopRrCost()===20&&Core.S.shop.it.every(o=>o.n>0)"), f'{th}: 찜은 다음 웨이브에도 남고 새로고침 값은 처음으로')
            # 유물 거래, 용광로의 축복
            await ev("(()=>{const S=Core.S;S.pacts.push('relic','forge');S.rlB=S.wn+1;S.shop.hold=-1;Core.shopRoll(true)})()"); await tap('[data-act=shopNo]'); await tap('#shopBtn', 400); await shot('ban')
            check(await ev("Core.shopBuy(3).reason==='ban'&&!Core.S.shop.it[0]&&Core.S.shop.it.slice(3).every(o=>o.id!=='pbox'&&o.id!=='sbox')"), f'{th}: 유물 거래 막힘, 용광로의 축복 파츠 없음')
            # 예전 저장
            ok = await ev("(()=>{const s=JSON.parse(JSON.stringify(Core.S));delete s.eco;delete s.shop;s.shards=5000;s.gold=99999;s.inv[14]={kind:'s',n:5};s.base.augs[0]={id:'h_magnet',g:1};Core.setState(s);const S=Core.S;return S.gold===2000&&S.shards===undefined&&!S.inv[14]&&!!S.shop&&!S.base.augs[0]})()")
            check(ok, f'{th}: 예전 저장 옮기기')
            im = [Image.open(f).convert('RGB') for f in fs]; w = 300; h = int(im[0].height * w / im[0].width); n = 7
            sh = Image.new('RGB', (w * n, h * ((len(im) + n - 1) // n)))
            for i, x in enumerate(im): sh.paste(x.resize((w, h)), (i % n * w, i // n * h))
            sh.save(os.path.join(OUT, f'{th}_sheet.png')); await c.close()
        await b.close()
        check(not errs, f'페이지 오류 없음 {errs[:3]}')
asyncio.run(main())
sys.exit(1 if fails else 0)
