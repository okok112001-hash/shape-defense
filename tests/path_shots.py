"""외길 대상 표시 (T35) 검사와 캡처: 칸 귀의 천칭 꼬리표, 거래를 맺을 때·대상이 바뀔 때 책갈피에서 날아가는 연출, 맺은 거래 보기의 금빛 칸.
   실행 (저장소 루트, 먼저 python build.py): python tests/path_shots.py [테마들 쉼표로, 기본 paper,navy,charcoal,sand,sky] [fly]
   fly 를 주면 첫 테마에서 날아가는 연출을 0.06초 간격으로 찍는다.
   결과: dist/path/<테마>_<번호>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'path'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy,charcoal,sand,sky').split(',')
FLY = 'fly' in sys.argv[2:]
VW, VH = 390, 760
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def run(b, TH, fly):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
    if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(100); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(700)
    ev = pg.evaluate
    n = [0]
    async def shot(tag, clip=None, wait=300):
        n[0] += 1; await pg.wait_for_timeout(wait)
        await pg.screenshot(path=os.path.join(OUT, f'{TH}_{n[0]:02d}_{tag}.png'), clip=clip)
    await ev("""(()=>{const S=Core.S;S.cheat.god=true;S.spawnAcc=-1e9;S.slots.forEach((w,k)=>{w.lv=w.hi=10+k*3;Core.dirty(w);});S.slotDirty=true;
      const st=Core.step;Core.step=function(dt){st(dt);if(window.__pp){Core.S.pendingPact=window.__pp;window.__pp=null;}};})()""")
    await ev("window.__pp=['long','path']"); await pg.wait_for_timeout(1500)
    await pg.tap('#overlay', position={'x': 10, 'y': 10}); await pg.wait_for_timeout(300)
    await pg.tap('[data-pact="1"]'); await pg.wait_for_timeout(200)
    await pg.tap('[data-act=pactOk]')
    y0 = await ev("document.getElementById('weapons').getBoundingClientRect().top") - 8
    if fly:   # 날아가는 연출을 늦춰 찍기: 배너가 끝나 갈 때 떠나므로 기다렸다가 애니메이션 속도를 낮춘다
        for _ in range(60):
            if await ev("document.querySelector('.pathfly')!==null"): break
            await pg.wait_for_timeout(50)
        await ev("document.getAnimations().forEach(a=>a.playbackRate=0.1)")
        for i in range(14):
            await pg.wait_for_timeout(600)
            await pg.screenshot(path=os.path.join(OUT, f'{TH}_fly_{i:02d}.png'))
        await ev("document.getAnimations().forEach(a=>a.playbackRate=1)")
    else:
        seen = False
        for _ in range(60):
            if await ev("document.querySelector('.pathfly')!==null"): seen = True; break
            await pg.wait_for_timeout(50)
        check(seen, f'{TH}: 거래를 맺으면 꼬리표가 날아감')
    await pg.wait_for_timeout(1500)
    await ev("Core.test.endWave()"); await pg.wait_for_timeout(2500)   # 정비 시간: 무기 칸이 꺼지지 않은 모습으로
    st = await ev("[...document.querySelectorAll('#weapons .slot')].map(e=>!!e.querySelector('.pathic'))")
    check(st == [False, False, False, False, True], f'{TH}: 꼬리표 5번 칸 {st}')
    await shot('slots', {'x': 0, 'y': y0, 'width': VW, 'height': 110})
    # 대상이 바뀜: 1번 칸을 가장 높게
    await ev("(()=>{const w=Core.S.slots[0];w.lv=w.hi=40;Core.dirty(w);Core.S.slotDirty=true;})()")
    seen = False
    for _ in range(40):
        if await ev("document.querySelector('.pathfly')!==null"): seen = True; break
        await pg.wait_for_timeout(50)
    check(seen, f'{TH}: 대상이 바뀌면 다시 날아감')
    await pg.wait_for_timeout(1500)
    st = await ev("[...document.querySelectorAll('#weapons .slot')].map(e=>!!e.querySelector('.pathic'))")
    check(st == [True, False, False, False, False], f'{TH}: 꼬리표 1번 칸 {st}')
    await shot('slots_moved', {'x': 0, 'y': y0, 'width': VW, 'height': 110})
    # 맺은 거래 보기: 지금 줄의 꼬리표, 대상 칸만 막 위로
    await pg.tap('#pactMark'); await pg.wait_for_timeout(500)
    sp = await ev("(()=>{const s=document.querySelector('.pv-spot'),c=document.querySelector('#weapons [data-slot=\"0\"]');if(!s||!c)return null;const a=s.getBoundingClientRect(),b=c.getBoundingClientRect();return [Math.abs(a.left-b.left)<1&&Math.abs(a.top-b.top)<1&&Math.abs(a.width-b.width)<1, !!document.querySelector('.pc-row.now .pathic')]})()")
    check(sp == [True, True], f'{TH}: 맺은 거래 보기 금빛 칸 자리·지금 줄 꼬리표 {sp}')
    await shot('view')
    await pg.tap('[data-act=pactMarkClose]'); await pg.wait_for_timeout(300)
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for i, th in enumerate(THS): await run(b, th, FLY and i == 0)
        await b.close()
    print('FAIL' if fails else 'ALL OK', len(fails))
    sys.exit(1 if fails else 0)
asyncio.run(main())
