"""진화 창(형태 고르기) 검사와 캡처 (T56). 먼저 python build.py
   python tests/evo_win_shots.py [테마,…=paper] [가로 세로=390 760] [무기,…|all=pulse] [rm]
   결과: dist/evowin/<테마>_<가로>_<무기>_<0 고르기 전 | a 첫째 | b 둘째>.png, 고르는 순간 <…>_seq.png, 진화를 누른 순간 <…>_go.png(둘 다 0.2배로 늦춤, 첫 무기만). 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]; RM = 'rm' in A; A = [a for a in A if a != 'rm']
THEMES = (A[0] if A else 'paper').split(','); VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (390, 760); WS = A[3] if len(A) > 3 else 'pulse'
OUT = os.path.join(ROOT, 'dist', 'evowin'); os.makedirs(OUT, exist_ok=True); sys.stdout.reconfigure(encoding='utf-8')
SLOW = .2; fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)
# 글·버튼이 화면 안에 들고, 소개가 자기 칸을 넘지 않고, 고르는 칸이 버튼과 겹치지 않나
FIT = """(()=>{const q=s=>document.querySelector('.evx '+s).getBoundingClientRect(),o=document.querySelector('.evx').getBoundingClientRect(),t=document.querySelector('.evx-t'),b=q('[data-act=evoOk]'),f=[...document.querySelectorAll('.evfc')].map(e=>e.getBoundingClientRect());
  return {top:q('.evx-h').bottom<=f[0].top+2, bot:q('small').bottom<=o.bottom+.5, side:f[0].left>=o.left&&f[1].right<=o.right, text:t.scrollHeight<=t.clientHeight+1, gap:f[0].bottom<t.getBoundingClientRect().top, name:[...document.querySelectorAll('.evfc b')].every(e=>e.scrollWidth<=e.clientWidth+1), full:Math.abs(o.width-document.querySelector('#app').clientWidth)<2}})()"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THEMES:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
            await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
            pg = await c.new_page(); errs = []; ev = pg.evaluate
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
            for s in ('start', 'pickRnd', 'pickGo'): await pg.tap(f'[data-act={s}]'); await pg.wait_for_timeout(400)
            await ev("(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.enemies=[]})()"); await pg.wait_for_timeout(2800)
            ws = await ev("Core.WEAPON_IDS") if WS == 'all' else WS.split(',')
            async def put(t, gold):
                await ev(f"(()=>{{const S=Core.S;S.chOff=null;S.gold={gold};const w=S.slots[2]=Core.newWeapon('{t}');w.lv=w.hi=50;Core.dirty(w);S.slotDirty=true}})()"); await pg.wait_for_timeout(150)
                if not await pg.query_selector('[data-fw="2"]'): await pg.tap('#forgeBtn'); await pg.wait_for_timeout(200)
                await pg.tap('[data-fw="2"]'); await pg.wait_for_timeout(150); await pg.tap('[data-act=evoOpen]'); await pg.wait_for_timeout(700)
            sheet = []
            for t in ws:
                pre = os.path.join(OUT, f'{th}_{VW}{"_rm" if RM else ""}_{t}'); await put(t, 1234)
                await pg.screenshot(path=pre + '_0.png'); r = [await ev(FIT)]
                y0 = await ev("document.querySelector('[data-act=evoOk]').getBoundingClientRect().top")
                check(await ev("document.querySelector('[data-act=evoOk]').disabled"), f'{th} {t}: 고르기 전에는 진화할 수 없음')
                ok = True
                for j, n in ((0, 'a'), (1, 'b')):
                    await pg.tap(f'[data-evf="{j}"]'); await pg.wait_for_timeout(1300); await pg.screenshot(path=f'{pre}_{n}.png'); r.append(await ev(FIT))
                    ok = ok and await ev(f"document.querySelector('.evx').classList.contains('s{j}')&&!document.querySelector('[data-act=evoOk]').disabled&&document.querySelector('[data-act=evoOk]').textContent.includes(Core.SKILLS['{t}'].br[{j}].name)&&Math.abs(document.querySelector('[data-act=evoOk]').getBoundingClientRect().top-{y0})<1")
                check(ok, f'{th} {t}: 두 형태를 눌러 봄 (버튼 글, 버튼 자리 그대로)')
                bad = sorted({k for x in r for k, v in x.items() if not v}); check(not bad, f'{th} {t}: 화면에 듦 {bad}')
                check(await ev("(()=>{const w=Core.S.slots[2],d=Core.stats(w).dmg,v=[...document.querySelectorAll('.evx-up i,.evx-up b')].map(e=>parseFloat(e.textContent.replace(/,/g,'')));return Math.abs(v[0]/d-1)<.02&&Math.abs(v[1]/d/Core.CFG.evoAtk-1)<.02&&document.querySelector('.evx-up em').textContent==='+30%'})()"), f'{th} {t}: 진화 전후 공격력')
                sheet += [pre + '_a.png', pre + '_b.png']
                await pg.tap('[data-act=evoClose]'); await pg.wait_for_timeout(150)
                check(await ev("!document.querySelector('.evx')&&!!document.querySelector('.modal.fg')"), f'{th} {t}: 닫으면 대장간')
            t = ws[0]; pre = os.path.join(OUT, f'{th}_{VW}{"_rm" if RM else ""}_{t}')
            await put(t, 450); check(await ev("(()=>{const b=document.querySelector('[data-act=evoOk]');return b.disabled&&b.textContent==='◆ 50 부족'})()"), f'{th}: 재화가 모자라면 못 누름'); await pg.screenshot(path=pre + '_short.png')
            await pg.tap('[data-act=evoClose]'); await put(t, 1234)
            cdp = await c.new_cdp_session(pg); await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', {'playbackRate': SLOW})
            await ev(f"(()=>{{const st=window.setTimeout;window.setTimeout=(f,d,...a)=>st(f,(d||0)/{SLOW},...a);const o=performance.now.bind(performance),b=o();performance.now=()=>b+(o()-b)*{SLOW};window.__n=()=>performance.now()}})()")
            async def seq(sel, ts, name):
                t0 = await ev("__n()"); await pg.tap(sel); fs = []
                for x in ts:
                    await pg.wait_for_function(f"__n()-{t0}>={x*1000}", polling=5); f = f'{pre}_t.png'; await pg.screenshot(path=f); fs.append(Image.open(f).convert('RGB').resize((VW * 3 // 4, VH * 3 // 4), Image.LANCZOS))
                n = (len(fs) + 1) // 2; im = Image.new('RGB', (n * (VW * 3 // 4 + 4), 2 * (VH * 3 // 4 + 4)), 'gray')
                for i, m in enumerate(fs): im.paste(m, ((i % n) * (VW * 3 // 4 + 4), (i // n) * (VH * 3 // 4 + 4)))
                im.save(f'{pre}_{name}.png'); os.remove(f'{pre}_t.png')
            await seq('[data-evf="0"]', [.1, .25, .4, .5, .6, .7, .85, 1.2], 'seq')
            await seq('[data-act=evoOk]', [.06, .15, .25, .35, .45, .55, .65, 1.0], 'go')
            check(await ev("Core.S.slots[2].evo&&Core.S.slots[2].form===0&&Core.S.gold===1234-Core.CFG.evoCost"), f'{th}: 진화함')
            await cdp.send('Animation.setPlaybackRate', {'playbackRate': 1}); await pg.wait_for_timeout(8000)
            check(await ev("!document.querySelector('.evx')&&!document.querySelector('.evfly')&&!!document.querySelector('.modal.skm')"), f'{th}: 연출이 걷히고 스킬 창이 이어짐')
            check(not errs, f'{th}: 페이지 오류 없음 {errs[:3]}'); await c.close()
            if len(ws) > 1:
                im = [Image.open(f).convert('RGB').resize((VW // 2 * 3 // 2, VH // 2 * 3 // 2), Image.LANCZOS) for f in sheet]; w, h = im[0].size; o = Image.new('RGB', (w * 8, h * ((len(im) + 7) // 8)))
                for i, m in enumerate(im): o.paste(m, (i % 8 * w, i // 8 * h))
                o.save(os.path.join(OUT, f'{th}_{VW}_all.png'))
        await b.close()
    print('모두 통과' if not fails else f'실패 {len(fails)}'); sys.exit(1 if fails else 0)
asyncio.run(main())
