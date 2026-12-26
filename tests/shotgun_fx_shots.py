"""샷건 연출(T82-그림) 캡처: 전장만 1/60초 단위로 정확히 끊어 찍는다. 먼저 python build.py
   python tests/shotgun_fx_shots.py [테마,…=paper,navy] [장면,…=모두] [가로 세로=390 760] [배율=1]
     -> dist/sgfx/<테마>_<장면>.png (여러 줄, 한 칸이 한 프레임). 페이지 오류나 장면이 안 나오면 FAIL
   환경변수 EVERY=n: 몇 프레임마다 찍나(장면의 기본값 대신), N=칸 수, RM=1: 움직임 줄이기, HTML=파일: 다른 빌드로
   python tests/shotgun_fx_shots.py sheet   -> dist/art_shotgun.png (모아 보기: 밝은·어두운 테마)"""
import asyncio, base64, io, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist' / 'sgfx'; OUT.mkdir(parents=True, exist_ok=True)
SHEET = len(sys.argv) > 1 and sys.argv[1] == 'sheet'
THS = (sys.argv[1] if len(sys.argv) > 1 and not SHEET else 'paper,navy').split(',')
VW, VH = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (390, 760)
ZOOM = float(sys.argv[5]) if len(sys.argv) > 5 else 1
INIT = '''(() => { const q = []; window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; }; window.__ts = 5000; performance.now = () => window.__ts;
  window.__tick = (n) => { for (let i = 0; i < n; i++) { window.__ts += 1000 / 60; const run = q.splice(0); for (const cb of run) cb(window.__ts); } }; })();'''
