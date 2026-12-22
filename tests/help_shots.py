"""도움말 (T16a) 검사와 캡처: 목차 → 묶음 페이지 5개(무기는 여러 종, 적은 보스 둘), 목차로 돌아가기, 다시 열면 목차부터.
   페이지마다 가로 넘침이 없는지, 스크롤 길이(360x640 기준)를 적는다.
   실행 (저장소 루트, 먼저 python build.py): python tests/help_shots.py [테마들 쉼표로, 기본 paper,navy] [가로 세로, 기본 360 640] [full]
   full 을 주면 페이지 전체를 한 장으로(스크롤 없이 늘려서) 찍는다.
   결과: dist/help/<테마>_<번호>_<이름>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'help'); os.makedirs(OUT, exist_ok=True)
args = [a for a in sys.argv[1:] if a != 'full']
FULL = 'full' in sys.argv[1:]
THS = (args[0] if args else 'paper,navy').split(',')
VW, VH = (int(args[1]), int(args[2])) if len(args) > 2 else (360, 640)
fails = []
sys.stdout.reconfigure(encoding='utf-8')
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    n = [0]
    async def tap(sel_):
        await pg.tap(sel_); await pg.wait_for_timeout(220)
    async def over():   # 가로로 넘치는 요소 (창 안쪽 너비 기준)
        return await ev("""(()=>{const m=document.querySelector('.modal.help');if(!m)return['no modal'];const r=m.getBoundingClientRect();const o=[];
          m.querySelectorAll('*').forEach(e=>{const q=e.getBoundingClientRect();if(q.width&&(q.right>r.right+0.5||q.left<r.left-0.5))o.push((e.className&&e.className.baseVal!==undefined?e.className.baseVal:e.className)||e.tagName);});
          const s=m.querySelector('.hscroll');if(s&&s.scrollWidth>s.clientWidth+1)o.push('hscroll x');return o.slice(0,5);})()""")
    async def shot(tag):
        n[0] += 1; await pg.wait_for_timeout(250)
        path = os.path.join(OUT, f'{TH}_{n[0]:02d}_{tag}.png')
        sh = await ev("(()=>{const s=document.querySelector('.modal.help .hscroll');return s?[s.scrollHeight,s.clientHeight]:[0,0];})()")
        if FULL and sh[0] > sh[1]:
            await pg.set_viewport_size({'width': VW, 'height': VH + sh[0] - sh[1] + 4}); await pg.wait_for_timeout(250)
            await pg.screenshot(path=path)
            await pg.set_viewport_size({'width': VW, 'height': VH}); await pg.wait_for_timeout(150)
        else:
            await pg.screenshot(path=path)
        return sh
    await tap('[data-act=help]')
    check(await ev("!!document.querySelector('.hmenu') && document.querySelectorAll('.hmb').length") == 5, f'{TH}: 목차에 묶음 버튼 5개')
    check(await over() == [], f'{TH}: 목차 넘침 없음 {await over()}')
    mh = await ev("(()=>{const m=document.querySelector('.hmenu');return [m.scrollHeight,m.clientHeight];})()")
    check(mh[0] <= mh[1] + 1, f'{TH}: 목차는 스크롤 없이 들어감 {mh}')
    await shot('toc')
    names = ['basic', 'weapon', 'growth', 'enemy', 'scale']
    for k, nm in enumerate(names):
        await tap(f'[data-hp="{k}"]')
        check(await ev("!!document.querySelector('.hhd .hbk')"), f'{TH}: {nm} 페이지 위에 목차 버튼')
        o = await over(); check(o == [], f'{TH}: {nm} 넘침 없음 {o}')
        sh = await shot(nm)
        print(f'     {nm}: 스크롤 {sh[0]} / 보이는 {sh[1]} px')
        if nm == 'weapon':
            for t in ['laser', 'pulse', 'mortar', 'acid', 'rail', 'blade', 'drone', 'cloud']:
                await tap(f'[data-hw="{t}"]')
                ok = await ev(f"document.querySelector('[data-hw={t}]').classList.contains('on') && document.querySelectorAll('.hwpb.on').length===1 && document.querySelector('.hwt b').textContent===Core.WEAPONS['{t}'].name")
                check(ok, f'{TH}: 무기 {t} 고르면 카드가 바뀜')
                o = await over(); check(o == [], f'{TH}: 무기 {t} 넘침 없음 {o}')
                if t in ('pulse', 'acid', 'mortar', 'rail', 'blade', 'drone', 'cloud') or TH == THS[0]: await shot('weapon_' + t)
        if nm == 'enemy':
            await ev("document.querySelector('.hscroll').scrollTop = 99999"); await pg.wait_for_timeout(150); s0 = await ev("document.querySelector('.hscroll').scrollTop")
            await tap('[data-hb="ghost"]')
            ok = await ev("document.querySelector('[data-hb=ghost]').classList.contains('on') && document.querySelector('.hbsel .hbn').textContent===Core.ENEMIES.ghost.name")
            check(ok, f'{TH}: 보스 망령체 고르면 카드가 바뀜')
            st = await ev("(()=>{const s=document.querySelector('.hscroll');return [s.scrollTop,s.scrollHeight-s.clientHeight];})()")
            check(st[1] <= 0 or st[0] > 0 or s0 == 0, f'{TH}: 보스를 골라도 스크롤이 위로 튀지 않음 {st}')
            await shot('enemy_ghost')
        await tap('.hbk')
        check(await ev("!!document.querySelector('.hmenu')"), f'{TH}: {nm} 에서 목차로')
    # 닫았다가 다시 열면 목차부터
    await tap('[data-hp="2"]'); await tap('[data-act=helpBack]')
    check(await ev("!document.querySelector('.modal.help') && !!document.querySelector('.modal.start')"), f'{TH}: 닫기로 시작 화면')
    await tap('[data-act=help]')
    check(await ev("!!document.querySelector('.hmenu')"), f'{TH}: 다시 열면 목차부터')
    await tap('[data-act=helpBack]')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS: await run(b, TH)
        await b.close()
    print('FAILS', len(fails))
    sys.exit(1 if fails else 0)
asyncio.run(main())
