"""애시드 연출을 1/60초 단위로 이어 찍는다 (T82-그림). 먼저 python build.py
   시계와 화면 갱신을 손으로 돌려(진짜 시간과 상관없음) 전장 캔버스에서 필요한 자리만 잘라 모은다: CPU 가 바빠도 같은 그림이 나온다.
   python tests/acid_art_shots.py [테마,…=paper,navy] [장면,…=all] [가로 세로]  -> dist/art/<테마>_<장면>.png, 페이지 오류나 장면이 안 나오면 FAIL
   환경변수 RM=1: 움직임 줄이기, HTML=경로: 다른 html(고치기 전)로 찍기, OUT=dist 아래 폴더 이름"""
import asyncio, base64, io, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', os.environ.get('OUT', 'art')); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
W, H = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (390, 844)
CLOCK = """(()=>{const q=[];let T=1000;performance.now=()=>T;window.requestAnimationFrame=cb=>{q.push(cb);return q.length};
  window.__tick=n=>{for(let i=0;i<n;i++){T+=1000/60;const r=q.splice(0);for(const cb of r)cb(T);}};})()"""
CL = [[250, .62], [215, .58], [285, .57], [230, .5], [272, .49], [250, .42]]
ROW = [[60, .4], [150, .4], [245, .4], [340, .4], [435, .4], [70, .56, 'runner'], [150, .56, 'swarm'], [245, .56, 'heavy'], [370, .56, 'giant']]
FULL = "w.cd=1e9;S.enemies.forEach(e=>C.corrAdd(e,5,.12,C.stats(w)));"
B1 = "const b1=C.newWeapon('laser');b1.lv=b1.hi=60;b1.cd=1e9;S.slots[1]=b1;C.dirty(b1);"
PITS = '{strongac:3,dsvb:2,wangsu:1}'
# 장면: (찍은 스킬, 적 [x, 높이 비율, 종류], 준비 JS, 시작 조건 JS, 조건에서 몇 프레임 뒤에 찍을지, 자를 곳 [x0, y0, x1, y1] (y 는 높이 비율), 배율)
#   window.__at=[프레임, 함수]: 그때 한 번, __each: 매 프레임, __hit: 레이저가 0·3번 적을 자꾸 때림, __keep: 무기가 계속 쏨
Z = {
  'throw': ('{}', [[250, .5], [205, .46], [300, .47]], 'w.cd=.3', "S.shells.some(q=>q.acid)", [-8, -3, 0, 2, 4, 6, 8, 11, 15, 20], [150, .78, 350, 1], 1.6),
  'hit': ('{}', [[250, .52, 'heavy'], [205, .55], [300, .49], [270, .6], [120, .4], [400, .62]], 'w.cd=0', "S.fx.some(f=>f.k==='splat')", [-4, 0, 2, 4, 6, 8, 11, 14, 18, 24], [150, .4, 350, .7], 1.6),
  'fast': ('{}', CL, "window.__keep=1;w.cd=0;window.__each=()=>{w.cd=Math.min(w.cd,.12)}", "S.fx.filter(f=>f.k==='splat').length>2", [0, 6, 12, 18, 24, 30], [130, .32, 370, .72], 1.6),
  'corr': ('{}', ROW, "w.cd=1e9;S.enemies.forEach((e,i)=>{e.cor=i<5?i+1:5;e.corV=.13;e.corH=99})", 'true', [70, 100], [0, .28, 500, .72], 1.9),
  'corr4': ('{}', ROW, "w.cd=1e9;S.enemies.forEach((e,i)=>{e.cor=i<5?i+1:4;e.corV=.13;e.corH=99})", 'true', [70], [0, .28, 500, .72], 1.9),
  'full': ('{}', [[215, .5], [285, .5, 'heavy']], "w.cd=1e9;S.enemies.forEach((e,i)=>{e.cor=4;e.corV=.13;e.corH=99});window.__at=[60,()=>S.enemies.forEach(e=>{e.cor=5})]", "S.enemies[0].cor>4", [0, 3, 6, 9, 12, 16, 22, 30, 40, 60], [180, .42, 320, .58], 2),
  'deep': ('{strongac:3}', ROW, "w.cd=1e9;S.enemies.forEach((e,i)=>{e.cor=[4,5,6,7,8,8,8,8,8][i];e.corV=.12;e.corH=99})", 'true', [70, 100], [0, .28, 500, .72], 1.9),
  'bosses': ('{strongac:3}', [[90, .3, 'summon'], [250, .3, 'jammer'], [410, .3, 'shield'], [90, .55, 'charge'], [250, .55, 'stone'], [410, .55, 'ghost'], [90, .8, 'jumble'], [250, .8, 'split'], [410, .8, 'corrode']], "w.cd=1e9;S.enemies.forEach((e,i)=>{e.cor=5;e.corV=.12;e.corH=99})", 'true', [70], [0, .1, 500, 1], 2),
  'pit': (PITS, [[250, .5], [215, .42], [290, .38], [235, .32], [265, .26, 'heavy'], [120, .4], [400, .4]], "w.cd=1e9;S.enemies.forEach(e=>{e.speed=.09});C.wsAt(250,C.H*.56,2)", "S.shells.some(q=>q.ws)", [2, 14, 28, 36, 40, 46, 55, 75, 110, 170], [140, .3, 360, .75], 1.4),
  'pitin': (PITS, [[250, .44]], "w.cd=1e9;S.enemies.forEach(e=>{e.speed=.09});C.wsAt(250,C.H*.56,2)", "S.enemies[0].pitT>0", [-6, -1, 0, 2, 4, 6, 9, 12, 16, 24], [170, .42, 330, .68], 1.7),
  'pitfull': (PITS, [[250, .52], [225, .5], [275, .5], [240, .46], [262, .45], [215, .44], [285, .43], [250, .4], [232, .3], [268, .27, 'heavy'], [215, .24], [285, .22, 'runner']], "w.cd=1e9;S.enemies.forEach(e=>{e.speed=.09});C.wsAt(250,C.H*.56,2)", "S.pools.some(p=>p.kind==='pit'&&p.n>=8)", [0, 20, 60, 90, 110, 125, 140, 155, 170, 190], [150, .35, 350, .75], 1.6),
  'pitout': (PITS, [[250, .52], [225, .5], [275, .5], [240, .46]], "w.cd=1e9;S.enemies.forEach(e=>{e.speed=.09});C.wsAt(250,C.H*.56,2)", "S.enemies.some(e=>e.pitX&&!(e.pitT>0))", [-20, -8, 0, 3, 6, 10, 14, 20, 28, 40], [170, .42, 330, .7], 1.7),
  'aim': (PITS, CL + [[90, .3], [410, .35, 'heavy']], "w.cd=1e9;w.wsT=0;window.__at=[10,()=>C.act(2)]", "S.br&&S.br.ws", [4, 14, 26, 40, 60, 90, 104, 120, 150], [0, 0, 500, 1], .6),
  'hole': ('{strongac:3,holearm:3}', [[250, .7], [262, .56], [245, .42], [350, .66], [345, .5]], B1 + FULL + "window.__hit=1", "S.fx.some(f=>f.k==='holea')", [0, 1, 3, 5, 7, 9, 11, 13, 15, 18], [170, .36, 390, .78], 1.4),
  'react': ('{react:3}', [[250, .6, 'heavy'], [205, .56], [300, .55], [120, .4]], B1 + FULL + "window.__at=[40,()=>{S.enemies[0].cc=0;C.hit&&C.test.react?C.test.react(S.enemies[0],C.stats(b1)):C.stunE(S.enemies[0],2,true,69,C.stats(b1))}]", "S.fx.some(f=>f.k==='react')", [0, 2, 4, 7, 10, 13, 17, 21, 25, 29], [150, .45, 350, .75], 1.6),
  'react4': ('{react:3}', [[250, .6, 'heavy'], [205, .56], [300, .55], [120, .4]], "for(const [k,t] of [[0,'mortar'],[1,'laser'],[3,'blaster'],[4,'rail']]){const v=C.newWeapon(t);v.lv=v.hi=60;v.cd=1e9;v.parts=[{kind:'p',id:'stun',g:3}];S.slots[k]=v;C.dirty(v);}const b1=S.slots[1];" + FULL + "window.__at=[40,()=>{S.enemies[0].cc=0;C.stunE(S.enemies[0],2,true,69,C.stats(b1))}]", "S.fx.some(f=>f.k==='react')", [0, 4, 7, 10, 13, 17, 21, 25], [150, .45, 350, .75], 1.6),   # 상태이상을 거는 무기 넷
  'thread': ('{blob:3,slimeth:3}', [[90, .45], [250, .62], [410, .45, 'heavy'], [250, .3], [170, .75], [340, .7]], B1 + "w.cd=1e9;S.enemies.forEach((e,i)=>S.blobs.push({wk:w,x:e.x+12,y:e.y,t:20,k:0,sd:i/6,ht:0,hx:0,hy:0}));window.__at=[60,()=>C.hit(S.enemies[1],9e4,C.stats(b1),true)]", "S.fx.some(f=>f.k==='thp')", [-2, 1, 4, 8, 12, 16], [0, .22, 500, .85], .9),
  'split': ('{blob:3,breed:2,kingb:1}', [[250, .5, 'heavy'], [120, .6], [390, .55], [250, .25]], "w.cd=1e9;S.blobs.push({wk:w,x:250,y:C.H*.48,t:.9,k:1,sd:.4,ht:0,hx:0,hy:0,kt:9})", "S.blobs.some(b=>b.c)", [-14, -3, 0, 3, 6, 9, 13, 18, 25, 36], [150, .35, 350, .62], 1.6),
  'merge': ('{blob:3,breed:2,kingb:1}', [[250, .5, 'heavy'], [120, .6], [390, .55]], "w.cd=1e9;w.blc=C.AC.bN-1;S.enemies.slice(1).forEach((e,i)=>S.blobs.push({wk:w,x:230+i*40,y:C.H*.6,t:8,k:0,sd:i/3,ht:0,hx:0,hy:0}));w.cd=0", "S.fx.some(f=>f.k==='blobk')", [0, 4, 8, 12, 16, 22, 30, 40], [130, .35, 370, .72], 1.3),
  'pop': ('{blob:3,blobpop:3}', CL, "w.cd=1e9;S.blobs.push({wk:w,x:240,y:C.H*.6,t:.4,k:0,sd:.4,ht:0,hx:240,hy:C.H*.6})", "S.fx.some(f=>f.k==='bpop')", [-3, 0, 3, 6, 10, 15, 22, 32, 45, 60], [130, .35, 370, .8], 1.3),
  'melt': ('{strongac:3,dsvb:2}', CL, "w.cd=1e9;S.enemies.forEach(e=>C.corrAdd(e,8,.12,C.stats(w)));window.__at=[50,()=>{S.enemies[0].keepHp=1;S.enemies[0].hp=S.enemies[0].maxHp*.05}]", "S.fx.some(f=>f.k==='dsv')", [-3, 2, 6, 10, 15, 22, 30, 42], [130, .35, 370, .8], 1.3),
}
ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] != 'all' else list(Z)
fails = 0
SETUP = """([foes,sk])=>{const C=Core,S=C.S,H=C.H;window.__at=window.__each=window.__hit=window.__keep=null;S.over=false;S.cheat.god=true;S.prep.phase='wave';S.prep.rdy=0;S.wave.bq=[];S.wave.sT=-1;S.spawnAcc=0;S.crQ=0;S.pendingBoss=null;
  if(S.br)C.brushEnd();for(const k of ['enemies','fx','pools','shells','blobs','bullets','beams'])S[k]=[];
  for(const [x,y,t] of foes){const e=C.spawn(t||'basic',Math.min(4,Math.floor(x/100)));e.x=x;e.y=H*y;}
  S.enemies.forEach(e=>{e.speed=0;e.hp=e.maxHp=1e12;e.born=S.t-9;});
  ['blaster','shotgun','acid','laser','rail'].forEach((t,k)=>{const v=C.newWeapon(t);v.cd=1e9;v.lv=v.hi=95;if(k===2){v.evo=true;v.skp=20;v.sk=eval('('+sk+')');v.augs=[];}S.slots[k]=v;C.dirty(v);for(let r=0;r<4;r++){const o=S.m3.g[r*S.m3.C+k];if(o){o.s=t;o.st=0;}}});
  const w=S.slots[2];S.slotDirty=true;S.invDirty=true;window.__w=w;window.__n=0;
  window.__run=n=>{for(let i=0;i<n;i++){const w=__w;__n++;S.enemies.forEach(e=>{if(!e.keepHp)e.hp=e.maxHp;});if(__at&&__n===__at[0])__at[1]();if(__each)__each();
    if(__hit&&__n%9===0){const b=S.slots[1];C.hit(S.enemies[0],9e4,C.stats(b),true);C.hit(S.enemies[3],6e4,C.stats(b),true);}
    __tick(1);if(!__keep&&w.n>0&&w.cd<1e8)w.cd=1e9;}};__tick(3);}"""
