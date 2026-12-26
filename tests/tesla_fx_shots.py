"""스파크 연출 캡처 (T82-그림). 먼저 python build.py
   화면의 시계를 붙잡아 1/60초씩 정확히 넘기며 찍으므로, 컴퓨터가 바빠도 같은 장면이 나온다. 전장만 오려 장면마다 한 장으로 모은다.
   python tests/tesla_fx_shots.py [테마,…=paper,navy] [장면,…=모두] [파일=next/index.html]  -> dist/tesla/<테마>_<장면>.png, 페이지 오류가 있으면 FAIL
   환경변수: STEP=n 장면마다 정한 간격 대신 n 프레임마다, N=장 수, WAIT=n 찍기 전에 더 넘길 프레임, COLS=한 줄 장 수, CROP=왼,위,오른,아래 (전장 좌표 0~500, 세로는 전장 높이의 비율), Z=배율(2), RM=1 움직임 줄이기, SIZE=360x640"""
import asyncio, base64, io, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'tesla'); os.makedirs(OUT, exist_ok=True)
E = os.environ.get
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
FILE = sys.argv[3] if len(sys.argv) > 3 else 'next/index.html'
VW, VH = map(int, E('SIZE', '390x760').split('x')); Z = float(E('Z', 2))
INIT = """(()=>{const q=[];window.requestAnimationFrame=cb=>{q.push(cb);return q.length};window.__ts=1000;performance.now=()=>window.__ts;
  window.__tick=n=>{for(let i=0;i<n;i++){window.__ts+=1000/60;const r=q.splice(0);for(const cb of r)cb(window.__ts)}};})()"""
