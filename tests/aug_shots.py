"""증강 선택 창과 적용·교체 창 캡처·검사 (T58). 카드 글이 잘리지 않는지, 창이 화면에 드는지, 고르기 → 뺄 것 고르기 → 교체가 되는지.
   실행 (저장소 루트, 먼저 python build.py): python tests/aug_shots.py [테마들 쉼표로, 기본 paper,navy] [가로 세로]
   결과: dist/aug/shot_<테마>_<가로>_<번호>_<이름>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('OUT') or os.path.join(ROOT, 'dist', 'aug')
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}')")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500); 
    for t in ('cloud', 'blaster', 'rail', 'acid', 'pulse'): await pg.evaluate(f"document.querySelector('[data-pk={t}]')?.click()")
    await pg.click('[data-act=pickRnd]'); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(500)
    ev = pg.evaluate; n = [0]
    async def shot(tag):
        n[0] += 1; await pg.wait_for_timeout(1100)
        await pg.screenshot(path=os.path.join(OUT, f'shot_{TH}_{VW}_{n[0]:02d}_{tag}.png'))
    async def open_(slot, augs, opts, lv=30):
        await ev("document.querySelector('[data-act=testOpen]').click()"); await pg.wait_for_timeout(200)
        await ev("""([slot,augs,opts,lv])=>{const S=Core.S;S.cheat.god=true;const t=slot<0?S.base:S.slots[slot];t.lv=lv;t.augs=augs;
          S.pendingAug={slot,base:slot<0||undefined,lv,options:opts};document.querySelector('[data-act=testClose]').click();}""", [slot, augs, opts, lv])
        await pg.wait_for_timeout(1300)
    async def tap(s): await pg.tap(s); await pg.wait_for_timeout(500)
    A = lambda i, g: {'id': i, 'g': g}
    three = [A('a_dmg', 1), A('a_crit', 2), A('a_first', 0)]
    has = lambda s: ev(f"!!document.querySelector({s!r})")
    async def fit(what, box):
        r = await ev("""(b)=>{const m=document.querySelector(b),q=m.getBoundingClientRect(),bad=[];
          for(const e of m.querySelectorAll('.aug,.ags,.agy')){const R=e.getBoundingClientRect();for(const c of e.querySelectorAll('.nm,.ds,.fx,.fxl,.tag')){const x=c.getBoundingClientRect();if(x.left<R.left+1||x.right>R.right-1||x.bottom>R.bottom)bad.push(c.textContent);}}
          return [q.top>=0&&q.bottom<=innerHeight+1&&m.scrollHeight<=m.clientHeight+1,bad];}""", box)
        check(r[0], f'{what}: 창이 화면 안에 다 보임'); check(not r[1], f'{what}: 글이 넘치지 않음 {r[1][:3]}')
    augs = lambda k: ev(f"(({k}<0?Core.S.base:Core.S.slots[{k}]).augs).map(a=>a&&a.id+a.g)")
    # 1. 빈 칸이 있을 때: 고르기 -> 적용
    await open_(0, [A('a_dmg', 1), None, None], [A('a_rate', 1), A('a_mob', 2), A('a_bal', 0)])
    await shot('pick'); await fit('고르기', '.agp'); await tap('[data-aug="1"]'); await shot('apply'); await fit('적용', '.agw')
    check(not await has('.agm') and not await has('[data-rep]'), '빈 칸이 있으면 빼기 표시 없음')
    await tap('[data-act=augOk]')
    check(await augs(0) == ['a_dmg1', 'a_mob2', None], '빈 칸에 들어감')
    # 2. 가득 찼을 때: 고르기 -> 뺄 것 고르기 -> 교체
    await open_(0, three, [A('a_rate', 2), A('a_bal', 3), A('a_crit', 1)])
    await shot('pickfull'); await tap('[data-aug="0"]'); await shot('rep0'); await fit('교체 전', '.agw')
    check(await ev("document.querySelectorAll('.agm').length") == 3 and await ev("document.querySelector('[data-act=augOk]').disabled"), '뺄 것을 고르기 전: 빼기 표시 셋, 교체 버튼 꺼짐')
    await tap('[data-rep="2"]'); await tap('[data-rep="1"]'); await shot('rep1'); await fit('교체 고름', '.agw')
    check(await has('.agy.out') and await ev("document.querySelectorAll('.agm').length") == 2, '고르면 빠질 증강이 위로, 새 증강이 그 홈에')
    await tap('[data-act=augOk]'); check(await augs(0) == ['a_dmg1', 'a_rate2', 'a_first0'], '고른 증강만 바뀜')
    # 3. 같은 증강
    await open_(0, three, [A('a_dmg', 3), A('a_bal', 3), A('a_close', 1)])
    await tap('[data-aug="0"]'); await shot('same'); check(not await has('[data-rep]') and await has('.agy.out'), '같은 증강: 뺄 것을 묻지 않고 대체'); await tap('[data-act=augOk]'); check((await augs(0))[0] == 'a_dmg3', '같은 증강 대체')
    # 4. 기지
    await open_(-1, [A('h_shield', 3), A('h_melt', 3), A('h_radar', 1)], [A('h_melt', 2), A('h_align', 3), A('h_gen', 1)])
    await shot('basefull'); await fit('기지 고르기', '.agp'); await tap('[data-aug="1"]'); await tap('[data-rep="1"]'); await shot('baserep'); await fit('기지 교체', '.agw')
    await tap('[data-act=augBack]'); check(await has('.agp'), '뒤로: 카드로 돌아감')
    await tap('[data-act=skipAug]'); await tap('[data-act=skipOk]'); check(not await ev('!!Core.S.pendingAug'), '건너뛰기')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await c.close()

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for t in THS: await run(b, t)
        await b.close()
asyncio.run(main())
sys.exit(1 if fails else 0)