PILE = [[240, .86], [268, .8], [232, .74], [262, .68], [246, .6, 'heavy'], [256, .52, 'runner'], [240, .46], [150, .7], [350, .62]]
SW = [[236 + 14 * (i % 3), .86 - .035 * i, 'swarm'] for i in range(11)]
KICK = [[250, .925], [262, .74], [240, .62], [300, .5], [150, .7]]
DEAD = [[110, .5], [200, .5, 'runner'], [300, .5, 'heavy'], [400, .5, 'swarm'], [250, .06]]
WR = "S.mines=[];DD.forEach(e=>{w.wrK=w.sk.wreckm>1?1:2;C.test.wreck(e,C.stats(w))});S.enemies=S.enemies.filter(e=>DD.indexOf(e)<0);".replace('DD', 'window.__dd')
# 장면: (찍은 스킬, 적, 시작 JS, 시작 조건 JS, 몇 프레임마다, 칸 수, 한 줄 칸 수, 자르는 자리 [왼, 위에서의 비율, 너비, 높이])
Z = {
  'shove': ('{slugb:3,shove:2,clash:3}', PILE, 'w.n=8;w.cd=0', 'S.bullets.some(b=>b.car)', 4, 14, 7, [130, .34, 240, None]),
  'shoveone': ('{slugb:3,shove:2}', [[250, .8]], 'w.n=8;w.cd=0', 'S.bullets.some(b=>b.car)', 4, 14, 7, [130, .34, 240, None]),
  'shoveswarm': ('{slugb:3,shove:2,clash:3}', SW, 'w.n=8;w.cd=0', 'S.bullets.some(b=>b.car)', 4, 14, 7, [130, .34, 240, None]),
  'shoveend': ('{slugb:3,shove:2,clash:3}', PILE, 'w.n=8;w.cd=0', "S.fx.some(f=>f.k==='shvx')", 4, 14, 7, [130, .2, 240, 260]),
  'kick': ('{kickup:3,slugb:3,clash:3}', KICK, 'w.kkT=0;w.cd=1e9', "S.fx.some(f=>f.k==='kick')", 1, 16, 8, [130, None, 240, 260]),
  'kickfly': ('{kickup:3,slugb:3,clash:3}', KICK, 'w.kkT=0;w.cd=1e9', "S.fx.some(f=>f.k==='kick')", 4, 14, 7, [130, .3, 240, None]),
  'kickside': ('{kickup:3,slugb:3}', [[352, .925], [350, .6], [120, .5]], 'w.kkT=0;w.cd=1e9', "S.fx.some(f=>f.k==='kick')", 2, 14, 7, [150, None, 280, 260]),
  'kickleft': ('{kickup:3,slugb:3}', [[140, .925, 'runner'], [150, .6], [120, .5]], 'w.kkT=0;w.cd=1e9', "S.fx.some(f=>f.k==='kick')", 2, 14, 7, [70, None, 280, 260]),
  'kickboot': ('{kickup:3,slugb:3,clash:3}', KICK, 'w.kkT=0;w.cd=1e9', "S.fx.some(f=>f.k==='kick')", 1, 24, 8, [170, None, 160, 120]),
  'wreck': ('{mineb:3,wreckm:2}', DEAD, 'window.__dd=S.enemies.slice(0,4);w.cd=1e9;w.mt=1e9;' + WR, 'S.mines.some(m=>m.wr)', 3, 14, 7, [70, .4, 380, 140]),
  'wreckrest': ('{mineb:3,wreckm:2}', DEAD, 'window.__dd=S.enemies.slice(0,4);w.cd=1e9;w.mt=1e9;' + WR, 'S.mines.some(m=>m.wr&&m.t<11)', 10, 6, 3, [70, .4, 380, 140]),
  'wreckclay': ('{mineb:3,wreckm:2,clay:1}', DEAD, 'window.__dd=S.enemies.slice(0,4);w.cd=1e9;w.mt=1e9;' + WR, 'S.mines.some(m=>m.wr&&m.t<11.8)', 6, 6, 3, [70, .34, 380, 180]),
  'wreckboom': ('{mineb:3,wreckm:2,chainm:3}', DEAD, 'window.__dd=S.enemies.slice(0,4);w.cd=1e9;w.mt=1e9;' + WR + "window.__at=()=>S.mines.filter(m=>m.wr).forEach(m=>{const e=C.spawn('swarm',1);e.x=m.x;e.y=m.y;e.speed=0;e.hp=e.maxHp=1e12;});", "(window.__b||(S.mines.some(m=>m.wr&&m.t<11)&&(__at(),window.__b=1)))&&S.fx.some(f=>f.k==='wrx')", 3, 14, 7, [70, .36, 380, 180]),
  'mine': ('{mineb:3}', [[250, .3]], "w.cd=1e9;w.mt=1e9;S.mines.push({x:250,y:C.H*.55,t:12,tr:16,R:60,dmg:1,st:C.stats(w),wk:w,mini:0,ph:0,cl:0})", 'S.mines.length', 5, 8, 8, [150, .4, 200, 160]),
}
SETUP = '''([sk, foes, pre]) => { const C = Core, S = C.S, H = C.H; S.cheat.god = true; S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = -1; S.spawnAcc = 0; S.crQ = 0; S.pendingBoss = null; S.enemies = []; S.fx = []; S.bullets = []; S.mines = []; S.pools = []; S.shells = [];
  if (S.kkL) S.kkL = []; window.__b = 0;
  for (const [x, y, t] of foes) { const e = C.spawn(t || 'basic', Math.floor(x / 100)); e.x = x; e.y = H * y; }
  S.enemies.forEach((e) => { e.speed = 0; e.hp = e.maxHp = 1e12; e.elite = 0; });
  for (let k = 0; k < 5; k++) S.slots[k] = null;
  const w = C.newWeapon('shotgun'); w.evo = true; w.lv = w.hi = 95; w.skp = 10; w.sk = eval('(' + sk + ')'); w.form = w.sk.mineb ? 1 : 0; w.augs = []; w.cd = 1e9; S.slots[2] = w; C.dirty(w); S.slotDirty = true;
  for (let r = 0; r < 4; r++) { const o = S.m3.g[r * S.m3.C + 2]; if (o) { o.s = 'shotgun'; o.st = 0; } }
  window.__w = w; __tick(3); eval(pre); if (window.__iv) clearInterval(window.__iv); }'''
GRAB = '''([l, t, w, h, z]) => { const cv = document.querySelector('canvas#game') || [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], C = Core, k = cv.width / C.W;
  const o = document.createElement('canvas'); o.width = Math.round(w * k * z); o.height = Math.round(h * k * z); o.getContext('2d').drawImage(cv, l * k, t * k, w * k, h * k, 0, 0, o.width, o.height); return o.toDataURL('image/png'); }'''
