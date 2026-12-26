"""스콜 연출 캡처 (T82-그림 스콜). 먼저 python build.py
   화면 시계를 멈추고 손으로 한 프레임(1/60초)씩 돌리며 전장 캔버스만 찍는다. 그래서 PC 가 바빠도 빠르고, 난수도 심어 두어 같은 장면이 다시 나온다(움직임을 이어서 보기 좋음).
   python tests/cloud_fx_shots.py [테마,…=paper,navy] [장면,…=모두] [가로 세로]  -> dist/cloudfx/<테마>_<장면>.png (한 장에 여러 칸), 페이지 오류가 있으면 FAIL
   환경변수 STEP=프레임 수(칸 사이), N=칸 수, HTML=견줄 html, CROP=왼,위(높이의 몫),오른,아래, NUM=1 이면 피해 숫자도, ALL=1 이면 모든 장면의 고른 칸을 한 장(dist/art_cloud.png)에"""
import asyncio, base64, io, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist' / 'cloudfx'; OUT.mkdir(parents=True, exist_ok=True)
A = sys.argv[1:]
THS = (A[0] if A else 'paper,navy').split(',')
VW, VH = (int(A[2]), int(A[3])) if len(A) > 3 else (390, 844)
INIT = '''(() => {
  const q = []; window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.__ts = 1000; window.__tick = (n) => { for (let i = 0; i < n; i++) { window.__ts += 1000 / 60; const run = q.splice(0); for (const cb of run) cb(window.__ts); } };
  const pn = performance.now.bind(performance); window.__hold = 0; performance.now = () => (window.__hold ? window.__ts : pn());
  window.__mute = (S) => { const wrap = (A) => { A.push = function (...a) { return Array.prototype.push.apply(this, a.filter((f) => f.k !== 'num')); }; return A; }; let v = wrap(S.fx); Object.defineProperty(S, 'fx', { configurable: true, enumerable: true, get: () => v, set: (x) => { v = wrap(x); } }); };   // 피해 숫자를 빼고 연출만 본다
  let a = 7; window.__seed = (n) => { a = n; }; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
})();'''
CL = [[250, .60], [215, .56], [285, .55], [230, .48], [272, .47], [250, .40]]
SD = [[120, .5], [135, .36], [380, .46], [372, .33], [110, .3], [390, .22]]
RF = [[90, .72], [260, .80], [410, .66], [250, .3], [225, .26], [280, .27]]
CW = 'w.cp=[250,C.H*.34,0,0];'
# 장면: (찍은 스킬, 적, 준비 JS, 기다릴 조건 JS, 칸 사이 프레임, 칸 수, 자를 곳 [왼, 위 비율, 오른, 아래 비율], 이름)
Z = {
  'rain': ('{}', CL + SD, CW, 'w.n>w0+1', 6, 6, [90, .16, 410, .74], '기본'),
  'bolt': ('{thunderb:3,efield:2,clap:3}', CL + SD, CW + 'w.n=1', "S.fx.some(f=>f.k==='thunder')", 2, 12, [60, .16, 440, .74], '낙뢰'),
  'omen': ('{thunderb:3,efield:2,darkcl:1}', CL + SD, CW + 'w.dkc=7', 'w.dkc>=8', 9, 12, [90, .16, 410, .74], '먹구름: 다 자라기 직전'),
  'burst': ('{thunderb:3,efield:2,darkcl:1}', CL + SD, CW + 'w.dkc=C.CLD.dkN-1', 'w.dkQ>0', 4, 16, [60, .16, 440, .74], '먹구름: 쏟음'),
  'burst1': ('{thunderb:3,efield:2,darkcl:1}', [[250, .5, 'giant']], CW + 'w.dkc=C.CLD.dkN-1', 'w.dkQ>0', 5, 12, [90, .16, 410, .74], '먹구름: 적 하나'),
  'rod': ('{thunderb:3,lrod:3}', RF, CW + 'w.n=1', 'w.rods&&w.rods.length>2', 4, 8, [0, .52, 500, .98], '피뢰침이 박힘'),
  'rodhit': ('{thunderb:3,efield:2,lrod:3}', RF, CW + 'w.n=1', "S.fx.some(f=>f.rd)", 2, 16, [0, .2, 500, .98], '피뢰침에 벼락'),
  'split': ('{scud:3}', CL + SD, CW + 'w.dpc=99', 'w.sc&&w.sc.length>2', 3, 16, [60, .14, 440, .74], '조각구름: 떨어져 나감'),
  'merge': ('{scud:3,downpour:3}', CL + SD, CW + 'w.dpc=2.4', 'w.gaT>0', 5, 16, [60, .14, 440, .74], '조각구름: 모임 → 폭우'),
  'pour': ('{scud:3,downpour:3}', CL + SD, CW + 'w.dpc=1.6', 'w.dpT>0', 8, 8, [60, .14, 440, .78], '폭우'),
  'dump': ('{scud:3,dump:3}', CL + SD, CW + 'w.dpc=2.4', "S.fx.some(f=>f.k==='dump')", 2, 24, [60, .14, 440, .78], '물벼락'),
  'flood': ('{scud:3,downpour:3,flood:1}', CL + SD, CW + 'w.dpT=.02', "S.pools.some(p=>p.kind==='flood')", 9, 8, [60, .1, 440, .78], '홍수'),
  'fog': ('{scud:3,downpour:3,murk:1}', CL + SD, CW + 'S.enemies.forEach(e=>{e.speed=.03});w.dpT=.3', "S.pools.some(p=>p.kind==='fog')", 12, 16, [60, .14, 440, .82], '짙은 안개'),
  'fogend': ('{scud:3,downpour:3,murk:1}', CL + SD, CW + 'S.enemies.forEach(e=>{e.speed=.03});w.dpT=.3', "S.pools.some(p=>p.kind==='fog'&&p.t<1.3)", 12, 8, [60, .14, 440, .82], '안개가 걷힘'),
  'lost': ('{scud:3,downpour:3,murk:1}', [[250, .5], [215, .56], [290, .54, 'heavy'], [235, .44, 'runner'], [270, .62, 'swarm']], CW + 'S.enemies.forEach(e=>{e.speed=.03});w.dpT=.1', "S.enemies.some(e=>e.rvT>0)", 10, 8, [130, .24, 370, .72], '길 잃은 적'),
  'evap': ('{scud:3,downpour:3,evap:2}', CL + SD, CW + 'w.dpc=5;S.enemies.slice(0,3).forEach(e=>{e.hp=1})', "S.fx.some(f=>f.k==='steam')", 5, 12, [60, .14, 440, .74], '증발'),
}
ONLY = A[1].split(',') if len(A) > 1 and A[1] else list(Z)
html = os.environ.get('HTML', 'next/index.html')
SETUP = '''([sk, foes, spd]) => { const C = Core, S = C.S, H = C.H; __seed(11); C.seed(5); S.cheat.god = true; if (S.prep) S.prep.rdy = 0; S.wave.bq = []; S.wave.sT = -1; S.spawnAcc = 0; S.crQ = 0; S.pendingBoss = null; S.enemies = []; S.fx = []; S.pools = []; S.drops && (S.drops.length = 0);
  for (const [x, y, t] of foes) { const e = C.spawn(t || 'basic', Math.floor(x / 100)); e.x = x; e.y = H * y; } S.enemies.forEach((e) => { e.speed = 0; e.hp = e.maxHp = 1e12; });
  for (let k = 0; k < 5; k++) S.slots[k] = null;
  const w = C.newWeapon('cloud'); w.evo = true; w.form = /thunderb/.test(sk) ? 0 : 1; w.lv = w.hi = 95; w.skp = 14; w.sk = eval('(' + sk + ')'); if (sk === '{}') { w.evo = false; w.form = null; w.lv = w.hi = 12; } w.augs = []; S.slots[2] = w; C.dirty(w); S.slotDirty = true;
  for (let r = 0; r < S.m3.R; r++) for (let q = 0; q < S.m3.C; q++) { const o = S.m3.g[r * S.m3.C + q]; o.s = q === 2 ? 'cloud' : ['blaster', 'shotgun', 'rail', 'drone'][(q + r) % 4]; o.st = 0; } window.__w = w; if (!NUMS) __mute(S); }'''.replace('NUMS', '1' if os.environ.get('NUM') else '0')
