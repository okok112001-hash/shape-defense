"""용해로 탭의 등급으로 골라 분해(T73d, ui meltRow·meltBtn)와 설명 칸(T76, fmShow), 금고 이어 열기와 결과 창에서 용해로로 갔다 오기(boxResHtml·boxRet)를 실제로 눌러 보고 찍는다.
   실행 (먼저 python build.py): python tests/cut_shots.py [테마,…=paper] [가로 세로=360 640] [rm]
   결과: dist/cut/<테마>_<가로>x<세로>[_rm]_{fur,box}.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT/'dist/cut'; OUT.mkdir(parents=True, exist_ok=True)
A = sys.argv[1:]; RM = 'rm' in A; A = [x for x in A if x != 'rm']
THEMES = (A[0] if A else 'paper').split(','); VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (360, 640)
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.enemies=[]})()"
BTN = "JSON.stringify([...document.querySelectorAll('#overlay .modal .btn, #overlay .mg-b, #overlay .modal')].filter(b=>!b.closest('.scn')&&b.dataset.act!=='meltBulk').map(b=>{const r=b.getBoundingClientRect();return [b.dataset.act||b.dataset.mg||'창',Math.round(r.left),Math.round(r.top),Math.round(r.width)]}))"
FIT = "(()=>{const m=document.querySelector('#overlay .modal'),r=m.getBoundingClientRect(),o=[...m.querySelectorAll('.btn,.mg-b,.mg-s small,.fl,.fd,.bx-c small,.fm-n,h2,.wbt small')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline').map(e=>e.className+':'+e.innerText);return [r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,o,Math.max(0,m.scrollHeight-m.clientHeight)]})()"
SMALL = "[...document.querySelectorAll('#overlay .modal .btn,#overlay .mg-b')].filter(b=>!b.closest('.scn')&&(b.offsetHeight<40||b.offsetWidth<44)).map(b=>b.innerText)"
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for th in THEMES:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
            g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); ev = g.evaluate; ims = []
            await g.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
            await g.goto((ROOT/'next/index.html').as_uri()); await g.wait_for_timeout(500)
            async def tap(s, ms=150): await g.tap(s); await g.wait_for_timeout(ms)
            async def shot(): f = OUT/f'_{th}.png'; await g.screenshot(path=str(f)); ims.append(Image.open(f).convert('RGB')); f.unlink()
            async def fit(nm): f, s = await ev(FIT), await ev(SMALL); check(f[0] and not f[1] and f[2] <= 1 and not s, f'{th}: {nm}: 화면 안, 넘침 없음 {f} {s}')
            async def inv(L, extra=''): await ev(f"(()=>{{const S=Core.S,P=(id,g,x)=>Object.assign({{kind:'p',id,g}},x),B=(id,n)=>({{kind:'i',id,g:0,n}});S.chOff=null;S.mc=null;S.inv.fill(null);[{L}].forEach((o,i)=>S.inv[i]=o||null);{extra};S.invDirty=true}})()"); await g.wait_for_timeout(200)
            sel = lambda: ev("[...document.querySelectorAll('#overlay .cell.msel')].map(e=>+e.dataset.inv)")
            txt = lambda q: ev(f"(document.querySelector('{q}')||{{innerText:''}}).innerText.replace(/\\s+/g,' ')")
            async def toast(): return await ev("document.querySelector('#toast.show')?document.querySelector('#toast').innerText:''")
            def sheet(nm):
                s = Image.new('RGB', (len(ims) * (VW + 6), VH), 'gray')
                for i, x in enumerate(ims): s.paste(x.resize((VW, VH), Image.LANCZOS), (i * (VW + 6), 0))
                f = f"{th}_{VW}x{VH}{'_rm' if RM else ''}_{nm}"; s.save(OUT/f'{f}.png')
                for i, x in enumerate(ims): x.save(OUT/f'{f}_{i}.png')
                ims.clear()
            for s in ('start', 'pickRnd', 'pickGo'): await tap(f'[data-act={s}]', 400)
            await g.wait_for_timeout(400); await ev("Core.S.bossN=2"); await ev(END); await g.wait_for_timeout(2800)
            # ---- 용해로: 15칸 가득 (일반 5, 희귀 3, 영웅 2, 전설 2(하나는 보스), 복제품, 아이템)
            await inv("P('heat',0),P('light',0),P('heat',1),P('light',2),P('heat',3),P('cryst',3),P('heat',0,{cp:1,fl:99}),P('light',0),P('heat',1),B('pbox',3),P('heat',2),P('light',0),P('heat',0),P('light',1),B('stone',4)", "S.melt=30")
            bossid = await ev("Core.PARTS.cryst&&Core.PARTS.cryst.sp"); check(bossid == 'boss', '검사용 보스 파츠')
            await tap('#forgeBtn', 300); await tap('[data-ft=m]', 300); await fit('용해로'); pos = await ev(BTN); await shot()
            check(await ev("document.querySelector('.mg-b.to').dataset.mg") == '0' and await sel() == [] and '일반까지 5개' in await txt('[data-act=meltSel]'), f'{th}: 처음은 일반까지, 고른 것 없음')
            check(await ev("[...document.querySelectorAll('.fgm > .btn, .fgm .mg .btn')].map(b=>b.dataset.act).join()") == 'meltSel,meltBulk,craft', f'{th}: 버튼은 선택·분해(와 제조)')
            await tap('[data-act=meltBulk]'); check(await ev("Core.S.melt") == 30 and '먼저' in await toast(), f'{th}: 안 고르고 분해: 알림만')
            await tap('[data-act=meltSel]'); check(await sel() == [0, 1, 7, 11, 12], f'{th}: 일반만 골라짐 {await sel()}'); await shot()
            check('해제' in await txt('[data-act=meltSel]'), f'{th}: 다시 누르면 해제'); await tap('[data-act=meltSel]'); check(await sel() == [], f'{th}: 해제')
            await tap('[data-mg="3"]'); check(await sel() == [], f'{th}: 범위만 바꾸면 고른 것은 그대로'); await tap('[data-act=meltSel]'); s3 = await sel()
            check(s3 == [0, 1, 2, 3, 4, 7, 8, 10, 11, 12, 13] and '보스' in await toast(), f'{th}: 전설까지: 보스 파츠와 복제품은 빠짐 {s3}'); t = await txt('[data-act=meltBulk]'); check('영웅 2개' in t and '전설 1개' in t, f'{th}: 버튼에 영웅·전설 수 [{t}]'); await fit('용해로 전설까지'); await shot()
            await tap('[data-act=meltBulk]'); check(await ev("Core.S.melt") == 30 and '정말' in await txt('[data-act=meltBulk]'), f'{th}: 영웅 이상은 한 번 더'); await fit('용해로 확인'); await shot(); check(await ev(BTN) == pos, f'{th}: 버튼 자리 그대로')
            await tap('[data-mg="1"]'); check('정말' not in await txt('[data-act=meltBulk]') and await sel() == s3, f'{th}: 다른 것을 누르면 확인이 풀림'); await tap('[data-act=meltSel]'); check(await sel() == [0, 1, 2, 7, 8, 11, 12, 13], f'{th}: 희귀까지로 낮춰 다시 고르면 높은 등급은 빠짐')
            await tap('#overlay [data-inv="2"]'); await tap('#overlay [data-inv="5"]'); check(await sel() == [0, 1, 5, 7, 8, 11, 12, 13] and '전설 1개' in await txt('[data-act=meltBulk]'), f'{th}: 하나 빼고 보스 파츠를 직접 고름'); await tap('#overlay [data-inv="5"]')
            v = await ev("[0,1,7,8,11,12,13].reduce((a,i)=>a+Core.meltValue(Core.S.inv[i]),30)"); await tap('[data-act=meltBulk]', 900); check(await ev("Core.S.melt") == v and await ev("[2,3,4,5,6,9,10,14].every(i=>Core.S.inv[i])&&Core.S.inv.filter(Boolean).length===8"), f'{th}: 희귀 이하는 한 번에 분해, 뺀 것은 남음'); check(f'{v} /' in await txt('.fur-t b'), f'{th}: 게이지 숫자 {v}'); check(await ev(BTN) == pos, f'{th}: 분해 뒤에도 버튼 자리 그대로'); await shot()
            # 설명 칸 (T76): 마지막으로 누른 파츠, 방금 제조한 파츠(재련 숙련이면 둘)
            check(await ev("document.querySelector('.fm-n b').innerText===Core.PARTS.cryst.name"), f'{th}: 마지막으로 누른(안 녹은) 파츠의 설명이 남음'); await ev("Core.S.inv[0]={kind:'p',id:'heat',g:0}"); await tap('#overlay [data-inv="0"]'); await tap('[data-act=meltBulk]', 700); check('누르세요' in await txt('.fm-d'), f'{th}: 녹은 파츠의 설명은 사라짐'); await tap('#overlay [data-inv="4"]'); check('전설' in await txt('.fm-d') and await ev("document.querySelector('.fm-n b').innerText===Core.PARTS.heat.name"), f'{th}: 누른 파츠의 설명'); await tap('#overlay [data-inv="4"]'); check(await sel() == [] and '전설' in await txt('.fm-d'), f'{th}: 고른 것을 빼도 설명은 남음'); check(await ev(BTN) == pos, f'{th}: 설명이 떠도 버튼 자리 그대로')
            await ev("Core.S.melt=900;Core.seed(3)"); n0 = await ev("Core.S.inv.filter(Boolean).length"); await tap('[data-act=craft]', 900); made = "document.querySelectorAll('#overlay .cell.made').length"
            check(await ev(f"Core.S.inv.filter(Boolean).length==={n0}+1&&!!document.querySelector('.fm-d.made .fm-t')&&{made}===1&&(()=>{{const p=Core.S.inv[+document.querySelector('.cell.made').dataset.inv];return document.querySelector('.fm-n b').innerText===Core.PARTS[p.id].name}})()") and await toast() == '', f'{th}: 제조하면 나온 파츠의 설명이 그 자리에 남음'); check(await ev(BTN) == pos, f'{th}: 제조 뒤 버튼 자리 그대로'); await fit('제조'); await shot()
            await g.wait_for_timeout(2600); check(await ev("!!document.querySelector('.fm-d.made .fm-t')"), f'{th}: 시간이 지나도 설명이 남음')
            await ev("(()=>{const o=Core.craftPart;Core.craftPart=()=>{Core.craftPart=o;const r=o(),S=Core.S;r.i2=S.inv.indexOf(null);r.item2=S.inv[r.i2]={kind:'p',id:'frost',g:r.item.g};return r}})()"); await tap('[data-act=craft]', 900)
            check(await ev(f"document.querySelectorAll('.fm-p').length===2&&{made}===2"), f'{th}: 둘이 나오면 그림 둘'); await tap('[data-fmk="1"]'); check(await ev("document.querySelector('.fm-n b').innerText===Core.PARTS.frost.name"), f'{th}: 눌러서 둘째 설명'); await fit('제조 둘'); await shot()
            await tap('[data-ft=w]'); await tap('[data-ft=m]'); check(await ev("document.querySelector('.mg-b.to').dataset.mg") == '0', f'{th}: 새로 열면 일반까지로')
            await tap('[data-act=wclose]'); await inv("B('stone',4)"); await tap('#forgeBtn', 300); check('없습니다' in await txt('.fgm .fm-d') and await ev("document.querySelector('[data-act=meltSel]').disabled&&document.querySelector('.fgm [data-act=meltBulk]').classList.contains('off')"), f'{th}: 녹일 것이 없음'); check(await ev(BTN) == pos, f'{th}: 비어 있어도 버튼 자리 그대로'); await shot(); await tap('[data-act=wclose]'); sheet('fur')
            # ---- 금고 이어 열기: 7개, 빈 칸 2개
            res = "document.querySelector('#vlt').hidden&&!!document.querySelector('.boxr')"
            async def opened():
                if not RM: await g.wait_for_timeout(300); await g.touchscreen.tap(VW / 2, VH / 2); await g.wait_for_timeout(1200); await g.touchscreen.tap(VW / 2, VH / 2)   # 두 번 누르면 넘어감
                await g.wait_for_function(res, timeout=9000); await g.wait_for_timeout(450)
            st = lambda: ev("[(Core.S.inv.find(o=>o&&o.id==='pbox')||{n:0}).n,Core.S.inv.filter(o=>!o).length]")
            W = lambda s: ev(f"(()=>{{const w=Core.BOX_W.pbox;w._=w._||w.slice();{s}.forEach((x,i)=>w[i]=x)}})()")
            await W([100, 0, 0, 0]); await inv("B('pbox',7),0,0," + ','.join(["P('light',1)"] * 12), "S.melt=0"); await tap('[data-inv="0"]'); await tap('[data-act=useItem]', 300); await tap('[data-act=pouchOk]', 100); await opened()
            check(await st() == [5, 0] and await ev("document.querySelectorAll('.bx-c').length") == 2, f'{th}: 빈 칸 2개라 2개만'); check(await ev("document.querySelector('[data-act=boxMore]').disabled") and '빈 칸 없음' in await txt('[data-act=boxMore]'), f'{th}: 빈 칸이 없으면 더 열기 꺼짐'); await fit('결과'); pos = await ev(BTN); await shot()
            check(await ev("!document.querySelector('.boxr .mg,.boxr [data-act=meltBulk],.boxr [data-act=boxTog]')&&document.querySelectorAll('[data-act=boxFur]').length===1"), f'{th}: 분해는 없고 용해로로 가는 버튼 하나')
            await tap('[data-act=boxFur]', 300); check(await ev("!!document.querySelector('.fgm')&&!document.querySelector('.boxr')") and '뒤로' in await txt('[data-act=wclose]'), f'{th}: 용해로로, 금고가 남았으면 뒤로'); await shot()
            await tap('[data-act=meltSel]'); await tap('[data-act=meltBulk]', 900); check(await st() == [5, 2] and await ev("Core.S.melt") == 40, f'{th}: 일반 2개 분해, 게이지 40'); await tap('[data-act=wclose]', 450)
            check(await ev("!!document.querySelector('.boxr')&&document.querySelectorAll('.bx-c.gone').length===2&&!document.querySelector('[data-act=boxFur]')") and '2개 더 열기' in await txt('[data-act=boxMore]'), f'{th}: 결과 창으로 돌아와 2개 더 열기'); await fit('돌아온 결과'); await shot()
            await W([0, 100, 0, 0]); await tap('[data-act=boxMore]', 100); await opened(); check(await st() == [3, 0] and await ev("document.querySelectorAll('.bx-c').length===2&&!document.querySelector('.bx-c.gone')"), f'{th}: 이어 열기: 새로 나온 2개만')
            await ev("Core.S.inv[Core.S.inv.findIndex(o=>o&&o.kind==='p')]=null;Core.S.invDirty=true"); await W([0, 0, 0, 100]); await tap('[data-bxi="0"]'); check('1개 더 열기' in await txt('[data-act=boxMore]') and '3개 남음' in await txt('[data-act=boxMore]'), f'{th}: 1개 더 열기'); await tap('[data-act=boxMore]', 100); await opened(); check(await st() == [2, 0] and await ev("document.querySelectorAll('.bx-o').length===1&&document.querySelector('.bx-c').classList.contains('g3')"), f'{th}: 하나만 열어도 결과 창, 앞서 나온 것이 아래에'); check('금고 1개' in await txt('.boxr h2'), f'{th}: 제목은 이번에 연 수'); await fit('앞서 나온 것'); await shot()
            await tap('[data-act=boxFur]', 300); await tap('[data-ft=w]'); check('뒤로' in await txt('[data-act=wclose]'), f'{th}: 다른 탭에서도 뒤로'); await g.touchscreen.tap(VW / 2, 4); await g.wait_for_timeout(450); check(await ev("!!document.querySelector('.boxr')"), f'{th}: 바깥을 눌러도 결과 창으로')
            await W([100, 0, 0, 0]); await inv("B('pbox',2)"); await tap('[data-bxi="0"]'); await tap('[data-act=boxMore]', 100); await opened(); check(await st() == [0, 13] and await ev("!document.querySelector('[data-act=boxMore]')&&!!document.querySelector('[data-act=boxNo]')"), f'{th}: 다 열면 확인만'); await fit('마지막'); await shot()
            await tap('[data-act=boxFur]', 300); check('닫기' in await txt('[data-act=wclose]'), f'{th}: 금고가 없으면 닫기'); await tap('[data-act=wclose]', 300); check(await ev("document.querySelector('#overlay').hidden"), f'{th}: 닫으면 정비로')
            # 15칸짜리: 14개 (목록 넷째 줄), 저마다 설명이 달라도 버튼 자리 그대로
            await W([45, 25, 20, 10]); await inv("B('pbox',14)"); await tap('[data-inv="0"]'); await tap('[data-act=useItem]', 300); await tap('[data-act=pouchOk]', 100); await opened(); await fit('14개'); pos = await ev(BTN); same = True
            for i in range(14): await ev(f"document.querySelector('[data-bxi=\"{i}\"]').click()"); same = same and await ev(BTN) == pos
            over = await ev("(()=>{const o=[];for(const id in Core.PARTS){const D=Core.PARTS[id];if(D.sp)continue;for(let g=D.min||0;g<=(D.max==null?3:D.max);g++){const e=document.createElement('i');Core.S.inv[14]=null;const L=Core.S.inv[0];L.id=id;L.g=g;document.querySelector('[data-bxi=\"0\"]').click();const d=document.querySelector('.bx-d');if(d.scrollHeight>d.clientHeight+1)o.push(id+g+':'+(d.scrollHeight-d.clientHeight))}}return o})()"); print('설명 칸보다 긴 것 (칸 안에서 밀어 봄)', over)
            check(same, f'{th}: 어느 것을 봐도 버튼 자리 그대로'); await shot()
            await g.touchscreen.tap(VW / 2, 4); await g.wait_for_timeout(200); check(await ev("document.querySelector('#overlay').hidden&&Core.S.inv.filter(Boolean).length===14"), f'{th}: 바깥을 누르면 닫힘, 분해 안 됨')
            # 꾸러미 금고: 분해 줄은 없고 더 열기만
            await inv("B('safe',3),0," + ','.join(["P('light',1)"] * 13)); await tap('[data-inv="0"]'); await tap('[data-act=useItem]', 100); await opened(); check(await ev("!document.querySelector('[data-act=boxFur]')&&!!document.querySelector('[data-act=boxMore]')"), f'{th}: 꾸러미 금고: 용해로 버튼 없이 더 열기'); await fit('꾸러미 금고'); await shot(); await tap('[data-act=boxNo]')
            # 보통 하나 열기: 창 없이 칸에
            await inv("B('pbox',1)"); await tap('[data-inv="0"]'); await tap('[data-act=useItem]', 300)
            if not RM: await g.touchscreen.tap(VW / 2, VH / 2); await g.wait_for_timeout(1200); await g.touchscreen.tap(VW / 2, VH / 2)
            await g.wait_for_function("document.querySelector('#vlt').hidden", timeout=9000); await g.wait_for_timeout(300); check(await ev("document.querySelector('#overlay').hidden&&!!document.querySelector('.cell.sel')&&!document.querySelector('.cell.incoming')"), f'{th}: 하나뿐이면 결과 창 없이 칸에 골라짐')
            sheet('box'); await c.close()
        check(not errs, f'페이지 오류 {errs[:3]}'); await b.close()
    print('FAILS', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
