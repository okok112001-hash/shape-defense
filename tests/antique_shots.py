"""골동품 (T68d): 물건마다의 창과 정비 카드의 앞날 줄, 피리 레인, 준비 시간, 항아리·고양이 칸 표시, 복제품, 소식 알림, 테스트 창.
   웨이브 중에 쓰는 것 (T68e): 사용 버튼, 레인 고르기와 취소(손가락으로), 짚 인형·허수아비·화석 알의 모습, 도전 전장. 이것만 보려면 끝에 wv
   말굽자석·보물 지도·요술 램프·도깨비방망이 (T68f): 창, 정비 카드의 줄, 결과 창, 임무 표시. 이것만 보려면 끝에 f
   실행 (먼저 python build.py): python tests/antique_shots.py [테마,…=paper] [가로 세로=390 844]
   결과: dist/antique/<테마><가로>_NN_이름.png, 한눈에 보는 그림 <테마>_<가로>_sheet.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]; WV = 'wv' in A; F4 = 'f' in A; A = [a for a in A if a not in ('wv', 'f')]
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (390, 844)
OUT = os.path.join(ROOT, 'dist', 'antique'); os.makedirs(OUT, exist_ok=True)
sys.stdout.reconfigure(encoding='utf-8')
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.crF=null;S.crate=null;S.enemies=[]})()"
FIT = "(()=>{const m=document.querySelector('.modal.aqw,.modal.boxr');if(!m)return 'none';const r=m.getBoundingClientRect(),o=[...m.querySelectorAll('small,b,h2,.aq-pv,.aq-j,.aq-f,.btn')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline');return [r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,o.length,m.scrollHeight-m.clientHeight]})()"
CARD = "(()=>{const p=document.querySelector('#prepBar').getBoundingClientRect(),f=document.querySelector('#fieldWrap').getBoundingClientRect(),w=document.querySelector('.wr-ft');return [p.top>=f.top&&p.bottom<=f.bottom,w?w.scrollWidth-w.clientWidth:0]})()"
FLD = "(()=>{const r=document.querySelector('#field').getBoundingClientRect();return [r.left,r.top,r.width/500,r.height]})()"
SET = """(ids)=>{Core.seed(5);const S=Core.S;S.cheat.god=true;S.pacts=[];S.enemies=[];S.fa=null;S.pendingBoss=null;S.crate=null;S.crQ=0;S.crF=null;S.wave.bq=[];S.wave.sT=1e9;S.wave.rate=0.6;S.spawnAcc=0;S.prep.rdy=0;S.inv.fill(null);S.slots.forEach(w=>{w.cd=1e9});for(const id of ids)Core.test.antique(id);S.invDirty=true}"""
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def sheet(th, fs):
    im = [Image.open(f).convert('RGB').resize((VW, VH)) for f in fs]; w = 7; h = (len(im) + w - 1) // w
    o = Image.new('RGB', (w * (VW + 8), h * (VH + 8)), (112, 120, 134))
    for i, x in enumerate(im): o.paste(x, ((i % w) * (VW + 8), (i // w) * (VH + 8)))
    o.save(os.path.join(OUT, f'{th}_{VW}{"_wv" if WV else "_f" if F4 else ""}_sheet.png'))

# 웨이브 중에 쓰는 골동품 (T68e): 손가락으로 버튼 → 고르기 → 레인 → 취소. 웨이브 중인 테스트 게임에서 부른다
async def wave_items(pg, th, ev, shot, tap, go, END):
    t = await pg.context.new_cdp_session(pg)
    if await ev("Core.chalOpen()"): await ev("Core.chalAnswer(false)")
    await ev("(()=>{const S=Core.S;if(S.chRw)S.chRw=null})()"); await pg.wait_for_timeout(300)
    async def touch(k, x=0, y=0, n=0): await t.send('Input.dispatchTouchEvent', {'type': k, 'touchPoints': [] if k == 'touchEnd' else [{'x': x, 'y': y, 'id': n}]})
    async def drag(P, sh=None):   # 손가락 하나: P[0] 에 대고 차례로 옮긴 뒤 멈췄다 뗀다 (빠르게 떼면 브라우저가 다음 누름의 click 을 삼킴)
        await touch('touchStart', *P[0]); await pg.wait_for_timeout(60)
        for a, b in zip(P, P[1:]):
            for i in range(1, 6): await touch('touchMove', a[0] + (b[0] - a[0]) * i / 5, a[1] + (b[1] - a[1]) * i / 5); await pg.wait_for_timeout(25)
        for i in range(4): await touch('touchMove', P[-1][0] + i % 2, P[-1][1]); await pg.wait_for_timeout(50)
        if sh: await shot(sh)
        await touch('touchEnd'); await pg.wait_for_timeout(400)
    async def put(ids): await ev(SET, ids); await pg.wait_for_timeout(250)
    async def at(x, y): L, T, k, _ = await ev(FLD); return L + x * k, T + y * k   # 전장 좌표 → 화면
    async def ftap(x, y): p = await at(x, y); await pg.touchscreen.tap(*p); await pg.wait_for_timeout(200)
    vis = "(s)=>{const e=document.querySelector(s);return !!e&&e.offsetParent!==null}"
    n = "(id)=>Core.S.inv.filter(o=>o&&o.id===id).length"
    H = await ev("Core.H")
    # 준비 시간에는 안 보이고, 쓸 수 있는 물건이 없어도 안 보임
    await put(['doll']); await ev("Core.S.prep.rdy=5"); await pg.wait_for_timeout(200); check(not await ev(vis, '#faBox .fa-b'), f'{th}: 준비 시간에는 버튼 없음')
    await put([]); check(not await ev(vis, '#faBox .fa-b'), f'{th}: 쓸 것이 없으면 버튼 없음')
    await put(['jar', 'key', 'egg']); await ev("Core.S.inv.find(o=>o&&o.id==='egg').t=1"); await pg.wait_for_timeout(150); check(not await ev(vis, '#faBox .fa-b'), f'{th}: 덜 품은 알·다른 골동품으로는 안 뜸')
    await put(['doll', 'scare', 'egg', 'scare']); check(await ev(vis, '#faBox .fa-b') and not await ev(vis, '.fa-pk'), f'{th}: 버튼'); await shot('wv_btn')
    r = await ev("(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(),f=q('#field'),b=q('.fa-b'),w=q('#weapons');return [b.right<=f.right+1,b.top>f.top+f.height*.25,w.top-b.bottom]})()"); check(r[0] and r[1] and r[2] > 40, f'{th}: 버튼 자리 (무기 칸과 {r[2]:.0f}px)')
    await tap('.fa-b', 250); r = await ev("(()=>{const b=document.querySelector('.fa-pk').getBoundingClientRect();return [b.left>=0,b.right<=innerWidth,[...document.querySelectorAll('.fa-i')].filter(x=>!x.hidden).length,[...document.querySelectorAll('.fa-i span')].every(x=>x.scrollWidth<=x.clientWidth+1)]})()"); check(r == [True, True, 3, True], f'{th}: 펼친 칸 {r}'); await shot('wv_open')
    await tap('.fa-b', 200); check(not await ev(vis, '.fa-pk'), f'{th}: 다시 누르면 접힘')
    # 짚 인형: 꺼내기, 누르면 다시 넣기, 대신 맞기
    await tap('.fa-b', 200); await tap('[data-fa=doll]', 400); check(await ev("Core.dollAt()>=0&&!!Core.S.inv[Core.dollAt()]") and not await ev(vis, '.fa-pk'), f'{th}: 짚 인형을 꺼냄'); await shot('wv_doll')
    await ftap(400, H - 60); check(await ev("Core.dollAt()<0&&Core.S.inv.some(o=>o&&o.id==='doll'&&o.u===3)"), f'{th}: 서 있는 인형을 누르면 다시 넣음')
    await tap('.fa-b', 200); await tap('[data-fa=doll]', 300)
    for bs in ['jumble', 'jammer', 'corrode']:   # 셋을 막고 사라짐
        await ev(f"(()=>{{const S=Core.S;S.enemies=S.enemies.filter(e=>!e.boss);const e=Core.spawn('{bs}',1,150,130);e.speed=0;e.hp=e.maxHp=1e15}})()")
        for _ in range(110):
            if await ev("Core.S.fx.some(f=>f.k==='dollx'&&f.t>.3)"): break
            await pg.wait_for_timeout(70)
        check(await ev(f"Core.S.fx.some(f=>f.k==='dollx')&&Core.S.m3.g.every(o=>!(o.sl>0)&&!(o.ru>0))"), f'{th}: {bs} 를 대신 맞음'); await shot('wv_hit_' + bs); await pg.wait_for_timeout(800)
    check(await ev("Core.dollAt()<0&&!Core.S.inv.some(o=>o&&o.id==='doll')&&/짚 인형/.test(document.querySelector('#toast').innerText)"), f'{th}: 세 번 맞고 사라지며 알림')
    # 허수아비: 레인 고르기. 판의 블록을 밀면 취소되고 그 밀기는 그대로 듣는다. X 로도 취소. 물건은 남음
    await put(['scare', 'scare']); await tap('.fa-b', 200); await tap('[data-fa=scare]', 350); await shot('wv_lane'); check(await ev("document.querySelector('.fa-b').classList.contains('ln')"), f'{th}: 레인 고르기')
    b0 = await ev("Core.S.m3.g.map(o=>o.id).join()"); q = await ev("(()=>{const r=document.querySelector('#bottom canvas').getBoundingClientRect();return [r.left+r.width*.5,r.top+r.height*.5,r.width/5]})()")
    await drag([(q[0], q[1]), (q[0] + q[2] * .8, q[1])])
    check(await ev("!document.querySelector('.fa-b').classList.contains('ln')&&!Core.S.fa") and await ev(n, 'scare') == 2 and await ev("Core.S.m3.g.map(o=>o.id).join()") != b0, f'{th}: 판을 밀면 취소, 물건은 남고 블록은 옮겨짐')
    await tap('.fa-b', 200); await tap('[data-fa=scare]', 250); await tap('.fa-b', 250); check(await ev("!document.querySelector('.fa-b').classList.contains('ln')") and await ev(n, 'scare') == 2, f'{th}: X 로 취소')
    await tap('.fa-b', 200); await tap('[data-fa=scare]', 250); await pg.tap('#weapons [data-slot="1"]'); await pg.wait_for_timeout(250); check(await ev("!document.querySelector('.fa-b').classList.contains('ln')&&!!document.querySelector('.slot.sel')") and await ev(n, 'scare') == 2, f'{th}: 무기 칸을 누르면 취소되고 무기가 골라짐')
    # 전장 밖에서 떼면 취소, 누른 채 옮겨 뗀 레인에 세움. 날던 상자는 레인 고르는 동안 안 떨어짐
    p0, p1, out = await at(60, H * .4), await at(250, H * .5), (await at(250, H))[1] + 60
    await tap('.fa-b', 200); await tap('[data-fa=scare]', 250); await drag([p0, (p0[0] + 5, out)]); check(not await ev("Core.S.fa") and await ev(n, 'scare') == 2, f'{th}: 전장 밖에서 떼면 취소')
    await ev("(()=>{const c=Core.test.crate();const S=Core.S;S.crate.t=3})()"); await tap('.fa-b', 200); await tap('[data-fa=scare]', 250)
    await drag([p0, p1], 'wv_lane_on')
    check(await ev("Core.S.fa&&Core.S.fa.sc.length===1&&Core.S.fa.sc[0].k===2&&(!Core.S.crate||Core.S.crate.ph==='fly')") and await ev(n, 'scare') == 1, f'{th}: 뗀 레인에 세움')
    await tap('.fa-b', 200); await tap('[data-fa=scare]', 250); await ftap(250, H * .3); check(await ev("Core.S.fa.sc.length===1&&document.querySelector('.fa-b').classList.contains('ln')&&/이미/.test(document.querySelector('#toast').innerText)"), f'{th}: 이미 있는 레인은 다시 고르게'); await ftap(450, H * .3); check(await ev("Core.S.fa.sc.length===2") and not await ev(vis, '.fa-b'), f'{th}: 다 쓰면 버튼이 사라짐')
    await ev("(()=>{const S=Core.S,y=Core.scareY();S.crate=null;for(const t of ['basic','heavy','runner'])for(const k of [2,4]){const e=Core.spawn(t,k,k*100+30+Math.random()*40,y-60);e.hp=e.maxHp=1e15}})()"); await pg.wait_for_timeout(2200); await shot('wv_scare')
    check(await ev("Core.S.enemies.filter(e=>e.hdT>Core.S.t-.1).length>=5"), f'{th}: 적이 멈춰 때림')
    # 상자는 버튼이 펼쳐져 있어도 떨어짐, 일시정지하면 접힘
    await put(['scare']); await ev("(()=>{Core.test.crate();const c=Core.S.crate;c.t=2.6;c.yc=.4})()"); await pg.wait_for_timeout(80); await tap('.fa-b', 60); c = await ev("[Core.S.crate.x,Core.S.crate.y-20]"); await ftap(*c); check(await ev("!Core.S.crate||Core.S.crate.ph!=='fly'") and not await ev(vis, '.fa-pk'), f'{th}: 펼친 채로도 상자가 떨어지고 접힘')
    await tap('.fa-b', 150); await tap('[data-fa=scare]', 200); await tap('#pauseBtn', 300); await tap('[data-act=resume]', 400); check(await ev("!document.querySelector('.fa-b').classList.contains('ln')") and await ev(vis, '.fa-b') and await ev(n, 'scare') == 1, f'{th}: 일시정지하면 고르기가 취소됨')
    # 한붓 베기를 긋는 동안은 버튼이 숨음
    await ev("(()=>{const S=Core.S;S.m3.g[0]={s:S.slots[0].type,id:9e5};S.slots[0].off=0;S.br={w:S.slots[0],t:0}})()"); await pg.wait_for_timeout(200); check(not await ev(vis, '.fa-b'), f'{th}: 한붓 베기 중에는 숨음'); await ev("Core.S.br=null"); await pg.wait_for_timeout(200)
    # 화석 알: 종류 넷의 모습과 부서짐
    await put(['egg']); await ev("(()=>{const e=Core.spawn('basic',1);e.y=20})()"); await tap('.fa-b', 200); await tap('[data-fa=egg]', 550); await shot('wv_egg'); check(await ev("Core.S.fa&&Core.S.fa.al.length===1") and not await ev(vis, '.fa-b'), f'{th}: 화석 알이 부화')
    await pg.wait_for_timeout(900); await shot('wv_ally')
    four = """(()=>{const S=Core.S,E=Core.ANT.egg.ty,H=Core.H,L=[];let i=0;S.enemies=[];Core.spawn('basic',0,20,5).speed=0;for(const ty in E){L.push({ty,x:[95,215,330,440][i],y:H*(i%2?.62:.36),u:1e9,hp:1e9*(1-.25*i),h0:1e9,r:E[ty].r,sp:0,wt:0,w0:0,t:9,kid:0,b:i*.31});i++}L.push({ty:'split',x:90,y:H*.72,u:1,hp:1e9,h0:1e9,r:33,sp:0,wt:0,w0:0,t:9,kid:1,b:.2},{ty:'summon',x:340,y:H*.68,u:1,hp:1e9,h0:1e9,r:13,sp:0,wt:0,w0:0,t:9,kid:1,b:.7});S.fa={sc:[],al:L}})()"""
    await ev(four); await pg.wait_for_timeout(600); await shot('wv_four'); await ev("(()=>{const S=Core.S;for(const a of S.fa.al){a.hp=1e-3;Core.spawn('basic',2,a.x,a.y).speed=0}})()"); await pg.wait_for_timeout(230); await shot('wv_break')
    # 도전의 어두운 전장
    await put(['doll', 'scare']); await ev("(()=>{const S=Core.S;S.ch={c:['guard','rubble'],n:S.wn};Core.useItem(0);Core.useItem(1,1);Core.test.antique('scare')})()"); await pg.wait_for_timeout(2600); await ev(four.replace("S.fa={sc:[],al:L}", "S.fa.al=L")); await pg.wait_for_timeout(400); await shot('wv_dare'); await ev("Core.S.ch=null")
    # 이어하기: 나가 있는 것이 그대로, 웨이브가 끝나면 인형은 돌아오고 나머지는 사라짐
    await put(['doll', 'scare', 'egg']); await ev("(()=>{const e=Core.spawn('basic',0,20,5);e.speed=0;e.hp=e.maxHp=1e15;Core.useItem(0);Core.useItem(1,3);Core.useItem(2);Core.S.fa.al[0].sp=0})()"); await pg.wait_for_timeout(300); await ev("window.dispatchEvent(new Event('pagehide'))"); await pg.wait_for_timeout(300); await pg.reload(); await pg.wait_for_timeout(900); await tap('[data-act=resume]', 500); await shot('wv_resumed')
    check(await ev("Core.dollAt()===0&&Core.S.fa.sc.length===1&&Core.S.fa.sc[0].k===3&&Core.S.fa.al.filter(a=>!a.kid).length===1"), f'{th}: 이어하기에 그대로'); await ev(END); await pg.wait_for_timeout(700); check(await ev("Core.S.prep.phase==='rest'&&!Core.S.fa&&Core.dollAt()<0&&Core.S.inv[0].id==='doll'") and not await ev(vis, '.fa-b'), f'{th}: 웨이브가 끝나면 인형은 돌아오고 나머지는 사라짐'); await pg.wait_for_timeout(2600); await shot('wv_end')

async def rest_ok(ev, pg): await ev("(()=>{const S=Core.S;S.chOff=null;S.chRw=null;S.pendingAug=null;S.pendingPact=null;S.mc=null;S.prep.up=1;if(S.shop)S.shop.seen=1;S.invDirty=true})()"); await pg.wait_for_timeout(300)

# 골동품 넷 (T68f). 정비 중인 테스트 게임에서 부른다
async def four(pg, th, ev, shot, tap, fit, use, pick, rest, go):
    inv = """(ids)=>{const S=Core.S;S.inv.fill(null);S.drops=[];S.mag=null;S.flute=null;S.fate=null;S.mask=null;S.chOff=null;S.chRw=null;S.mc=null;S.pacts=[];S.gold=1000;for(const id of ids)Core.test.antique(id);S.invDirty=true}"""
    toast = "document.querySelector('#toast').innerText"
    await ev(inv, ['magnet', 'tmap', 'lamp', 'club']); await pg.wait_for_timeout(300); await shot('f_inv')
    await pick('tmap'); check(await ev("!document.querySelector('[data-act=useItem]')&&/임무/.test([...document.querySelectorAll('.btn')].map(b=>b.innerText).join())&&/보물이 나옴/.test(document.querySelector('#fInfo').innerText)"), f'{th}: 보물 지도는 저절로'); await shot('f_map'); await pick('tmap')
    # 골동품상의 지도: 임무가 사기 전에 보임
    await ev("(()=>{const S=Core.S;Core.test.merchant('antique');S.mc.g=[{id:'tmap',v:600,m:'link'},{id:'lamp',v:600},{id:'club',v:250}];S.invDirty=true})()"); await pg.wait_for_timeout(1500); await tap('[data-act=mcOpen]', 700); await shot('f_shop')
    r = await ev("(()=>{const t=document.querySelector('#overlay').innerText;return [/블록을 8개 이으면/.test(t),/20% 확률/.test(t)]})()"); check(r == [True, True], f'{th}: 살 때 임무와 확률이 보임 {r}'); await tap('[data-aqb="0"]', 500); check(await ev("Core.S.inv.some(o=>o&&o.id==='tmap'&&o.m==='link')"), f'{th}: 적힌 임무 그대로'); await tap('[data-act=mcNo]', 400); await ev("(()=>{Core.S.mc=null;Core.S.invDirty=true})()"); await pg.wait_for_timeout(400)
    # 말굽자석
    await ev(inv, ['magnet', 'magnet']); await pg.wait_for_timeout(200); await use('magnet'); await fit('f_mag'); await tap("[data-aqs='2']"); await fit('f_mag_sel'); await tap('[data-act=aqOk]')
    check(await ev("Core.S.mag===Core.S.slots[2].type&&!!document.querySelector('.wr-ft .ft-m')"), f'{th}: 말굽자석이 정비 카드에 보임'); r = await ev(CARD); check(r[0] and r[1] <= 1, f'{th}: 정비 카드 {r}'); await pg.wait_for_timeout(300); await shot('f_mag_row')
    await use('magnet'); check(await ev("Core.S.inv.some(o=>o&&o.id==='magnet')&&/이미/.test(" + toast + ")"), f'{th}: 한 웨이브에 하나'); await pick('magnet'); await tap('[data-act=fateOpen]'); await fit('f_mag_see'); await tap('[data-act=aqNo]')
    await ev("(()=>{const S=Core.S;S.pacts=['hunt'];S.inv[5]=null;Core.test.antique('book');Core.test.antique('mask');Core.useItem(S.inv.findIndex(o=>o&&o.id==='book'));S.invDirty=true})()"); await pg.wait_for_timeout(400); r = await ev(CARD); check(r[0] and r[1] <= 1, f'{th}: 사냥철 예언 + 말굽자석 줄 {r}'); await shot('f_mag_max'); await tap('[data-act=fateOpen]'); await fit('f_mag_see2'); await tap('[data-act=aqNo]')
    # 요술 램프: 소원 셋과 엉뚱한 결과 셋
    for odd in [0, 1]:
        for k in ['gold', 'part', 'item']:
            await ev(inv, ['lamp']); await ev(f"Core.ANT.lamp.odd={0.2}"); await pg.wait_for_timeout(200); await use('lamp')
            if not odd: await tap(f"[data-aqs='\"{k}\"']"); await fit('f_lamp_' + k)
            else: await tap(f"[data-aqs='\"{k}\"']")
            await ev(f"Core.ANT.lamp.odd={odd}"); await tap('[data-act=aqOk]', 500)
            if k == 'gold' and not odd: check(await ev("Core.S.gold===1600&&/소원대로/.test(" + toast + ")"), f'{th}: 재화 소원'); await shot('f_wish_gold')
            else: check(await ev(f"document.querySelectorAll('.bx-c').length==={5 if k == 'part' and odd else 2 if k == 'item' and odd else 1}&&/{'엉뚱' if odd else '소원대로'}/.test(document.querySelector('.bx-t').innerText)&&!document.querySelector('.bx-c.gone')"), f'{th}: 램프 {k} {odd}'); await fit(f'f_wish_{k}{odd}'); await tap('[data-act=boxNo]')
    await ev(inv, ['lamp']); await ev("(()=>{const S=Core.S;S.inv=S.inv.map((o,i)=>o||{kind:'i',id:'deal',g:3,n:1});Core.ANT.lamp.odd=1})()"); await pg.wait_for_timeout(200); await use('lamp'); await tap("[data-aqs='\"part\"']"); await tap('[data-act=aqOk]', 500)
    check(await ev("Core.S.drops.length===4&&!document.querySelector('.bx-c.gone')"), f'{th}: 가방이 가득이면 받을 보상에서 기다림'); await ev("Core.ANT.lamp.odd=0.2"); await tap('[data-act=boxNo]')
    # 도깨비방망이
    await ev(inv, ['club']); await ev("(()=>{const S=Core.S;S.inv[1]={kind:'p',id:'heat',g:3};S.inv[2]={kind:'p',id:'lone',g:0};S.inv[3]={kind:'p',id:Core.SP_IDS[0],g:3};S.inv[4]={kind:'i',id:'stone',g:0,n:7};S.inv[5]={kind:'i',id:'pouch',g:1,blk:1,n:1};S.inv[6]={kind:'t'};S.inv[7]={kind:'p',id:'heat',g:2,fl:S.wn+3,cp:1};Core.test.antique('jar');S.inv[9]={kind:'i',id:'wanted',g:3,n:1};S.invDirty=true})()"); await pg.wait_for_timeout(300)
    await use('club'); await fit('f_club'); r = await ev("[...document.querySelectorAll('.aq-cb [data-aqs]')].filter(b=>b.disabled).map(b=>+b.dataset.aqs)"); check(r == [0, 5, 7, 8], f'{th}: 못 두드리는 것 {r}')
    for i in [1, 2, 4, 6, 3, 9]: await tap(f"[data-aqs='{i}']", 250); await fit(f'f_club_{i}')
    await tap("[data-aqs='1']"); await tap('[data-act=aqOk]', 500); await fit('f_club_got'); check(await ev("!Core.S.inv.some(o=>o&&(o.id==='club'||(o.id==='heat'&&!o.cp)))&&document.querySelectorAll('.bx-c').length===1"), f'{th}: 바뀜'); await tap('[data-act=boxNo]')
    # 보물 지도: 웨이브 중의 표시, 이룸, 못 이룸
    await ev(inv, ['tmap', 'tmap', 'tmap', 'scare', 'magnet']); await ev("(()=>{const S=Core.S;['boss','link','combo'].forEach((m,i)=>S.inv[i].m=m);Core.useItem(4,1);S.slots.forEach(w=>w.cd=1e9)})()"); await pg.wait_for_timeout(200); await go()
    if await ev("Core.chalOpen()"): await ev("Core.chalAnswer(false)")
    await pg.wait_for_timeout(700); await shot('f_tm_ready'); check(await ev("(()=>{const S=Core.S,t=S.slots[1].type;return !S.mag&&S.m3.g.filter(o=>o.s===t).length>=5})()"), f'{th}: 자석이 든 판'); await ev("(()=>{const S=Core.S,T=S.slots.map(w=>w.type);S.m3.g.forEach((o,i)=>{o.s=T[(Math.floor(i/5)*2+i)%5]});S.prep.rdy=0})()"); await pg.wait_for_timeout(300)   # 판을 흩어 둔다: 자석 판이 우연히 8개 이어지면 시작하자마자 임무를 이뤄 버림
    r = await ev("(()=>{const f=document.querySelector('#field').getBoundingClientRect(),q=document.querySelector('#tmBox').getBoundingClientRect(),w=document.querySelector('#weapons').getBoundingClientRect(),b=document.querySelector('.fa-b').getBoundingClientRect();return [document.querySelectorAll('.tm-c').length,q.left>=f.left-1,q.bottom<=w.top,q.right<b.left,q.width]})()"); check(r[:4] == [3, True, True, True], f'{th}: 임무 표시 {r}')
    await ev("(()=>{const S=Core.S;S.wave.bq=[];Core.spawnBoss('giant');S.pendingBoss.t=.05;S.crQ=0})()"); await pg.wait_for_timeout(900); await shot('f_tm_boss'); check(await ev("!!document.querySelector('.tm-c.run')"), f'{th}: 보스 남은 초')
    await ev("(()=>{const S=Core.S,t=S.slots[0].type;for(let i=0;i<10;i++){const o=S.m3.g[[0,5,10,15,20,21,16,11,6,1][i]];o.s=t}})()"); await pg.wait_for_timeout(450); await shot('f_tm_win'); check(await ev("!Core.S.inv.some(o=>o&&o.m==='link')&&document.querySelectorAll('.tm-c').length===2&&/임무를 이뤘/.test(" + toast + ")&&/보물 지도/.test((document.querySelector('.rw')||{}).innerText||'')"), f'{th}: 이루면 보물'); await pg.wait_for_timeout(2700)
    await ev("(()=>{const S=Core.S;S.enemies.find(e=>e.boss).tm0-=99})()"); await pg.wait_for_timeout(200); await shot('f_tm_late')
    await rest(); await shot('f_tm_fail'); check(await ev("Core.S.inv.filter(o=>o&&o.id==='tmap'&&o.f===1).length===2"), f'{th}: 못 이루면 남고 쉬워짐'); check(await ev("document.querySelector('#tmBox').hidden"), f'{th}: 정비 때는 표시 없음')
    await ev("window.dispatchEvent(new Event('pagehide'))"); await pg.wait_for_timeout(300); await pg.reload(); await pg.wait_for_timeout(900); await tap('[data-act=resume]', 500); check(await ev("Core.S.inv.filter(o=>o&&o.id==='tmap'&&o.f===1&&o.m!=='link').length===2"), f'{th}: 이어하기에 임무가 그대로')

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
            if WV: await wave_items(pg, th, ev, shot, tap, go, END); await sheet(th, fs); await c.close(); continue
            await ev("(()=>{Core.seed(7);Core.MERCH.p=0;Core.CHAL.p=0;const S=Core.S;S.cheat.god=true;S.wn=11;S.wave.n=11;S.wr.n=11;S.bossN=3;S.lastBoss='giant';S.wLast='fast'})()"); await rest()
            if F4: await four(pg, th, ev, shot, tap, fit, use, pick, rest, go); await sheet(th, fs); await c.close(); continue
            # 테스트 창의 아이템: 골동품 하나씩
            await tap('#testBtn'); await tap('[data-act=testItems]'); await shot('test'); n = await ev("document.querySelectorAll('[data-tan]').length"); check(n == 1 + await ev("Core.ANT_IDS.length"), f'{th}: 테스트 창 목록 {n}')
            await tap('[data-tan=jar]'); check(await ev("Core.S.inv.some(o=>o&&o.id==='jar')"), f'{th}: 테스트 창에서 항아리'); await tap('[data-act=testClose]')
            await ev("(()=>{const S=Core.S;S.inv.fill(null);for(const id of Core.ANT_IDS)Core.test.antique(id);S.inv[10]={kind:'p',id:'heat',g:3};S.inv[11]={kind:'p',id:'lone',g:0};S.inv[12]={kind:'p',id:Core.SP_IDS[0],g:3};S.slots[1].parts[0]={id:'heat',g:2};S.base.parts[0]={id:Core.BASE_PART_IDS[0],g:2};S.inv[0].lv=2;const k=S.inv.find(o=>o&&o.id==='cat');k.t=3;k.st=['heat'];k.ev=['gift','stone',1];S.invDirty=true})()"); await pg.wait_for_timeout(400); await shot('inv')
            for id_ in ['jar', 'key', 'cat']:
                await pick(id_); await shot('sel_' + id_); await pick(id_)
            for id_, tx in [('doll', '웨이브 중에 씀'), ('scare', '웨이브 중에 씀')]:   # T68e: 정비 때는 못 쓰고 버리기만
                await pick(id_); check(await ev("!document.querySelector('[data-act=useItem]')&&!!document.querySelector('[data-act=dropItem]')&&[...document.querySelectorAll('.btn')].some(b=>b.disabled&&b.innerText==='%s')" % tx), f'{th}: {id_} 정비 때 {tx}'); await shot('sel_' + id_); await pick(id_)
            check(await ev("document.querySelector('#faBox').hidden"), f'{th}: 정비 때는 사용 버튼이 안 보임')
            for id_ in ['key', 'cat']:
                await pick(id_); check(await ev("!document.querySelector('[data-act=useItem]')&&!!document.querySelector('[data-act=dropItem]')&&!document.querySelector('[data-act=meltOne]')"), f'{th}: {id_} 는 저절로 (사용 버튼 없음)'); await pick(id_)
            # 거울
            await use('twin'); await fit('twin'); check(await ev("!!document.querySelector('[data-aqs=\\'12\\'][disabled]')"), f'{th}: 특별 파츠는 복제 못 함'); await tap('[data-act=aqOk]'); check(await ev("Core.S.inv.some(o=>o&&o.id==='twin')&&/고르세요/.test(document.querySelector('#toast').innerText)"), f'{th}: 고르기 전에는 안 씀')
            await tap("[data-aqs='10']"); await fit('twin_sel'); await tap('[data-act=aqOk]', 2600); await shot('twin_done')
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
            await use('jar'); await fit('jar'); await tap('[data-act=aqNo]'); check(await ev("Core.S.inv.some(o=>o&&o.id==='jar')"), f'{th}: 더 두기'); await use('jar'); await tap('[data-act=aqOk]', 2800); await shot('jar_open'); check(await ev("!Core.S.inv.some(o=>o&&o.id==='jar')&&document.querySelector('#vlt').hidden&&!!document.querySelector('#fInfo')"), f'{th}: 항아리를 엶 (연출 뒤 나온 물건의 설명, T68-그림3)'); await tap('.cell.sel', 300)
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
            await go(); await wave_items(pg, th, ev, shot, tap, go, END); await rest_ok(ev, pg); await four(pg, th, ev, shot, tap, fit, use, pick, rest, go); await sheet(th, fs); await c.close()
        await b.close()
        check(not errs, f'페이지 오류 {errs[:3]}')
    print('FAIL', len(fails)) if fails else print('모두 통과')
    sys.exit(1 if fails else 0)

asyncio.run(main())
