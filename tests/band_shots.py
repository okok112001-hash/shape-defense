"""기지 띠 (T44) 검사와 캡처: 웨이브 중 전장 바닥의 성벽(금·흔들림), 웨이브를 막으면 띠가 자라고 무기 칸이 내려옴, 정비 카드의 지난 웨이브 기록, 전장 카드(고른 물건 설명),
   기지 파츠를 고르면 띠가 빛나고 무기 칸이 옅어짐, 띠의 칸을 누르거나 끌어 놓으면 그 칸에 장착(무기 칸은 거절), 무기 파츠 + 띠는 거절,
   승급석 + 띠의 방패는 승급, 다음 웨이브에 띠가 줄어듦. 전장 크기는 그대로인지도 본다.
   실행 (저장소 루트, 먼저 python build.py): python tests/band_shots.py [테마,…] [가로 세로]
   결과: dist/band/<테마>_<장면>.png 와 sheet_<가로>x<세로>.png"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'band')
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
async def run(p, TH):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=1, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1'); localStorage.setItem('shape-defense-tut','1'); localStorage.setItem('shape-defense-opts','{{\"askUp\":false,\"askPart\":false,\"askGen\":false}}');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    shots = []
    async def shot(n):
        f = os.path.join(OUT, f'{TH}_{VW}x{VH}_{n}.png'); await pg.screenshot(path=f); shots.append((f, n))
    async def tap(s, w=200):
        await pg.tap(s); await pg.wait_for_timeout(w)
    rect = lambda s: ev(f"(() => {{ const r = document.querySelector('{s}').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }})()")
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
    await ev("(()=>{const S=Core.S;S.prep.rdy=0;})()")
    await pg.wait_for_timeout(2500)
    f0 = await rect('#field'); w0 = await rect('#weapons')
    check(await ev("document.querySelector('#band').getBoundingClientRect().height") == 0, f'{TH}: 웨이브 중 띠 없음')
    # 성벽: 체력 35%, 맞은 직후
    await ev("(()=>{const S=Core.S;S.hp=S.maxHp*0.35;S.hitFlash=0.3;})()")
    await pg.wait_for_timeout(40); await shot('1_wall_hit')
    await pg.wait_for_timeout(600); await shot('2_wall')
    # 웨이브를 막음
    await ev("""(()=>{const S=Core.S,wv=S.wave;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;for(const e of S.enemies)e.dead=true;S.enemies=[];window.__t0=performance.now();})()""")
    await pg.wait_for_function("Core.S.prep.phase==='rest'", polling=20)
    await pg.wait_for_timeout(300); await shot('3_out300')
    await pg.wait_for_timeout(2200); await shot('4_prep')
    f1 = await rect('#field'); w1 = await rect('#weapons'); bd = await rect('#band')
    check(f1 == f0, f'{TH}: 전장 크기 그대로 {f0} {f1}')
    check(w1[0] - w0[0] == bd[1] and bd[1] in (48, 64), f'{TH}: 무기 칸이 띠 높이만큼 내려옴 {w0} {w1} 띠 {bd}')
    check(await ev("!document.querySelector('#prepBar').hidden && !!document.querySelector('#prepBar.wr .wrec') && document.querySelector('#fInfo').hidden"), f'{TH}: 정비 카드에 지난 웨이브 기록')
    ov = await ev("(()=>{const b=document.querySelector('#bottom');return [b.scrollHeight-b.clientHeight, b.querySelector('.acts').getBoundingClientRect().bottom - innerHeight];})()")
    check(ov[0] <= 0 and ov[1] <= 0, f'{TH}: 인벤토리·버튼 넘침 없음 {ov}')
    # 기지 파츠 둘을 인벤토리에, 하나는 미리 장착
    await ev("""(()=>{const S=Core.S,ids=Core.BASE_PART_IDS;S.base.parts[0]={id:ids[0],g:1};S.inv[0]={kind:'p',id:ids[1],g:3};S.inv[1]={kind:'p',id:ids[2],g:2};S.inv[2]={kind:'p',id:Core.WEAPON_PART_IDS[0],g:1};S.base.lv=12;})()""")
    await tap('[data-inv="5"]'); await tap('[data-inv="5"]')   # 다시 그리기 (빈 칸 두 번: 고르기 취소)
    await tap('[data-inv="0"]', 400)
    check(await ev("document.querySelector('#band').classList.contains('tg') && document.querySelector('#weapons').classList.contains('dimb')"), f'{TH}: 기지 파츠를 고르면 띠가 빛나고 무기 칸 옅게')
    check(await ev("!!document.querySelector('#fInfo .btag')"), f'{TH}: 전장 카드에 파츠 설명')
    ov2 = await ev("(()=>{const a=document.querySelector('#fInfo').getBoundingClientRect(),b=document.querySelector('#prepBar').getBoundingClientRect();return [Math.round(a.bottom),Math.round(b.top)];})()")
    check(ov2[0] <= ov2[1], f'{TH}: 설명 카드와 정비 카드 안 겹침 {ov2}')
    await shot('5_sel')
    toast = lambda: ev("document.querySelector('#toast').textContent")
    await tap('[data-slot="2"]', 300)
    check(await ev("Core.S.base.parts.filter(Boolean).length === 1 && !!Core.S.inv[0]") and '기지에만' in await toast(), f'{TH}: 기지 파츠 + 무기 칸은 거절')
    await pg.tap('#band [data-bp="2"]'); await pg.wait_for_timeout(170); await shot('6_fly')
    await pg.wait_for_timeout(500); await shot('7_landed')
    check(await ev("!!Core.S.base.parts[2] && !Core.S.inv[0]"), f'{TH}: 띠의 빈 칸을 누르면 그 칸에 장착')
    # 끌어서 놓기: 무기 칸은 거절, 띠의 칸에는 그 칸에
    cdp = await c.new_cdp_session(pg)
    async def touch(t, x, y):
        await cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if t == 'touchEnd' else [{'x': x, 'y': y}]})
    async def dragTo(src, dst, sh=None):
        a = await ev(f"(()=>{{const r=document.querySelector('{src}').getBoundingClientRect(),q=document.querySelector('{dst}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,q.x+q.width/2,q.y+q.height/2];}})()")
        await touch('touchStart', a[0], a[1]); await pg.wait_for_timeout(60)
        for i in range(1, 11): await touch('touchMove', a[0] + (a[2] - a[0]) * i / 10, a[1] + (a[3] - a[1]) * i / 10); await pg.wait_for_timeout(25)
        if sh: await shot(sh)
        await touch('touchEnd', 0, 0); await pg.wait_for_timeout(700)
    await dragTo('[data-inv="1"]', '[data-slot="4"]')
    check(await ev("Core.S.base.parts.filter(Boolean).length === 2 && !!Core.S.inv[1]"), f'{TH}: 끌어서 무기 칸에 놓으면 거절')
    await dragTo('[data-inv="1"]', '#band [data-bp="3"]', '8_drag')
    check(await ev("!!Core.S.base.parts[3] && !Core.S.inv[1]"), f'{TH}: 끌어서 띠의 칸에 놓으면 그 칸에 장착')
    # 무기 파츠 + 띠: 거절, 대장간 안 열림
    await tap('[data-inv="2"]'); await tap('#band', 400)
    check(await ev("!document.querySelector('.modal')") and '무기 칸에만' in await toast(), f'{TH}: 무기 파츠 + 띠는 거절')
    await tap('[data-inv="2"]')   # 고르기 취소
    # 차 있는 칸: 그 파츠와 견주는 교체 창
    await ev("(()=>{const S=Core.S;S.inv[3]={kind:'p',id:Core.BASE_PART_IDS[3],g:2};S.inv[4]={kind:'i',id:'stone',n:20};})()")
    await tap('[data-inv="5"]'); await tap('[data-inv="5"]')
    await tap('[data-inv="3"]'); await tap('#band [data-bp="0"]', 400)
    check(await ev("!!document.querySelector('[data-act=pswapOk]:not([disabled])')"), f'{TH}: 차 있는 칸을 누르면 그 칸 교체 창')
    await shot('8b_swap'); await tap('[data-act=pswapCancel]', 300)
    # 승급석 + 띠: 승급할 수 있는 방패가 빛나고 누르면 그 파츠 승급 창
    await tap('[data-inv="4"]', 400)
    check(await ev("document.querySelector('#band').classList.contains('tgp') && !!document.querySelector('#band .bb-k.prc')"), f'{TH}: 승급석을 고르면 띠와 방패가 빛남')
    await shot('8c_stone')
    await tap('#band [data-bp="0"]', 400)
    check(await ev("!!document.querySelector('.modal.prm [data-act=promOk]')"), f'{TH}: 승급석 + 방패는 승급 창')
    await shot('8d_prom'); await tap('[data-act=promNo]', 300)
    await tap('[data-inv="4"]')   # 고르기 취소
    await tap('#band', 500)
    check(await ev("!!document.querySelector('.modal.bm')"), f'{TH}: 아무것도 안 고르고 띠를 누르면 대장간 기지 탭')
    await shot('9_forge')
    await tap('[data-act=fClose]', 400) if await ev("!!document.querySelector('[data-act=fClose]')") else await pg.keyboard.press('Escape')
    await ev("Core.S.prep.up=1"); await ev("(()=>{if(document.querySelector('.modal'))document.querySelector('#overlay').hidden=true;})()")
    await pg.evaluate("document.querySelector('[data-act=prepGo]').click()")
    await pg.wait_for_timeout(260); await shot('a_go260')
    await pg.wait_for_timeout(900); await shot('b_go')
    check(await ev("document.querySelector('#band').getBoundingClientRect().height") == 0, f'{TH}: 다음 웨이브에 띠 줄어듦')
    check(await rect('#weapons') == w0, f'{TH}: 무기 칸 제자리')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await b.close()
    return shots
async def main():
    os.makedirs(OUT, exist_ok=True)
    allshots = []
    async with async_playwright() as p:
        for TH in THS: allshots += await run(p, TH)
    n = len(allshots); cols = 6; rows = (n + cols - 1) // cols
    fw, fh = VW // 2, VH // 2
    sheet = Image.new('RGB', (cols * fw, rows * (fh + 14)), 'white'); d = ImageDraw.Draw(sheet)
    for i, (f, nm) in enumerate(allshots):
        x = (i % cols) * fw; y = (i // cols) * (fh + 14)
        sheet.paste(Image.open(f).convert('RGB').resize((fw, fh)), (x, y + 14)); d.text((x + 3, y + 1), os.path.basename(f)[:-4], fill='black')
    sp = os.path.join(OUT, f'sheet_{VW}x{VH}.png'); sheet.save(sp); print(sp)
    print('FAILS', len(fails))
asyncio.run(main())
