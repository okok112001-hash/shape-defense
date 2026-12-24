"""통장 연출 (T48-그림, T73b-그림) 캡처: 이자가 통장에 붙는 동전(iv), 가득 차 넘친 이자가 상점 버튼의 재화로 튀어나가는 동전(over), 처음부터 가득(full),
   통장이 펼쳐지는 창(open), 통장 창의 넣기·빼기 동전(dep·wd), 가득 채우면 찍히는 도장(seal). 연출을 SLOW 배로 늦춰 여러 장을 찍고 한 장에 모은다.
   실행 (저장소 루트, 먼저 python build.py): python tests/bank_fx_shots.py [테마,…] [rm]
   결과: dist/bank_fx/sheet_<테마>_<장면>.png, 페이지 오류가 있으면 FAIL"""
import asyncio, os, sys, pathlib
sys.stdout.reconfigure(encoding='utf-8')
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'bank_fx'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
RM = 'rm' in sys.argv[2:]
SLOW = 0.15
fails = []
def sheet(frames, box, name, cols=6, k=1.0):
    x0, y0, x1, y1 = box; fw, fh = int((x1 - x0) * k), int((y1 - y0) * k)
    rows = (len(frames) + cols - 1) // cols
    sh = Image.new('RGB', (cols * fw, rows * (fh + 16)), 'white'); d = ImageDraw.Draw(sh)
    for i, (f, t) in enumerate(frames):
        im = Image.open(f).convert('RGB').crop(box).resize((fw, fh)); x = (i % cols) * fw; y = (i // cols) * (fh + 16)
        sh.paste(im, (x, y + 16)); d.text((x + 4, y + 2), f'{t:.2f}s', fill='black')
    p = os.path.join(OUT, name); sh.save(p); print(p)
async def run(p, TH):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1'); localStorage.setItem('shape-defense-tut','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    async def tap(s, w=250): await pg.tap(s); await pg.wait_for_timeout(w)
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
    await ev("(()=>{const S=Core.S;S.prep.rdy=0;S.pacts=['interest'];S.bank=2000;S.gold=1500;})()")
    await pg.wait_for_timeout(1500)
    cdp = await c.new_cdp_session(pg)
    await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', {'playbackRate': SLOW})
    await ev(f"""(()=>{{const o=performance.now.bind(performance),b=o();performance.now=()=>b+(o()-b)*{SLOW};
      const st=window.setTimeout;window.setTimeout=(f,d,...a)=>st(f,(d||0)/{SLOW},...a);}})()""")
    async def film(times, tag, start):
        await ev("window.__t0=performance.now()"); await start()
        fr = []
        for i, t in enumerate(times):
            await pg.wait_for_function(f"performance.now()-window.__t0>={t*1000}", polling=5)
            el = await ev("performance.now()-window.__t0")
            f = os.path.join(OUT, f'{TH}_{tag}_{i:02d}.png'); await pg.screenshot(path=f); fr.append((f, el / 1000))
        return fr
    # 1. 이자: 웨이브를 막는 순간부터
    END = ("""(()=>{const S=Core.S,wv=S.wave;S.hp=S.maxHp;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;for(const e of S.enemies)e.dead=true;S.enemies=[];})()""")
    fr = await film([0.8 + 0.08 * i for i in range(18)] + [2.6], 'iv', lambda: ev(END))
    sheet(fr, (0, 80, 780, 720), f'sheet_{TH}{"_rm" if RM else ""}_iv.png', k=0.5)
    await pg.wait_for_timeout(int(1500 / SLOW))
    # 2. 넘친 이자: 통장으로 들어가다 가득 차면 상점 버튼으로. 처음부터 가득이면 모두 상점 버튼으로
    for tag, bank in (('over', 3500), ('full', 4000)):
        await ev(f"(()=>{{const S=Core.S;S.bank={bank};S.gold=300;S.mc=null;S.chOff=null;Core.prepGo();S.prep.rdy=0;S.spawnAcc=-1e9}})()"); await pg.wait_for_timeout(int(400 / SLOW))
        fr = await film([1.2 + 0.09 * i for i in range(20)] + [3.2], tag, lambda: ev("Core.S.mc=null;" + END))
        sheet(fr, (0, 80, 780, 1520), f'sheet_{TH}{"_rm" if RM else ""}_{tag}.png', cols=7, k=0.4)
        s = await ev("[Math.floor(Core.S.gold), Core.S.bank, document.getElementById('goldHave').textContent]"); print(TH, tag, s)
        if s[2] != f'◆ {s[0]}': fails.append(f'{TH} {tag}: {s}')
        await ev("Core.S.mc=null;Core.S.chOff=null;1")
    await ev("(()=>{const S=Core.S;S.bank=2600;S.gold=1500;S.intrL=[{n:8,v:532,g:0},{n:9,v:692,g:0},{n:10,v:900,g:0}]})()"); await pg.wait_for_timeout(int(300 / SLOW))
    # 3. 창이 열리며 펼쳐짐
    fr = await film([0.04 + 0.05 * i for i in range(12)], 'open', lambda: pg.tap('[data-act=bankOpen]'))
    await pg.wait_for_timeout(int(600 / SLOW))
    bx = await ev("(()=>{const r=document.querySelector('.modal.bank').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()")
    box = (max(0, int(bx[0] * 2) - 20), int(bx[1] * 2) - 40, min(780, int(bx[2] * 2) + 20), int(bx[3] * 2) + 10)
    sheet(fr, box, f'sheet_{TH}{"_rm" if RM else ""}_open.png', k=0.5)
    # 4. 넣기 (절반), 5. 빼기 (전부), 6. 가득
    async def dep(): await pg.locator('.modal.bank .bk-g').nth(0).locator('.btn').nth(0).tap()
    fr = await film([0.04 + 0.06 * i for i in range(17)] + [1.6], 'dep', dep)
    sheet(fr, box, f'sheet_{TH}{"_rm" if RM else ""}_dep.png', k=0.5)
    await pg.wait_for_timeout(int(800 / SLOW))
    async def wd(): await pg.locator('.modal.bank .bk-g').nth(1).locator('.btn').nth(1).tap()
    fr = await film([0.04 + 0.06 * i for i in range(17)] + [1.6], 'wd', wd)
    sheet(fr, box, f'sheet_{TH}{"_rm" if RM else ""}_wd.png', k=0.5)
    await pg.wait_for_timeout(int(800 / SLOW)); await ev("Core.S.gold=6000;1")
    fr = await film([0.5 + 0.06 * i for i in range(17)] + [1.8], 'seal', lambda: pg.locator('.modal.bank .bk-g').nth(0).locator('.btn').nth(1).tap())
    sheet(fr, box, f'sheet_{TH}{"_rm" if RM else ""}_seal.png', k=0.5)
    s = await ev("[Math.floor(Core.S.gold), Core.S.bank, document.getElementById('bkG').textContent, document.getElementById('bkB').textContent]")
    if s[2:] != [f'◆ {s[0]}', f'◆ {s[1]}']: fails.append(f'{TH} 끝: {s}')
    print(TH, 'end', s)
    if errs: fails.append(f'{TH}: {errs[:3]}'); print('FAIL', errs[:3])
    await b.close()
async def main():
    async with async_playwright() as p:
        for th in THS: await run(p, th)
    print('FAIL' if fails else 'all ok'); sys.exit(1 if fails else 0)
asyncio.run(main())
