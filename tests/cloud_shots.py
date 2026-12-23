"""구름 화면 검사와 캡처 (T53c5). 먼저 python build.py
   무기 고르기, 실제 전투(다른 무기 넷과 함께: 적과 숫자가 가려지지 않는지), 꺼졌을 때, 두 형태, 저장하고 이어하기, 대장간 장면
   python tests/cloud_shots.py [테마,…=paper,navy] [가로 세로]  -> dist/cloud/<테마>_*.png, 틀린 것이 있으면 FAIL"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'cloud'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
bad = 0
def check(ok, msg):
    global bad; bad += not ok; print('ok  ' if ok else 'FAIL', msg)
TEAM = "['blaster','shotgun','cloud','tesla','pulse']"
BOARD = "for(let k=0;k<5;k++)for(let r=0;r<4;r++)S.m3.g[r*S.m3.C+k].s=t[k];"
SET = """(f)=>{const C=Core,S=C.S,o=S.slots[2],w=S.slots[2]=C.newWeapon('cloud');w.lv=w.hi=f<0?12:95;w.cp=o&&o.cp;if(f>=0){w.evo=true;w.form=f;w.skp=10;w.sk=f?{rainb:3,downpour:3,flood:1,fog:1}:{thunderb:3,efield:2,darkcl:1,lrod:2};}C.dirty(w);S.slotDirty=true;
  const t=%s;if(S.m3){%s}}""" % (TEAM, BOARD)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
            await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');localStorage.setItem('shape-defense-pick','[\"blaster\",\"shotgun\",\"cloud\",\"tesla\",\"pulse\"]');")
            pg = await c.new_page(); errs = []; ev = pg.evaluate
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            shot = lambda n: pg.screenshot(path=os.path.join(OUT, f'{TH}_{n}.png'))
            url = pathlib.Path(ROOT, 'next/index.html').as_uri(); await pg.goto(url); await pg.wait_for_timeout(400)
            await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
            await pg.click('[data-pw=cloud]'); await pg.click('[data-pw=cloud]'); await pg.wait_for_timeout(150); await shot('pick')
            await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(500)
            types = await ev('Core.S.slots.map(w=>w.type)'); check('cloud' in types, f'{TH}: 구름을 고르고 시작 {types}')
            await ev("(()=>{const S=Core.S;S.cheat.god=true;S.prep.rdy=0;S.wave.bq=[];const t=" + TEAM + ";t.forEach((x,k)=>{S.slots[k]=Core.newWeapon(x);S.slots[k].lv=12});" + BOARD + "S.slotDirty=true;for(let i=0;i<34;i++){const e=Core.spawn(i%5?'basic':i%2?'runner':'heavy',i%5);e.y=Core.H*(.1+.75*Math.random());e.hp=e.maxHp=1e7;e.speed=.004;}})()")
            await pg.wait_for_timeout(1800); d0 = await ev('Core.S.slots[2].dealt||0')
            for i in range(3): await pg.wait_for_timeout(300); await shot(f'play{i}')
            check(await ev('Core.S.slots[2].dealt||0') > d0 >= 0, f'{TH}: 비가 때림')
            await ev("(()=>{const S=Core.S,g=S.m3;for(let r=0;r<4;r++)for(let q=0;q<5;q++)if(g.g[r*g.C+q].s==='cloud')g.g[r*g.C+q].s='tesla'})()"); await pg.wait_for_timeout(300)
            d1 = await ev('[Core.S.slots[2].off,Core.S.slots[2].dealt||0]'); await pg.wait_for_timeout(700); d2 = await ev('Core.S.slots[2].dealt||0'); await shot('off'); check(d1[0] == 1 and d2 == d1[1], f'{TH}: 이음이 없으면 비가 멈춤 {d1} {d2}')
            for k, n in ((0, 'storm'), (1, 'foul')):
                await ev('(' + SET + f')({k})'); await pg.wait_for_timeout(700)
                if k: await ev('Core.S.slots[2].dpc=0')
                for i in range(4): await pg.wait_for_timeout(420); await shot(f'{n}{i}')
            await ev('Core.S.slots[2].dpT=.05'); await pg.wait_for_timeout(450); check(await ev("Core.S.pools.some(p=>p.kind==='flood')"), f'{TH}: 홍수'); await shot('flood')
            # 대장간 장면
            await ev('Core.test.endWave&&Core.test.endWave()'); await pg.wait_for_timeout(2600); await ev('Core.S.chOff=null'); slot = pg.locator('#weapons > *').nth(2)
            for k, n in ((-1, 'forge_base'), (0, 'forge_storm'), (1, 'forge_foul')):
                await ev('(' + SET + f')({k})'); await pg.wait_for_timeout(200)
                box = await slot.bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
                await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(250)
                if not await pg.locator('.fg').count(): await pg.touchscreen.tap(cx, cy); await pg.wait_for_timeout(500)
                check(await pg.locator('.fg').count() > 0, f'{TH}: 대장간 {n}'); await shot(n); await pg.click('[data-act=wclose]'); await pg.wait_for_timeout(300)
            # 저장하고 이어하기: 다음 웨이브를 시작해 비를 뿌리다 새로 고침
            await ev('Core.prepGo()'); await pg.wait_for_timeout(200)
            await ev("(()=>{const S=Core.S,t=" + TEAM + ";S.prep.rdy=0;S.wave.bq=[];" + BOARD + "for(let i=0;i<12;i++){const e=Core.spawn('basic',i%5);e.y=Core.H*(.2+.04*i);e.hp=e.maxHp=1e7;e.speed=.004;}})()"); await pg.wait_for_timeout(3200)
            a = await ev('({cp:Core.S.slots[2].cp,sk:Core.S.slots[2].sk,form:Core.S.slots[2].form})'); await pg.reload(); await pg.wait_for_timeout(900)
            z = await ev("Core.S&&Core.S.slots[2]?({cp:Core.S.slots[2].cp,sk:Core.S.slots[2].sk,form:Core.S.slots[2].form,t:Core.S.slots[2].type}):null"); check(bool(z) and z['t'] == 'cloud' and z['sk'] == a['sk'] and z['form'] == a['form'] and abs(z['cp'][0] - a['cp'][0]) < 60, f'{TH}: 이어하기 {z}')
            if z:
                await ev("document.querySelector('[data-act=resume]')&&document.querySelector('[data-act=resume]').click()"); await pg.wait_for_timeout(300)
                n0 = await ev('Core.S.slots[2].n'); await pg.wait_for_timeout(3500); check(await ev('Core.S.slots[2].n') > n0, f'{TH}: 이어서 비가 내림'); await shot('resume')
            check(not errs, f'{TH}: 페이지 오류 {errs[:3]}'); await c.close()
        await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