async def one(pg, TH, name, errs):
    global fails
    sk, foes, pre, cond, shots, crop, z = Z[name]
    await pg.evaluate(SETUP, [[list(f) for f in foes], sk]); await pg.evaluate(f"(()=>{{const C=Core,S=C.S,w=__w;{pre}}})()")
    ims = []; hist = []; ok = False; back = max(0, -min(shots))
    async def grab():
        d = await pg.evaluate("""([x0,y0,x1,y1,z])=>{const c=document.querySelector('canvas'),k=c.width/500,H=Core.H,o=document.createElement('canvas');o.width=Math.round((x1-x0)*z);o.height=Math.round((y1-y0)*H*z);
          const g=o.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c,x0*k,y0*H*k,(x1-x0)*k,(y1-y0)*H*k,0,0,o.width,o.height);return o.toDataURL('image/png').slice(22);}""", crop + [z])
        return Image.open(io.BytesIO(base64.b64decode(d))).convert('RGB')
    for _ in range(900):                       # 조건이 될 때까지 한 프레임씩 (조건 앞의 장면도 찍으면 지나온 화면을 모아 둔다)
        if await pg.evaluate(f"(()=>{{const C=Core,S=C.S,w=__w;return !!({cond})}})()"): ok = True; break
        if back: hist = (hist + [await grab()])[-back:]
        await pg.evaluate("__run(1)")
    at = 0
    for s in sorted(shots):
        if s < 0:
            if len(hist) >= -s: ims.append(hist[s])
            continue
        await pg.evaluate(f"__run({s - at})"); at = s; ims.append(await grab())
    n = len(ims); cols = min(n, max(1, 1900 // ims[0].width)); rows = -(-n // cols); w0, h0 = ims[0].size
    sh = Image.new('RGB', (cols * (w0 + 4) - 4, rows * (h0 + 4) - 4), '#ff3d3d')
    for i, im in enumerate(ims): sh.paste(im, (i % cols * (w0 + 4), i // cols * (h0 + 4)))
    p = os.path.join(OUT, f'{TH}_{name}.png'); sh.save(p); bad = errs or not ok; fails += bool(bad)
    print('FAIL' if bad else 'ok  ', p, errs[:2], '' if ok else '장면이 안 나옴', flush=True); errs.clear()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS:
            c = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=3, has_touch=True, is_mobile=True, reduced_motion='reduce' if os.environ.get('RM') else 'no-preference')
            await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');" + CLOCK)
            pg = await c.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.goto(pathlib.Path(ROOT, os.environ.get('HTML', 'next/index.html')).as_uri()); await pg.evaluate("__tick(5)")
            await pg.evaluate("document.querySelector('[data-act=opts]').click();__tick(3)")
            await pg.evaluate("[...document.querySelectorAll('[data-act]')].filter(b=>/테스트 모드/.test(b.textContent)).pop().click();__tick(3)")
            await pg.evaluate("document.querySelector('[data-act=pickRnd]').click();__tick(3)"); await pg.wait_for_timeout(200)
            await pg.evaluate("document.querySelector('[data-act=pickGo]').click();__tick(3)"); await pg.wait_for_timeout(500); await pg.evaluate("__tick(20)")
            for n in ONLY: await one(pg, th, n, errs)
            await c.close()
        await b.close()
    sys.exit(1 if fails else 0)
asyncio.run(main())
