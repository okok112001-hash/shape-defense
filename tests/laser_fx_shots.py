"""레이저 끈질긴 빛 연출 캡처 (T82-그림). 먼저 python build.py
   시간을 손으로 한 프레임(1/60초)씩 돌려 찍으므로, 컴퓨터가 바빠도 늘 같은 순간이 찍힌다 (tests/pulse_fx_shots.py 와 같은 방식).
   python tests/laser_fx_shots.py [테마,…=paper,navy] [장면,…=모두] [가로 세로] [시작,간격,장수]  -> dist/laser/<테마>_<장면>_<가로>.png, 오류나 안 나온 장면이 있으면 FAIL
   환경변수 CROP=왼,위,오른,아래 (전장 좌표, 너비 500): 그 부분만 크게. SEQ=1: 1/60초씩 이어 찍기. RM=1: 움직임 줄이기. DARE=1: 도전 웨이브의 어두운 전장. HTML=파일: 그 html 로. SHEET=1: 순간들을 크게 잘라 한 장으로 모은 dist/art_laser.png"""
import asyncio, base64, io, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist' / 'laser'; OUT.mkdir(parents=True, exist_ok=True)
A = sys.argv[1:]
THS = (A[0] if A else 'paper,navy').split(',')
VW, VH = (int(A[2]), int(A[3])) if len(A) > 3 else (390, 844)
SPAN = [int(v) for v in A[4].split(',')] if len(A) > 4 else None
CROP = [float(v) for v in os.environ['CROP'].split(',')] if os.environ.get('CROP') else None
INIT = '''(() => { const q = []; window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; }; window.__ts = 1000; performance.now = () => window.__ts;
  window.__tick = (n) => { for (let i = 0; i < n; i++) { window.__ts += 1000 / 60; const run = q.splice(0); for (const cb of run) cb(window.__ts); } }; })();'''
