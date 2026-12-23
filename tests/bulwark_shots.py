"""펄스 반중력(액티브)·보루 연출 확인 (2026-12-11): python tests/bulwark_shots.py [테마] [ag|bw] [몇 프레임 건너뛰고] [간격 프레임]
ag: 가운데 칸 펄스가 반중력을 씀 (범위 안 적이 튕겨 나가 위의 무리와 부딪힘, 2026-12-12). bw: 가운데 칸 펄스의 완충막·방호막·시간 왜곡 (적이 막을 뚫고 들어오고 기지에 닿음). 15장 시트"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TH = sys.argv[1] if len(sys.argv) > 1 else 'paper'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'ag'
SKIP = int(sys.argv[3]) if len(sys.argv) > 3 else 0
STEP = int(sys.argv[4]) if len(sys.argv) > 4 else 3
OUT = os.path.join(ROOT, 'dist', 'bulwark'); os.makedirs(OUT, exist_ok=True)
INIT = '''(() => { const q = []; window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; }; window.__ts = 1000;
  window.__tick = (n) => { for (let i = 0; i < n; i++) { window.__ts += 1000 / 60; const run = q.splice(0); for (const cb of run) cb(window.__ts); } }; })();'''
SETUP = '''(mode)=>{const S=Core.S,H=Core.H;S.cheat.god=false;S.hp=S.maxHp=1e9;S.spawnAcc=-1e12;S.enemies.length=0;
  const SK=mode==='ag'?{fieldb:3,well:2,antigrav:1}:{buffer:3,guard:2,timewarp:1};
  S.slots.forEach((w,i)=>{const n=Core.newWeapon(i===2?'pulse':['blaster','laser','pulse','rail','tesla'][i]);S.slots[i]=n;if(i===2){n.evo=true;n.lv=100;n.hi=100;n.skp=20;n.sk=Object.assign({},SK);}n.cd=1e9;Core.dirty(n);});
  S.slotDirty=true;S.invDirty=true;
  const add=(t,lane,x,y,sp)=>{const e=Core.spawn(t,lane,x,y);e.speed=sp||0;e.hp=e.maxHp=1e15;return e;};
  if(mode==='ag'){for(const [x,y] of [[250,450],[222,410],[278,410],[250,370],[195,440],[305,440],[160,390],[340,395]])add('basic',2,x,y);for(const [x,y] of [[250,268],[228,252],[272,252],[206,236],[250,236],[294,236],[184,220],[228,220],[272,220],[316,220]])add('runner',2,x,y,0.02);add('heavy',1,120,300);add('basic',3,390,290);add('basic',4,460,340);add('swarm',0,50,350);add('basic',1,150,180);add('heavy',3,350,160);}
  else{add('basic',2,250,H-190,0.18);add('runner',1,170,H-210,0.2);add('heavy',3,320,H-200,0.12);add('basic',2,236,H-40,0.25);add('basic',2,262,H-60,0.25);add('basic',1,190,H-30,0.25);
       const b=add('summon',3,340,H-260,0.03);b.boss=true;}
  const w=S.slots[2];w.cd=0;if(mode==='bw'){w.n=Core.PL.twN-1;w.gdF=0.35;}}'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True)
        await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}')"); await c.add_init_script(INIT)
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.evaluate('window.__tick(30)')
        await pg.click('[data-act=opts]'); await pg.locator('[data-act="testStart"]').first.tap(); await pg.evaluate('window.__tick(20)')
        if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(700)
        await pg.evaluate("Core.readyGo()"); await pg.evaluate('window.__tick(5)')
        await pg.evaluate("()=>{const c=document.getElementById('readyCard');if(c)c.style.visibility='hidden';}")
        await pg.evaluate(SETUP, MODE)
        await pg.evaluate("Core.S.m3.g.forEach((c,i)=>{if(c)c.s=Core.S.slots[i%5].type;})")
        await pg.evaluate('window.__tick(2)')
        if MODE == 'ag': await pg.evaluate("()=>{Core.S.slots[2].cd=1e9; Core.act(2);}")
        else: await pg.evaluate("()=>{Core.S.slots.forEach((w,i)=>{if(i!==2)w.cd=1e9;});}")
        if SKIP: await pg.evaluate(f'window.__tick({SKIP})')
        bb = await pg.evaluate("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return [r.x,r.y,r.width,r.height];})()")
        frames = []
        for i in range(15):
            await pg.evaluate(f'window.__tick({STEP})')
            if MODE == 'bw': await pg.evaluate("()=>{const w=Core.S.slots[2];if(w.cd<1e8&&w.n>=Core.PL.twN)w.cd=1e9;}")
            fn = os.path.join(OUT, f'{MODE}_{TH}_{i:02d}.png'); await pg.screenshot(path=fn, clip={'x': bb[0], 'y': bb[1] + (bb[3] * 0.3 if MODE == 'bw' else 0), 'width': bb[2], 'height': bb[3] * (0.7 if MODE == 'bw' else 1) + 80}); frames.append(fn)
        ims = [Image.open(f) for f in frames]; w, h = ims[0].size; cols = 5; rows = 3
        sh = Image.new('RGB', (w * cols // 2, h * rows // 2), 'white')
        for i, im in enumerate(ims): sh.paste(im.resize((w // 2, h // 2)), ((i % cols) * w // 2, (i // cols) * h // 2))
        sh.save(os.path.join(OUT, f'sheet_{MODE}_{TH}.png'))
        print('errors', errs[:5])
        await b.close()
asyncio.run(main())
