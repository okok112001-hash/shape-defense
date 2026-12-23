"""진화 무기 그림 모두(무기마다 둘) (T53c-그림) 캡처와 검사. 먼저 python build.py
   무기마다 두 형태를 실제 무기 칸(정비 때), 대장간 장면, 스킬 창 머리, 진화 창에서 찍어 한 장에 모은다. 진화하는 연출이 고른 형태의 그림으로 끝나는지도 본다.
   python tests/form_shots.py [테마,…=paper] [가로 세로] [rm]  -> dist/form/sheet_<테마>_<가로>.png (한 장), evo_<테마>_<가로>_<무기>.png (진화 창)
   결과가 이상하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib, io
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'form'); os.makedirs(OUT, exist_ok=True)
AR = [a for a in sys.argv[1:] if a != 'rm']; RM = 'rm' in sys.argv
THS = (AR[0] if AR else 'paper').split(',')
VW, VH = (int(AR[1]), int(AR[2])) if len(AR) > 2 else (390, 760)
Z = 2; fails = 0
def check(ok, what):
    global fails
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails += 1
async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=Z, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
    await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(200); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(500)
    ev = pg.evaluate
    await ev("(()=>{const S=Core.S,wv=S.wave;S.cheat.god=true;S.prep.rdy=0;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;S.enemies=[];S.gold=20000;})()")
    await pg.wait_for_timeout(2800)
    types = await ev("Core.WEAPON_IDS.filter(t=>Core.SKILLS[t])")
    names = await ev("Object.fromEntries(Core.WEAPON_IDS.filter(t=>Core.SKILLS[t]).map(t=>[t,[Core.WEAPONS[t].name,...Core.SKILLS[t].br.map(b=>b.name)]]))")
    async def crop(sel, pad=0):
        r = await ev(f"(()=>{{const r=document.querySelector({sel!r}).getBoundingClientRect();return [r.x,r.y,r.width,r.height]}})()")
        im = Image.open(io.BytesIO(await pg.screenshot())).convert('RGB')
        return im.crop([int(v * Z) for v in (max(0, r[0] - pad), max(0, r[1] - pad), min(VW, r[0] + r[2] + pad), min(VH, r[1] + r[3] + pad))])
    async def put(t, f):   # 가운데 칸에 그 형태의 무기 (f -1 이면 진화 전 50강)
        await ev(f"(()=>{{const w=Core.newWeapon('{t}');w.lv=w.hi={62 if f >= 0 else 50};w.evo={'true' if f >= 0 else 'false'};if({f}>=0){{w.form={f};w.skp=3;w.sk={{}};}}Core.S.slots[2]=w;Core.dirty(w);Core.S.slotDirty=true;}})()")
        await pg.wait_for_timeout(180)
    shots = {}
    for t in types:
        for f in (0, 1):
            await put(t, f)
            slot = await crop('[data-slot="2"]', 6)
            await pg.tap('#forgeBtn'); await pg.wait_for_timeout(250)
            await pg.tap('[data-fw="2"]'); await pg.wait_for_timeout(500)
            scene = await crop('.scn.fgs')
            chip = await crop('[data-fw="2"]', 3)
            await pg.tap('[data-act=skOpen]'); await pg.wait_for_timeout(450)
            head = await crop('.skhead')
            await pg.tap('[data-act=skClose]'); await pg.wait_for_timeout(200)
            if await pg.query_selector('[data-act=wclose]'): await pg.tap('[data-act=wclose]')
            await pg.wait_for_timeout(150)
            shots[t, f] = (slot, scene, chip, head)
        # 진화 창: 고르기 전, 두 형태를 눌러 본 모습
        await put(t, -1)
        await pg.tap('#forgeBtn'); await pg.wait_for_timeout(200); await pg.tap('[data-fw="2"]'); await pg.wait_for_timeout(200)
        await pg.tap('[data-act=evoOpen]'); await pg.wait_for_timeout(350)
        a = await crop('.evx')
        await pg.tap('[data-evf="1"]'); await pg.wait_for_timeout(350)
        z = await crop('.evx')
        im = Image.new('RGB', (a.width + z.width + 20, max(a.height, z.height)), 'gray'); im.paste(a, (0, 0)); im.paste(z, (a.width + 20, 0))
        im.save(os.path.join(OUT, f'evo_{TH}_{VW}_{t}.png'))
        same = await ev("document.querySelector('.evx').classList.contains('s1') && document.querySelector('.evs0 .lt').innerHTML!==document.querySelector('.evs1 .lt').innerHTML")
        want = await ev("[...document.querySelectorAll('.evs1 .lt path')].map(e=>e.getAttribute('d'))"); D = lambda q: ev(f"[...document.querySelectorAll('{q} path')].map(e=>e.getAttribute('d'))")   # 창은 어두운 장면이라 색이 달라 모양만 견준다
        await pg.tap('[data-act=evoOk]'); await pg.wait_for_timeout(300)
        mid = await D('[data-slot="2"] .evic > .evoic')
        await pg.wait_for_timeout(2700)
        got = await D('[data-slot="2"] .evoic')
        check(same and len(mid) > 2 and set(mid) <= set(want) and got == mid, f'{TH} {names[t][0]}: 진화 창의 두 그림이 다르고, 고른 형태의 그림으로 진화함')
        for s in ('[data-act=skClose]', '[data-act=wclose]'):
            if await pg.query_selector(s): await pg.tap(s); await pg.wait_for_timeout(200)
    check(not errs, f'{TH} 페이지 오류 없음 {errs[:3]}')
    await c.close()
    # 한 장: 형태마다 [무기 칸 | 대장간 고르기 칸 | 장면 가운데 | 스킬 창 머리], 두 줄에 무기 하나
    fo = ImageFont.truetype('malgun.ttf', 24) if os.name == 'nt' else ImageFont.load_default()
    sl, sc, ch, hd = shots[types[0], 0]
    sw = int(sc.width * .5); cw = sl.width + ch.width + sw + 60; rh = max(sl.height, sc.height) + 44
    sheet = Image.new('RGB', (cw * 4 + 10, rh * ((len(types) + 1) // 2) + 10), '#8b93a3'); d = ImageDraw.Draw(sheet)
    for i, t in enumerate(types):
        for f in (0, 1):
            x, y = 10 + cw * ((i % 2) * 2 + f), 10 + rh * (i // 2); a, s, k, h = shots[t, f]
            d.text((x, y), f'{names[t][0]} · {names[t][1 + f]}', fill='white', font=fo)
            sheet.paste(a, (x, y + 34)); sheet.paste(k, (x + a.width + 10, y + 34)); sheet.paste(s.crop(((s.width - sw) // 2, 0, (s.width + sw) // 2, s.height)), (x + a.width + k.width + 20, y + 34))
    p = os.path.join(OUT, f'sheet_{TH}_{VW}.png'); sheet.save(p); print(p)
    hs = Image.new('RGB', (hd.width * 2 + 10, (hd.height + 8) * len(types)), '#8b93a3')
    for i, t in enumerate(types):
        for f in (0, 1): hs.paste(shots[t, f][3], (f * (hd.width + 10), i * (hd.height + 8)))
    hs.save(os.path.join(OUT, f'head_{TH}_{VW}.png'))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS: await run(b, TH)
        await b.close()
asyncio.run(main())
print('FAILS', fails); sys.exit(1 if fails else 0)