F9 = [[250, .74], [150, .6], [345, .62], [205, .5], [300, .49], [255, .6], [250, .38], [120, .43], [385, .4, 'heavy']]   # 도형이 넓게 벌어지는 자리
FB = [[250, .62], [215, .55], [290, .54], [180, .42], [330, .4], [250, .44], [120, .56], [385, .34, 'heavy']]
BALL = "(x,y,n,vx,vy)=>{const st=C.stats(w),r=46*(1+.1*n);S.pools.push({kind:'ball',wk:w,x,y:H*y,vx:vx||0,vy:vy==null?-30:vy,r,r0:46,t:4,d:4.5,dps:0,st,c:st.color,sd:.3,zt:.2,eN:n});}"
def lp(n): return f'w.lpN={n};w.lpT=S.t+9;w.cd=0;'
# 이름: (노드, 적, 시작할 때, 찍기 전 프레임, 간격, 장 수, 오려 낼 곳, 쏜 뒤 멈춤)
Z_ = {
  'loop3': ('{loop:3}', F9, 'w.cd=0', 1, 2, 12, (60, .3, 440, .98), 1),
  'loop5': ('{loop:3,widen:2}', F9, lp(2), 1, 2, 12, (60, .3, 440, .98), 1),
  'loop6': ('{loop:3,widen:2}', F9, lp(3), 1, 2, 12, (60, .3, 440, .98), 1),
  'grow': ('{loop:3,widen:2}', F9, 'w.cd=0', 6, 30, 8, (60, .3, 440, 1), 0),
  'cage': ('{loop:3,widen:2,cage:1}', F9, lp(3), 4, 12, 12, (60, .3, 440, .98), 1),
  'cages': ('{loop:3,widen:2,cage:1,snapc:3}', F9, lp(3), 60, 9, 8, (60, .3, 440, .98), 0),
  'cagearc': ('{loop:3,widen:2,cage:1,snapc:3,arcb:3}', F9, lp(3), 60, 9, 8, (60, .3, 440, .98), 0),
  'short': ('{loop:3,widen:2,shortc:1}', F9, lp(3), 1, 2, 16, (20, .2, 480, .98), 1),
  'snap': ('{loop:3,snapc:3}', F9, "w.cd=0;__at(24,()=>{const p=S.pools.find(p=>p.kind==='cir');const e=p.es[1];e.hp=-1;e.dead=true;});", 14, 2, 12, (60, .3, 440, .98), 1),
  'arc': ('{loop:3,arcb:3}', F9, 'w.cd=0', 4, 5, 8, (60, .3, 440, .98), 1),
  'ball': ('{ballb:3}', FB, 'w.n=3;w.cd=0', 4, 8, 8, (100, .3, 400, 1), 1),
  'eat': ('{ballb:3,eat:3}', FB, 'B(250,.6,0,0,-20);w.cd=0', 1, 2, 16, (120, .34, 380, .8), 1),
  'eatk': ('{ballb:3,eat:3}', FB, 'B(250,.6,2,0,-20);__at(6,()=>{const e=S.enemies[2];C.hurt?0:0;e.hp=1;e.maxHp=1;w.cd=0;});', 5, 3, 12, (120, .34, 380, .8), 1),
  'stage': ('{ballb:3,eat:3}', [], '[0,1,2,3,4,5,6].forEach(n=>B(40+n*70,.6,n,0,0));', 24, 7, 6, (0, .42, 500, .78), 1),
  'dive': ('{ballb:3,eat:3,dive:1}', FB, 'S.enemies[7].hp*=9;B(190,.74,5,20,-60);__at(16,()=>{const p=S.pools.find(p=>p.kind=="ball");p.eN=6;p.r=73;p.gw=.35;p.dv=1;});', 12, 2, 24, (80, .12, 500, .9), 1),
  'twin': ('{ballb:3,eat:3,twinball:1}', FB, 'w.n=3;w.cd=0', 20, 14, 8, (0, .2, 500, 1), 0),
  'link': ('{ballb:3,linkb:3,spark:2}', FB, 'B(130,.66,2,20,-30);B(370,.45,4,-10,-30);', 20, 5, 8, (40, .25, 460, .85), 1),
  'all0': ('{loop:3,widen:2,cage:1,snapc:3,arcb:3}', F9, '', 120, 11, 8, (0, .1, 500, 1), 0),
  'all1': ('{ballb:3,eat:3,twinball:1,spark:2,linkb:3}', FB, '', 200, 11, 8, (0, .1, 500, 1), 0),
}
ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] != 'all' else list(Z_)
fails = 0
async def one(b, TH, name):
    global fails
    sk, foes, pre, wait, gap, n, crop, stop = Z_[name]
    gap = int(E('STEP', gap)); n = int(E('N', n)); crop = tuple(map(float, E('CROP').split(','))) if E('CROP') else crop
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=Z, has_touch=True, is_mobile=True, reduced_motion='reduce' if E('RM') else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');")
    await c.add_init_script(INIT)
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, FILE).as_uri()); await pg.wait_for_timeout(300); await pg.evaluate('__tick(3)')
    click = lambda s: pg.evaluate(f"document.querySelector('{s}').click()")
    await click('[data-act=opts]'); await pg.wait_for_timeout(100); await click('[data-act=testStart]'); await pg.wait_for_timeout(200)
    await click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await click('[data-act=pickGo]'); await pg.wait_for_timeout(300)
    await pg.evaluate("__tick(5)")
    await pg.evaluate(f"""(()=>{{const C=Core,S=C.S,H=C.H;C.seed(7);S.cheat.god=true;S.prep.rdy=0;S.prep.phase='wave';S.wave.bq=[];S.wave.sT=-1;S.spawnAcc=-1e9;S.crQ=0;S.pendingBoss=null;S.enemies=[];S.fx=[];S.pools=[];
      for(const [x,y,t] of {str([list(f) for f in foes]).replace("'", '"')}){{const e=C.spawn(t||'basic',Math.floor(x/100));e.x=x;e.y=H*y;e.speed=0;e.hp=e.maxHp=1e12;}}
      const w=C.newWeapon('tesla');w.evo=true;w.lv=w.hi=95;w.skp=14;w.sk={sk};w.form=w.sk.ballb?1:0;w.augs=[];w.cd=1e9;for(let k=0;k<5;k++)S.slots[k]=null;S.slots[2]=w;C.dirty(w);S.slotDirty=true;
      for(let r=0;r<4;r++){{const o=S.m3.g[r*S.m3.C+2];if(o){{o.s='tesla';o.st=0;}}}}
      const q=[];let fr=0;window.__at=(n,f)=>q.push([fr+n,f]);const B={BALL};const step=C.step;const n0=[0];
      C.step=dt=>{{fr++;for(const a of q)if(a[0]===fr)a[1]();S.spawnAcc=-1e9;const n=w.n;step(dt);if({stop}&&w.n>n)w.cd=1e9;}};
      __tick(20);w.n=0;w.cd={'.05' if not stop else '1e9'};{pre}}})()""")
    await pg.evaluate(f"__tick({wait + int(E('WAIT', 0))})")
    ims = []
    for i in range(n):
        u = await pg.evaluate("""([x0,y0,x1,y1])=>{const c=document.querySelector('#field'),k=c.width/500,H=c.height,o=document.createElement('canvas');o.width=(x1-x0)*k;o.height=(y1-y0)*H;const g=o.getContext('2d');
          g.fillStyle=getComputedStyle(document.body).backgroundColor;g.fillRect(0,0,o.width,o.height);g.drawImage(c,-x0*k,-y0*H);return o.toDataURL()}""", list(crop))
        ims.append(Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB')); await pg.evaluate(f'__tick({gap})')
    w, h = ims[0].size; cols = int(E('COLS', 0)) or max(1, min(n, round(1900 / w))); rows = -(-n // cols)
    sh = Image.new('RGB', (cols * w + (cols - 1) * 4, rows * h + (rows - 1) * 4), '#e33')
    for i, im in enumerate(ims): sh.paste(im, (i % cols * (w + 4), i // cols * (h + 4)))
    p = os.path.join(OUT, f"{TH}_{name}{E('TAG', '')}.png"); sh.save(p); fails += bool(errs); print('FAIL' if errs else 'ok  ', p, sh.size, errs[:2]); await c.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS:
            for n in ONLY: await one(b, th, n)
        await b.close()
    sys.exit(1 if fails else 0)
asyncio.run(main())