SIDE = [[150, .5], [165, .36], [350, .46], [342, .33]]
ROW = [[240 + i % 3 * 10, .84 - i * .08] for i in range(9)]
FEW = [[250, .62], [262, .42]]
OF, TL, HL, HT = '{holdb:3,always:1,overload:1}', '{holdb:3,always:1,tilt:1,thickb:3}', '{holdb:3,always:1,lens:2}', '{holdb:3,always:1,thickb:3,hotend:2}'
GO = "const go=(x,y,v,t)=>{const e=C.spawn(t||'basic',Math.max(0,Math.min(4,Math.floor(x/100))));e.x=x;e.y=y;e.hp=e.maxHp=1e12;e.speed=v||0;return e;};"
# 장면: (스킬, [왼쪽 무기, 오른쪽 무기], 적, 준비 JS, 기다릴 조건 JS, 첫 장까지 프레임, 장 사이 프레임, 장수)
Z = {
  'of_idle': (OF, ['blaster', 'tesla'], [], '', 'w.lx', 20, 4, 8),
  'of_none': (OF, ['blaster', 'tesla'], SIDE, '', 'w.lx&&w.lx.us>0', 0, 3, 8),
  'of_few': (OF, ['blaster', 'tesla'], FEW + SIDE, '', 'w.lx&&w.lx.us>0', 0, 3, 8),
  'of_full': (OF, ['blaster', 'tesla'], SIDE, GO + "window.__later=()=>{[.8,.72,.64,.56,.48,.4,.32].forEach((y,i)=>go(242+i%3*8,H*y))};", "S.t>__t0+.9&&(__later&&(__later(),__later=0),w.lx.n>3)", 0, 3, 8),
  'of_back': (OF, ['blaster', 'tesla'], ROW + SIDE, '', "w.lx&&w.lx.n>=6&&S.t>__t0+.8&&(S.enemies=S.enemies.filter(e=>e.x<200||e.x>300),true)", 2, 5, 8),
  'of_many': (OF, ['blaster', 'tesla'], ROW + SIDE, '', "w.lx&&w.lx.n>=6&&S.t>__t0+.8", 0, 5, 8),
  'of_tilt': (TL, ['blaster', 'tesla'], [[350, .3], [340, .45], [365, .6], [450, .3], [60, .4]], '', 'Math.abs(w.tl||0)>.02', 0, 3, 8),
  'of_tback': (TL, ['blaster', 'tesla'], [[350, .3], [340, .45], [365, .6]], GO + "window.__later=()=>{S.enemies=[];[.7,.5,.4].forEach(y=>go(250,H*y))};", "S.t>__t0+1.4&&(__later?(__later(),__later=0,window.__tm=w.tl,false):Math.abs(w.tl)<Math.abs(__tm)-.02)", 0, 2, 8),
  'of_hole': (HL, ['blaster', 'tesla'], [[250, .8], [240, .66], [262, .52, 'heavy'], [246, .38]], 'S.enemies.forEach((e,i)=>{e.hlN=[2,0,1,3][i]});', 'S.enemies.some(e=>e.hlN>=5)', 0, 12, 8),
  'of_pop': (HL, ['blaster', 'tesla'], [[250, .8], [240, .66], [262, .52, 'heavy'], [246, .38]], 'S.enemies.forEach((e,i)=>{e.hlN=[12,4,8,14][i]});', "S.enemies[0].hol", 0, 2, 8),
  'of_kinds': (HL, ['blaster', 'tesla'], [[250, .86], [246, .74, 'heavy'], [256, .63, 'runner'], [248, .54, 'swarm'], [250, .38, 'giant']], 'S.enemies.forEach((e,i)=>{e.hlN=13});', "S.enemies[0].hol", 30, 6, 4),
  'of_boss': (HL, ['blaster', 'tesla'], [[250, .84, 'split'], [250, .6, 'summon'], [250, .36, 'jammer'], [250, .14, 'shield']], 'S.enemies.forEach((e,i)=>{e.hlN=13;e.born=-9});', "S.enemies.every(e=>e.hol)", 30, 6, 4),
  'of_boss2': (HL, ['blaster', 'tesla'], [[250, .84, 'corrode'], [250, .6, 'jumble'], [250, .36, 'stone'], [250, .14, 'ghost']], 'S.enemies.forEach((e,i)=>{e.hlN=13;e.born=-9});', "S.enemies.every(e=>e.hol)", 30, 6, 4),
  'of_boss3': (HL, ['blaster', 'tesla'], [[250, .75, 'charge'], [250, .3, 'giant']], 'S.enemies.forEach((e,i)=>{e.hlN=13;e.born=-9;if(e.type==="charge")e.ch={ph:0,t:99};});', "S.enemies.every(e=>e.hol)", 30, 6, 4),
  'of_hot': (HT, ['blaster', 'tesla'], [[250, .7], [240, .5], [170, .16], [330, .2], [180, .28], [318, .1]], 'w.cd=.3;', "S.fx.some(f=>f.k==='hotp')", 0, 2, 8),
  'of_hotm': (HT, ['blaster', 'tesla'], [[250, .86], [240, .79], [262, .72], [246, .65], [256, .58], [250, .5], [244, .4], [262, .3], [180, .46], [330, .42]], 'w.cd=.3;', "S.fx.some(f=>f.k==='hotp')", 0, 2, 8),
  # 옆 무기의 공격이 물드는 모습
  'w_shot': (OF, ['shotgun', 'blaster'], SIDE + [[250, .6]], '', "w.lx&&w.lx.us>0", 0, 2, 8),
  'w_mort': (OF, ['mortar', 'acid'], SIDE + [[250, .6]], '', "S.shells.length>0&&S.t>__t0+.8", 4, 4, 8),
  'w_puls': (OF, ['pulse', 'cloud'], [[150, .86], [180, .8], [120, .84], [350, .4], [380, .5], [330, .5]], '', "w.lx&&w.lx.us>0", 0, 3, 8),
  'w_rail': (OF, ['rail', 'tesla'], SIDE, '', "S.fx.some(f=>f.k==='rail'&&f.y0>H-9)&&S.t>__t0+.6", 0, 1, 8),
  'w_blad': (OF, ['tesla', 'blade'], [[330, .5], [370, .6], [300, .55], [420, .62]], '', "S.fx.some(f=>f.k==='cutln')&&S.t>__t0+.6", 1, 2, 8),
  'w_clou': (OF, ['cloud', 'tesla'], [[140, .42], [170, .5], [110, .5]], '', "S.fx.some(f=>f.k==='crn')&&S.t>__t0+1", 0, 2, 8),
  'w_dron': (OF, ['drone', 'pulse'], SIDE + [[380, .85], [340, .8]], '', "w.lx&&w.lx.us>0", 0, 2, 8),
}
ONLY = A[1].split(',') if len(A) > 1 and A[1] != 'all' else list(Z)
fails = 0
SET = '''([sk, nb, foes, pre, dare]) => { const C = Core, S = C.S, H = C.H; S.cheat.god = true; S.prep.rdy = 0; S.prep.phase = 'wave'; S.wave.bq = []; S.wave.sT = -1; S.spawnAcc = 0; S.crQ = 0; S.pendingBoss = null; S.enemies = []; S.fx = []; S.pools = []; S.bullets = []; S.shells = []; S.beams = [];
  for (const [x, y, t] of foes) { const e = C.spawn(t || 'basic', Math.floor(x / 100)); e.x = x; e.y = H * y; e.speed = 0; e.hp = e.maxHp = 1e12; }
  for (let k = 0; k < 5; k++) { const t = k === 1 ? nb[0] : k === 3 ? nb[1] : 'blaster', v = S.slots[k] = C.newWeapon(t); v.lv = v.hi = 40; v.augs = []; v.parts = []; if (k % 2 === 0) v.cd = 1e9; for (let r = 0; r < 3; r++) { const o = S.m3.g[r * S.m3.C + k]; if (o) { o.s = t; o.st = 0; } } }
  const w = C.newWeapon('laser'); w.evo = true; w.lv = w.hi = 95; w.skp = 10; w.sk = (0, eval)('(' + sk + ')'); w.form = 0; w.augs = []; w.parts = []; w.cd = .6; S.slots[2] = w; C.dirty(w); S.slotDirty = true;
  for (let r = 0; r < 3; r++) { const o = S.m3.g[r * S.m3.C + 2]; if (o) { o.s = 'laser'; o.st = 0; } }
  window.__w = w; window.__t0 = S.t; window.__later = 0; new Function('C', 'S', 'H', 'w', pre)(C, S, H, w); if (dare) S.ch = { c: [], n: S.wn }; }'''
