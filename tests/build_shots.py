"""기지 증축 화면 캡처·검사 (T84). 카드 고르기, 짓기, 2층, 병기창의 무기 고르기, 대장간의 건물 목록, 네 번째 파츠 칸, 여섯 칸 상점과 반값, 거래 셋, 제조 후보 셋, 종.
   실행 (저장소 루트, 먼저 python build.py): python tests/build_shots.py [테마들 쉼표로, 기본 paper,navy] [가로 세로]
   결과: dist/build/shot_<테마>_<가로>_<번호>_<이름>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('OUT') or os.path.join(ROOT, 'dist', 'build')
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 844)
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
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
    for t in ('cloud', 'blaster', 'rail', 'acid', 'pulse'): await pg.evaluate(f"document.querySelector('[data-pk={t}]')?.click()")
    await pg.click('[data-act=pickRnd]'); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(500)
    ev = pg.evaluate; n = [0]
    async def shot(tag, wait=900):
        n[0] += 1; await pg.wait_for_timeout(wait)
        await pg.screenshot(path=os.path.join(OUT, f'shot_{TH}_{VW}_{n[0]:02d}_{tag}.png'))
    async def tap(s, w=500): await pg.tap(s); await pg.wait_for_timeout(w)
    # 테스트 창을 열었다 닫으면 창을 다시 그린다
    async def do(js, w=1300):
        await ev("document.querySelector('[data-act=testOpen]').click()"); await pg.wait_for_timeout(200)
        await ev("(()=>{const S=Core.S;" + js + "})()"); await ev("document.querySelector('[data-act=testClose]').click()"); await pg.wait_for_timeout(w)
    async def card(lv, opts):
        await do(f"S.base.lv={lv};S.pendingAug={{base:true,bld:1,slot:-1,lv:{lv},options:{opts}}};")
    async def fit(what, box):
        r = await ev("""(b)=>{const m=document.querySelector(b),q=m.getBoundingClientRect(),bad=[];
          for(const e of m.querySelectorAll('.aug,.ags,.bl-w,.fw-pr,.pc,.shr')){const R=e.getBoundingClientRect();for(const c of e.querySelectorAll('.nm,.ds,.fx,.fxl,small,b,.pc-row')){const x=c.getBoundingClientRect();if(x.width&&(x.left<R.left-1||x.right>R.right+1||x.bottom>R.bottom+1))bad.push(c.textContent.slice(0,20))}}
          return [q.top>=0&&q.bottom<=innerHeight+1&&m.scrollHeight<=m.clientHeight+1,bad];}""", box)
        check(r[0], f'{TH} {what}: 창이 화면 안에 다 보임'); check(not r[1], f'{TH} {what}: 글이 넘치지 않음 {r[1][:3]}')
    has = lambda s: ev(f"!!document.querySelector({s!r})")
    await ev("Core.S.cheat.god=true;Core.test.endWave()"); await pg.wait_for_timeout(2600)
    await do("S.chOff=null;S.mc=null;S.gold=5000;S.pacts=[];S.shop.seen=1;S.prep.up=1;")
    # 1. 새 건물 셋
    await card(20, "[{id:'bell',f:1},{id:'smelt',f:1},{id:'turret',f:1}]"); await shot('pick'); await fit('고르기', '.agp'); check(not await has('[data-act=skipAug]'), '건너뛰기 없음')
    await tap('[data-aug="0"]'); await shot('set'); await fit('짓기', '.agw'); await tap('[data-act=augBack]'); check(await has('.agp'), '뒤로'); await tap('[data-aug="0"]'); await tap('[data-act=augOk]'); check(await ev("Core.bldF('bell')") == 1, '종탑 지음'); await shot('done', 300)
    # 2. 병기창: 무기를 골라야 지어짐
    await card(40, "[{id:'arms',f:1},{id:'trade',f:1},{id:'bell',f:2}]"); await shot('pick2'); await fit('고르기 2', '.agp'); await tap('[data-aug="0"]'); check(await ev("document.querySelector('[data-act=augOk]').disabled"), '무기를 고르기 전에는 꺼짐'); await tap('[data-rep="1"]'); await shot('arms'); await fit('병기창', '.agw')
    await tap('[data-act=augOk]'); check(await ev("Core.S.slots[1].parts.length") == 4, '파츠 칸 넷')
    # 3. 2층
    await card(60, "[{id:'bell',f:2},{id:'smelt',f:1},{id:'shrine',f:1}]"); await tap('[data-aug="0"]'); await shot('floor2'); await fit('2층', '.agw'); await tap('[data-act=augOk]'); check(await ev("Core.bldF('bell')") == 2, '종탑 2층')
    # 4. 대장간: 건물 목록 (다섯 번 다 지은 것), 네 번째 파츠 칸
    await do("S.base.bld={bell:2,smelt:2,arms:1,turret:2,shrine:2};S.slots[1].parts=[{id:'heat',g:2},{id:'link',g:1},{id:'crowd',g:3},{id:'lone',g:0}];Core.bdirty();S.slotDirty=true;")
    await shot('slots', 300); await tap('#band'); await shot('forge'); await tap('[data-act=bldView]'); await shot('blds'); r = await ev("(()=>{const p=document.querySelector('.fw-pop.bl'),m=document.querySelector('.modal.fg').getBoundingClientRect(),q=p.getBoundingClientRect();p.scrollTop=9999;const l=p.lastElementChild.getBoundingClientRect();return q.bottom<=m.bottom+1&&l.bottom<=q.bottom+1})()"); check(r, f'{TH} 건물 목록: 창 안에 있고 끝까지 밀어 볼 수 있음'); await tap('[data-act=augView]'); check(await has('.fw-pop[data-act=augView]') and not await has('.fw-pop[data-act=bldView]'), '증강 목록과 하나만'); await tap('.scn [data-act=augView]'); await tap('[data-ft=w]'); await shot('forgew0')
    await ev("document.querySelector('[data-act=wclose]').click()"); await pg.wait_for_timeout(400); await tap('[data-slot="1"]'); await tap('[data-slot="1"]'); await shot('forge4'); await ev("document.querySelector('[data-act=wclose]')?.click()"); await pg.wait_for_timeout(400)
    # 5. 상점 여섯 칸과 반값
    await do("S.base.bld={trade:2};Core.bdirty();S.shop.hold=-1;for(let i=0;i<200;i++){Core.shopRoll(true);if(S.shop.it[1].hf)break;}S.gold=5000;"); await tap('#shopBtn', 700); await shot('shop'); check(await ev("document.querySelectorAll('.shr').length") == 6 and await ev("document.querySelectorAll('.sh-hf').length") == 1, '여섯 칸, 반값 하나')
    p = await ev("Core.S.shop.it[1].price"); g = await ev("Core.S.gold"); await tap('[data-shb="1"]'); check(await ev("Core.S.gold") == g - round(p / 2 + 1e-9), '반값에 삼'); await tap('[data-act=shopNo]')
    # 6. 거래 셋
    await do("S.base.bld={shrine:1};Core.bdirty();S.pendingPact=['hunt','loan','thick'];", 2200); await shot('pact3'); check(await ev("document.querySelectorAll('.pc').length") == 3, '거래 셋')
    r = await ev("(()=>{const m=document.querySelector('.pv');return m.scrollHeight<=m.clientHeight+1})()"); check(r, f'{TH} 거래 셋이 한 화면에'); 
    L = await ev("""()=>{const S=Core.S,m=(id)=>Core.PACTS[id].up.length+Core.PACTS[id].dn.length;return Core.PACT_IDS.slice().sort((a,b)=>m(b)-m(a)).slice(0,3)}""")   # 글이 가장 긴 셋
    await ev("Core.S.pendingPact=null"); await do(f"S.pendingPact={L};", 2200); await shot('pact3long'); await fit('긴 거래 셋', '.pv'); await ev("Core.S.pendingPact=null"); await do("S.pendingPact=['hunt','loan','thick'];", 2200)
    await tap('[data-pact="2"]'); await shot('pact3s'); await tap('[data-pact="1"]'); await tap('[data-act=pactOk]'); check(await ev("Core.S.pacts.join()") == 'loan', '거래 맺음')
    # 7. 제조 후보 셋
    await do("S.base.bld={smelt:1};Core.bdirty();S.inv.fill(null);S.invDirty=true;S.crP={g:2,ids:['link','heat','crowd']};", 1800); await shot('craft3'); await tap('[data-crp="1"]'); await tap('[data-act=crOk]', 900); check(not await ev("!!Core.S.crP"), '제조 고르기')
    # 8. 웨이브 중: 포탑 둘과 종
    await do("S.base.bld={bell:2,turret:2};Core.bdirty();S.shop.seen=1;S.prep.up=1;S.chOff=null;"); await ev("Core.prepGo();Core.S.prep.rdy=0"); await pg.wait_for_timeout(9700)
    for q in range(4): await shot(f'bell{q}', 160)
    check(await ev("Core.S.slots.some(w=>w.blN>0)"), '종이 울려 쌓임')
    # 9. 100강 큰 건물 (T84b): 거상의 물결, 고르기, 대서고의 포인트
    await ev("(()=>{const S=Core.S;S.base.bld={giant:1};Core.bdirty();S.slots.forEach(w=>{w.cd=99});S.spawnAcc=-1e9;S.enemies.filter(e=>!e.boss).forEach((e,i)=>{e.y=Core.H*(.5+.12*(i%4));e.hp=e.maxHp=1e9});Core.giantWake()})()")
    for q in range(4): await shot(f'giant{q}', 60)
    await ev("Core.test.endWave()"); await pg.wait_for_timeout(2800); await do("S.chOff=null;S.mc=null;S.bossKills=37;S.base.lv=100;S.base.bld={bell:2,smelt:1,arms:1};Core.test.evolveAll();Core.bdirty();", 1500)
    await do("Core.test.baseBld(true);"); await shot('grand'); await fit('큰 건물', '.agp'); check(await ev("document.querySelectorAll('.aug.top').length") == 3, '큰 건물 셋')
    for i in range(3): await tap(f'[data-aug="{i}"]'); await shot(f'grandset{i}'); await fit(f'큰 건물 {i}', '.agw'); await tap('[data-act=augBack]')
    await tap('[data-aug="1"]'); await tap('[data-act=augOk]'); check(await ev("Core.skillPoints(Core.S.slots[0]).total") == 12, '대서고: 12점'); await tap('#band'); await tap('[data-act=bldView]'); await shot('grandlist')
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
