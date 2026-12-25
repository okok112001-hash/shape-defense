"""산성 분사기 진화 연출 캡처 (2026-12-11): 왕수(칸을 두 번 누르고 전장을 터치 → 병 → 구덩이 → 닫힘, T82k)와 점액 덩이(보통·대왕).
   python tests/acid_fx_shots.py [테마,…] -> dist/acidfx/<테마>_ws.png (왕수 시간 순), <테마>_blob.png (덩이 확대)"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'acidfx'); THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
SK = "{strongac:3,dsvb:2,wangsu:1,holearm:3,react:3,blob:3,slimeth:3}"
async def run(b, TH):
    c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
    if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]')
    await pg.wait_for_timeout(500)
    ev = pg.evaluate
    await ev(f"""(()=>{{const S=Core.S;S.cheat.god=true;const w=S.slots[2];w.type='acid';w.evo=true;w.lv=100;w.hi=100;w.skp=20;w.sk={SK};w.augs=[];w.wsT=99;Core.BAL.hpMul=()=>4000;for(let r=0;r<4;r++)S.m3.g[r*S.m3.C+2].s='acid';Core.dirty(w);S.slotDirty=true;if(S.prep&&S.prep.rdy)S.prep.rdy=0.01;}})()""")
    await pg.wait_for_timeout(5000)
    # 왕수: 적이 들어온 뒤 한 번 쓰고 시간 순으로 찍는다
    await ev("(()=>{const w=Core.S.slots[2];w.wsT=0;})()")
    for _ in range(40):
        if await ev("Core.actReady(2)"): break
        await pg.wait_for_timeout(100)
    el = await pg.evaluate("(()=>{const r=[...document.querySelectorAll('[data-slot]')][2].getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
    await pg.touchscreen.tap(*el); await pg.wait_for_timeout(250); await pg.touchscreen.tap(*el); await pg.wait_for_timeout(250)
    print('터치를 기다림', await ev("!!(Core.S.br&&Core.S.br.ws)"))
    q = await ev("(()=>{const q=Core.wsPick()||[250,200],r=document.querySelector('canvas').getBoundingClientRect(),k=r.width/500;return [r.x+q[0]*k,r.y+q[1]*k]})()")
    await pg.touchscreen.tap(*q); await pg.wait_for_timeout(30); print('던짐', await ev("!Core.S.br&&Core.S.shells.some(s=>s.ws)&&Core.S.slots[2].wsT>0"))
    fs = []
    for i, t in enumerate([200, 700, 1500, 2600, 3800, 5000, 6500]):
        await pg.wait_for_timeout(t - ([0, 200, 700, 1500, 2600, 3800, 5000][i]))
        f = os.path.join(OUT, f'_{TH}_ws{i}.png'); await pg.screenshot(path=f); fs.append(f)
    ims = [Image.open(f).crop((0, 60, 780, 1100)).resize((390, 520)) for f in fs]
    sheet = Image.new('RGB', (sum(im.width for im in ims) + 10 * (len(ims) - 1), ims[0].height), 'white'); x = 0
    for im in ims: sheet.paste(im, (x, 0)); x += im.width + 10
    sp = os.path.join(OUT, f'{TH}_ws.png'); sheet.save(sp); print(sp)
    # 덩이: 보통 넷과 대왕 하나를 놓고 몇 장
    await ev("(()=>{const S=Core.S,w=S.slots[2],cv=document.querySelector('canvas'),H=Math.round(cv.height/cv.width*500);[[90,0],[180,0],[300,0],[400,0],[250,1]].forEach(([x,k],i)=>S.blobs.push({wk:w,x,y:H*(0.55+0.08*(i%2)),t:k?8:9,k,sd:Math.random(),ht:0,hx:x,hy:0,kt:k}));})()")
    fs = []
    for i in range(3):
        await pg.wait_for_timeout(500)
        f = os.path.join(OUT, f'_{TH}_bl{i}.png'); await pg.screenshot(path=f); fs.append(f)
    print('blobs', await ev("(Core.S.blobs||[]).filter(b=>!b.dead).map(b=>(b.k?'K':'b')+(b.on?'*':'')).join(' ')"))
    ims = [Image.open(f).crop((0, 60, 780, 1100)) for f in fs]
    sheet = Image.new('RGB', (sum(im.width for im in ims) + 10 * (len(ims) - 1), ims[0].height), 'white'); x = 0
    for im in ims: sheet.paste(im, (x, 0)); x += im.width + 10
    sp = os.path.join(OUT, f'{TH}_blob.png'); sheet.save(sp); print(sp)
    print('errs', errs); await c.close()
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS: await run(b, th)
        await b.close()
asyncio.run(main())
