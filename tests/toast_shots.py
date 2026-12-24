"""전장 설명 카드(#fInfo) 자리와 알림(#toast) 검사·캡처: 정비 때 파츠·아이템을 고른 화면, 정비·웨이브 중·상점·대장간에서 뜬 알림(획득, 안 됨, 두 줄).
   실행 (저장소 루트, 먼저 python build.py): python tests/toast_shots.py [테마,…=paper] [가로 세로=390 760]
   결과: dist/toast/<테마>_<장면>.png 와 sheet_<가로>x<세로>.png, 실패하면 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]
THS = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (390, 760)
OUT = os.path.join(ROOT, 'dist', 'toast'); os.makedirs(OUT, exist_ok=True)
sys.stdout.reconfigure(encoding='utf-8')
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;S.wt=w.t0+95;w.bq=[];S.pendingBoss=null;S.enemies=[]})()"
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)
RECT = "(s=>{const e=document.querySelector(s);if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom),Math.round(r.left),Math.round(r.right)]})"
async def run(b, th):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = await c.new_page(); errs = []; fs = []; ev = pg.evaluate
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1')")
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
    async def shot(n):
        f = os.path.join(OUT, f'{th}_{len(fs)}_{n}.png'); await pg.screenshot(path=f); fs.append(f)
    async def tap(s, ms=350): await pg.tap(s); await pg.wait_for_timeout(ms)
    rect = lambda s: ev(f"{RECT}('{s}')")
    on = lambda: ev("document.querySelector('#toast').classList.contains('show')")
    async def top():   # 알림 한가운데에 실제로 보이는 것이 알림인가 (다른 창에 가려지지 않는가)
        return await ev("""(()=>{const t=document.querySelector('#toast'),r=t.getBoundingClientRect(),o=t.style.pointerEvents;t.style.pointerEvents='auto';
          const e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);t.style.pointerEvents=o;return !!e&&(e===t||t.contains(e))})()""")
    # 창 안의 알림: 전장의 것이 창에 가려지면 창 안의 것이 보여야 한다
    async def seen(what):
        r = await ev("""(()=>{for(const t of [document.querySelector('#toast'),...document.querySelectorAll('.nt')]){if(!t||(t.id==='toast'&&!t.classList.contains('show')))continue;
          const r=t.getBoundingClientRect(),h=[t.closest('.wm-info'),t].filter(Boolean),o=h.map(x=>x.style.pointerEvents);h.forEach(x=>x.style.pointerEvents='auto');
          const e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);h.forEach((x,i)=>x.style.pointerEvents=o[i]);
          if(e&&t.contains(e)&&r.left>=0&&r.right<=innerWidth&&r.top>=0)return t.textContent}return ''})()""")
        check(bool(r), f'{th}: {what} 알림이 보임 ({r})')
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
    await ev("document.querySelectorAll('.on[data-pk],.on[data-pick]').forEach(e=>e.click())")
    await ev("document.querySelector('[data-act=pickGo]').click()"); await pg.wait_for_timeout(300); await shot('pick'); await seen('무기 고르기')
    if await ev("!!document.querySelector('[data-act=pickGo]')"): await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
    await ev("Core.S.cheat.god=true;Core.S.prep.rdy=0"); await pg.wait_for_timeout(3500)
    # 웨이브 중: 무기 파츠를 고르고 무기 칸을 누름 (정비 때만)
    await ev("""(()=>{const S=Core.S;S.inv.fill(null);S.inv[0]={kind:'p',id:'light',g:1};S.inv[1]={kind:'p',id:'mold',g:2};S.inv[2]={kind:'p',id:'core',g:3};S.inv[3]={kind:'i',id:'flare',g:0,n:1};S.invDirty=true})()""")
    await tap('#speedBtn', 200); await ev("document.querySelector('[data-act=testOpen]')&&0")
    await ev("Core.S.notes=['<b>부식</b> 무기 1개 공격력 -50%']"); await pg.wait_for_timeout(450); await shot('wave')
    await ev(END); await pg.wait_for_timeout(2800)
    # 정비: 파츠·아이템 고르기
    for i, n in ((0, 'part'), (2, 'legend'), (3, 'item')):
        await tap(f'[data-inv="{i}"]', 500); await shot('sel_' + n)
        f = await rect('#fInfo'); p = await rect('#prepBar'); q = await rect('#fieldWrap')
        print('   ', n, '카드', f, '버튼', p, '전장', q)
        check(bool(f) and f[0] >= q[0] and f[1] <= p[0], f'{th}: 설명 카드가 전장 안, 다음 웨이브 버튼과 안 겹침')
        check(p[0] - f[1] <= 12, f'{th}: 설명 카드가 버튼 바로 위 (틈 {p[0] - f[1]})')
        await tap(f'[data-inv="{i}"]', 200)
    # 거절 알림 (고른 채로): 설명 카드·버튼과의 자리
    await tap('[data-inv="1"]', 300); await tap('[data-slot="2"]', 350); await shot('warn')
    t = await rect('#toast'); print('    알림', t, '카드', await rect('#fInfo'), '버튼', await rect('#prepBar'))
    check(await on() and await top(), f'{th}: 거절 알림이 보임')
    await ev("document.querySelector('[data-inv=\"1\"]').click()"); await pg.wait_for_timeout(2600)
    check(not await on(), f'{th}: 알림이 사라짐')
    # 아이템 사용 알림
    await tap('[data-inv="3"]', 200); await tap('[data-act=useItem]', 350); await shot('use')
    check(await on() and await top(), f'{th}: 아이템 사용 알림이 보임')
    await pg.wait_for_timeout(2600)
    await ev("Core.S.gold=0"); await tap('#shopBtn', 700)
    await tap('[data-shb="0"]', 350); await shot('shop_no'); await seen('상점 재화 부족')
    await pg.wait_for_timeout(2500); await ev("Core.S.gold=9000")
    await tap('[data-shb="0"]', 450); await shot('shop'); await seen('상점 획득')
    await tap('[data-act=shopNo]', 400); await pg.wait_for_timeout(2300)
    await tap('#forgeBtn', 500); await tap('[data-ft="w"]', 300); await ev("Core.S.gold=0;Core.S.cheat.gold=false")
    await tap('[data-act=wup]', 350); await shot('forge'); await seen('대장간 재화 부족')
    await pg.wait_for_timeout(2500); await tap('[data-ft="m"]', 400); await ev("Core.S.melt=0;Core.S.cheat.melt=false")
    await ev("document.querySelector('[data-act=craft]').click()"); await pg.wait_for_timeout(350); await shot('melt'); await seen('용해로 게이지 부족')
    await ev("Core.S.melt=9999"); await pg.wait_for_timeout(2400); await ev("document.querySelector('[data-act=craft]').click()"); await pg.wait_for_timeout(700); await shot('craft'); check(await ev("!!document.querySelector('.fm-d.made .fm-t')&&!document.querySelector('#toast.show')"), f'{th}: 제조한 파츠는 알림 대신 설명 칸에 (T76)')
    check(not errs, f'{th}: 페이지 오류 없음 {errs[:2]}')
    await c.close(); return fs
async def main():
    al = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS: al.append(await run(b, th))
        await b.close()
    w, h = VW, VH; n = max(map(len, al))
    sh = Image.new('RGB', (w * n, h * len(al)), 'white')
    for y, fs in enumerate(al):
        for x, f in enumerate(fs): sh.paste(Image.open(f).convert('RGB').resize((w, h)), (x * w, y * h))
    sp = os.path.join(OUT, f'sheet_{VW}x{VH}.png'); sh.save(sp); print(sp, 'FAILS', len(fails))
    sys.exit(1 if fails else 0)
asyncio.run(main())
