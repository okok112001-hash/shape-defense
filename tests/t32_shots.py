"""T32b 그림 확인 (결정 블록, 사령 나팔 아군·강한 아군, 분열 탄창 탄, 처치 조각 연출을 억지로 자주 띄움).
   python tests/t32_shots.py [테마] [장수] [간격ms] [dsf] -> dist/t32/b_<테마>_<n>.png. 끝에 갈라짐·조각 연출을 진행 단계별로 늘어놓은 stage_<테마>.png"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 't32'); TH = sys.argv[1] if len(sys.argv) > 1 else 'paper'
N = int(sys.argv[2]) if len(sys.argv) > 2 else 8; GAP = int(sys.argv[3]) if len(sys.argv) > 3 else 400; DSF = int(sys.argv[4]) if len(sys.argv) > 4 else 1
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=DSF, has_touch=True, is_mobile=True)
        await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(pathlib.Path(ROOT, 'index.html').as_uri()); await pg.wait_for_timeout(600)
        await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
        ev = pg.evaluate
        await ev("""(()=>{const S=Core.S;S.cheat.god=true;
          ['laser','blaster','shotgun','blaster','pulse'].forEach((t,k)=>{const w=Core.newWeapon(t);w.lv=w.hi=40;S.slots[k]=w;});
          const s=S.slots;s[1].parts[0]={kind:'p',id:'cryst',g:3};s[3].parts[0]={kind:'p',id:'bugle',g:3};s[3].parts[1]={kind:'p',id:'smag',g:3};s[1].parts[1]={kind:'p',id:'smag',g:3};
          s.forEach(w=>Core.dirty(w));if(S.prep.rdy)S.prep.rdy=0.01;
          const b=S.m3;for(let i=0;i<b.g.length;i++)b.g[i].s=['laser','shotgun','pulse'][i%3];for(const i of [1,6,11,12,13,8,3,16])b.g[i].s='blaster';
          S.slotDirty=true;
          setInterval(()=>{const e=S.enemies.filter(o=>!o.dead&&o.y>40);const o=e[Math.floor(Math.random()*e.length)]||{x:80+Math.random()*230,y:120+Math.random()*200,r:12};
            S.fx.push({k:'shd',d:0.85,t:0.85,x:o.x,y:o.y,r:o.r||12,n:8,sd:Math.random()});S.fx.push({k:'num',d:0.6,t:0.6,x:o.x,y:o.y,v:8,c:3});},450);
          setInterval(()=>{const w=s[3],st=Core.stats(w);S.bullets.push({x:60+Math.random()*270,y:400,vx:0,vy:-170,sp:170,dmg:0,st,hit:[],left:1e4,d0:1e4,c:st.color,r:15,pierce:1e9,rico:0,split:0,al:{hp:50,ty:['basic','runner','swarm','heavy'][Math.floor(Math.random()*4)],r:Math.random()<0.4?17:12,h0:50,big:Math.random()<0.4?1:0}});},700);
        })()""")
        await pg.wait_for_timeout(1500)
        await ev("Core.test.boss('summon')")
        for i in range(N):
            await pg.wait_for_timeout(GAP)
            await pg.screenshot(path=os.path.join(OUT, f'b_{TH}_{i}.png'))
        await pg.evaluate("""(()=>{const S=Core.S,c=Core.WEAPONS.rail.color,ps=[1,0.8,0.6,0.4,0.2];S.enemies.length=0;
          ps.forEach((p,k)=>{const x=40+k*76;S.fx.push({k:'smx',d:0.42,t:0.42*p,x,y:90,gen:1,c,a:[-2.2,-0.9]});S.fx.push({k:'smx',d:0.34,t:0.34*p,x,y:170,gen:2,c,a:[-2.6,-1.3]});
            S.fx.push({k:'shd',d:0.85,t:0.85*(p*0.95),x,y:290,r:12,n:8,sd:0.7});});
          window.__frz=1;})()""")
        await pg.wait_for_timeout(16)
        await pg.screenshot(path=os.path.join(OUT,f'stage_{TH}.png'), clip={'x':0,'y':40,'width':390,'height':300})
        print('cy', await ev("Core.S.m3.g.map((o,i)=>o.cy>0?i+':'+o.cy.toFixed(1):null).filter(Boolean).join(' ')"), 'cz', await ev("Core.S.slots.map(w=>w.cz||0).join()"))
        print('errs', errs)
        await b.close()
asyncio.run(main())
