"""레이저 끈질긴 빛 연출의 그리기 비용을 기준 html 과 번갈아 잰다 (T82-그림). 방식은 tools/pulse_draw.py 와 같다 (두 페이지를 번갈아 돌려 짝지은 비의 중앙값)
   python tools/laser_draw.py 기준.html [새.html=next/index.html] [테마=paper] [장면,…=mix,all]
   mix 넘치는 빛 레이저 둘과 다른 무기 셋 (1.6초마다 여섯이 찼다가 풀림), all 레이저 다섯이 나무를 다 찍음 (넘치는 빛 셋·기우는 빔 둘, 적은 모두 구멍), tilt 기우는 빔 다섯이 쉬지 않고 기울었다 돌아옴"""
import asyncio, pathlib, re, statistics, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
D = (ROOT / 'tools' / 'draw_bench.py').read_text(encoding='utf-8'); INIT, FOE = (re.search(k + r" = '''(.*?)'''", D, re.S).group(1) for k in ('INIT', 'FOE'))   # 같은 장면을 쓴다 (불러오면 그 도구가 돌아 버린다)
sys.stdout.reconfigure(encoding='utf-8')
A = sys.argv[1:]; BASE = A[0]; NEW = A[1] if len(A) > 1 else 'next/index.html'; TH = A[2] if len(A) > 2 else 'paper'; SC = (A[3] if len(A) > 3 else 'mix,all').split(',')
SET = '''(sc) => { const C = Core, S = C.S, H = C.H; S.cheat.god = true;
  const T = sc === 'mix' ? ['blaster', 'laser', 'shotgun', 'laser', 'tesla'] : ['laser', 'laser', 'laser', 'laser', 'laser'];
  const O = { holdb: 3, always: 1, thickb: 3, hotend: 2, overload: 1 }, A = (k) => Object.assign({ holdb: 3, always: 1, thickb: 3, hotend: 2, lens: 2 }, k % 2 ? { tilt: 1 } : { overload: 1 }), Q = { holdb: 3, always: 1, thickb: 3, tilt: 1 };
  T.forEach((t, k) => C.test.give(t, k)); C.test.evolveAll();
  S.slots.forEach((w, k) => { w.skp = 20; w.sk = w.type === 'laser' ? Object.assign({}, sc === 'mix' ? O : sc === 'tilt' ? Q : A(k)) : {}; w.form = 0; C.dirty(w); }); S.slotDirty = true; S.fx = []; S.pools = [];
  let a = 0, j = 0; if (!window.__st) window.__st = C.step;
  C.step = (dt) => { window.__st(dt); a += dt; if (a < 1.6) return; a = 0; j++;
    if (sc === 'mix') S.enemies.slice(0, 6).forEach((e, i) => { e.x = j % 2 ? 150 + (i % 2) * 200 + (i - 3) * 5 : 50 + (i % 5) * 100; });
    if (sc === 'tilt') S.slots.forEach((w, k) => { w.tlN = 99; w.tlE = null; w.tlA = (j + k) % 2 ? .5 : -.5; }); } }'''
async def page(b, html):
    c = await b.new_context(viewport={'width': 390, 'height': 700}, has_touch=True, is_mobile=True, device_scale_factor=2); await c.add_init_script(INIT); pg = await c.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    src = (ROOT / html).read_text(encoding='utf-8'); i = src.rindex('window.__game = {'); src = src[:i] + 'window.__flush = () => ctx.getImageData(0, 0, 1, 1);\n' + src[i:]
    f = ROOT / 'dist' / f'_ld{abs(hash(html)) % 9999}.html'; f.write_text(src, encoding='utf-8'); await pg.goto(f.as_uri()); await pg.wait_for_timeout(400)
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
