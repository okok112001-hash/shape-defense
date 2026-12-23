"""저격포 진화 연출 캡처: twin 이중 저격의 때(주 저격 → 이중 저격 → 점사, 2026-12-11), hop 과잉 살상의 꺾이는 탄, corner 조준 레이저의 부러지는 모서리 (T53c-그림).
   시간을 늦춰(requestAnimationFrame·performance.now 배율) 찍고 한 장에 모은다.
   python tests/rail_fx_shots.py [테마,…] [twin,hop,corner] [rm] -> dist/railfx/<테마>_<이름>.png"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'railfx'); THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
WHAT = (sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] != 'rm' else 'twin,hop,corner').split(','); RM = 'rm' in sys.argv
SLOW = """(()=>{const o=performance.now.bind(performance);let rb=o(),sb=rb,k=1;const S=t=>sb+(t-rb)*k;performance.now=()=>S(o());
  const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>raf(t=>cb(S(t)));window.__slow=nk=>{const t=o();sb=S(t);rb=t;k=nk;};})()"""
def sheet(fs, name, crop=(0, 60, 780, 1100), scale=0.5):
    ims = [Image.open(f).crop(crop) for f in fs]
    ims = [im.resize((int(im.width * scale), int(im.height * scale))) for im in ims]
    per = 6; rows = [ims[i:i + per] for i in range(0, len(ims), per)]
    W = max(sum(im.width for im in r) + 8 * (len(r) - 1) for r in rows); Hh = sum(r[0].height for r in rows) + 8 * (len(rows) - 1)
    sh = Image.new('RGB', (W, Hh), 'white'); y = 0
    for r in rows:
        x = 0
        for im in r: sh.paste(im, (x, y)); x += im.width + 8
        y += r[0].height + 8
    p = os.path.join(OUT, name); sh.save(p); print(p)
async def setup(b, TH, SK):
    c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    await c.add_init_script(SLOW)
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
    if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]')
    await pg.wait_for_timeout(500)
    await pg.evaluate(f"""(()=>{{const S=Core.S;S.cheat.god=true;const w=S.slots[2];w.type='rail';w.evo=true;w.lv=100;w.hi=100;w.skp=20;w.sk={SK};w.augs=[];w.parts=[null,null,null];const b=S.m3;for(let r=0;r<4;r++){{const o=b.g[r*b.C+2];if(o){{o.s='rail';o.st=0;}}}}Core.dirty(w);S.slotDirty=true;if(S.prep&&S.prep.rdy)S.prep.rdy=0.01;setInterval(()=>{{for(const e of Core.S.enemies)if(!e.__b){{e.__b=1;e.maxHp*=1e6;e.hp=e.maxHp;e.speed*=0.5;}}}},30);
      for(let k=0;k<5;k++)if(k!==2&&S.slots[k])S.slots[k].cd=1e9;}})()""")   # 다른 무기는 쏘지 않게 (적이 남아 있게)
    return c, pg, errs
async def wait(pg, cond, ms=20000):
    for _ in range(ms // 20):
        if await pg.evaluate(cond): return True
        await pg.wait_for_timeout(20)
    return False
async def shoot(pg, name, n, gap):
    fs = []
    for i in range(n):
        f = os.path.join(OUT, f'_{name}{i}.png'); await pg.screenshot(path=f); fs.append(f); await pg.wait_for_timeout(gap)
    return fs
CLR = "S.prep.rdy=0;S.wave.bq=[];S.wave.sT=-1;S.spawnAcc=0;S.crQ=0;S.pendingBoss=null;S.enemies=[];S.fx=[];"
async def run(b, TH):
    if 'twin' in WHAT:   # 이중 저격 + 점사: 주 저격 → 이중 저격 → 점사 (0.06배)
        c, pg, errs = await setup(b, TH, "{burst:3,twinsn:3}")
        await pg.wait_for_timeout(4000)
        await wait(pg, "(()=>{const w=Core.S.slots[2];return w.aimT>0;})()")
        await pg.evaluate("__slow(0.06)")
        sheet(await shoot(pg, TH + '_t', 18, 260), f'{TH}_twin.png'); print('errs', errs); await c.close()
    if 'hop' in WHAT:    # 과잉 살상 3 + 증폭 전달: 한 발이 넷을 꿰며 꺾인다 (0.05배)
        c, pg, errs = await setup(b, TH, "{overkill:3,relay:2}")
        await pg.evaluate("""(()=>{const C=Core,S=C.S,H=C.H,w=S.slots[2];S.cheat.god=true;w.cd=1e9;%s
          [[270,.62,'basic',4],[120,.4,'heavy',3],[390,.3,'swarm',2],[330,.68,'heavy',1e12],[60,.7,'basic',.5],[440,.55,'runner',.4]].forEach(([x,y,t,hp])=>{const e=C.spawn(t,Math.floor(x/100));e.x=x;e.y=H*y;e.__b=1;e.speed=0;e.hp=e.maxHp=hp;});
          S.enemies[3].hp=1.5;S.enemies[3].maxHp=1.5;setTimeout(()=>{S.fx=[];window.__go=1;w.aim=S.enemies[0];w.cd=0;},400);})()""" % CLR)
        await pg.evaluate("__slow(0.05)"); await wait(pg, "window.__go&&Core.S.fx.some(f=>f.k==='rail'&&f.ri)", 40000)
        sheet(await shoot(pg, TH + '_h', 18, 330), f'{TH}_hop.png'); print('errs', errs); await c.close()
    if 'corner' in WHAT: # 조준 레이저: 다섯 칸이 저마다 다른 적을 고정하고 겹이 1~5 로 오른다. 줄마다 적 종류가 다르다
        ims = []
        for r, ts in enumerate((['basic', 'runner', 'swarm', 'heavy', 'summon'], ['shield', 'jumble', 'stone', 'charge', 'ghost'], ['corrode', 'split', 'jammer', 'basic', 'heavy'], ['giant'])):
            c, pg, errs = await setup(b, TH, "{laserm:3}" if r < 2 else "{laserm:3,markv:2,crack:1}")
            await pg.evaluate("""(()=>{const C=Core,S=C.S,H=C.H,ty=%s;S.cheat.god=true;%s const w0=S.slots[2];
              ty.forEach((t,i)=>{const e=C.spawn(t,i);e.x=ty.length>1?i*100+50:250;e.y=H*.45;e.speed=0;e.hp=e.maxHp=1e12;e.born=-9;e.lane=i;
                const w=C.newWeapon('rail');w.evo=true;w.form=0;w.lv=w.hi=95;w.sk=Object.assign({},w0.sk);S.slots[i]=w;C.dirty(w);w.cd=1e9;w.mk=e;w.mkN=0;});S.slotDirty=true;
              for(const k in S.m3.g){const o=S.m3.g[k];if(o){o.s='rail';o.st=0;}}
              setInterval(()=>{S.enemies.forEach(e=>{e.speed=0;e.bt=1e9;e.y=H*.45;});S.slots.forEach(w=>{if(w){w.cd=1e9;w.mkN=window.__n||0;}});},10);})()""" % (str(ts), CLR))
            await pg.wait_for_timeout(300)
            for n in range(1, 6):
                await pg.evaluate(f"__n={n}"); await pg.wait_for_timeout(110)
                f = os.path.join(OUT, f'_{TH}_c.png'); await pg.screenshot(path=f); ims.append(Image.open(f).convert('RGB').crop((0, 250, 780, 520) if r < 3 else (150, 150, 630, 620)))
                await pg.wait_for_timeout(700)
                if n in (3, 5): await pg.screenshot(path=f); ims.append(Image.open(f).convert('RGB').crop((0, 250, 780, 520) if r < 3 else (150, 150, 630, 620)))
            print('errs', errs); await c.close()
        W = 780; rows = [ims[i:i + 7] for i in range(0, 28, 7)]
        sh = Image.new('RGB', (W * 3 + 16, 7 * 278 + 480), 'white')
        for a, row in enumerate(rows[:3]):
            for k, im in enumerate(row): sh.paste(im, (a * (W + 8), k * 278))
        for k, im in enumerate(rows[3]): sh.paste(im.resize((330, 323)), (k * 336, 7 * 278 + 8))
        p = os.path.join(OUT, f'{TH}_corner.png'); sh.save(p); print(p)
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS: await run(b, th)
        await b.close()
if __name__ == "__main__": asyncio.run(main())
