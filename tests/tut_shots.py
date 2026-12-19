"""튜토리얼 검사와 캡처 (T50): 첫 게임에서 튜토리얼이 뜨고, 단계마다 직접 해 보면 다음으로 넘어가는지.
   판 잇기 → 시작 → 첫 적(계속) → 웨이브를 막음 → 생성(파츠) → 장착 → 생성(조각) → 대장간 → 강화 → 닫기 → 다음 웨이브.
   짚는 곳 밖을 누르면 막히는지, 도움말의 '튜토리얼', 건너뛰기도 본다.
   실행 (저장소 루트, 먼저 python build.py): python tests/tut_shots.py [테마,…] [가로 세로]
   결과: dist/tut/<테마>_<장면>.png"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'tut')
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
async def run(p, TH):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"if(!sessionStorage.getItem('once')){{sessionStorage.setItem('once','1');localStorage.clear();}} localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'index.html').as_uri()); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    async def shot(n): await pg.screenshot(path=os.path.join(OUT, f'{TH}_{n}.png'))
    async def tap(s, w=300): await pg.tap(s); await pg.wait_for_timeout(w)
    bub = lambda: ev("(document.querySelector('#tut:not([hidden]) .tut-bub p')||{}).textContent||''")
    async def swipe(i, dx, dy):   # 판의 i 칸을 (dx, dy) 칸만큼 끈다 (마우스 포인터)
        r = await ev("(()=>{const r=document.querySelector('#m3cv').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
        cw, ch = r[2] / 5, (r[3] - 6) / 5
        x, y = r[0] + (i % 5 + .5) * cw, r[1] + 6 + (i // 5 + .5) * ch
        await pg.mouse.move(x, y); await pg.mouse.down()
        for s in range(1, 6): await pg.mouse.move(x + dx * cw * .8 * s / 5, y + dy * ch * .8 * s / 5); await pg.wait_for_timeout(16)
        await pg.mouse.up(); await pg.wait_for_timeout(300)
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 900)
    check('같은 블록' in await bub(), f'{TH}: 첫 게임에서 튜토리얼 (판)')
    t0 = await ev("Core.S.t"); await pg.wait_for_timeout(500)
    check(await ev("Core.S.t") == t0, f'{TH}: 설명하는 동안 게임이 멈춤')
    check(await ev("Core.pipeLinks()[2][0]") == 0, f'{TH}: 가운데 무기가 꺼져 있음')
    await pg.wait_for_timeout(1300); await shot('1_board')
    await tap('#genBtn, #speedBtn', 300)   # 짚는 곳 밖: 막힘
    check(await ev("document.querySelector('.tut-bub').classList.contains('nudge')"), f'{TH}: 짚는 곳 밖을 누르면 말풍선이 흔들림')
    await swipe(1, 1, 0)
    check(await ev("Core.pipeLinks()[2][0]") >= 3, f'{TH}: 한 번 밀어 가운데 무기를 이음 ({await ev("Core.pipeLinks()[2][0]")})')
    check('많이 이을수록' in await bub(), f'{TH}: 이으면 다음 말풍선'); await shot('2_boardok')
    await tap('[data-tut=next]', 300)
    check(await ev("!!Core.S.wave"), f'{TH}: 시작을 누르면 게임이 흐름')
    await ev("Core.S.prep.rdy=0")
    await pg.wait_for_function("document.querySelector('#tut:not([hidden]) .tut-bub p')", polling=50, timeout=20000)
    check('적이 위에서' in await bub(), f'{TH}: 첫 적이 나오면 전장 설명'); await pg.wait_for_timeout(400); await shot('3_field')
    await tap('[data-tut=next]', 300)
    # 웨이브를 바로 막는다
    await ev("""(()=>{const S=Core.S,wv=S.wave;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;for(const e of S.enemies)e.dead=true;S.enemies=[];})()""")
    await pg.wait_for_function("document.querySelector('#tut:not([hidden]) .tut-bub p')", polling=50, timeout=20000)
    check('생성해 보세요' in await bub(), f'{TH}: 정비 시간: 생성'); await shot('4_gen')
    await tap('#forgeBtn', 300)
    check(await ev("!document.querySelector('.fg-head')"), f'{TH}: 대장간은 아직 막힘')
    await tap('#genBtn', 500)
    check('파츠가 나왔습니다' in await bub(), f'{TH}: 생성하면 정해 둔 파츠'); await pg.wait_for_timeout(600); await shot('5_part')
    i = await ev("Core.S.inv.findIndex(x=>x&&x.kind==='p'&&x.id==='heat'&&x.g===0)")
    await tap(f'[data-inv="{i}"]', 400)
    check('무기 칸을 누르세요' in await bub(), f'{TH}: 파츠를 고르면 무기 칸으로'); await shot('6_part2')
    await tap('#weapons [data-slot="0"]', 700)
    check(await ev("Core.S.slots[0].parts.some(p=>p&&p.id==='heat')"), f'{TH}: 파츠 장착')
    check('한 번 더' in await bub(), f'{TH}: 다음은 생성 한 번 더')
    sh = await ev("Core.S.shards"); await tap('#genBtn', 500)
    check(await ev("Core.S.shards") > sh, f'{TH}: 두 번째 생성은 강화 조각')
    check('대장간' in await bub(), f'{TH}: 대장간으로'); await pg.wait_for_timeout(400); await shot('7_forge')
    await tap('#forgeBtn', 500)
    check('강화를 눌러' in await bub(), f'{TH}: 대장간을 열면 강화'); await shot('8_up')
    lv = await ev("Core.S.slots.reduce((a,w)=>a+w.lv,0)")
    await tap('[data-act=wup]', 900)
    check(await ev("Core.S.slots.reduce((a,w)=>a+w.lv,0)") > lv, f'{TH}: 강화됨')
    check('닫으세요' in await bub(), f'{TH}: 대장간 닫기'); await shot('9_close')
    await tap('[data-act=wclose]', 500)
    check('다음 웨이브' in await bub(), f'{TH}: 다음 웨이브'); await shot('10_end')
    await tap('#prepBar [data-act=prepGo]', 600)
    check(await ev("Core.S.prep.phase==='wave'") and await ev("document.querySelector('#tut').hidden"), f'{TH}: 다음 웨이브를 누르면 끝 (확인 창 없이)')
    check(await ev("localStorage.getItem('shape-defense-tut')") == '1', f'{TH}: 끝 표시 저장')
    # 다시: 일시정지 → 도움말 → 튜토리얼 → 확인 → 무기 고르기 → 시작
    await tap('#pauseBtn'); await tap('[data-act=help]'); await shot('11_help')
    await tap('[data-act=tutPlay]'); await tap('[data-act=tutOk]'); await tap('[data-act=pickGo]', 900)
    check('같은 블록' in await bub(), f'{TH}: 도움말에서 다시 하기')
    await tap('[data-tut=skip]', 300)
    check(await ev("document.querySelector('#tut').hidden") and await ev("Core.S.tutG===null"), f'{TH}: 건너뛰기')
    t0 = await ev("Core.S.t"); await pg.wait_for_timeout(400)
    check(await ev("Core.S.t") > t0, f'{TH}: 건너뛰면 게임이 흐름')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await b.close()
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        for TH in THS: await run(p, TH)
    print('FAIL' if fails else 'ALL OK', len(fails))
asyncio.run(main())