SHOT = '''([l, t, r, b]) => { const H = Core.H, k = cvEl().width / Core.W, c = document.createElement('canvas'); c.width = (r - l) * k; c.height = (b - t) * H * k; const g = c.getContext('2d'); g.fillStyle = getComputedStyle(document.body).backgroundColor; g.fillRect(0, 0, c.width, c.height); g.drawImage(cvEl(), -l * k, -t * H * k); return c.toDataURL('image/png').split(',')[1]; }'''
def font(n):
    for f in ('C:/Windows/Fonts/malgun.ttf', '/usr/share/fonts/truetype/nanum/NanumGothic.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()
fails = 0
async def main():
    global fails
    best = {}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if os.environ.get('RM') else 'no-preference')
            await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');")
            await c.add_init_script(INIT); pg = await c.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.goto((ROOT / html).as_uri()); await pg.wait_for_timeout(400)
            await pg.evaluate("window.cvEl=()=>[...document.querySelectorAll('canvas')].sort((a,b)=>b.width*b.height-a.width*a.height)[0];__tick(3)")
            await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(200); await pg.evaluate('__tick(3)')
            await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(200); await pg.evaluate('__hold=1;__tick(5)'); await pg.wait_for_timeout(300); await pg.evaluate('__tick(5)')
            for n in ONLY:
                sk, foes, pre, cond, step, cnt, crop, title = Z[n]; crop = [float(v) for v in os.environ['CROP'].split(',')] if os.environ.get('CROP') else crop; step = int(os.environ.get('STEP', step)); cnt = int(os.environ.get('N', cnt))
                await pg.evaluate(SETUP, [sk, foes, 1]); await pg.evaluate('__tick(4)')
                await pg.evaluate("(()=>{const C=Core,S=C.S,w=__w;w.dpc=99;w.sc=null;%s})()" % pre)
                if n != 'split': await pg.evaluate("(()=>{const w=__w;if(Core.stats(w).scn&&w.dpc>90)w.dpc=1.5})()") if 'dpc' not in pre else None
                ok = await pg.evaluate("(()=>{const C=Core,S=C.S,w=__w,w0=w.n;for(let i=0;i<900;i++){__tick(1);if(%s)return 1;}return 0})()" % cond)
                ims = []
                for i in range(cnt):
                    ims.append(Image.open(io.BytesIO(base64.b64decode(await pg.evaluate(SHOT, crop)))).convert('RGB')); await pg.evaluate(f'__tick({step})')
                w, h = ims[0].size; k = min(1, 460 / w); w2, h2 = round(w * k), round(h * k); col = 4 if cnt <= 8 else 4 if cnt == 12 else 8 if cnt > 16 else 4
                if cnt > 16 or cnt == 16: col = 8; w2, h2 = round(w * 0.42), round(h * 0.42)
                rows = -(-cnt // col); sh = Image.new('RGB', (col * (w2 + 4) - 4, rows * (h2 + 4) - 4), 'white')
                for i, im in enumerate(ims): sh.paste(im.resize((w2, h2), Image.LANCZOS), (i % col * (w2 + 4), i // col * (h2 + 4)))
                f = OUT / f'{TH}_{n}.png'; sh.save(f); best[(TH, n)] = ims
                bad = bool(errs) or not ok; fails += bad; print('FAIL' if bad else 'ok  ', f.name, errs[:2], '' if ok else '장면이 안 나옴'); errs.clear()
            await c.close()
        await b.close()
    if os.environ.get('ALL'):
        pick = [('omen', 9), ('burst', 5), ('rodhit', 3), ('split', 5), ('merge', 5), ('dump', 5), ('fog', 7), ('evap', 5)]
        cw, ch = 380, 480; rows = len(THS) * 2; sh = Image.new('RGB', (4 * (cw + 8) + 8, rows * (ch + 40) + 8), '#ffffff'); d = ImageDraw.Draw(sh); ft = font(20)
        for t, TH in enumerate(THS):
            for i, (n, j) in enumerate(pick):
                im = best[(TH, n)][j]; k = max(cw / im.width, ch / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); x0, y0 = (im.width - cw) // 2, (im.height - ch) // 2; im = im.crop((x0, y0, x0 + cw, y0 + ch))
                x, y = 8 + i % 4 * (cw + 8), 8 + (t * 2 + i // 4) * (ch + 40); d.text((x + 2, y + 2), Z[n][7], fill='#223', font=ft); sh.paste(im, (x, y + 32))
        sh.save(ROOT / 'dist' / 'art_cloud.png'); print('dist/art_cloud.png')
    sys.exit(1 if fails else 0)
asyncio.run(main())
