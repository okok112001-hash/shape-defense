"""새로 만든 보스(T30: 거대체, 분열체, 소환체 대형 셋, 방패체, 부식 번짐, 교란 세로줄)를 찍는다.
   실행: python tests/boss_shots.py [테마=paper] [rm]   -> dist/boss/<테마>_*.png"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEME = sys.argv[1] if len(sys.argv) > 1 else 'paper'
RM = 'rm' in sys.argv[2:]
OUT = os.path.join(ROOT, 'dist', 'boss'); os.makedirs(OUT, exist_ok=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.add_init_script(f"localStorage.setItem('shape-defense-theme', '{THEME}'); localStorage.setItem('shape-defense-mute', '1');")
        await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(700)
        btn = await pg.query_selector('text=시작')
        if btn: await btn.click()
        await pg.wait_for_timeout(600)
        ev = pg.evaluate
        async def shot(name, w=0):
            if w: await pg.wait_for_timeout(w)
            await pg.screenshot(path=os.path.join(OUT, f'{THEME}{"_rm" if RM else ""}_{name}.png'))
        await ev("() => { const S = Core.S; S.cheat = { god: true }; S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = 0; const T = ['blaster', 'shotgun', 'laser', 'mortar', 'tesla']; T.forEach((t, k) => { S.slots[k] = Core.newWeapon(t); }); for (let i = 0; i < 25; i++) S.m3.g[i].s = T[i % 5]; S.m3.pool = T; S.slotDirty = true; }")
        async def call(t):
            await ev(f"() => {{ const S = Core.S; S.enemies = S.enemies.filter(e => {{ e.dead = true; return false; }}); S.pendingBoss = null; Core.test.boss('{t}'); }}")
            if t == 'giant': await shot('0_giant_warn', 1800)
            await pg.wait_for_function(f"() => Core.S.enemies.some(e => e.type === '{t}')")
            await ev(f"() => {{ const e = Core.S.enemies.find(e => e.type === '{t}'); e.hp = e.maxHp = 1e7; e.abT = 99; }}")
        boss = "Core.S.enemies.find(e => e.boss && !e.dead)"
        await call('giant'); await shot('1_giant', 2500)
        await ev(f"() => {{ {boss}.y = 260; }}"); await shot('2_giant_mid', 700)
        await call('split'); await ev(f"() => {{ const e = {boss}; e.y = 160; Core.kill(e); for (const o of Core.S.enemies) o.hp = o.maxHp = 1e7; }}"); await shot('3_split1', 900)
        await ev("() => { for (const o of Core.S.enemies.filter(o => o.sp === 1)) Core.kill(o); for (const o of Core.S.enemies) o.hp = o.maxHp = 1e7; }"); await shot('4_split2', 900)
        await call('summon'); await ev(f"() => {{ const e = {boss}; e.y = 170; e.speed = 0; }}")
        for k, n, w in [(0, 'arrow', 900), (1, 'snake', 3600), (2, 'ring', 1300)]:
            await ev(f"""() => {{ const e = {boss}; Core.S.enemies = [e]; for (let i = 0; i < 3; i++) Core.spawn('swarm', 1 + i, 110 + i * 120, 40 + i * 30); e.abT = 99; const go = () => {{
                const a = new Set(Core.S.enemies); e.abT = 0; Core.step(1 / 60); if (e.sk !== {k}) {{ Core.S.enemies = Core.S.enemies.filter(o => a.has(o)); go(); }} }}; go(); for (const o of Core.S.enemies) o.hp = o.maxHp = 1e7; }}""")
            await shot(f'5_{n}', w)
        await shot('5_ring_out', 1900)
        await call('shield'); await ev(f"() => {{ const e = {boss}; e.speed = 0; e.y = 200; }}"); await shot('6_shield_open', 2500); await shot('7_shield_up', 2600)
        await call('corrode'); await ev(f"() => {{ const e = {boss}; e.speed = 0; const b = Core.S.m3, o = b.g[12]; o.ru = 8; o.rs = 1; }}"); await shot('8_rust', 700); await shot('9_rust_spread', 2600)
        await call('jumble'); await ev(f"() => {{ const e = {boss}; e.speed = 0; Core.S.m3.jw = {{ rows: [], cols: [3], t: 4 }}; }}"); await shot('a_col', 1500); await shot('b_col_after', 3600)
        await call('charge'); await ev(f"() => {{ const e = {boss}; e.speed = 0; e.y = 150; e.ch = {{ pw: 1, ph: 0, t: 1.5, to: e.lane }}; }}"); await shot('c_chase', 1000); await shot('d_chase_go', 650)
        await call('corrode'); await ev(f"() => {{ const S = Core.S, e = {boss}; e.speed = 0; e.abT = 99; const b = S.m3, T = ['blaster', 'shotgun', 'laser', 'mortar', 'tesla']; for (let i = 0; i < 25; i++) b.g[i] = {{ s: T[i % 5], id: 5000 + i }}; b.g[11].s = 'laser'; b.g[12].ru = 6; b.g[12].rs = 3; }}")
        for k in range(5): await shot(f'e_creep{k}', 600 if k else 400)
        print('errors', errs)
        await b.close()
asyncio.run(main())