fails = 0
async def page(b, th):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if os.environ.get('RM') else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');")
    await c.add_init_script(INIT); pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto((ROOT / os.environ.get('HTML', 'next/index.html')).as_uri()); await pg.wait_for_timeout(300)
    await pg.evaluate('__tick(3)'); await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(150)
    await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(200)
    await pg.evaluate('__tick(30)')
    await pg.evaluate(SETUP, ['{slugb:3}', [[250, .3]], '0']); await pg.evaluate('__tick(5)'); await pg.wait_for_timeout(300); await pg.evaluate('__tick(5)')   # 첫 장면이 검게 찍히지 않게
    return c, pg, errs
async def frames(pg, name, every=None, num=None, zoom=ZOOM, skip=0):
    sk, foes, pre, cond, ev, n, row, crop = Z[name]
    ev = every or int(os.environ.get('EVERY', ev)); n = num or int(os.environ.get('N', n))
    await pg.evaluate(SETUP, [sk, foes, "const C=Core,S=C.S,w=__w;" + pre])
    ok = await pg.evaluate(f"(()=>{{for(let i=0;i<900;i++){{__tick(1);const C=Core,S=C.S,w=__w;if({cond})return true;}}return false;}})()")
    H = await pg.evaluate('Core.H'); l, t, w, h = crop
    if h is None: h = round(H - t * H)
    y = H - h if t is None else t * H
    if skip: await pg.evaluate(f'__tick({skip})')
    await pg.wait_for_timeout(30); ims = []
    for _ in range(n):
        ims.append(Image.open(io.BytesIO(base64.b64decode((await pg.evaluate(GRAB, [l, y, w, h, zoom])).split(',')[1]))).convert('RGB')); await pg.evaluate(f'__tick({ev})')
    return ok, ims, row
def grid(ims, row, gap=4):
    w, h = ims[0].size; r = -(-len(ims) // row); s = Image.new('RGB', (row * (w + gap) - gap, r * (h + gap) - gap), '#888')
    for i, m in enumerate(ims): s.paste(m, (i % row * (w + gap), i // row * (h + gap)))
    return s
async def main():
    global fails
    only = sys.argv[2].split(',') if len(sys.argv) > 2 and not SHEET else list(Z)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        if SHEET: await sheet(b)
        else:
            for th in THS:
                c, pg, errs = await page(b, th)
                for n in only:
                    ok, ims, row = await frames(pg, n); f = OUT / f'{th}_{n}.png'; grid(ims, row).save(f)
                    bad = errs or not ok; fails += bool(bad); print('FAIL' if bad else 'ok  ', f, errs[:2], '' if ok else '장면이 안 나옴')
                await c.close()
        await b.close()
    sys.exit(1 if fails else 0)
async def sheet(b):   # 모아 보기: 연출마다 한 줄, 왼쪽 밝은 테마, 오른쪽 어두운 테마
    global fails
    L = [('shove', '밀고 나가기', 7, 6, 0), ('shoveend', '한 덩어리로 부려 놓음', 6, 6, 0), ('kick', '걷어차기', 3, 6, 0), ('kickfly', '날아가며 부딪힘', 6, 6, 3), ('wreck', '잔해 매설', 7, 6, 0), ('wreckboom', '잔해가 터짐', 5, 6, 0)]
    F = ImageFont.truetype('malgun.ttf', 26); rows = []
    for th in ['paper', 'navy']:
        c, pg, errs = await page(b, th); fails += bool(errs)
        for n, t, ev, k, sp in L:
            ok, ims, _ = await frames(pg, n, ev, k, 0.8, sp); fails += not ok; per = 3 if ims[0].size[0] > 420 else 6; rows.append((th, t, grid(ims, per)))
        await c.close()
    cols = [[r for r in rows if r[0] == th] for th in ['paper', 'navy']]; W = max(r[2].size[0] for r in rows); H = sum(max(a[2].size[1], d[2].size[1]) + 50 for a, d in zip(*cols))
    s = Image.new('RGB', (W * 2 + 60, H + 20), '#f4f5f8'); d = ImageDraw.Draw(s); y = 10
    for a, e in zip(*cols):
        d.text((20, y), a[1], fill='#1c2740', font=F); s.paste(a[2], (20, y + 40)); s.paste(e[2], (W + 40, y + 40)); y += max(a[2].size[1], e[2].size[1]) + 50
    f = ROOT / 'dist' / 'art_shotgun.png'; s.save(f); print('FAIL' if fails else 'ok  ', f, s.size)
asyncio.run(main())
