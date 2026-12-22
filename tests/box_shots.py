"""파츠 금고 여는 연출(T53b-그림, ui bxOpen)을 시계를 손으로 돌려 시각마다 찍는다.
   실행 (먼저 python build.py): python tests/box_shots.py [pbox|sbox] [테마] [가장 높은 등급 0~3] [나머지 개수 0~14] [가로 세로] [시각 ms,…]. 결과: dist/box/"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT/'dist/box'; OUT.mkdir(parents=True, exist_ok=True)
A = sys.argv[1:]
if A and A[0] not in ('pbox', 'sbox'): A = ['pbox'] + A   # 금고 종류를 빼면 보급형 (테마부터 적어도 됨)
A += [None] * 7
BOX, TH, Q, N = A[0] or 'pbox', A[1] or 'paper', int(A[2] or 3), int(A[3] or 5)
W, H = int(A[4] or 390), int(A[5] or 760); TS = [int(x) for x in (A[6] or '200,450,900,1400,2000,2300,2450,2600,2800,3000,3300,3800').split(',')]
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.enemies=[]})()"
CLOCK = "(()=>{const P=performance.now.bind(performance),R=requestAnimationFrame.bind(window);let f=null,q=[];performance.now=()=>f==null?P():f;window.requestAnimationFrame=cb=>f==null?R(cb):(q.push(cb),0);window.__freeze=()=>{f=P()};window.__adv=(ms)=>{for(let i=0;i<ms/16;i++){f+=16;const a=q;q=[];for(const x of a)x(f)}}})()"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); c = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, has_touch=True, is_mobile=True)
        g = await c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
        await g.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
        await g.add_init_script(CLOCK); await g.goto((ROOT/'next/index.html').as_uri()); await g.wait_for_timeout(500)
        for s in ('start', 'pickRnd', 'pickGo'): await g.tap(f'[data-act={s}]'); await g.wait_for_timeout(400)
        await g.wait_for_timeout(400); await g.evaluate("Core.S.bossN=2"); await g.evaluate(END); await g.wait_for_timeout(2800)
        # 가장 높은 등급이 Q 가 될 때까지 다시 연다
        await g.evaluate(f"(()=>{{const S=Core.S,u=Core.useItem;S.chOff=null;S.inv[0]={{kind:'i',id:'{BOX}',g:0,n:{N + 1}}};Core.useItem=(i,a)=>{{const s=JSON.stringify(S.inv);let r;for(let t=0;t<9000;t++){{S.inv=JSON.parse(s);r=u(i,a);if(r.q==={Q})break;}}return r}}}})()")
        await g.tap('[data-inv="1"]'); await g.wait_for_timeout(150); await g.tap('[data-inv="0"]'); await g.wait_for_timeout(250); await g.tap('[data-act=useItem]')
        if N: await g.wait_for_timeout(250); await g.evaluate("__freeze();document.querySelector('[data-act=pouchOk]').click()")
        else: await g.evaluate("__freeze()")
        ims, t0 = [], 0
        for t in TS:
            await g.evaluate(f'__adv({t - t0})'); t0 = t; f = OUT/f'_{TH}_{BOX}_{Q}_{N}.png'; await g.screenshot(path=str(f)); ims.append(Image.open(f).convert('RGB').resize((W * 2 // 3, H * 2 // 3), Image.LANCZOS)); f.unlink()
        w, h = ims[0].size; n = 6; s = Image.new('RGB', (w * min(n, len(ims)), h * ((len(ims) + n - 1) // n)))
        for i, x in enumerate(ims): s.paste(x, (i % n * w, i // n * h))
        f = OUT/f'{TH}_{BOX}_{Q}_{N}_{W}x{H}.png'; s.save(f); print('errs', errs, f); await b.close(); sys.exit(1 if errs else 0)
asyncio.run(main())
