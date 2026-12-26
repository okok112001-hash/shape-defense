"""펄스 연출 캡처 (T82-그림). 먼저 python build.py
   시간을 손으로 한 프레임(1/60초)씩 돌려 찍으므로, 컴퓨터가 바빠도 늘 같은 순간이 찍힌다 (tests/side_fx_shots.py 는 실제 시간이라 짧은 연출을 놓칠 때가 있음).
   python tests/pulse_fx_shots.py [테마,…=paper,navy] [장면,…=모두] [가로 세로] [시작,간격,장수]  -> dist/pulse/<테마>_<장면>_<가로>.png, 오류나 안 나온 장면이 있으면 FAIL
   환경변수 CROP=왼,위,오른,아래 (전장 좌표, 너비 500): 그 부분만 크게. SEQ=1: 1/60초씩 이어 찍기. RM=1: 움직임 줄이기. DARE=1: 도전 웨이브의 어두운 전장. SHEET=1: 네 순간씩 크게 잘라 한 장으로 모은 dist/art_pulse.png (둘째 테마부터는 '어두운 테마'로 적음)"""
import asyncio, base64, io, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist' / 'pulse'; OUT.mkdir(parents=True, exist_ok=True)
A = sys.argv[1:]
THS = (A[0] if A else 'paper,navy').split(',')
VW, VH = (int(A[2]), int(A[3])) if len(A) > 3 else (390, 844)
SPAN = [int(v) for v in A[4].split(',')] if len(A) > 4 else None
CROP = [float(v) for v in os.environ['CROP'].split(',')] if os.environ.get('CROP') else None
INIT = '''(() => { const q = []; window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; }; window.__ts = 1000; performance.now = () => window.__ts;
  window.__tick = (n) => { for (let i = 0; i < n; i++) { window.__ts += 1000 / 60; const run = q.splice(0); for (const cb of run) cb(window.__ts); } }; })();'''
