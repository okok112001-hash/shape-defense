"""드론 화면 검사와 캡처 (T53c4). 먼저 python build.py
   무기 고르기, 실제 전투(다른 무기 넷과 함께: 기본·끝 칸의 사거리·편대·모함), 무기가 꺼지면 내려앉음, 저장하고 이어하기, 대장간 장면 셋
   python tests/drone_shots.py [테마,…=paper,navy] [가로 세로]  -> dist/drone/<테마>_*.png, 틀린 것이 있으면 FAIL"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'drone'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
bad = 0
def check(ok, msg):
    global bad; bad += not ok; print('ok  ' if ok else 'FAIL', msg)
SET = """(f)=>{const C=Core,S=C.S,w=S.slots[2]=C.newWeapon('drone');w.lv=w.hi=f<0?12:95;if(f>=0){w.evo=true;w.form=f;w.skp=14;w.sk=f?{bigbody:3,tractor:2,hangar:1,bombrun:1,supply:3}:{addfl:3,encirc:1,kamikaze:3,swoop:3};}C.dirty(w);S.slotDirty=true;
  for(let r=0;r<4;r++)if(S.m3)S.m3.g[r*S.m3.C+2].s='drone';}"""
FOES = "for(let i=0;i<26;i++){const e=Core.spawn(i%6===5?'heavy':i%5?'basic':'runner',i%5);e.y=Core.H*(.12+.55*((i*7)%26)/26);e.hp=e.maxHp=1e7;e.speed=.004;}"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
            await c.add_init_script(f"if(!localStorage.getItem('shape-defense-theme')){{localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');localStorage.setItem('shape-defense-pick','[\"blaster\",\"shotgun\",\"drone\",\"tesla\",\"pulse\"]');}}")
            pg = await c.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            shot = lambda n: pg.screenshot(path=os.path.join(OUT, f'{TH}_{n}.png'))
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(400)
            await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
            await pg.click('[data-pw=drone]'); await pg.click('[data-pw=drone]'); await pg.wait_for_timeout(150); await shot('pick')
            await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(500)
            types = await pg.evaluate('Core.S.slots.map(w=>w.type)'); check('drone' in types, f'{TH}: 드론을 고르고 시작 {types}')
            check(await pg.evaluate("Core.S.slots.find(w=>w.type==='drone').dr[0].up") == 0, f'{TH}: 준비 시간에는 앉아 있음'); await shot('ready')
            await pg.evaluate("(()=>{const S=Core.S;S.cheat.god=true;S.prep.rdy=0;S.wave.bq=[];const t=['blaster','shotgun','drone','tesla','pulse'];t.forEach((x,k)=>{S.slots[k]=Core.newWeapon(x);S.slots[k].lv=12});for(let k=0;k<5;k++)for(let r=0;r<4;r++)S.m3.g[r*S.m3.C+k].s=t[k];S.slotDirty=true;" + FOES + "})()")
            await pg.wait_for_timeout(900)
            for i in range(3): await pg.wait_for_timeout(230); await shot(f'play{i}')
            check(await pg.evaluate("(()=>{const w=Core.S.slots[2],d=w.dr[0];return d.up===1&&w.dealt>0})()"), f'{TH}: 떠올라 쏨')
            # 끝 칸 (T55c): 세 레인만 노리고, 고르면 사거리 표시도 세 레인
            await pg.evaluate("(()=>{const S=Core.S,g=S.m3.g,w=S.slots[0]=Core.newWeapon('drone');w.lv=12;S.slots[2]=Core.newWeapon('blaster');for(let r=0;r<4;r++){g[r*S.m3.C].s='drone';g[r*S.m3.C+2].s='blaster';}S.slotDirty=true;window._bad=0;window._iv=setInterval(()=>{for(const d of S.slots[0].dr||[])if(d.tg&&d.tg.x-d.tg.r*.4>300.01)window._bad++;},16)})()")
            await pg.wait_for_timeout(300); bx = await pg.locator('#weapons > *').nth(0).bounding_box(); await pg.touchscreen.tap(bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] / 2)
            for i in range(2): await pg.wait_for_timeout(700); await shot(f'edge{i}')
            check(await pg.evaluate("(()=>{clearInterval(window._iv);const w=Core.S.slots[0];return window._bad===0&&w.dealt>0})()"), f'{TH}: 끝 칸은 세 레인의 적만')
            await pg.evaluate("Core.S.enemies.forEach(e=>{if(e.x<310)e.dead=true})"); await pg.wait_for_timeout(1600); await shot('edge_wait')   # 사거리 밖에만 적: 칸 위에서 기다림
            await pg.touchscreen.tap(bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] / 2); await pg.evaluate("(()=>{const S=Core.S,g=S.m3.g;S.slots[0]=Core.newWeapon('blaster');S.slots[0].lv=12;for(let r=0;r<4;r++)g[r*S.m3.C].s='blaster';S.slotDirty=true;" + FOES + "})()")
            for f, n in ((0, 'squad'), (1, 'carrier')):
                await pg.evaluate('(' + SET + f')({f})'); await pg.wait_for_timeout(2400)
                for i in range(4): await pg.wait_for_timeout(420); await shot(f'{n}{i}')
            check(await pg.evaluate("(()=>{const S=Core.S;return [1,3].some(k=>S.slots[k].sup&&Core.supM(S.slots[k])>1)})()"), f'{TH}: 보급을 받은 옆 무기')
            # 꺼지면(이음 없음) 내려앉고 쏘지 않는다
            await pg.evaluate("(()=>{const m=Core.S.m3;for(let r=0;r<m.R;r++)m.g[r*m.C+2].s=r%2?'blaster':'pulse';})()"); await pg.wait_for_timeout(1500); n0 = await pg.evaluate('Core.S.slots[2].n'); await pg.wait_for_timeout(500); await shot('off')
            r = await pg.evaluate("(()=>{const w=Core.S.slots[2],d=w.dr[0];return [w.off,d.up,Math.abs(d.x-250),w.n]})()"); check(r[0] and r[1] == 0 and r[2] < 6 and r[3] == n0, f'{TH}: 꺼지면 내려앉음 {r}')
            # 저장하고 이어하기: 드론은 칸에서 다시 떠오르고 오류가 없다
            await pg.evaluate('(' + SET + ')(1)'); await pg.wait_for_timeout(2600); await pg.reload(); await pg.wait_for_timeout(900)
            for q in ('text=이어하기', '[data-act=resume]', 'text=계속'):
                if await pg.locator(q).count():
                    try: await pg.locator(q).first.click(timeout=800); break
                    except Exception: pass
            await pg.wait_for_timeout(1500)
            r = await pg.evaluate("(()=>{const S=Core.S,w=S&&S.slots.find(x=>x&&x.type==='drone');return w?[w.form,Object.keys(w.sk).length,w.dr?w.dr.length:0]:null})()"); check(r and r[0] == 1 and r[1] == 5 and r[2] == 1, f'{TH}: 이어하기 {r}'); await shot('resume')
            # 대장간 장면
            await pg.evaluate('Core.test.endWave&&Core.test.endWave()'); await pg.wait_for_timeout(2600); await pg.evaluate('Core.S.chOff=null')
            slot = pg.locator('#weapons > *').nth(2)
            for k, n in ((-1, 'forge_base'), (0, 'forge_squad'), (1, 'forge_carrier')):
                await pg.evaluate('(' + SET + f')({k})'); await pg.wait_for_timeout(200)
                box = await slot.bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
                await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(250)
                if not await pg.locator('.fg').count(): await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(500)
                check(await pg.locator('.fg').count() > 0, f'{TH}: 대장간 {n}'); await shot(n); await pg.click('[data-act=wclose]'); await pg.wait_for_timeout(300)
            check(not errs, f'{TH}: 페이지 오류 {errs[:3]}'); await c.close()
        await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
