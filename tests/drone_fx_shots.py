"""드론 연출을 1/60초 단위로 이어 찍기 (T82-그림). 먼저 python build.py
   시간과 난수를 직접 돌려 늘 같은 장면이 나온다. 전장(canvas)만 찍어 한 장에 늘어놓는다. 바쁜 PC 에서도 간격이 흔들리지 않는다.
   python tests/drone_fx_shots.py [테마,…=paper,navy] [장면,…=모두]  -> dist/dronefx/<테마>_<장면>.png, 페이지 오류나 안 나온 장면이 있으면 FAIL
   환경변수 FX_STEP=프레임 사이(1/60초 단위), FX_N=장 수, FX_FROM=조건이 된 뒤 건너뛸 프레임, FX_CROP=왼,위,오른,아래(전장 좌표, 너비 500), FX_COL=한 줄 장 수,
     FX_Z=배율, FX_TAG=파일 이름 끝, HTML=볼 파일(예전 것과 견줄 때), RM=1 움직임 줄이기, FX_VP=가로x세로"""
import asyncio, base64, io, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist' / 'dronefx'; OUT.mkdir(parents=True, exist_ok=True)
E = os.environ.get
INIT = """(()=>{const q=[];let id=0;window.requestAnimationFrame=cb=>{q.push(cb);return ++id;};window.__ts=1000;performance.now=()=>window.__ts;
  let s=12345;Math.random=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff;};
  window.__tick=n=>{for(let i=0;i<n;i++){window.__ts+=1000/60;const run=q.splice(0);for(const cb of run)cb(window.__ts);}};})();"""