NEAR = [[250, .84], [205, .86], [300, .8], [180, .92], [330, .9]]
UP = [[250, .36], [205, .3], [300, .28], [170, .4], [340, .38], [255, .2], [120, .33], [430, .2]]
# 장면: (스킬, 적, 쏘기 직전 JS, 기다릴 조건 JS, 첫 장까지 프레임, 장 사이 프레임, 장수)
BUL = '{buffer:3,guard:2,timewarp:1,parry:3,fwall:%d}'
RING = "w.pyN=C.PL.pyN-1;w.cd=1e9;"
IN = "const go=(x,y,v)=>{const e=C.spawn('basic',Math.floor(x/100));e.x=x;e.y=y;e.hp=e.maxHp=1e12;e.speed=v;return e;};"
Z = {
  'charge': ('{buffer:3,parry:3}', [], IN + "w.cd=1e9;[[250,60],[170,95],[335,120],[215,160],[290,215]].forEach(([x,d])=>go(x,H-C.stats(w).radius-d+(Math.abs(x-250)*.45),.12));", 'w.pyN>=1', 0, 21, 8),
  'full': (BUL % 2, UP, "w.cd=1e9;w.pyN=5;", 'true', 30, 6, 8),
  'parry': ('{buffer:3,parry:3}', UP, IN + RING + "go(262,H-C.stats(w).radius-24,.12);", "S.pools.some(p=>p.kind==='rip')", 0, 5, 8),
  'parryB': (BUL % 0, UP, IN + RING + "go(262,H-C.stats(w).radius-24,.12);", "S.pools.some(p=>p.kind==='rip')", 0, 3, 8),
  'fwall': (BUL % 2, UP, IN + RING + "go(262,H-C.stats(w).radius-24,.12);S.enemies.slice(0,5).forEach(o=>o.speed=.1);", "S.pools.some(p=>p.hd>0)", 0, 4, 8),
  'fwhit': (BUL % 2, UP, IN + RING + "go(262,H-C.stats(w).radius-24,.12);S.enemies.slice(0,5).forEach(o=>{o.y=H*.44;o.speed=.12});", "S.pools.some(p=>p.hd>0&&p.n>0)", 0, 4, 8),
  'fwgo': (BUL % 2, UP, IN + RING + "go(262,H-C.stats(w).radius-24,.12);", "S.pools.some(p=>p.hd>0&&p.hd<.3)", 0, 7, 8),
  'back': ('{fieldb:3,rback:2}', NEAR + UP, 'w.cd=0', "S.pools.some(p=>p.kind==='bck'&&p.dl<.09)", 0, 4, 8),
  'bhole': ('{fieldb:3,bhole:3}', NEAR + UP, 'w.bhC=C.PL.bhN-1;w.cd=0', "S.pools.some(p=>p.kind==='bhl')", 0, 13, 8),
  'bhopen': ('{fieldb:3,bhole:3}', NEAR + UP, 'w.bhC=C.PL.bhN-1;w.cd=0', "S.pools.some(p=>p.kind==='bhl')", 0, 2, 8),
  'bhend': ('{fieldb:3,bhole:3}', NEAR + UP, 'w.bhC=C.PL.bhN-1;w.cd=0', "S.pools.some(p=>p.kind==='bhl'&&p.t<.3)", 0, 3, 8),
}
ONLY = A[1].split(',') if len(A) > 1 and A[1] != 'all' else list(Z)
fails = 0
SET = '''([sk, foes, pre, dare]) => { const C = Core, S = C.S, H = C.H; S.cheat.god = true; S.prep.rdy = 0; S.prep.phase = 'wave'; S.wave.bq = []; S.wave.sT = -1; S.spawnAcc = 0; S.crQ = 0; S.pendingBoss = null; S.enemies = []; S.fx = []; S.pools = []; S.bullets = [];
  for (const [x, y, t] of foes) { const e = C.spawn(t || 'basic', Math.floor(x / 100)); e.x = x; e.y = H * y; e.speed = 0; e.hp = e.maxHp = 1e12; }
  for (let k = 0; k < 5; k++) { S.slots[k] = C.newWeapon('blaster'); S.slots[k].cd = 1e9; }
  const w = C.newWeapon('pulse'); w.evo = true; w.lv = w.hi = 95; w.skp = 10; w.sk = (0, eval)('(' + sk + ')'); w.form = w.sk.buffer ? 1 : 0; w.augs = []; w.cd = 1e9; S.slots[2] = w; C.dirty(w); S.slotDirty = true;
  for (let r = 0; r < 4; r++) { const o = S.m3.g[r * S.m3.C + 2]; if (o) { o.s = 'pulse'; o.st = 0; } }
  window.__w = w; new Function('C', 'S', 'H', 'w', pre)(C, S, H, w); window.__n = w.n; if (dare) S.ch = { c: [], n: S.wn }; }'''
async def page(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if os.environ.get('RM') else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');")
    await c.add_init_script(INIT)
    pg = await c.new_page(); pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append(str(e))); pg.on('console', lambda m: pg.errs.append(m.text) if m.type == 'error' and 'AudioContext' not in m.text else None)   # 소리 장치가 바쁜 것은 페이지 잘못이 아니다
    await pg.goto((ROOT / 'next/index.html').as_uri()); await pg.wait_for_timeout(500); await pg.evaluate('__tick(3)')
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
    sk, foes, pre, cond, first, gap, n = Z[name]
    if SPAN: first, gap, n = SPAN
    if os.environ.get('SEQ'): gap = 1
    if os.environ.get('DARE'): await pg.evaluate(SET, [sk, [], '', True]); await pg.evaluate('__tick(90)')
    await pg.evaluate(SET, [sk, foes, pre, bool(os.environ.get('DARE'))]); ok = False
    for _ in range(500):
        await pg.evaluate("(()=>{__tick(1);if(__w.n>__n)__w.cd=1e9;})()")
        if await pg.evaluate(f"(()=>{{const C=Core,S=C.S,w=__w;return !!({cond})}})()"): ok = True; break
    await pg.evaluate(f'__tick({first})'); ims = []
    for i in range(n): ims.append(await grab(pg)); await pg.evaluate(f'__tick({gap})')
    if not ok or pg.errs: fails += 1
    print('ok  ' if ok and not pg.errs else 'FAIL', TH, name, pg.errs[:2], '' if ok else '장면이 안 나옴')
    return ims
