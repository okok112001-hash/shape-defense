"""수량 고르기(T73a, ui qtyRow·qtyCard)를 상점 구매·황금 블록 주머니·금고 열기에서 실제로 눌러 보고 찍는다.
   −5·−1·+1·+5·최대가 맞게 움직이고 끝에서 멈추는지, 수가 바뀌어도 버튼 자리가 그대로인지, 시작 값(금고만 최대)을 본다.
   실행 (먼저 python build.py): python tests/qty_shots.py [테마,…=paper] [가로 세로=360 640]
   결과: dist/qty/<테마>_<가로>x<세로>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT/'dist/qty'; OUT.mkdir(parents=True, exist_ok=True)
A = sys.argv[1:]; THEMES = (A[0] if A else 'paper').split(','); VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (360, 640)
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.enemies=[]})()"
N = "+document.querySelector('.qty b').textContent"
POS = "JSON.stringify([...document.querySelectorAll('.qty-c .btn, .qty-c')].map(b=>{const r=b.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(v=>Math.round(v*10)/10)}))"
OFF = "[...document.querySelectorAll('.qty-c [data-qty]')].filter(b=>b.disabled).map(b=>b.dataset.qty).sort().join()"
FIT = "(()=>{const c=document.querySelector('.qty-c'),r=c.getBoundingClientRect(),q=c.querySelector('.qty b');return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&[c,q,...c.querySelectorAll('.btn,.qty-h b')].every(e=>e.scrollWidth<=e.clientWidth+1)&&[...c.querySelectorAll('.qty .btn')].every(b=>b.offsetWidth>=44&&b.offsetHeight>=44)})()"
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for th in THEMES:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
            g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); ev = g.evaluate; ims = []
            await g.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
            await g.goto((ROOT/'next/index.html').as_uri()); await g.wait_for_timeout(500)
            async def tap(s, ms=120): await g.tap(s); await g.wait_for_timeout(ms)
            async def shot():
                f = OUT/f'_{th}.png'; await g.screenshot(path=str(f)); ims.append(Image.open(f).convert('RGB')); f.unlink()
            for s in ('start', 'pickRnd', 'pickGo'): await tap(f'[data-act={s}]', 400)
            await g.wait_for_timeout(400); await ev("Core.S.bossN=2"); await ev(END); await g.wait_for_timeout(2800)
            async def run(nm, start, mx):   # 열려 있는 수량 칸을 눌러 본다
                q = lambda d: tap(f'[data-qty="{d}"]')
                check(await ev(N) == start, f'{th} {nm}: {start}개부터'); check(await ev(FIT), f'{th} {nm}: 화면 안, 넘침 없음, 버튼 44 이상'); p0 = await ev(POS); await shot()
                if start > 1:
                    check(await ev(OFF) == '1,5,max', f'{th} {nm}: 최대면 더하기와 최대가 꺼짐')
                    while await ev(N) > 1: await q(-5)
                check(await ev(N) == 1 and await ev(OFF) == '-1,-5', f'{th} {nm}: 1에서 멈추고 빼기가 꺼짐'); out = []
                for d in (1, 5, 5, -1, -5, 5): await q(d); out.append(await ev(N))
                want, n = [], 1
                for d in (1, 5, 5, -1, -5, 5): n = max(1, min(mx, n + d)); want.append(n)
                check(out == want, f'{th} {nm}: +1 +5 +5 −1 −5 +5 = {out}'); await shot()
                await q('max'); check(await ev(N) == mx and f'최대 {mx}개' in await ev("document.querySelector('.qty-t').innerText"), f'{th} {nm}: 최대 {mx}'); check(await ev(FIT), f'{th} {nm}: 두 자리 수도 넘침 없음')
                check(await ev(POS) == p0, f'{th} {nm}: 버튼 자리 그대로'); await shot()
            # 상점: 12개짜리 상품
            await ev("(()=>{const S=Core.S;S.chOff=null;S.mc=null;S.gold=1e5;S.inv.fill(null);S.shop.it[3]={k:'i',id:'pbox',price:150,n:12};S.invDirty=true})()"); await tap('#shopBtn', 700); await tap('[data-shb="3"]', 420)
            await run('상점', 1, 12); await tap('[data-qty="-5"]'); check(await ev("document.querySelector('.qty-s b').textContent") == '◆ 1050', f'{th} 상점: 7개 합계'); await tap('[data-act=shqOk]', 400)
            check(await ev("Core.S.inv.find(o=>o&&o.id==='pbox').n===7&&Core.S.shop.it[3].n===5"), f'{th} 상점: 7개 삼'); await tap('[data-act=shopNo]', 300)
            # 주머니: 가진 30개, 판에는 25개까지
            await ev("(()=>{const S=Core.S;S.inv.fill(null);S.inv[0]={kind:'i',id:'pouch',g:1,blk:1,n:30};S.inv[1]={kind:'i',id:'pbox',g:0,n:12};S.inv[2]={kind:'p',id:'heat',g:0};S.invDirty=true})()"); await g.wait_for_timeout(300)
            mx = await ev("Core.pouchMax(0)"); await tap('[data-inv="0"]', 250); await tap('[data-act=useItem]', 400); await run('주머니', 1, mx)
            await tap('[data-act=pouchNo]', 250); check(await ev("document.querySelector('#overlay').hidden&&Core.S.inv[0].n===30"), f'{th} 주머니: 취소')
            await tap('[data-act=useItem]', 400); check(await ev(N) == 1, f'{th} 주머니: 다시 열면 1부터'); await tap('[data-qty="5"]'); await tap('[data-act=pouchOk]', 300); check(await ev("Core.S.pch===6&&Core.S.inv[0].n===24"), f'{th} 주머니: 6개 사용'); await g.wait_for_timeout(300)
            # 금고: 최대부터
            await tap('[data-inv="1"]', 250); await tap('[data-act=useItem]', 400); await run('금고', 12, 12)
            await g.touchscreen.tap(VW / 2, 20); await g.wait_for_timeout(250); check(await ev("document.querySelector('#overlay').hidden&&Core.S.inv[1].n===12"), f'{th} 금고: 바깥을 누르면 닫힘')
            await tap('[data-inv="1"]', 250); await tap('[data-act=useItem]', 400); await tap('[data-qty="-5"]'); await tap('[data-act=pouchOk]', 500); check(await ev("Core.S.inv[1].n===5&&!document.querySelector('#vlt').hidden"), f'{th} 금고: 7개 엶')
            s = Image.new('RGB', (len(ims) * (VW + 6), VH), 'gray')
            for i, x in enumerate(ims): s.paste(x.resize((VW, VH), Image.LANCZOS), (i * (VW + 6), 0))
            s.save(OUT/f'{th}_{VW}x{VH}.png'); ims[1].save(OUT/f'{th}_{VW}x{VH}_shop.png'); ims[6].save(OUT/f'{th}_{VW}x{VH}_box.png'); await c.close()
        check(not errs, f'페이지 오류 {errs[:3]}'); await b.close()
    print('FAILS', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
