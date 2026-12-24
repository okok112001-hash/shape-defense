"""정화 필터가 보스 블록을 씻는 연출 (T79): 희귀(능력이 닿자마자 씻겨 나감), 일반(걸려 있는 동안 씻는 중 → 시간이 다 되면 마지막 물결).
   보스마다(부식체·봉쇄체·망령체) 시간을 SLOW 배로 늦춰 판을 찍고 한 장에 모은다. 끝에 검사(블록이 안 생김, 손가락 시범 안 뜸, 끝난 뒤 흔적 없음).
   실행 (먼저 python build.py): python tests/wash_shots.py [테마,…=paper] [가로 세로=390 844] [rm] [corrode,jammer,ghost]
   결과: dist/wash/<테마><가로>[_rm]_sheet.png (줄: 희귀 → 일반 씻는 중 → 일반 끝), 화면 전체 _full_*.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]; RM = 'rm' in A; A = [a for a in A if a != 'rm']
BOSSES = next((a.split(',') for a in A if a.split(',')[0] in ('corrode', 'jammer', 'ghost')), ['corrode', 'jammer', 'ghost'])
A = [a for a in A if a.split(',')[0] not in ('corrode', 'jammer', 'ghost')]
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (390, 844)
SLOW, KEY = 0.2, {'corrode': 'ru', 'jammer': 'sl', 'ghost': 'gh'}
OUT = os.path.join(ROOT, 'dist', 'wash'); os.makedirs(OUT, exist_ok=True)
sys.stdout.reconfigure(encoding='utf-8')
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)
CLOCK = """(() => { const o = performance.now.bind(performance); let last = o(), acc = last; window._slow = 1;
  performance.now = () => { const t = o(); acc += (t - last) * window._slow; last = t; return acc; };
  const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf(() => f(performance.now()));
  const st = window.setTimeout; window.setTimeout = (f, d, ...a) => st(f, (d || 0) / window._slow, ...a); })();"""
# 판을 비우고, 가운데 무기(k)의 블록을 세로 셋 + 옆 하나로 이어 두고, 필터 등급 g 를 단다
SET = """([B, g, seed]) => { const S = Core.S, b = S.m3, N = b.C; Core.seed(seed); S.enemies = []; S.pendingBoss = null; S.wave.bq = []; S.spawnAcc = -1e9;
  S.base.parts = [{ id: 'filter', g }, null, null, null]; Core.bdirty && Core.bdirty(); S.base._s = null;
  for (const o of b.g) for (const q of ['ru', 'rs', 'ruw', 'sl', 'gh', 'ghw', 'st', 'pt', 'hm']) delete o[q]; b.sw = b.jw = null; b.ev.length = 0; __blk.ep.t = 0;
  const T = S.slots.map(w => w.type); b.g.forEach((o, i) => { const c = i % N, r = Math.floor(i / N); o.s = T[(c + 2 * r + 1) % 5]; });
  for (const i of [2, 2 + N, 3 + N, 3 + 2 * N]) b.g[i].s = T[2];
  const e = Core.spawn(B, 1, 150, 150); e.hp = e.maxHp = 1e15; e.speed = 0; e.abT = 1e9; }"""
BOSS = "Core.S.enemies.find(e => e.boss)"

async def run(p, th):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, reduced_motion='reduce' if RM else 'no-preference')
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.add_init_script(f"localStorage.setItem('shape-defense-theme', '{th}'); localStorage.setItem('shape-defense-mute', '1'); localStorage.setItem('shape-defense-tut', '1');" + CLOCK)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(700)
    await pg.click('#overlay button:has-text("시작")'); await pg.wait_for_timeout(500)
    for t in ['무작위', '시작']: await pg.click(f'#overlay button:has-text("{t}")'); await pg.wait_for_timeout(400)
    ev = pg.evaluate; tag = f'{th}{VW}{"_rm" if RM else ""}'; rows = []
    await ev("() => { const S = Core.S; S.cheat = { god: true }; S.wave.sT = 1e9; S.spawnAcc = -1e9; Core.readyGo(); }"); await pg.wait_for_timeout(1500)
    q = await ev("(() => { const q = document.querySelector('#m3cv').getBoundingClientRect(); return [q.x, q.y, q.width, q.height]; })()")
    async def shot(name, full=False):
        f = os.path.join(OUT, f'{tag}_{name}.png'); await pg.screenshot(path=f, clip=None if full else {'x': q[0], 'y': q[1], 'width': q[2], 'height': q[3] * 0.82}); return f
    async def seq(name, at, full=None):   # at: 지난 ms 마다 한 장 (늦춘 시계)
        r, t0 = [], await ev("performance.now()")
        for k, ms in enumerate(at):
            left = ms - (await ev("performance.now()") - t0)
            if left > 0: await pg.wait_for_timeout(int(left / SLOW))
            r.append(await shot(f'{name}{k}'))
            if full == k: await shot('full_' + name, True)
        return r
    for B in BOSSES:
        k = KEY[B]; bad = f"Core.S.m3.g.some(o => o.{k} > 0 || o.{k}w > 0)"
        # 희귀
        await ev(SET, [B, 1, 7]); await pg.wait_for_timeout(500)
        await ev(f"() => {{ window._slow = {SLOW}; {BOSS}.abT = 0.001; }}"); await pg.wait_for_function("__blk.cast.length > 0", polling=5)
        t = await ev(f"{BOSS}.abT"); check(t > 11.5, f'{th} {B} 희귀: 다음 능력까지 {t:.1f}초')
        rows.append(await seq(f'{B}_rare', [250, 480, 640, 780, 900, 980, 1060, 1140, 1240, 1400], 3))
        check(not await ev(bad) and await ev("!__blk.dm"), f'{th} {B} 희귀: 블록이 안 생기고 시범도 안 뜸')
        await ev("() => { window._slow = 1; }"); await pg.wait_for_timeout(700)
        check(await ev("[...__blk.vis.values()].every(v => !v.wf && !v.rt && !v.lt && !v.ht)"), f'{th} {B} 희귀: 끝난 뒤 흔적 없음')
        # 일반
        await ev(SET, [B, 0, 7]); await pg.wait_for_timeout(500)
        await ev(f"() => {{ {BOSS}.abT = 0.001; }}"); await pg.wait_for_function(f"Core.S.m3.g.some(o => o.{k} > 0)", polling=5, timeout=8000)
        T = await ev(f"Core.S.m3.g.find(o => o.{k} > 0).{k}") * 1000
        await pg.wait_for_timeout(700); await ev(f"() => {{ window._slow = {SLOW}; }}")
        rows.append(await seq(f'{B}_wash', [0, 130, 260, 420, 620, 900, 1150, 1300, 1500, 1750], 2))
        await ev("() => { window._slow = 1; }"); await pg.wait_for_function(f"Core.S.m3.g.some(o => o.{k} > 0 && o.{k} < 0.35)", polling=5); await ev(f"() => {{ window._slow = {SLOW}; }}")
        await pg.wait_for_function(f"!({bad})", polling=5); rows.append(await seq(f'{B}_end', [20, 150, 260, 340, 420, 500, 580, 680, 820, 1000]))
        await ev("() => { window._slow = 1; }"); await pg.wait_for_timeout(700)
        check(await ev("[...__blk.vis.values()].every(v => !v.wf && !v.rt && !v.lt && !v.ht)"), f'{th} {B} 일반: 끝난 뒤 흔적 없음 (지속 {T / 1000:.1f}초)')
    check(not errs, f'{th}: 페이지 오류 없음 {errs[:2]}')
    im = [[Image.open(f).convert('RGB') for f in r] for r in rows]; w, h = im[0][0].size; bx = (int(w * 0.36), 0, int(w * 0.84), int(h * 0.76)); w, h = bx[2] - bx[0], bx[3] - bx[1]
    o = Image.new('RGB', (len(im[0]) * (w + 6), len(im) * (h + 6)), (112, 120, 134))
    for y, r in enumerate(im):
        for x, i in enumerate(r): o.paste(i.crop(bx), (x * (w + 6), y * (h + 6)))
    o.save(os.path.join(OUT, f'{tag}_sheet.png')); await b.close()

async def main():
    async with async_playwright() as p:
        for th in THEMES: await run(p, th)
asyncio.run(main())
print('실패', len(fails)); sys.exit(1 if fails else 0)