TB = [[238, .6], [272, .62], [255, .53], [222, .5], [290, .5, 'heavy'], [262, .44], [205, .57], [310, .58], [120, .45], [400, .36]]   # 가까운 무리
TOP = [[238, .22], [272, .24], [255, .16], [222, .13], [290, .14, 'heavy'], [262, .2], [205, .19, 'runner'], [310, .2, 'swarm']]   # 전장 위쪽의 무리
DF = [[250, .62], [160, .52], [345, .5], [270, .4], [70, .36], [430, .34, 'heavy'], [225, .28], [110, .66], [390, .64]]
BS = [[250, .4, 'giant'], [190, .5], [310, .5], [250, .56], [330, .4, 'swarm'], [170, .4, 'runner']]
SQ, MO = '{addfl:3,swoop:3}', '{bigbody:3,tractor:2,hangar:1}'
# 장면: (스킬, 적, 시작 JS, 기다릴 조건, 한 장 사이 프레임, 장 수, 자르는 자리)
Z = {
  'swoop': (SQ, DF, 'w.dvT=0;w.cd=1e9', "w.dvS", 9, 16, None),
  'swoop1': (SQ, DF, 'w.dvT=0;w.cd=1e9', "w.dvS", 3, 24, (0, 300, 260, 535)),   # 내리꽂아 꺾는 순간
  'swoop2': ('{addfl:1,swoop:3}', DF, 'w.dvT=0;w.cd=1e9', "w.dvS", 9, 16, None),   # 두 대
  'tract': ('{bigbody:3,tractor:2}', TB, 'w.trT=0;w.cd=1e9', "w.trS", 12, 16, None),
  'abd': (MO, TB, 'w.trT=0;w.mnT=0;w.cd=1e9', "w.trS&&w.trS.ab", 3, 24, (110, 40, 400, 330)),
  'more': (MO, DF, 'w.mnX=2;w.trT=9;w.mnT=C.DRN.hgC-.3;w.cd=1e9', "true", 8, 16, (0, 300, 320, 535)),
  'top': (MO, TOP, 'w.trT=0;w.mnT=0;w.cd=1e9', "w.trS&&w.trS.ph", 10, 12, (90, 0, 410, 330)),
  'boss': ('{bigbody:3,tractor:2}', BS, 'w.trT=0;w.cd=1e9', "w.trS&&w.trS.ph", 10, 12, (80, 40, 420, 380)),
  'idle': (MO, DF, 'w.trT=99;w.mnT=0;w.cd=.4', "true", 12, 4, (0, 300, 320, 535)),
}
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else list(Z)
fails = 0
async def one(b, th, name):
    global fails
    sk, foes, pre, cond, step, n, crop = Z[name]
    step = int(E('FX_STEP', step)); n = int(E('FX_N', n)); col = int(E('FX_COL', 8)); z = float(E('FX_Z', 1))
    if E('FX_CROP'): crop = tuple(map(int, E('FX_CROP').split(',')))
    vw, vh = map(int, E('FX_VP', '390x844').split('x'))
    c = await b.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if E('RM') else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');")
    await c.add_init_script(INIT)
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto((ROOT / E('HTML', 'next/index.html')).as_uri()); await pg.wait_for_timeout(300)
    for s in ('[data-act=opts]', 'text=테스트 모드', '[data-act=pickRnd]', '[data-act=pickGo]'):
        await pg.locator(s).first.evaluate('e => e.click()'); await pg.evaluate('__tick(2)'); await pg.wait_for_timeout(150)
    fj = str([list(f) for f in foes]).replace("'", '"')
    await pg.evaluate(f"""(()=>{{const C=Core,S=C.S,H=C.H;C.seed(7);S.cheat.god=true;S.prep.rdy=0;S.wave.bq=[];S.wave.sT=-1;S.spawnAcc=0;S.crQ=0;S.pendingBoss=null;S.enemies=[];S.fx=[];
      for(const [x,y,t] of {fj}){{const e=C.spawn(t||'basic',Math.floor(x/100));e.x=x;e.y=H*y;}}
      S.enemies.forEach(e=>{{e.speed=0;e.hp=e.maxHp=1e12;e.born=-9;}});
      ['blaster','shotgun','','pulse','mortar'].forEach((t,k)=>{{if(t){{S.slots[k]=C.newWeapon(t);S.slots[k].cd=1e9;}}}});
      const w=C.newWeapon('drone');w.evo=true;w.form={1 if 'bigbody' in sk else 0};w.lv=w.hi=95;w.skp=14;w.sk={sk};w.augs=[];w.cd=1e9;S.slots[2]=w;C.dirty(w);S.slotDirty=true;
      for(let r=0;r<4;r++){{const o=S.m3.g[r*S.m3.C+2];if(o){{o.s='drone';o.st=0;}}}}
      window.__w=w;w.dvT=w.trT=99;w.mnT=0;}})()""")
    await pg.evaluate('__tick(60)'); await pg.wait_for_timeout(120)
    await pg.evaluate(f"(()=>{{const C=Core,S=C.S,w=__w;w.mnT=0;{pre}}})()")
    ok = False
    for _ in range(400):
        if await pg.evaluate(f"(()=>{{const C=Core,S=C.S,w=__w;return !!({cond})}})()"): ok = True; break
        await pg.evaluate('__tick(1)')
    if E('FX_FROM'): await pg.evaluate(f"__tick({int(E('FX_FROM'))})")
    ims = []
    for i in range(n):
        u = await pg.evaluate("document.getElementById('field').toDataURL()")
        im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB'); k = im.width / 500
        if crop: im = im.crop(tuple(int(v * k) for v in crop))
        t = int((crop[2] - crop[0] if crop else 280) * z); ims.append(im.resize((t, int(im.height * t / im.width)), Image.LANCZOS))
        await pg.evaluate(f'__tick({step})')
    iw, ih = ims[0].size; cn = min(col, len(ims)); rows = (len(ims) + col - 1) // col
    sh = Image.new('RGB', ((iw + 4) * cn - 4, (ih + 4) * rows - 4), '#888')
    for i, im in enumerate(ims): sh.paste(im, (i % col * (iw + 4), i // col * (ih + 4)))
    p = OUT / f"{th}_{name}{E('FX_TAG', '')}.png"; sh.save(p)
    bad = errs or not ok; fails += bool(bad); print('FAIL' if bad else 'ok  ', p, sh.size, errs[:2], '' if ok else '장면이 안 나옴'); await c.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS:
            for n in ONLY: await one(b, th, n)
        await b.close()
    sys.exit(1 if fails else 0)
asyncio.run(main())