def sheet(ims, cols, w):
    h = round(ims[0].height * w / ims[0].width); rows = (len(ims) + cols - 1) // cols; s = Image.new('RGB', (cols * (w + 6) - 6, rows * (h + 6) - 6), 'white')
    for i, im in enumerate(ims): s.paste(im.resize((w, h), Image.LANCZOS), (i % cols * (w + 6), i // cols * (h + 6)))
    return s
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); raw = []
        for TH in THS:
            c, pg = await page(b, TH)
            for n in ONLY:
                ims = await scene(pg, TH, n); s = sheet(ims, 4 if CROP else 8, 480 if CROP else 250); s.save(OUT / f'{TH}_{n}_{VW}.png')
                raw.append((TH, n, ims))
            await c.close()
        await b.close()
        if os.environ.get('SHEET'):   # 장면마다 네 순간만 크게 잘라 한 장으로
            f = ImageFont.truetype('C:/Windows/Fonts/malgun.ttf', 26) if os.path.exists('C:/Windows/Fonts/malgun.ttf') else ImageFont.load_default(); R = []
            for TH, n, ims in raw:
                if n not in PICK: continue
                I, cr = PICK[n]; k = ims[0].width / 500; cr = tuple(int(v * k) for v in (cr[0], cr[1], cr[2], min(cr[3], ims[0].height / k)))
                R.append((TH, n, sheet([ims[i].crop(cr) for i in I], 4, 400)))
            T = Image.new('RGB', (R[0][2].width + 24, sum(q.height + 54 for *_, q in R) + 10), 'white'); y = 8; d = ImageDraw.Draw(T)
            for TH, n, q in R: d.text((14, y), NAME[n] + ('' if TH == THS[0] else '  (어두운 테마)'), fill='#223', font=f); T.paste(q, (12, y + 40)); y += q.height + 54
            T.save(ROOT / 'dist' / 'art_pulse.png'); print('한 장', T.size)
    sys.exit(1 if fails else 0)
PICK = {'charge': ((1, 3, 5, 7), (70, 330, 430, 536)), 'parryB': ((0, 1, 2, 5), (0, 210, 500, 536)), 'fwall': ((0, 2, 4, 7), (0, 150, 500, 536)), 'fwhit': ((2, 3, 4, 7), (60, 180, 440, 330)), 'fwgo': ((2, 3, 4, 5), (0, 90, 500, 430)), 'back': ((1, 2, 3, 5), (50, 320, 450, 536)), 'bhole': ((0, 1, 3, 5), (110, 40, 390, 270))}   # 한 장에 넣을 순간과 자를 자리
NAME = {'charge': '받아치기: 들어온 적마다 막이 눌림', 'full': '받아치기: 가득 차기 직전', 'parry': '받아치기: 막이 통째로 떨어져 나가고 새 막이 돋음', 'parryB': '받아치기 (방호막과 함께)', 'fwall': '앞선 막: 멈춰 서며 굳음', 'fwhit': '앞선 막: 적이 부딪힘',
        'fwgo': '앞선 막: 풀려서 마저 나아감', 'back': '되울림: 되돌아오며 쓸어 담음', 'bhole': '검은 구멍', 'bhopen': '검은 구멍: 열림', 'bhend': '검은 구멍: 닫힘'}
if __name__ == '__main__': asyncio.run(main())