async def page(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if os.environ.get('RM') else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');")
    await c.add_init_script(INIT)
    pg = await c.new_page(); pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append(str(e))); pg.on('console', lambda m: pg.errs.append(m.text) if m.type == 'error' and 'AudioContext' not in m.text else None)
    await pg.goto((ROOT / os.environ.get('HTML', 'next/index.html')).as_uri()); await pg.wait_for_timeout(500); await pg.evaluate('__tick(3)')
    ck = lambda s: pg.evaluate("(s)=>document.querySelector(s).click()", s)
    await ck('[data-act=opts]'); await pg.evaluate('__tick(2)'); await ck('[data-act="testStart"]'); await pg.evaluate('__tick(2)')
    await ck('[data-act=pickRnd]'); await pg.evaluate('__tick(2)'); await ck('[data-act=pickGo]'); await pg.evaluate('__tick(5)'); await pg.wait_for_timeout(300)
    return c, pg
async def grab(pg):
    u = await pg.evaluate("document.querySelector('canvas#field, #field canvas').toDataURL('image/png')")
    im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB')
    if CROP: k = im.width / 500; im = im.crop(tuple(int(v * k) for v in CROP))
    return im
async def scene(pg, TH, name):
    global fails
    sk, nb, foes, pre, cond, first, gap, n = Z[name]
    if SPAN: first, gap, n = SPAN
    if os.environ.get('SEQ'): gap = 1
    dare = bool(os.environ.get('DARE'))
    if dare: await pg.evaluate(SET, [sk, nb, [], '', True]); await pg.evaluate('__tick(90)')
    await pg.evaluate(SET, [sk, nb, foes, pre, dare]); ok = False
    for _ in range(500):
        await pg.evaluate("__tick(1)")
        if await pg.evaluate(f"(()=>{{const C=Core,S=C.S,H=C.H,w=__w;return !!({cond})}})()"): ok = True; break
    await pg.evaluate(f'__tick({first})'); ims = []
    for i in range(n): ims.append(await grab(pg)); await pg.evaluate(f'__tick({gap})')
    if not ok or pg.errs: fails += 1
    print('ok  ' if ok and not pg.errs else 'FAIL', TH, name, pg.errs[:2], '' if ok else '장면이 안 나옴')
    return ims
