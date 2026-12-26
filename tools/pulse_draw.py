"""펄스 연출의 그리기 비용을 기준 html 과 번갈아 잰다 (T82-그림). 다른 작업이 CPU 를 쓰는 중에도 견줄 수 있게, 두 페이지를 0.5초 몫씩 번갈아 돌려 짝지은 비의 중앙값을 낸다.
   python tools/pulse_draw.py 기준.html [새.html=next/index.html] [테마=paper] [장면,…=bul,sin]
   bul 보루 다섯 (막이 늘 눌려 있고 1.6초마다 고리와 앞선 막), sin 특이점 다섯 (되울림, 1.6초마다 검은 구멍 하나), one 펄스 하나는 보루·하나는 특이점과 다른 무기 셋. off: 연출 없이 전장만"""
import asyncio, pathlib, re, statistics, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
D = (ROOT / 'tools' / 'draw_bench.py').read_text(encoding='utf-8'); INIT, FOE = (re.search(k + r" = '''(.*?)'''", D, re.S).group(1) for k in ('INIT', 'FOE'))   # 같은 장면을 쓴다 (불러오면 그 도구가 돌아 버린다)
sys.stdout.reconfigure(encoding='utf-8')
A = sys.argv[1:]; BASE = A[0]; NEW = A[1] if len(A) > 1 else 'next/index.html'; TH = A[2] if len(A) > 2 else 'paper'; SC = (A[3] if len(A) > 3 else 'bul,sin').split(',')
SET = '''(sc) => { const C = Core, S = C.S, H = C.H; S.cheat.god = true;
  const B = { buffer: 3, guard: 2, timewarp: 1, parry: 3, fwall: 2 }, N = { fieldb: 3, well: 2, collapse: 1, bhole: 3, rback: 2 }, T = sc === 'one' ? ['blaster', 'pulse', 'shotgun', 'pulse', 'laser'] : ['pulse', 'pulse', 'pulse', 'pulse', 'pulse'];
  T.forEach((t, k) => C.test.give(t, k)); C.test.evolveAll();
  S.slots.forEach((w, k) => { w.skp = 20; w.sk = w.type === 'pulse' ? Object.assign({}, sc === 'sin' || sc === 'one' && k === 3 ? N : B) : {}; w.form = w.sk.buffer ? 1 : 0; C.dirty(w); }); S.slotDirty = true; S.fx = []; S.pools = [];
  let a = 0, j = 0; const o = C.step;
  if (!window.__st) window.__st = o;
  C.step = (dt) => { window.__st(dt); a += dt; for (const w of S.slots) if (w.sk.parry && (w.pyN || 0) < 4) w.pyN = 4;
    if (a > 1.6) { a = 0; const L = S.slots.filter((w) => w.sk.parry || w.sk.bhole); if (!L.length) return;
      for (const w of L) if (w.sk.parry) { const k = S.slots.indexOf(w), e = S.enemies[k]; w.pyN = C.PL.pyN - 1; e.x = (k + .5) * 100; e.y = H - 40; if (w.pyS) w.pyS.clear(); if (e.bfM) e.bfM.delete(w); }
      const w = L[j++ % L.length]; if (w.sk.bhole) w.bhC = C.PL.bhN; } }; }'''
async def page(b, html):
    c = await b.new_context(viewport={'width': 390, 'height': 700}, has_touch=True, is_mobile=True, device_scale_factor=2); await c.add_init_script(INIT); pg = await c.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    src = (ROOT / html).read_text(encoding='utf-8'); i = src.rindex('window.__game = {'); src = src[:i] + 'window.__flush = () => ctx.getImageData(0, 0, 1, 1);\n' + src[i:]
    f = ROOT / 'dist' / f'_pd{abs(hash(html)) % 9999}.html'; f.write_text(src, encoding='utf-8'); await pg.goto(f.as_uri()); await pg.wait_for_timeout(400)
    await pg.evaluate('(t) => { localStorage.setItem("shape-defense-theme", t); localStorage.setItem("shape-defense-mute", "1"); localStorage.setItem("shape-defense-tut", "1"); localStorage.removeItem("shape-defense-test"); }', TH); await pg.reload(); await pg.wait_for_timeout(500)
    ck = lambda s: pg.evaluate('(s) => { document.querySelector(s).click(); window.__tick(3); }', s)
    for s in ('[data-act=opts]', '[data-act="testStart"]', '[data-act="pickRnd"]', '[data-act="pickGo"]'): await ck(s)
    return c, pg
RUN = '(n) => { const t0 = performance.now(); for (let i = 0; i < n; i++) { window.__tick(1); window.__flush(); } return (performance.now() - t0) / n; }'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); P = [await page(b, h) for h in (BASE, NEW)]
        for sc in SC:
            for _, pg in P: await pg.evaluate(SET, sc); await pg.evaluate(FOE); await pg.evaluate('() => { const P = Core.S.prep; if (P) P.rdy = 0; }'); await pg.evaluate(RUN, 200)
            R = [[], []]
            for i in range(24):
                for k in ((0, 1) if i % 2 else (1, 0)): R[k].append(await P[k][1].evaluate(RUN, 97))
            m = [statistics.median(r) for r in R]; q = statistics.median(b2 / a2 for a2, b2 in zip(*R))
            print(f'{TH} {sc}: 기준 {m[0]:.1f}ms  새 {m[1]:.1f}ms  (짝지은 비의 중앙값 {q:.2f}배)', [x[1].errs[:1] for x in P if x[1].errs] or '')
        await b.close()
if __name__ == '__main__': asyncio.run(main())
