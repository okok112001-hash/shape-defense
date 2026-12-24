"""다음 웨이브 확인 창 검사와 캡처 (사용자 2026-12-16): 아직 할 수 있는 것(강화·파츠 장착·상점)이 있을 때 '다음 웨이브'를 누르면 뜨는 창.
   조건: 이번 정비에 강화를 안 했고 강화 단계가 가장 높은 무기를 지금 재화로 강화할 수 있음(100강 제외) / 빈 파츠 칸에 달 수 있는 파츠가 인벤토리에 있음 / 아직 안 본 상점에 살 수 있는 상품이 있음.
   '위 조건일 때 알림창 띄우지 않기'를 표시하고 닫으면 그때 뜬 조건만 꺼짐(설정 창의 알림 줄).
   실행 (저장소 루트, 먼저 python build.py): python tests/ask_shots.py [테마,…] [가로 세로]
   결과: dist/ask/<테마>_<장면>.png"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'ask')
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
async def run(p, TH):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1'); localStorage.removeItem('shape-defense-opts');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    async def shot(n): await pg.screenshot(path=os.path.join(OUT, f'{TH}_{n}.png'))
    async def tap(s, w=250): await pg.tap(s); await pg.wait_for_timeout(w)
    has = lambda s: ev(f"!!document.querySelector('{s}')")
    rows = lambda: ev("[...document.querySelectorAll('.pa-row')].map(b=>b.dataset.ar).join(',')")
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
    await ev("Core.S.prep.rdy=0"); await pg.wait_for_timeout(800)
    await ev("""(()=>{const S=Core.S,wv=S.wave;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;for(const e of S.enemies)e.dead=true;S.enemies=[];})()""")
    await pg.wait_for_function("Core.S.prep.phase==='rest'", polling=20); await pg.wait_for_timeout(2500)
    # 아무것도 할 수 없음: 바로 넘어감
    await ev("""(()=>{const S=Core.S;S.gold=0;S.inv=S.inv.map(()=>null);for(const w of S.slots)w.parts=w.parts.map(()=>null);})()""")
    check(await ev("Core.goldCount()") == 0, f'{TH}: 재화 0 으로 맞춤')
    # 셋 다
    await ev("""(()=>{const S=Core.S;S.slots[2].lv=37;S.slots[0].lv=12;S.gold=9000;S.inv[0]={kind:'p',id:Core.WEAPON_PART_IDS[0],g:2};S.inv[3]={kind:'p',id:Core.BASE_PART_IDS[1],g:3};})()""")
    await tap('#prepBar [data-act=prepGo]', 400)
    check(await rows() == 'up,part,gen', f'{TH}: 셋 다 뜸 ({await rows()})')
    check('+37' in await ev("document.querySelector('.pa-row[data-ar=up]').textContent"), f'{TH}: 가장 높은 무기(37강)')
    await shot('1_all')
    # 뒤로
    await tap('[data-act=prepAskNo]')
    check(not await has('.cfm[data-k=next]') and await ev("Core.S.prep.phase==='rest'"), f'{TH}: 뒤로는 정비에 남음')
    await ev("document.querySelector('#prepBar [data-act=prepGo]').click();document.querySelector('[data-act=prepAskGo]').click()"); check(await has('.cfm[data-k=next]') and await ev("Core.S.prep.phase==='rest'"), f'{TH}: 빠르게 두 번 눌러도 넘어가지 않음')
    await pg.wait_for_timeout(400); await pg.touchscreen.tap(4, VH / 2); await pg.wait_for_timeout(300); check(not await has('.cfm[data-k=next]') and await ev("Core.S.prep.phase==='rest'"), f'{TH}: 바깥을 누르면 정비에 남음')
    # 이번 정비에 강화를 했으면 재화가 남아도 강화 줄은 안 뜸 (T53b3)
    await ev("Core.S.prep.up=1"); await tap('#prepBar [data-act=prepGo]', 400)
    check(await rows() == 'part,gen', f'{TH}: 이번 정비에 강화를 했으면 강화 줄 없음 ({await rows()})')
    await tap('[data-act=prepAskNo]'); await ev("Core.S.prep.up=0")
    # 가장 높은 무기가 100강: 강화 줄 빠짐 (12강 무기는 강화할 수 있어도 안 봄)
    await ev("Core.S.slots[2].lv=100")
    await tap('#prepBar [data-act=prepGo]', 400)
    check(await rows() == 'part,gen', f'{TH}: 가장 높은 무기를 못 올리면 강화 줄 없음 ({await rows()})')
    # 파츠 줄을 누르면 그 파츠를 고름
    await tap('.pa-row[data-ar=part]', 400)
    check(not await has('.cfm[data-k=next]') and await ev("!!document.querySelector('.cell.sel')"), f'{TH}: 파츠 줄을 누르면 그 파츠 고름')
    await tap('[data-inv="10"]'); await tap('[data-inv="10"]')
    # 상점만 남기고 띄우지 않기
    await ev("""(()=>{const S=Core.S;S.inv[0]=null;S.inv[3]=null;})()""")
    await tap('#prepBar [data-act=prepGo]', 400)
    check(await rows() == 'gen', f'{TH}: 상점만 ({await rows()})')
    await tap('[data-act=prepAskMute]'); await shot('2_mute')
    check(await has('.pa-mute.on'), f'{TH}: 띄우지 않기 표시')
    await tap('[data-act=prepAskNo]')
    o = await ev("JSON.parse(localStorage.getItem('shape-defense-opts'))")
    check(o.get('askGen') is False and o.get('askUp') is True and o.get('askPart') is True, f'{TH}: 상점 알림만 꺼짐 {o}')
    # 파츠가 생기면 다시 뜸 (상점 줄 없이)
    await ev("Core.S.inv[1]={kind:'p',id:Core.WEAPON_PART_IDS[1],g:1}")
    await tap('#prepBar [data-act=prepGo]', 400)
    check(await rows() == 'part', f'{TH}: 다른 조건은 다시 뜸 ({await rows()})')
    await shot('3_part')
    await tap('[data-act=prepAskGo]', 600)
    check(await ev("Core.S.prep.phase!=='rest'") and not await has('.cfm[data-k=next]'), f'{TH}: 다음 웨이브로')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await b.close()
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        for th in THS: await run(p, th)
    print('FAIL', len(fails) if fails else 0) if fails else print('all ok')
asyncio.run(main())
