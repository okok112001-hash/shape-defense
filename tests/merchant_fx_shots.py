"""상인의 작업과 골동품 연출 (T68-그림3): 시계를 손으로 돌려 0.1초 간격으로 찍고, 연출 중에 건너뛰기·닫기·이어하기·일시정지를 해도 결과가 그대로인지 본다.
   묶음: bundle 보자기 풀기(겉모양 셋 x 시시·보통·대박), jar 항아리 열기(자란 단계 0~4), twin 거울 복제, smith 장인의 작업 여섯, field 전장(항아리가 깨짐, 알 넷의 부화와 부서짐)
   실행 (먼저 python build.py): python tests/merchant_fx_shots.py [테마,…=paper] [가로 세로=390 844] [묶음,…] [rm] [sheet]
     rm = 움직임 줄이기(결과만 보이는지), sheet = 한눈 그림 dist/merchant/fx_sheet_1·2.png (paper, 2배)
   결과: dist/merchant_fx/<테마>_<가로>_이름.png (한 칸 0.1초, 항아리 깨짐만 0.064초), 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT/'dist/merchant_fx'; OUT.mkdir(parents=True, exist_ok=True)
RMO, SHEET = 'rm' in sys.argv[1:], 'sheet' in sys.argv[1:]; A = [a for a in sys.argv[1:] if a not in ('rm', 'sheet')]
ALL = ['bundle', 'jar', 'twin', 'smith', 'field']; W, H = 390, 844; NUM = [a for a in A if a.isdigit()]; A = [a for a in A if not a.isdigit()]
if len(NUM) > 1: W, H = int(NUM[0]), int(NUM[1])
GRP = next((a.split(',') for a in A if a.split(',')[0] in ALL), ALL); THEMES = next((a.split(',') for a in A if a.split(',')[0] not in ALL), ['paper'])
CLOCK = "(()=>{const P=performance.now.bind(performance),R=requestAnimationFrame.bind(window);let f=null,o=0,q=[];performance.now=()=>f==null?P()+o:f;window.requestAnimationFrame=cb=>f==null?R(()=>cb(performance.now())):(q.push(cb),0);window.__freeze=()=>{f=P()+o};window.__thaw=()=>{o=f-P();f=null;const a=q;q=[];for(const x of a)R(()=>x(performance.now()))};window.__adv=(ms)=>{for(let i=0;i<ms/16-1e-6;i++){f+=16;const a=q;q=[];for(const x of a)x(f)}}})()"
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.enemies=[]})()"
IT = {'lump': ["{kind:'p',id:'heat',g:1}", "{kind:'p',id:'heavy',g:2}", "{kind:'p',id:'light',g:3}"], 'heavy': ["{kind:'i',id:'pbox',g:0,n:2}", "{kind:'i',id:'safe',g:0}", "{kind:'i',id:'sbox',g:0,n:3}"], 'jingle': ["{kind:'i',id:'stone',g:0,n:2}", "{kind:'i',id:'pouch',g:0,n:8,blk:1}", "{kind:'i',id:'stone',g:0,n:10}"]}
SMT = {'skill': ['[data-smw="0"]'], 'form': ['[data-smw="0"]'], 'aup': ['[data-sma="0|0"]'], 'aswap': ['[data-sma="0|1"]', '[data-sma="1|0"]'], 'gamble': ['[data-sma="0|0"]'], 'part': ['[data-smp="5"]']}
SMS = "(()=>{const S=Core.S,w=S.slots[0];S.gold=3000;S.inv.fill(null);w.type='blaster';w.lv=77;w.hi=77;w.evo=true;w.form=0;w.skp=Core.skEarn(77);w.sk={};let n=0;for(const x of Core.SKILLS[w.type].br[0].nodes){if(n++<5)w.sk[x.id]=1}w.augs=[{id:'a_dmg',g:0},{id:'a_rate',g:1},null];S.slots[1].augs=[{id:'a_crit',g:2},null,null];S.inv[5]={kind:'p',id:'light',g:1};Core.dirty(w);S.slotDirty=true})()"
fails, keep = [], {}
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def run(pw, th):
    b = await pw.chromium.launch(); errs = []; c = g = None
    async def ev(x): return await g.evaluate(x)
    async def wait(t): await g.wait_for_timeout(t)
    async def tap(s, t=250): await g.tap(s); await wait(t)
    async def start():
        nonlocal c, g   # 묶음마다 새 창 (앞 묶음의 이어하기 저장이 남지 않게)
        if c: await c.close()
        c = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RMO else 'no-preference'); g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e)))
        await g.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')"); await g.add_init_script(CLOCK); await g.goto((ROOT/'next/index.html').as_uri()); await wait(500)
        for s in ('start', 'pickRnd', 'pickGo'): await tap(f'[data-act={s}]', 400)
        await ev("(()=>{Core.seed(5);const S=Core.S;S.hp=S.maxHp;S.wn=5;Core.MERCH.p=0})()")
    async def rest(): await ev(END); await wait(2800); await ev("(()=>{const S=Core.S;S.chOff=null;S.mc=null})()")
    async def box(s): r = await ev(f"(()=>{{const r=document.querySelector('{s}').getBoundingClientRect();return [r.left,r.top,r.width,r.height]}})()"); return {'x': max(0, r[0]), 'y': max(0, r[1]), 'width': min(W, r[2]), 'height': min(H - max(0, r[1]), r[3])}
    async def click(a): await ev(f"document.querySelector('[data-act={a}]').click()")
    async def strip(name, go, n, clip=None, step=96, mid=None, z=2, cols=0):   # 시계를 멈추고 누른 뒤 step 마다 한 장
        await ev('__freeze()'); await (go() if callable(go) else ev(go)); ims = []
        for i in range(n):
            if mid and i in mid: await ev(mid[i])
            f = OUT/f'_{th}.png'; await g.screenshot(path=str(f), **({'clip': clip} if clip else {})); ims.append(Image.open(f).convert('RGB').copy()); f.unlink(); await ev(f'__adv({step})')
        await ev('__adv(900);__thaw()'); await wait(350); keep[name] = ims
        w, h = ims[0].size; m = cols or (5 if clip else 9); s = Image.new('RGB', ((w // z + 6) * m, (h // z + 6) * ((n + m - 1) // m)), (112, 120, 134))
        for i, v in enumerate(ims): s.paste(v.resize((w // z, h // z), Image.LANCZOS), (i % m * (w // z + 6), i // m * (h // z + 6)))
        s.save(OUT/f'{th}_{W}_{name}.png'); print('    ', f'dist/merchant_fx/{th}_{W}_{name}.png')
    async def reload():   # 연출 도중에 화면이 닫혔다가 다시 열림
        await ev("window.dispatchEvent(new Event('pagehide'));document.dispatchEvent(new Event('visibilitychange'))"); await wait(100); await g.reload(); await wait(800); await tap('[data-act=resume]', 500)
    vlt = "(()=>{const e=document.querySelector('#vlt');return !!e&&!e.hidden})()"; mfg = "!!document.querySelector('.mcs .mf-g')"; count = "Core.S.inv.filter(Boolean).length"

    if 'bundle' in GRP:
        await start(); await rest(); await ev("Core.MERCH.ids=['barter']")
        async def setb(k, q):
            await ev(f"(()=>{{const S=Core.S;Core.seed(9);Core.test.merchant?0:0;S.inv.fill(null);S.inv[0]={{kind:'t'}};S.mc=S.mc&&S.mc.id==='barter'?S.mc:null;if(!S.mc){{Core.MERCH.p=1;S.mcMet=[];}}}})()")
            if not await ev("!!Core.S.mc"): await ev("(()=>{const S=Core.S;S.mc={id:'barter',seen:1,want:'p2',g:[0,1].map(i=>({k:'p',id:['net','leaf'][i]||'heat',g:0,n:1,v:150})).concat([{k:'i',id:'stone',n:3,v:225},{k:'i',id:'flare',n:1,v:800}])};for(const o of S.mc.g)if(o.k==='p'&&!Core.PARTS[o.id])o.id='heat'})()")
            await ev(f"(()=>{{const S=Core.S;S.mc.b={{kind:'{k}',q:{q},item:{IT[k][q]},v:600}};S.invDirty=true}})()"); await wait(250)
            await tap('#prepBar .wr-mc', 300); await tap('[data-mcg="b"]', 150); await tap('[data-mci="0"]', 600)
        for k in IT:
            for q in range(3):
                if SHEET and (k, q) != ('jingle', 2) and (k, q) != ('lump', 0): continue
                await setb(k, q); y0 = await box('[data-act=mcGo]'); cl = await box('.mcs')
                if RMO: await tap('[data-act=mcGo]', 60); check(not await ev(mfg) and await ev("Core.S.mc.b.done===1&&!!document.querySelector('.mcg.bd .mc-got')"), f'{th}: 움직임 줄이기: 보자기 {k}{q} 결과만')
                else:
                    await strip(f'bundle_{k}{q}', lambda: click('mcGo'), 26, cl)
                    check(await ev(f"{count}===1&&!document.querySelector('.mf-fl')&&!document.querySelector('.mf-in')&&!!document.querySelector('.mcg.bd .mc-got')") and await box('[data-act=mcGo]') == y0, f'{th}: 보자기 {k}{q}: 물건 하나, 버튼 자리 그대로')
                await tap('[data-act=mcNo]', 400)
        if not RMO and not SHEET:
            await setb('heavy', 2); await tap('[data-act=mcGo]', 120); check(await ev(f"{mfg}&&{count}===1&&Core.S.inv.some(o=>o&&o.id==='sbox'&&o.n===3)"), f'{th}: 푸는 동안 이미 물건이 들어와 있음')
            await wait(150); await g.touchscreen.tap(W / 2, H - 30); await wait(120); a = await ev(mfg); await wait(500); await g.touchscreen.tap(W / 2, H - 30); await wait(500); check(a and not await ev(mfg) and await ev(f"__game.mode==='play'&&!!document.querySelector('.modal.mc.bt')&&{count}===1"), f'{th}: 두 번 눌러 건너뜀, 아래 버튼은 안 눌림'); await tap('[data-act=mcNo]', 400)
            await setb('lump', 2); await tap('[data-act=mcGo]', 200); await tap('[data-act=mcNo]', 300); check(await ev(f"!document.querySelector('.modal.mc')&&{count}===1&&Core.S.inv.some(o=>o&&o.id==='light')&&Core.S.mc.b.done===1"), f'{th}: 푸는 중에 닫아도 물건은 하나 그대로')
            await setb('jingle', 1); await tap('[data-act=mcGo]', 200); await reload(); check(await ev(f"{count}===1&&Core.S.inv.some(o=>o&&o.id==='pouch'&&o.n===8)&&Core.S.mc.b.done===1"), f'{th}: 푸는 중에 다시 열어도 하나 그대로')
            await setb('jingle', 2); await tap('[data-act=mcGo]', 200); await ev("document.querySelector('#pauseBtn').click()"); a = await ev(f"__game.mode==='play'&&{mfg}"); await ev("window.dispatchEvent(new PopStateEvent('popstate'))"); await wait(300); check(a and await ev(f"__game.mode==='pause'&&!{mfg}&&{count}===1"), f'{th}: 푸는 중에는 다른 버튼이 안 눌리고, 뒤로 가기는 일시정지')
            await tap('[data-act=resume]', 400); check(await ev(f"!!document.querySelector('.mcg.bd .mc-got')&&{count}===1"), f'{th}: 이어서 하면 결과가 보이는 창')

    if 'jar' in GRP or 'twin' in GRP:
        await start(); await rest()
        async def give(js): await ev(f"(()=>{{const S=Core.S;S.mc=null;S.chOff=null;S.inv.fill(null);S.drops=[];{js};S.invDirty=true}})()"); await wait(250)
        async def use(i, sel=None):
            await tap(f'[data-inv="{i}"]', 200)
            if not await ev("!!document.querySelector('[data-act=useItem]')"): await tap(f'[data-inv="{i}"]', 200)   # 앞의 물건이 골라져 있었음
            await tap('[data-act=useItem]', 550)
            if sel: await tap(f"[data-aqs='{sel}']", 250)
    if 'jar' in GRP:
        seeds = {0: 1, 1: 4, 2: 1, 3: 1, 4: 2}
        for k in ([4] if SHEET else range(5)):
            await give(f"S.inv[6]={{kind:'i',id:'jar',g:1,n:1,lv:{k}}};Core.seed({seeds[k]})"); await use(6)
            if RMO: await tap('[data-act=aqOk]', 80); check(not await ev(vlt) and await ev(f"{count}===1&&!!document.querySelector('.boxr')"), f'{th}: 움직임 줄이기: 항아리 {k} 결과만'); await tap('[data-act=boxNo]')
            else: await strip(f'jar{k}', lambda: click('aqOk'), 27, z=3); check(not await ev(vlt) and await ev(f"{count}===1&&!Core.S.inv.some(o=>o&&o.id==='jar')&&!document.querySelector('.cell.incoming')&&!!document.querySelector('#fInfo')&&!document.querySelector('.boxr')"), f'{th}: 항아리 {k}단계: 하나만 들어오고 설명이 뜸')
        if not RMO and not SHEET:
            await give("S.inv[6]={kind:'i',id:'jar',g:1,n:1,lv:3}"); await use(6); await tap('[data-act=aqOk]', 60); await wait(280); await g.touchscreen.tap(W / 2, H / 2); await wait(420); await g.touchscreen.tap(W / 2, H / 2); await wait(600); check(not await ev(vlt) and await ev(f"{count}===1"), f'{th}: 항아리: 두 번 눌러 건너뜀')
            await give("S.inv[6]={kind:'i',id:'jar',g:1,n:1,lv:4}"); await use(6); await tap('[data-act=aqOk]', 400); it = await ev("JSON.stringify(Core.S.inv)"); await reload(); check(await ev("JSON.stringify(Core.S.inv)") == it and await ev(count) == 1, f'{th}: 항아리: 여는 중에 다시 열어도 그대로')
            await give("S.inv[6]={kind:'i',id:'jar',g:1,n:1,lv:1};S.inv[2]={kind:'i',id:'stone',g:0,n:5};S.inv[3]={kind:'i',id:'pouch',g:0,blk:1,n:5}"); await use(6); await tap('[data-act=aqOk]', 2600); check(await ev("Core.S.inv.every(o=>!o||o.id!=='jar')&&!document.querySelector('.cell.incoming')"), f'{th}: 항아리: 쌓인 물건에 더해져도 칸이 보임')
    if 'twin' in GRP:
        await give("S.inv[7]={kind:'i',id:'twin',g:1,n:1};S.inv[3]={kind:'p',id:'heat',g:3}"); await use(7, '3')
        cp = "Core.S.inv.filter(o=>o&&o.id==='heat'&&o.cp).length===1&&Core.S.inv.filter(o=>o&&o.id==='heat').length===2&&Core.S.inv[7].cp===1"
        if RMO: await tap('[data-act=aqOk]', 80); check(not await ev(vlt) and await ev(cp), f'{th}: 움직임 줄이기: 거울 결과만')
        else:
            await strip('twin', lambda: click('aqOk'), 27, z=3); check(not await ev(vlt) and await ev(cp + "&&/복제/.test(document.querySelector('#toast').innerText)&&!!document.querySelector('[data-inv=\"7\"] .flm')"), f'{th}: 거울: 복제품 하나, 금 표식')
            if not SHEET:
                await give("S.inv[7]={kind:'i',id:'twin',g:1,n:1};S.slots[1].parts[0]={id:'light',g:1};S.slotDirty=true"); await use(7, '{"k":1,"p":0}'); await strip('twin_slot', lambda: click('aqOk'), 27, z=3); check(await ev("Core.S.inv[7].cp===1&&Core.S.slots[1].parts[0].id==='light'"), f'{th}: 무기에 단 파츠를 복제: 단 것은 그대로')
                await give("S.inv[7]={kind:'i',id:'twin',g:1,n:1};S.inv[3]={kind:'p',id:'heat',g:3}"); await use(7, '3'); await tap('[data-act=aqOk]', 500); await reload(); check(await ev(cp), f'{th}: 거울: 도중에 다시 열어도 하나')

    if 'smith' in GRP:
        await start(); await rest()
        async def sm(k, extra=''):
            await ev(SMS); await ev(f"(()=>{{const S=Core.S;{extra};S.mc={{id:'smith',seen:1,jobs:['{k}'],done:'',pend:null}};S.invDirty=true;S.slotDirty=true}})()"); await wait(250)
            await tap('#prepBar .wr-mc', 300); await tap(f'[data-smj={k}]', 150)
            for t in SMT[k] if not extra else ['[data-sma="0|1"]', '[data-sma="1|0"]']: await tap(t, 150)
            if k == 'part': await tap('[data-act=smGo]', 700); await tap('[data-smo="1"]', 200)
            return 'smPick' if k == 'part' else 'smGo'
        done = {'skill': "!Object.keys(Core.S.slots[0].sk).length", 'form': "Core.S.slots[0].form===1", 'aup': "Core.S.slots[0].augs[0].g===1", 'aswap': "Core.S.slots[0].augs[1].id==='a_crit'&&Core.S.slots[1].augs[0].id==='a_rate'", 'gamble': "Core.S.slots[0].augs[0].g===2&&Core.S.slots[0].augs[0].id!=='a_dmg'", 'part': "Core.S.inv[5]&&Core.S.inv[5].id!=='light'"}
        for k in SMT:
            act = await sm(k); y0 = await box(f'[data-act={act}]')
            async def back():
                if await ev("!!document.querySelector('[data-act=skClose]')"): await wait(450); await tap('[data-act=skClose]', 450)
                await wait(200); await tap('[data-act=mcNo]', 400)
            if RMO: await tap(f'[data-act={act}]', 80); check(not await ev(mfg) and await ev(done[k]), f'{th}: 움직임 줄이기: 장인 {k} 결과만'); await back(); continue
            await strip(f'smith_{k}', lambda: click(act), 26 if k == 'gamble' else 18, await box('.mcs')); sk = k in ('skill', 'form')
            check(await ev(done[k]) and await ev("Core.S.gold===2700&&!!Core.S.mc.done") and await ev("!!document.querySelector('.modal.skm')") == sk and not await ev(mfg), f'{th}: 장인 {k}: 결과와 재화, 스킬 창 {"이어서 뜸" if sk else "없음"}')
            if not sk: y = await box('.modal.mc .acts .btn'); check(y['y'] == y0['y'], f'{th}: 장인 {k}: 버튼 자리 그대로')
            await back()
            if SHEET: continue
            act = await sm(k); await ev(f"document.querySelector('[data-act={act}]').click();document.querySelector('[data-act={act}]').click()"); await wait(200); check(await ev(mfg) and await ev(done[k]) and await ev("Core.S.gold===2700"), f'{th}: 장인 {k}: 두 번 눌러도 한 번, 결과는 이미 정해짐')
            await tap('[data-act=mcNo]', 300); check(await ev("!document.querySelector('.modal')") and await ev(done[k]), f'{th}: 장인 {k}: 도중에 닫음')
        if not RMO and not SHEET:
            act = await sm('aswap', "S.slots[1].augs=[null,null,null]"); await strip('smith_aswap_empty', lambda: click(act), 18, await box('.mcs')); check(await ev("Core.S.slots[0].augs[1]===null&&Core.S.slots[1].augs[0].id==='a_rate'"), f'{th}: 장인: 빈 칸으로 옮기기'); await wait(200); await tap('[data-act=mcNo]', 400)
            act = await sm('gamble'); await tap(f'[data-act={act}]', 500); await g.touchscreen.tap(W / 2, H - 60); await wait(300); a = await ev(mfg); await g.touchscreen.tap(W / 2, H - 60); await wait(500); check(a and not await ev(mfg) and await ev("/오늘 작업은 끝났습니다/.test(document.querySelector('.modal.mc').innerText)"), f'{th}: 장인: 두 번 눌러 건너뛰면 결과 창'); await tap('[data-act=mcNo]', 300)
            act = await sm('gamble'); await tap(f'[data-act={act}]', 400); au = await ev("JSON.stringify(Core.S.slots[0].augs)"); await reload(); check(await ev("JSON.stringify(Core.S.slots[0].augs)") == au and await ev("Core.S.mc.done==='gamble'&&Core.S.gold===2700"), f'{th}: 장인: 도중에 다시 열어도 같은 결과')

    if 'field' in GRP:
        await start(); fr = await box('#fieldWrap'); cl = {'x': 0, 'y': fr['y'] + fr['height'] * .4, 'width': W, 'height': fr['height'] * .6 + 50}
        base = "const S=Core.S;S.prep.rdy=0;S.inv.fill(null);S.fa=null;S.fx.length=0;S.enemies=[];S.wave.sT=1e9;S.wave.rate=0;S.wave.bq=[];S.spawnAcc=-1e9;S.hp=S.maxHp;S.slots.forEach(w=>w.cd=1e9)"
        for lv in ([[3]] if SHEET else [[0], [4], [1, 3]]):
            await ev(f"(()=>{{{base};{lv}.forEach((l,i)=>S.inv[6+i]={{kind:'i',id:'jar',g:1,n:1,lv:l}});Core.spawn('basic',3).speed=0;const e=Core.spawn('basic',1);e.y=Core.H-3;e.hp=e.maxHp=1e15}})()")
            nm = 'break' + ''.join(map(str, lv))
            if RMO: await wait(400); await g.screenshot(path=str(OUT/f'{th}_{W}_rm_{nm}.png'))
            else: await strip(nm, "0", 20, cl, 64)
            check(await ev("!Core.S.inv.some(o=>o&&o.id==='jar')&&/항아리/.test(document.querySelector('#toast').innerText)&&Core.S.prep.phase==='wave'"), f'{th}: 기지가 맞아 항아리가 깨짐 {lv}')
        for ty in (['charge'] if SHEET else ['giant', 'charge', 'split', 'summon']):
            await ev(f"(()=>{{{base};const e=Core.spawn('basic',2);e.y=60;e.hp=e.maxHp=1e15;e.speed=0;S.inv[6]={{kind:'i',id:'egg',g:2,n:1,t:3}}}})()")
            go = f"(()=>{{Core.useItem(6);const a=Core.S.fa.al[0],E=Core.ANT.egg.ty['{ty}'];Object.assign(a,{{ty:'{ty}',r:E.r,sp:E.sp}})}})()"; kill = "(()=>{const S=Core.S;if(!S.fa)return;for(const a of S.fa.al)a.hp=1e-3;const a=S.fa.al[0];Core.spawn('basic',2,a.x,a.y-10).speed=0})()"
            if RMO: await ev(go); await wait(450); await g.screenshot(path=str(OUT/f'{th}_{W}_rm_egg_{ty}.png')); check(await ev("!!Core.S.fa"), f'{th}: 움직임 줄이기: {ty} 부화')
            else: await strip(f'egg_{ty}', go, 25, cl, mid={15: kill})
        if not RMO and not SHEET:   # 조작을 막지 않음
            await ev(f"(()=>{{{base};S.inv[6]={{kind:'i',id:'egg',g:2,n:1,t:3}};S.inv[7]={{kind:'i',id:'jar',g:1,n:1,lv:2}};const q=Core.spawn('basic',2);q.y=60;q.speed=0;q.hp=1e15;Core.useItem(6);const e=Core.spawn('basic',1);e.y=Core.H-3}})()"); await wait(150); await tap('#weapons [data-slot="1"]', 100); check(await ev("!!document.querySelector('.slot.sel')&&!!Core.S.fa"), f'{th}: 부화·깨짐 중에도 무기 칸이 눌림')
    check(not errs, f'{th}: 페이지 오류 {errs[:3]}'); await b.close()

def sheet():   # 한눈 그림: 줄마다 연출 하나, 왼쪽에서 오른쪽으로 시간 순서
    Z = 780
    def row(name, idx, crop=None, h=None):
        L = [keep[name][i] for i in idx]; L = [x.crop(crop(x)) if crop else x for x in L]; r = h / L[0].height; return [x.resize((round(x.width * r), h), Image.LANCZOS) for x in L]
    veil = lambda x: (90, int(x.height * .22), x.width - 90, int(x.height * .72)); fld = lambda x: (0, int(x.height * .32), int(x.width * .78), x.height - 96); fl2 = lambda x: (int(x.width * .18), int(x.height * .28), int(x.width * .82), x.height - 96)
    P = [[row('bundle_jingle2', [0, 2, 7, 11, 12, 15], h=336), row('bundle_lump0', [2, 5, 6, 7, 9, 11], h=336), row('jar4', [1, 4, 8, 11, 12, 16], veil, 560), row('break3', [2, 3, 4, 5, 6, 8], fld, 430)],
         [row('twin', [2, 5, 8, 10, 13, 18], veil, 560), row('smith_gamble', [1, 3, 6, 10, 14, 17], h=336), row('smith_form', [2, 3, 8, 9, 10, 12], h=336), row('smith_skill', [2, 4, 6, 8, 9, 12], h=336), row('egg_charge', [1, 4, 8, 10, 12, 18], fl2, 430)]]
    D = ROOT/'dist/merchant'; D.mkdir(parents=True, exist_ok=True)
    for k, R in enumerate(P):
        gap = 14; w = max(sum(x.width + gap for x in r) for r in R) + gap; h = sum(r[0].height + gap for r in R) + gap; o = Image.new('RGB', (w, h), (112, 120, 134)); y = gap
        for r in R:
            x = (w - sum(q.width + gap for q in r) + gap) // 2
            for q in r: o.paste(q, (x, y)); x += q.width + gap
            y += r[0].height + gap
        f = D/f'fx_sheet_{k + 1}.png'; o.save(f); print('    ', f.relative_to(ROOT), o.size)

async def main():
    async with async_playwright() as pw:
        for th in THEMES: await run(pw, th)
    if SHEET: sheet()
    print('FAIL', len(fails)) if fails else print('모두 통과'); sys.exit(1 if fails else 0)
asyncio.run(main())