def sheet(ims, cols, w):
    h = round(ims[0].height * w / ims[0].width); rows = (len(ims) + cols - 1) // cols; s = Image.new('RGB', (cols * (w + 6) - 6, rows * (h + 6) - 6), 'white')
    for i, im in enumerate(ims): s.paste(im.resize((w, h), Image.LANCZOS), (i % cols * (w + 6), i // cols * (h + 6)))
    return s
# 한 장 모음: (장면, 제목, 자를 자리, 찍을 순간(조건 뒤 프레임), 테마)
PICK = [
  ('of_none', '넘치는 빛: 맞는 적이 적으면 남는 빛이 성벽을 타고 옆 무기로 흐르고, 옆 탄의 꼬리가 물든다', (90, 330, 410, 536), (30, 34, 38, 42), 'paper'),
  ('of_full', '넘치는 빛: 여섯이 다 맞으면 흐르던 빛이 되돌아와 빔을 밑에서부터 채운다', (90, 230, 410, 536), (16, 24, 30, 37), 'navy'),
  ('w_mort', '물든 공격: 캐논·애시드', (60, 150, 440, 536), (4, 12, 20, 26), 'navy'),
  ('w_puls', '물든 공격: 펄스', (60, 330, 440, 536), (2, 6, 10, 15), 'paper'),
  ('of_tilt', '기우는 빔: 받침이 같이 돌고 빔 뒤에 자취가 끌린다', (170, 20, 470, 536), (1, 3, 5, 9), 'paper'),
  ('of_hole', '집광: 맞을수록 아래에서부터 파고든다', (150, 150, 350, 470), (0, 30, 60, 84), 'paper'),
  ('of_kinds', '집광: 뚫리는 순간 녹은 빛이 튀고, 빔은 굴 속으로 지나간다', (110, 60, 390, 536), (0, 5, 12, 40), 'navy'),
  ('of_hot', '열점: 빔 끝에 맺힌 빛방울이 터져 옆 적에게 튄다', (120, 0, 380, 190), (1, 3, 6, 10), 'paper'),
  ('of_hot', '열점 (어두운 테마)', (120, 0, 380, 190), (1, 3, 6, 10), 'navy'),
]
async def tree(pg):   # 스킬 창
    await pg.evaluate(SET, ['{holdb:3,always:1,lens:1}', ['blaster', 'tesla'], [], 'w.skp=13;', False]); await pg.evaluate('__tick(4)')
    r = await pg.evaluate('''(()=>{const b=document.querySelector('[data-slot="2"]').getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()''')
    for i in range(40):   # 두 번 눌러 대장간을 열고 스킬 창까지
        if await pg.evaluate("(()=>{const b=document.querySelector('[data-act=skOpen]');if(b)b.click();return !!b})()"): break
        if i % 4 == 0: await pg.touchscreen.tap(*r); await pg.wait_for_timeout(120); await pg.touchscreen.tap(*r)
        await pg.wait_for_timeout(120); await pg.evaluate('__tick(6)')
    await pg.evaluate('__tick(40)'); await pg.wait_for_timeout(500)
    b = await pg.evaluate("(()=>{const b=document.querySelector('#overlay .modal').getBoundingClientRect();return [b.x,b.y,b.width,b.height*.62]})()")
    q = await (await pg.context.new_cdp_session(pg)).send('Page.captureScreenshot', {'format': 'png', 'clip': dict(zip(('x', 'y', 'width', 'height'), b), scale=2)}); return Image.open(io.BytesIO(base64.b64decode(q['data']))).convert('RGB')
async def one(p):
    global SPAN
    b = await p.chromium.launch(); P = {t: await page(b, t) for t in ('paper', 'navy')}; R = []
    for n, name, cr, at, TH in PICK:
        SPAN = [0, 1, max(at) + 1]; ims = await scene(P[TH][1], TH, n); k = ims[0].width / 500; c = tuple(int(v * k) for v in (cr[0], cr[1], cr[2], min(cr[3], ims[0].height / k)))
        R.append((name, sheet([ims[i].crop(c) for i in at], 4, 400)))
    ts = [await tree((await page(b, t))[1]) for t in ('paper', 'navy')]; R.append(('스킬 그림 넷 (넘치는 빛·기우는 빔·집광·열점)', sheet(ts, 2, 600)))
    f = ImageFont.truetype('C:/Windows/Fonts/malgun.ttf', 26) if os.path.exists('C:/Windows/Fonts/malgun.ttf') else ImageFont.load_default()
    T = Image.new('RGB', (R[0][1].width + 24, sum(q.height + 54 for _, q in R) + 10), 'white'); y = 8; d = ImageDraw.Draw(T)
    for name, q in R: d.text((14, y), name, fill='#223', font=f); T.paste(q, (12, y + 40)); y += q.height + 54
    T.save(ROOT / 'dist' / 'art_laser.png'); print('한 장', T.size); await b.close()
async def main():
    async with async_playwright() as p:
        if os.environ.get('SHEET'): await one(p); sys.exit(1 if fails else 0)
        b = await p.chromium.launch()
        for TH in THS:
            c, pg = await page(b, TH)
            for n in ONLY:
                ims = await scene(pg, TH, n); s = sheet(ims, 4 if CROP else 8, 480 if CROP else 250); s.save(OUT / f'{TH}_{n}_{VW}.png')
            await c.close()
        await b.close()
    sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main())
