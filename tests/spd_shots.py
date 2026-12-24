"""배속 알려 주기를 찍고 점검한다 (T80).
   실행: python tests/spd_shots.py [테마,…=paper] [가로 세로] [rm]   -> dist/spd/<테마>_*.png (_fly_N = 표식이 날아가는 차례)
   한 번도 배속을 안 누른 사람: 보스를 여유 있게 잡으면 뜸, 10초 뒤 사라짐, 그 웨이브엔 다시 안 뜸, 다음 웨이브에 다시, 모두 5번까지.
   안 뜨는 때: 기지가 맞은 웨이브, 보스를 늦게 잡음, 배속을 한 번이라도 누른 뒤(새로 고침 뒤에도), 예전 설정에서 추천을 꺼 둠."""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
arg = [a for a in sys.argv[1:] if a != 'rm']; RM = 'rm' in sys.argv
THEMES = (arg[0] if arg else 'paper').split(','); W, H = (int(arg[1]), int(arg[2])) if len(arg) > 2 else (390, 760)
OUT = os.path.join(ROOT, 'dist', 'spd'); os.makedirs(OUT, exist_ok=True)
STATE = """() => { const S = Core.S, el = document.getElementById('spdTip'), fl = document.getElementById('spdFly'), bt = document.getElementById('speedBtn');
  return { wave: S.wn, t: S.wave ? +(S.wt - S.wave.t0).toFixed(1) : null, core: Core.spdTip(), shown: !el.hidden && el.classList.contains('on'), fly: !fl.hidden, hidden: el.hidden && fl.hidden, btn: bt.className, txt: bt.textContent, n: localStorage.getItem('shape-defense-spd') }; }"""
fails = []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

async def run(b, TH):
    c = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.add_init_script(f"localStorage.setItem('shape-defense-theme', '{TH}'); localStorage.setItem('shape-defense-mute', '1'); localStorage.setItem('shape-defense-tut', '1'); localStorage.removeItem('shape-defense-save');")
    url = pathlib.Path(ROOT, 'next/index.html').as_uri(); ev = pg.evaluate
    pre = f'{TH}{"_rm" if RM else ""}{"" if W == 390 else "_" + str(W)}_'
    async def shot(n): await pg.screenshot(path=os.path.join(OUT, pre + n + '.png'))
    async def adv(sec):   # 게임 시간을 sec 초 당긴다
        await ev(f"() => {{ for (let i = 0; i < {round(sec * 60)}; i++) Core.step(1 / 60); }}"); await pg.wait_for_timeout(120)
    async def tap(sel): await pg.locator(sel).first.tap(); await pg.wait_for_timeout(200)
    async def start():
        await pg.goto(url); await pg.wait_for_timeout(600)
        await ev("() => { localStorage.removeItem('shape-defense-save'); Core.PREP.ready = Core.PREP.ready0 = 0; }")
        await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]')
        await ev("() => { Core.S.cheat = { god: true }; Core.test.maxAll(); }")
    async def boss(late=0, leak=False):   # 보스가 나타나게 한 뒤 바로 쓰러뜨린다
        await ev("""([late, leak]) => { const S = Core.S, live = () => S.enemies.filter(e => e.boss && !e.dead && !e.cr);
          for (let i = 0; i < 60 * 45 && !(S.wave && S.wave.bA != null); i++) Core.step(1 / 60);
          for (const e of S.enemies) if (!e.boss) e.dead = true;   // 판을 안 이어 새는 적은 치운다
          if (late) S.wave.bA -= late; S.lkW = leak ? S.wt : null;
          for (let i = 0; i < 9 && live().length; i++) for (const e of live()) Core.kill(e); }""", [late, leak])
    async def next_wave():
        await ev("() => { const S = Core.S; S.wt = S.wave.t0 + Core.PREP.spawnT + 1; S.spawnAcc = 0; S.wave.bq = []; S.pendingBoss = null; for (const e of S.enemies) e.dead = true; S.enemies = []; }")
        await adv(0.2); await ev("() => { Core.S.pendingAug = null; Core.S.pendingPact = null; Core.test.nextWave(); }"); await adv(0.2)
    async def st(): return await ev(STATE)

    await start()
    await adv(25); s = await st(); check(not s['shown'], f'{TH} 보스 전에는 안 뜸 {s}')
    await boss(); s = await st(); check(not s['shown'], '보스를 잡은 직후는 아직')
    await adv(2.1); await pg.wait_for_timeout(330); s = await st(); check(s['shown'] and s['fly'] and 'tip' in s['btn'], f'2초 뒤 뜸 {s}')
    for i in range(12): await shot(f'fly_{i:02d}')
    await adv(10); await pg.wait_for_timeout(1100); s = await st(); check(s['hidden'] and 'tip' not in s['btn'] and s['n'] == '1', f'10초 뒤 사라짐, 1번 셈 {s}')
    await adv(1); s = await st(); check(s['hidden'], '같은 웨이브에는 다시 안 뜸')
    await next_wave(); await boss(leak=True); await adv(2.5); s = await st(); check(not s['shown'], f'기지가 맞은 웨이브는 안 뜸 {s}')
    await next_wave(); await boss(late=31); await adv(2.5); s = await st(); check(not s['shown'], f'보스를 늦게 잡으면 안 뜸 {s}')
    await next_wave(); await boss(); await adv(2.3); s = await st(); check(s['shown'], f'다음 웨이브에 다시 뜸 {s}')
    await tap('#speedBtn'); await pg.wait_for_timeout(1100); s = await st(); check(s['hidden'] and s['txt'] == '2배' and s['n'] == '99', f'누르면 사라지고 기억함 {s}')
    await tap('#speedBtn'); await tap('#speedBtn')
    await next_wave(); await boss(); await adv(2.5); s = await st(); check(not s['shown'] and s['core'], f'눌러 본 뒤로는 안 뜸 {s}')
    await start(); await adv(25); await boss(); await adv(2.5); s = await st(); check(not s['shown'] and s['core'], f'새로 고침 뒤에도 안 뜸 {s}')
    await ev("() => localStorage.setItem('shape-defense-spd', '4')"); await start(); await adv(25); await boss(); await adv(2.3); s = await st(); check(s['shown'], f'5번째는 뜸 {s}')
    await adv(10); await next_wave(); await boss(); await adv(2.5); s = await st(); check(not s['shown'] and s['n'] == '5', f'5번 보여 준 뒤로는 안 뜸 {s}')
    await ev("() => { localStorage.removeItem('shape-defense-spd'); localStorage.setItem('shape-defense-opts', JSON.stringify({ spdTip: false })); }")
    await start(); await adv(25); await boss(); await adv(2.5); s = await st(); check(not s['shown'], f'예전에 추천을 꺼 둔 사람은 안 뜸 {s}')
    await tap('#pauseBtn'); await tap('[data-act=opts]'); check(await ev("() => document.querySelectorAll('.orow').length > 0 && !document.querySelector('.orow[data-opt=spdTip]')"), '설정에 배속 추천 줄 없음')
    check(not errs, f'페이지 오류 {errs}'); await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for t in THEMES: await run(b, t)
        await b.close()
    print('FAILS', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
