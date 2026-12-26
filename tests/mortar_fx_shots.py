"""캐논 연출 캡처 (T82-그림). 먼저 python build.py
   화면의 시계를 멈춰 두고 1/60초씩 손으로 넘기며 찍는다: 컴퓨터가 바빠도 같은 장면이 같은 간격으로 나온다.
   python tests/mortar_fx_shots.py [장면,…=모두] [테마,…=paper,navy] [가로 세로=390 760]  -> dist/mortar/<테마>_<장면>.png, 페이지 오류가 있으면 FAIL
   환경변수 MF_EVERY=프레임 간격, MF_N=장수, MF_COLS=한 줄 장수, MF_SKIP=장면이 시작된 뒤 건너뛸 프레임, MF_CROP=왼,위,오른,아래 (화면 px), MF_HTML=다른 html, RM=1 움직임 줄이기"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist' / 'mortar'; OUT.mkdir(parents=True, exist_ok=True)
E = os.environ.get
CLOCK = """(()=>{const q=[];let id=0;window.__ts=1000;performance.now=()=>window.__ts;window.requestAnimationFrame=cb=>{q.push(cb);return ++id;};window.cancelAnimationFrame=()=>{};
  window.__tick=n=>{for(let i=0;i<n;i++){window.__ts+=1000/60;for(const cb of q.splice(0))cb(window.__ts);}};
  let s=7;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647;};})()"""
CL = [[250, .82], [205, .74], [300, .72], [250, .64], [170, .8], [330, .79]]
LN = [[250, .86], [262, .76], [240, .7], [255, .6], [246, .48], [160, .7], [345, .62], [330, .84]]   # 한 레인에 줄지은 적
WD = CL + [[330, .5], [170, .52], [90, .7], [420, .68]]
# 이름: (스킬, 적, 준비, 시작 조건, 프레임 간격, 장수, 한 줄, 자를 곳, 형태)   자를 곳: f 전장 가운데, F 전장 전체, s 무기 칸
Z = {
  'nuke': ('{nukeb:3,shockw:2}', CL, 'w.nkT=0;w.nkM=0;C.act(2)', 'S.shells.some(s=>s.nuke&&s.p>.75)', 4, 16, 8, 'F'),
  'critm': ('{nukeb:3,shockw:2,critm:1}', CL, 'w.nkT=0;w.nkM=C.MT.cmT;C.act(2)', 'S.shells.some(s=>s.nuke)', 4, 24, 8, 'F'),
  'critlate': ('{nukeb:3,shockw:2,critm:1}', CL, 'w.nkT=0;w.nkM=C.MT.cmT;C.act(2)', "S.fx.some(f=>f.k==='nuke')", 12, 16, 8, 'F'),
  'crithalf': ('{nukeb:3,shockw:2,critm:1}', CL, 'w.nkT=0;w.nkM=C.MT.cmT/2;C.act(2)', 'S.shells.some(s=>s.nuke)', 4, 16, 8, 'F'),
  'charge': ('{nukeb:3,shockw:2,critm:1}', CL, 'w.nkT=0;w.nkM=0', 'w.nkM>0', 30, 16, 8, 's'),
  'full': ('{nukeb:3,shockw:2,critm:1}', CL, 'w.nkT=0;w.nkM=C.MT.cmT-.1', 'w.nkM>=C.MT.cmT', 3, 16, 8, 's'),
  'tacslot': ('{nukeb:3,tacnuke:3}', CL, 'w.nkT=0;w.cd=1e9;w.tnL=0;C.act(2);w.cd=.9', 'S.shells.some(s=>s.nuke)', 14, 24, 8, 's'),
  'tacnuke': ('{nukeb:3,tacnuke:3}', CL, 'w.nkT=1e9;w.tnL=1;w.cd=0', 'S.shells.some(s=>s.tn)', 5, 24, 8, 'f'),
  'delayf': ('{crackb:3,aftersh:2,delayf:1}', LN, 'w.cd=0', 'S.shells.some(s=>s.p>.8)', 2, 32, 8, 'l'),
  'delaylong': ('{crackb:3,aftersh:2,delayf:1}', [[250, .86], [252, .56], [160, .7], [345, .62]], 'w.cd=0', 'S.shells.some(s=>s.p>.9)', 2, 32, 8, 'l'),
  'delaylate': ('{crackb:3,aftersh:2,delayf:1}', LN, 'w.cd=0', 'S.pools.some(p=>p.bore&&p.d>=p.D)', 4, 24, 8, 'l'),
  'delayl': ('{crackb:3,aftersh:2,delayf:1,linkck:3}', LN, 'w.cd=0', 'S.pools.some(p=>p.le>0)', 2, 24, 8, 'l'),
  'linkck': ('{crackb:3,linkck:3}', WD, 'w.cd=0;window.__rep=1', 'S.pools.filter(p=>p.le>0).length>1', 2, 24, 8, 'f'),
  'link5': ('{crackb:3,aftersh:2,linkck:3}', WD, 'w.cd=0;window.__rep=1', 'S.pools.filter(p=>p.le>0).length>2', 2, 24, 8, 'f'),
  'multi': ('{nukeb:3,shockw:2,fallout:1}', CL, "for(let k=0;k<5;k++){const o=S.slots[k];o.nkT=0;C.act(k)}", 'S.shells.some(s=>s.nuke&&s.p>.9)', 8, 16, 8, 'F'),
}
names = (sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] not in ('', 'all') else list(Z))
THS = (sys.argv[2] if len(sys.argv) > 2 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (390, 760)
HTML = pathlib.Path(E('MF_HTML') or ROOT / 'next' / 'index.html').resolve()
fails = 0
async def one(b, th, name):
    global fails
    sk, foes, pre, cond, every, n, cols, crop = Z[name]
    every, n, cols, skip = int(E('MF_EVERY') or every), int(E('MF_N') or n), int(E('MF_COLS') or cols), int(E('MF_SKIP') or 0)
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if E('RM') else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');")
    await c.add_init_script(CLOCK)
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(HTML.as_uri()); await pg.wait_for_timeout(200)
    async def go(sel): await pg.evaluate('__tick(3)'); await pg.evaluate('s=>{const e=document.querySelector(s);if(!e)throw new Error("no "+s);e.click();}', sel); await pg.evaluate('__tick(3)'); await pg.wait_for_timeout(60)
    await go('[data-act=opts]'); await go('[data-act=testStart]'); await go('[data-act=pickRnd]'); await go('[data-act=pickGo]')
    await pg.wait_for_timeout(200)
    await pg.evaluate(f"""(()=>{{const C=Core,S=C.S,H=C.H,all={'true' if name == 'multi' else 'false'};S.cheat.god=true;S.prep.rdy=0;S.wave.bq=[];S.wave.sT=-1;S.spawnAcc=0;S.crQ=0;S.pendingBoss=null;S.enemies=[];S.fx=[];S.pools=[];S.shells=[];
      for(const [x,y,t] of {str([list(f) for f in foes]).replace("'", '"')}){{const e=C.spawn(t||'basic',Math.floor(x/100));e.x=x;e.y=H*y;}}
      S.enemies.forEach(e=>{{e.speed=0;e.hp=e.maxHp=1e12;}});
      for(let k=0;k<5;k++){{const m=all||k===2,w=C.newWeapon(m?'mortar':'blaster');w.lv=w.hi=95;if(m){{w.evo=true;w.skp=20;w.sk={sk};}}w.augs=[];w.cd=1e9;S.slots[k]=w;C.dirty(w);
        for(let r=0;r<4;r++){{const o=S.m3.g[r*S.m3.C+k];if(o){{o.s=w.type;o.st=0;}}}}}}
      S.slotDirty=true;const w=window.__w=S.slots[2];
      let st=C.step;window.__n=0;C.step=dt=>{{if(!all&&w.n>window.__n&&!window.__rep)w.cd=1e9;window.__n=w.n;st(dt);if(window.__rep&&w.cd>.55)w.cd=.55;for(const o of S.slots)if(o&&o!==w)o.cd=1e9;}};
      window.__pre=()=>{{{pre}}};}})()""")
    await pg.evaluate('__tick(20);__pre()')
    ok = False
    for _ in range(900):
        if await pg.evaluate(f"(()=>{{const C=Core,S=C.S,w=__w;return !!({cond})}})()"): ok = True; break
        await pg.evaluate('__tick(1)')
    if skip: await pg.evaluate(f'__tick({skip})')
    r = await pg.evaluate("(()=>{const f=[...document.querySelectorAll('canvas')].map(e=>e.getBoundingClientRect()).sort((a,b)=>b.width*b.height-a.width*a.height)[0],s=document.querySelector('#weapons').children[2].getBoundingClientRect();return {f:[f.left,f.top,f.right,f.bottom],s:[s.left,s.top,s.right,s.bottom]}})()")
    F, sl = r['f'], r['s']; w, h = F[2] - F[0], F[3] - F[1]
    box = {'F': (F[0], F[1], F[2], sl[3]), 'f': (F[0] + w * .12, F[1] + h * .3, F[2] - w * .12, F[3]), 'l': (F[0] + w * .22, F[1] + h * .28, F[2] - w * .18, F[3]), 's': (sl[0] - 8, sl[1] - 34, sl[2] + 8, sl[3] + 4)}[crop]
    if E('MF_CROP'): box = tuple(map(float, E('MF_CROP').split(',')))
    ims = []; tmp = str(OUT / f'_{os.getpid()}.png')
    for i in range(n):
        await pg.wait_for_timeout(5)
        await pg.screenshot(path=tmp, clip={'x': box[0], 'y': box[1], 'width': box[2] - box[0], 'height': box[3] - box[1]}); ims.append(Image.open(tmp).convert('RGB'))
        await pg.evaluate(f'__tick({every})')
    os.remove(tmp)
    iw, ih = ims[0].size; tw = min(iw, int((3000 - 4 * cols) / cols)); k = tw / iw; th2 = int(ih * k)
    sh = Image.new('RGB', ((tw + 4) * cols, (th2 + 4) * ((n + cols - 1) // cols)), '#888')
    for i, im in enumerate(ims): sh.paste(im.resize((tw, th2), Image.LANCZOS) if k < 1 else im, (i % cols * (tw + 4), i // cols * (th2 + 4)))
    p = OUT / f"{th}_{name}{E('MF_TAG') or ''}.png"; sh.save(p)
    bad = errs or not ok; fails += bool(bad); print('FAIL' if bad else 'ok  ', p, sh.size, errs[:2], '' if ok else '장면이 안 나옴', flush=True); await c.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS:
            for n in names: await one(b, th, n)
        await b.close()
    sys.exit(1 if fails else 0)
asyncio.run(main())
