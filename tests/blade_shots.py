"""칼 화면 검사와 캡처 (T53c3). 먼저 python build.py
   무기 그림(기본·두 형태·다른 무기와 나란히), 대장간 장면 셋, 실제 전투(다른 무기 넷과 함께), 한붓 베기를 손가락으로 긋기
   python tests/blade_shots.py [테마,…=paper,navy] [가로 세로]  -> dist/blade/<테마>_*.png, 틀린 것이 있으면 FAIL"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'blade'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
bad = 0
def check(ok, msg):
    global bad; bad += not ok; print('ok  ' if ok else 'FAIL', msg)
SET = """(f)=>{const C=Core,S=C.S,w=S.slots[2]=C.newWeapon('blade');w.lv=w.hi=f<0?12:95;if(f>=0){w.evo=true;w.form=f;w.skp=10;w.sk=f?{flurry:3,shade:2,hack:1,bdance:2}:{iai:3,halve:2,onestroke:1,afterim:2};}C.dirty(w);S.slotDirty=true;
  for(let r=0;r<4;r++)if(S.m3)S.m3.g[r*S.m3.C+2].s='blade';}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
            await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');localStorage.setItem('shape-defense-pick','[\"blaster\",\"shotgun\",\"blade\",\"tesla\",\"pulse\"]');")
            pg = await c.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            shot = lambda n: pg.screenshot(path=os.path.join(OUT, f'{TH}_{n}.png'))
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(400)
            await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
            await pg.click('[data-pw=blade]'); await pg.click('[data-pw=blade]'); await pg.wait_for_timeout(150); await shot('pick')
            await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(500)
            types = await pg.evaluate('Core.S.slots.map(w=>w.type)'); check('blade' in types, f'{TH}: 칼을 고르고 시작 {types}')
            await pg.evaluate("(()=>{const S=Core.S;S.cheat.god=true;S.prep.rdy=0;S.wave.bq=[];const t=['blaster','shotgun','blade','tesla','pulse'];t.forEach((x,k)=>{S.slots[k]=Core.newWeapon(x);S.slots[k].lv=12});for(let k=0;k<5;k++)for(let r=0;r<4;r++)S.m3.g[r*S.m3.C+k].s=t[k];S.slotDirty=true;for(let i=0;i<34;i++){const e=Core.spawn(i%5?'basic':'runner',i%5);e.y=Core.H*(.2+.7*Math.random());e.hp=e.maxHp=1e7;e.speed=.004;}})()")
            for i in range(4): await pg.wait_for_timeout(170); await shot(f'play{i}')
            # 한붓 베기: 무기 칸 두 번 → 느려짐 → 긋기
            await pg.evaluate('(' + SET + ')(0)'); await pg.wait_for_timeout(300)
            slot = pg.locator('#weapons > *').nth(2) if await pg.locator('#weapons > *').count() else None
            box = await slot.bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
            await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(250); await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(120)
            check(await pg.evaluate('!!Core.S.br'), f'{TH}: 두 번 눌러 긋기를 기다림'); t0 = await pg.evaluate('Core.S.t'); await pg.wait_for_timeout(500)
            dt = await pg.evaluate('Core.S.t') - t0; check(dt < 0.15, f'{TH}: 시간이 느려짐 ({dt:.3f}초 / 실제 0.5초)'); await shot('brush0')
            f = await pg.locator('#field').bounding_box(); P = [(f['x'] + f['width'] * (.15 + .7 * i / 14), f['y'] + f['height'] * (.7 - .45 * i / 14 + (.08 if i % 4 < 2 else 0))) for i in range(15)]
            cdp = await c.new_cdp_session(pg); send = lambda t, q: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': q[0], 'y': q[1]}] if q else []})
            await send('touchStart', P[0])
            for q in P[1:]: await send('touchMove', q); await pg.wait_for_timeout(16)
            await shot('brush1'); await send('touchEnd', None); await pg.wait_for_timeout(330); await shot('brush2')
            r = await pg.evaluate('[!Core.S.br, Core.S.slots[2].brT, Core.S.slots[2].dealt]'); check(r[0] and r[1] > 5 and r[2] > 0, f'{TH}: 그은 뒤 쿨타임 {r}')
            await pg.evaluate("Core.S.slots[2].brT=0"); await pg.wait_for_timeout(200); await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(200)
            if not await pg.evaluate('!!Core.S.br'): await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(100)
            on = await pg.evaluate('!!Core.S.br'); await pg.wait_for_timeout(4600); check(on and await pg.evaluate('!Core.S.br && Core.S.slots[2].brT > 0'), f'{TH}: 안 그으면 저절로 끝남')
            await pg.evaluate('(' + SET + ')(1)'); await pg.wait_for_timeout(1500); await shot('nanmu')
            # 난도질 (T77): 무기 칸 두 번 → 느려짐 → 전장을 한 번 터치하면 바로 끝나고 벰
            await pg.evaluate("Core.S.slots[2].dealt=0;Core.S.slots[2].cd=99"); await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(250); await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(200)
            check(await pg.evaluate('!!Core.S.br&&Core.S.br.hk===1'), f'{TH}: 두 번 눌러 터치를 기다림'); await shot('hack0')
            await pg.touchscreen.tap(f['x'] + f['width'] * .7, f['y'] + f['height'] * .4); await pg.wait_for_timeout(260); await shot('hack1'); await pg.wait_for_timeout(900)
            r = await pg.evaluate('[!Core.S.br, Core.S.slots[2].hkT, Core.S.slots[2].dealt]'); check(r[0] and r[1] > 5 and r[2] > 0, f'{TH}: 한 번 터치로 벰, 쿨타임 {r}')
            # 대장간 장면
            await pg.evaluate('Core.test.endWave&&Core.test.endWave()'); await pg.wait_for_timeout(2600); await pg.evaluate('Core.S.chOff=null')
            for k, n in ((-1, 'forge_base'), (0, 'forge_iai'), (1, 'forge_nanmu')):
                await pg.evaluate('(' + SET + f')({k})'); await pg.wait_for_timeout(200)
                box = await slot.bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2   # 정비 때는 기지 띠만큼 무기 칸이 내려와 있다
                await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(250)
                if not await pg.locator('.fg').count(): await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(500)
                check(await pg.locator('.fg').count() > 0, f'{TH}: 대장간 {n}'); await shot(n); await pg.click('[data-act=wclose]'); await pg.wait_for_timeout(300)
            check(not errs, f'{TH}: 페이지 오류 {errs[:3]}'); await c.close()
        await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
