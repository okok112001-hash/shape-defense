"""도전 보상 장면(T75)의 캡처와 검사. 보상 카드를 정해 놓고 연다.
   실행 (먼저 python build.py): python tests/card_shots.py [테마,…=paper] [가로 세로=390 760] [보기,…]
   보기: still(펼친 부채·셋 고른 뒤, 기본) intro(등장, 늦춤) q0 q1 q2 q3(그 등급을 뒤집는 연출, 늦춤) out(받기) four(4장) rm(움직임 줄이기) check(누름 검사)
   결과: dist/card/<테마>_<보기>.png"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT/'dist/card'; OUT.mkdir(parents=True, exist_ok=True)
A = sys.argv[1:]; NUM = [int(a) for a in A if a.isdigit()]; VW, VH = NUM if len(NUM) == 2 else (390, 760)
W = [a for a in A if not a.isdigit()]; NAMES = {'still', 'intro', 'q0', 'q1', 'q2', 'q3', 'out', 'four', 'rm', 'check'}
VS = [v for a in W for v in a.split(',') if v in NAMES] or ['still']; TH = next((a for a in W if a.split(',')[0] not in NAMES), 'paper').split(',')
CARDS = """[{k:'g',q:0,v:400},{k:'i',q:1,items:[{kind:'i',id:'safe',g:1}]},{k:'i',q:0,items:[{kind:'i',id:'pbox',g:0,n:3}]},{k:'i',q:2,items:[{kind:'i',id:'reaug',g:2}]},{k:'i',q:0,items:[{kind:'i',id:'stone',g:0,n:2}]},
 {k:'i',q:0,items:[{kind:'i',id:'pouch',g:0,n:4}]},{k:'p',q:3,items:[PART]},{k:'g',q:1,v:800},{k:'i',q:2,items:[{kind:'i',id:'wanted',g:2}]},{k:'i',q:1,items:[{kind:'i',id:'sbox',g:1,n:2}]}]"""
OPEN = "(p)=>{const S=Core.S,PART={kind:'p',id:p,g:3};S.chOff=null;S.shop&&(S.shop.seen=1);S.chRw={cards:" + CARDS + ",picked:[],done:false}}"
PICK = {'q0': 4, 'q1': 1, 'q2': 3, 'q3': 6}
SEQ = {'q0': [80, 170, 260, 340, 430, 560, 700, 800, 900, 1000], 'q1': [120, 260, 330, 460, 600, 730, 800, 900, 1100, 1300, 1500], 'q2': [260, 420, 600, 760, 1000, 1300, 1395, 1420, 1470, 1560, 1700, 1950, 2300, 2650],
       'q3': [250, 500, 760, 1100, 1420, 1700, 2100, 2500, 2660, 2695, 2730, 2790, 2880, 3000, 3250, 3700, 4300, 4650, 4850]}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []; bad = []
        for th in TH:
            for v in VS:
                c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if v == 'rm' else 'no-preference')
                pg = await c.new_page(); ev = pg.evaluate; pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1')")
                await pg.goto((ROOT/'next/index.html').as_uri()); await pg.wait_for_timeout(400)
                await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
                await pg.click('[data-act=pickRnd]'); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(300)
                await ev("(()=>{const S=Core.S,w=S.wave;S.cheat.god=true;S.prep.rdy=0;S.wt=w.t0+95;w.bq=[];S.pendingBoss=null;S.enemies=[]})()"); await pg.wait_for_timeout(2600)
                if v == 'four': await ev("(()=>{const S=Core.S;S.base.parts[0]={kind:'p',id:'sigil',g:3};S.base._s=null})()")   # 도전자의 인장: 한 장 더
                ims = []; sp = 1
                async def shot(n=None):
                    f = OUT/'_f.png'; await pg.screenshot(path=str(f)); im = Image.open(f).convert('RGB'); ims.append(im.copy())
                async def slow(k): await ev("(k)=>{const o=performance.now.bind(performance),b=o();performance.now=()=>b+(o()-b)*k;const st=window.setTimeout.bind(window);window.setTimeout=(f,t,...r)=>st(f,(t||0)/k,...r);const f=()=>{for(const a of document.getAnimations())if(a.playbackRate!==k)a.playbackRate=k;requestAnimationFrame(f)};f()}", k)
                async def at(t0, t): await pg.wait_for_function(f"performance.now()-{t0}>={t}", polling=5, timeout=180000)
                if v == 'intro': await slow(.1)
                await ev(OPEN, await ev("Object.keys(Core.PARTS).find(k=>Core.PARTS[k].sp==='chal')")); await pg.wait_for_selector('.dwr')
                if v == 'intro':
                    t0 = await ev('performance.now()')
                    for t in [60, 330, 520, 700, 850, 930, 1050, 1130, 1230, 1330, 1450, 1650, 1900, 2200]: await at(t0, t); await shot()
                else: await pg.wait_for_timeout(2100)
                if v[0] == 'q':
                    await slow(.1); await pg.tap(f'[data-chc="{PICK[v]}"]'); t0 = await ev('performance.now()')
                    for t in SEQ[v]: await at(t0, t/.6); await shot()
                if v == 'check':       # 연타, 건너뛰기, 내려가는 중에 다음 카드, 뒤집는 중 일시정지
                    st = lambda: ev("JSON.stringify([Core.S.chRw.picked,Core.S.chRw.done,document.querySelectorAll('.dw-s').length])")
                    async def t(sel): await pg.evaluate("(q)=>{const e=document.querySelector(q),r=e.getBoundingClientRect();window.__p=[r.left+r.width/2,r.top+r.height/2]}", sel); await pg.touchscreen.tap(*(await ev('window.__p')))
                    async def ok(n, x, want): x = await x; g = x == want; print(th, 'ok ' if g else 'BAD', n, x); g or bad.append((th, n, x))
                    await t('[data-chc="6"]'); await t('[data-chc="0"]'); await t('[data-chc="9"]'); await ok('뒤집는 동안 다른 카드는 안 눌림', st(), '[[6],false,0]')
                    await pg.wait_for_timeout(700); await t('h2'); await pg.wait_for_timeout(450); await ok('누르면 바로 터짐 (전설이면 뿔이 부러짐)', ev("document.querySelector('.dw-ht.r > g').dataset.x||''"), '1')
                    await pg.wait_for_timeout(350); await t('h2'); await pg.wait_for_timeout(150); await t('[data-chc="0"]'); await ok('내려가는 중에 다음 카드', st(), '[[6,0],false,0]')
                    await pg.wait_for_timeout(500); await ev("history.back()"); await pg.wait_for_timeout(200); await ok('뒤집는 중 일시정지', ev("document.querySelector('#cx').hidden+' '+!!document.querySelector('.dwr')"), 'true false')
                    await pg.tap('[data-act=resume]'); await pg.wait_for_timeout(500); await ok('돌아오면 고른 카드가 진열대에, 뿔은 둘 다 부러짐', ev("document.querySelectorAll('.dw-s').length+' '+document.querySelectorAll('.dw-ht.r').length+' '+getComputedStyle(document.querySelector('.dw-ht > g')).opacity+' '+document.querySelector('.dwr').className"), '2 0 0 dwr chrw'); await shot()
                    await t('[data-chc="4"]'); await pg.wait_for_selector('[data-act=chRwOk]:not([disabled])', timeout=9000); await pg.wait_for_timeout(1300); await ok('다 고름', st(), '[[6,0,4],true,3]')
                    await t('[data-chc="8"]'); await ok('못 고른 카드의 글', ev("document.querySelector('.dw-i b').textContent+Core.S.chRw.picked.length"), '보스 수배서3'); await t('[data-dws="6"]'); await ok('진열대 카드의 글', ev("document.querySelector('.dw-i b').className"), 'q3')
                    await t('[data-act=chRwOk]'); await pg.wait_for_timeout(900); await ok('받으면 창과 날던 카드가 사라짐', ev("document.querySelectorAll('.dwr,.dw-fly').length+' '+document.querySelector('#overlay').hidden+' '+Core.S.chRw.shut"), '0 true 1'); await shot()
                if v in ('still', 'four', 'rm', 'out'):
                    if v == 'still': await shot()
                    for i in [4, 3, 6, 1][:4 if v == 'four' else 3]:
                        await pg.tap(f'[data-chc="{i}"]'); await pg.wait_for_function("document.querySelector('#cx').hidden", timeout=20000); await pg.wait_for_timeout(450)
                        if v == 'still' and i == 4: await shot()
                    await pg.wait_for_selector('[data-act=chRwOk]:not([disabled])'); await pg.wait_for_timeout(1500); await shot()
                    if v == 'still': await pg.tap('[data-chc="8"]'); await pg.wait_for_timeout(300); await shot()
                    if v == 'out':
                        await slow(.15); await pg.tap('[data-act=chRwOk]'); t0 = await ev('performance.now()')
                        for t in [90, 200, 320, 440, 560, 720]: await at(t0, t); await shot()
                    # 글과 버튼이 겹치거나 넘치지 않는다
                    if v != 'out':
                        r = await ev("(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(),i=q('.dw-i'),b=q('[data-act=chRwOk]'),t=q('.dw-s'),n=[...document.querySelectorAll('.dw-s .cn')].filter(e=>e.scrollHeight>e.clientHeight+1).map(e=>e.textContent);return [Math.round(b.top-i.bottom),Math.round(i.top-t.bottom),innerHeight-b.bottom,n]})()")
                        ok = r[0] >= 0 and r[1] >= 0 and r[2] >= 0 and not r[3]; print(th, v, 'ok ' if ok else 'BAD', '글-버튼·카드-글·아래 여백·넘친 이름', r); ok or bad.append((th, v, r))
                n = len(ims); cols = min(n, 7); rows = (n+cols-1)//cols; k = 1 if n > 4 else 2; sh = Image.new('RGB', (cols*(VW*k+4), rows*(VH*k+4)), 'gray')
                for j, im in enumerate(ims): sh.paste(im.resize((VW*k, VH*k)) if k == 1 else im, ((j%cols)*(VW*k+4), (j//cols)*(VH*k+4)))
                sh.save(OUT/f'{th}_{v}.png'); await c.close()
        print('bad', bad, 'errs', errs); await b.close()
asyncio.run(main())
