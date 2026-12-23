"""사령 나팔 넋·아군 모습 캡처 (2026-12-08). 적을 비운 전장에 넋(쓰러진 자리 → 레인 바닥)과 아군을 일정하게 띄운다.
   python tests/ally_shots.py [테마] [후보들(쉼표, 예: A,B,C)] [느림 배수] [장수] [간격ms] -> dist/ally/<테마>_<후보>.png (전장을 한 줄로)
   느림 배수 < 1 이면 performance.now 를 늦춰 게임 전체를 늦게 돌린다(넋이 내려오는 모습 확인용)
   후보에 X 를 넣으면 승천(체력을 다 써 사라짐, T32g) 장면: 멈춘 아군 다섯(마지막은 강한 아군)을 한꺼번에 사라지게 하고 차례로 찍는다
   -> dist/ally/<테마>_exit.png (세로로 프레임, 각 줄 왼쪽에 연출이 지난 비율). 예: python tests/ally_shots.py paper X 0.15"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'ally'); TH = sys.argv[1] if len(sys.argv) > 1 else 'paper'
VS = (sys.argv[2] if len(sys.argv) > 2 else 'A,B,C').split(','); SLOW = float(sys.argv[3]) if len(sys.argv) > 3 else 1
NS = int(sys.argv[4]) if len(sys.argv) > 4 else 3; GAP = int(sys.argv[5]) if len(sys.argv) > 5 else 700
def ms(x): return int(x / SLOW)
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True)
        await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
        if SLOW != 1:
            await c.add_init_script(f"(()=>{{const o=performance.now.bind(performance),b=o();performance.now=()=>b+(o()-b)*{SLOW};const r=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>r(t=>f(performance.now()));}})()")
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(ms(600))
        await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(ms(500))
        ev = pg.evaluate
        await ev("""(()=>{const S=Core.S;S.cheat.god=true;
          const w=Core.newWeapon('blaster');w.parts[0]={kind:'p',id:'bugle',g:3};S.slots[2]=w;Core.dirty(w);S.slotDirty=true;if(S.prep&&S.prep.rdy)S.prep.rdy=0.01;})()""")
        await pg.wait_for_timeout(ms(1000))
        await ev(f"""(()=>{{const S=Core.S,cv=document.querySelector('canvas'),H=Math.round(cv.height/cv.width*500),LW=100,ty=['basic','runner','swarm','heavy','basic','runner'];let n=0;
          setInterval(()=>{{S.enemies.length=0;}},30);
          window.__iv=setInterval(()=>{{const w=S.slots[2],st=Core.stats(w),k=n%5,x=(k+0.5)*LW,y=H-Core.BUGLE.y0,big=n%7===3,t=ty[n%6],r=(t==='heavy'?16:t==='basic'?13:12)*(big?1.4:1);
            const ex=40+((n*137)%420),ey=90+((n*71)%220),sw=Core.BUGLE.soul*Math.min(1,Math.hypot(x-ex,y-ey)/Core.BUGLE.soulD);n++;
            S.bullets.push({{x,y,vx:0,vy:-Core.BUGLE.sp,sp:Core.BUGLE.sp,dmg:0,st,hit:[],left:1e4,d0:1e4,c:st.color,r,pierce:1e9,rico:0,split:0,wt:sw,al:{{hp:50,ty:t,r,h0:50,big:big?1:0}}}});
            S.fx.push({{k:'als',d:sw+Core.BUGLE.fade,t:sw+Core.BUGLE.fade,w:sw,x,y,ex,ey,r,c:st.color,big:big?1:0,sd:Math.random()}});}},{ms(650)});
        }})()""")
        await pg.wait_for_timeout(ms(4000))
        for v in [v for v in VS if v != 'X']:
            await ev(f"window.ALLY_V='{v}'")
            fs = []
            for i in range(NS):
                await pg.wait_for_timeout(ms(GAP))
                f = os.path.join(OUT, f'_{TH}_{v}_{i}.png'); await pg.screenshot(path=f); fs.append(f)
            ims = [Image.open(f).crop((0, 80, 780, 1000)) for f in fs]
            sheet = Image.new('RGB', (sum(im.width for im in ims) + 20 * (len(ims) - 1), ims[0].height), 'white'); x = 0
            for im in ims: sheet.paste(im, (x, 0)); x += im.width + 20
            sp = os.path.join(OUT, f'{TH}_{v}{"_slow" if SLOW != 1 else ""}.png'); sheet.save(sp); print(sp)
        # 가까이: 움직이지 않는 아군 다섯(네모·삼각·마름모·육각·강한 네모)을 한 줄로 세워 꼬리만 본다
        await ev("""(()=>{const S=Core.S,cv=document.querySelector('canvas'),H=Math.round(cv.height/cv.width*500);clearInterval(window.__iv);S.bullets.length=0;S.fx.length=0;
          const st=Core.stats(S.slots[2]);[['basic',13,0],['runner',12,0],['swarm',12,0],['heavy',16,0],['basic',18,1]].forEach(([t,r,big],k)=>
            S.bullets.push({x:(k+0.5)*100,y:H*0.35,vx:0,vy:0,sp:170,dmg:0,st,hit:[],left:1e4,d0:1e4+300,c:st.color,r,pierce:1e9,rico:0,split:0,al:{hp:50,ty:t,r,h0:50,big}}));})()""")
        fs = []
        for i in range(3):
            await pg.wait_for_timeout(ms(400))
            box = await ev("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()")
            f = os.path.join(OUT, f'_{TH}_zoom_{i}.png'); await pg.screenshot(path=f, clip={'x': box[0], 'y': box[1] + box[3] * 0.35 - 40, 'width': box[2], 'height': 110}); fs.append(f)
        ims = [Image.open(f) for f in fs]
        sheet = Image.new('RGB', (ims[0].width, sum(im.height for im in ims) + 10 * (len(ims) - 1)), 'white'); y = 0
        for im in ims: sheet.paste(im, (0, y)); y += im.height + 10
        sp = os.path.join(OUT, f'{TH}_zoom.png'); sheet.save(sp); print(sp)
        if 'X' in VS:
            for rep in range(2):
                await ev("""(()=>{const S=Core.S,cv=document.querySelector('canvas'),H=Math.round(cv.height/cv.width*500);S.bullets.length=0;S.fx.length=0;
                  const st=Core.stats(S.slots[2]);[['basic',13,0,1],['runner',12,0,0.6],['swarm',12,0,1],['heavy',16,0,0.35],['basic',18,1,1]].forEach(([t,r,big,hf],k)=>
                    S.bullets.push({x:(k+0.5)*100,y:H*0.45,vx:0,vy:0,sp:Core.BUGLE.sp,dmg:0,st,hit:[],left:1e4,d0:1e4+300,c:st.color,r,pierce:1e9,rico:0,split:0,al:{hp:50*hf,ty:t,r,h0:50,big}}));})()""")
                await pg.wait_for_timeout(ms(500))
                await ev("""(()=>{const S=Core.S;S.bullets.forEach(b=>{if(!b.al)return;const d=b.al.big?0.8:0.62;
                  S.fx.push({k:'alx',d,t:d,x:b.x,y:b.y,r:b.al.r,ty:b.al.ty,c:b.c,big:b.al.big,sp:b.sp,f:Math.max(0.35,Math.min(1,b.al.hp/b.al.h0)),b});});S.bullets.length=0;})()""")
                fs, lb = [], []
                for i in range(9):
                    box = await ev("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()")
                    q = await ev("(()=>{const f=Core.S.fx.find(f=>f.k==='alx'&&!f.big);return f?1-f.t/f.d:1})()")
                    f = os.path.join(OUT, f'_{TH}_exit_{i}.png'); await pg.screenshot(path=f, clip={'x': box[0], 'y': box[1] + box[3] * 0.45 - 75, 'width': box[2], 'height': 110}); fs.append(f); lb.append(q)
                    if q >= 1: break
                    await pg.wait_for_timeout(ms(60))
            ims = [Image.open(f) for f in fs]
            from PIL import ImageDraw
            sheet = Image.new('RGB', (ims[0].width, sum(im.height for im in ims) + 6 * (len(ims) - 1)), 'white'); y = 0
            for im, q in zip(ims, lb):
                sheet.paste(im, (0, y)); ImageDraw.Draw(sheet).text((6, y + 4), f'{q:.2f}', fill=(200, 0, 0)); y += im.height + 6
            sp = os.path.join(OUT, f'{TH}_exit.png'); sheet.save(sp); print(sp)
        print('errs', errs)
        await b.close()
asyncio.run(main())
