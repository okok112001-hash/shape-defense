"""집중 거래에서 보낼 무기 고르기 창 (T73e) 검사와 캡처. 천칭의 거래에서 이어지는지, 무기 칸이 한 줄 다섯이고 무엇을 골라도 자리가 그대로인지,
   보낸 뒤의 칸(오른쪽이 한 칸씩 당겨지고 마지막 칸은 닫힘), 돌려받는 재화와 파츠, 인벤토리에 자리가 없을 때, 보내기,
   새 게임의 저장이 이 창에서 이어지는지.
   실행 (저장소 루트, 먼저 python build.py): python tests/focus_shots.py [테마들 쉼표로, 기본 paper,navy] [가로 세로]
   결과: dist/focus/<테마>_<가로>x<세로>_<번호>_<이름>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'focus'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 844)
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

P = lambda id, g, **k: dict(kind='p', id=id, g=g, **k)
# 이름이 긴 무기, 진화한 무기 둘, 파츠가 가득·하나·없음
TEAM = [['blaster', 47, None, [P('ember', 0), P('light', 2), P('frost', 3)]], ['drone', 100, 1, [P('multi', 2), P('boom', 3), P('frost', 1)]],
        ['rail', 22, None, [P('pierce', 1), None, None]], ['blade', 62, 0, [None, None, None]], ['shotgun', 9, None, [P('gamble', 2), P('stun', 0), None]]]
SETUP = """(L)=>{const S=Core.S;S.cheat.god=true;Core.test.endWave();
  L.forEach(([t,lv,form,parts],k)=>{const w=Core.newWeapon(t);w.lv=w.hi=lv;S.slots[k]=w;if(form!=null){w.lv=60;S.gold=1e4;Core.evolve(k,form);w.lv=w.hi=lv}w.parts=parts});
  for(const w of S.slots)Core.dirty(w);S.pendingAug=null;S.augQ=null;S.gold=1000;S.cheat.gold=false;S.inv=Array(15).fill(null);S.invDirty=S.slotDirty=true;
  if(!window.__w){window.__w=1;const st=Core.step;Core.step=function(d){st(d);if(window.__pp){Core.S.pendingPact=window.__pp;window.__pp=null}}}}"""
POS = """()=>JSON.stringify([...document.querySelectorAll('.fc-c,.fc-a,.fc-cap b,.fc-sc,.fcv .pv-ok')].map(e=>{const r=e.getBoundingClientRect();return [e.tagName==='B'?0:Math.round(r.x),Math.round(r.y),Math.round(r.height)]}))"""

async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
    pg = await c.new_page(); errs = []; ev = pg.evaluate; n = [0]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    async def shot(tag):
        n[0] += 1; await pg.wait_for_timeout(650); await pg.screenshot(path=os.path.join(OUT, f'{TH}_{VW}x{VH}_{n[0]:02d}_{tag}.png'))
    async def tap(q, w=250): await pg.tap(q, timeout=4000); await pg.wait_for_timeout(w)
    txt = lambda q: ev('(q)=>(document.querySelector(q)||{}).innerText||""', q)
    url = pathlib.Path(ROOT, 'next/index.html').as_uri()

    # 정비 때는 걸음이 멈추므로 거래는 웨이브 중에 걸고, 창은 게임이 스스로 연다
    async def pact(full=0):
        await ev(SETUP, TEAM); await pg.wait_for_timeout(2600)
        await ev("(()=>{const S=Core.S;S.pacts=[];S.shop.seen=1;S.prep.up=1;Core.prepGo();S.spawnAcc=-1e9;S.prep.rdy=0})()"); await pg.wait_for_timeout(300)
        if full: await ev("(n)=>{Core.S.inv=Core.S.inv.map((x,i)=>i<n?{kind:'p',id:'light',g:1}:null)}", full)
        await ev("window.__pp=['focus','long']"); await pg.wait_for_timeout(1400)
        await pg.tap('#overlay', position={'x': 10, 'y': 10}); await pg.wait_for_timeout(500)
        await tap('[data-pact="0"]'); await tap('[data-act=pactOk]', 900)

    await pg.goto(url); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
    await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
    await pact()
    check(await ev("!!document.querySelector('.pv.fcv') && !!Core.S.fcP"), f'{TH}: 거래를 맺으면 이어서 고르는 창')
    row = await ev("""[...document.querySelectorAll('.fc-c')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})""")
    gaps = [row[i + 1][0] - row[i][0] for i in range(len(row) - 1)]
    check(len(row) == 5 and len({round(r[1]) for r in row}) == 1 and max(gaps) - min(gaps) < 1.5 and row[0][0] >= 0 and row[4][0] + row[4][2] <= VW and min(r[2] for r in row) >= 44, f'{TH}: 무기 칸 다섯이 한 줄에 고르게')
    mid = await ev("(()=>{const r=document.querySelector('.fcv .pv-ok').getBoundingClientRect();return [r.left+r.width/2-innerWidth/2,r.bottom-innerHeight,document.querySelector('.fcv').scrollHeight-document.querySelector('.fcv').clientHeight]})()")
    check(abs(mid[0]) < 1.5 and mid[1] <= 0 and mid[2] <= 0, f'{TH}: 버튼이 가운데, 스크롤 없이 보임 {mid}')
    check(await ev("document.querySelector('[data-act=fcOk]').disabled") and await ev("[...document.querySelectorAll('.fc-c')].map(e=>e.querySelectorAll('.mpt:not(.no)').length).join()") == '3,3,1,0,2', f'{TH}: 고르기 전에는 못 보냄, 칸마다 달린 파츠')
    await shot('open')
    p0 = await ev(POS); names = await ev("Core.S.slots.map(w=>Core.WEAPONS[w.type].name)"); bad = []
    for k in (1, 0, 2, 3, 4):
        await tap(f'[data-fcw="{k}"]', 500)
        want = await ev("(k)=>Core.S.slots.filter((w,j)=>j!==k).map(w=>(w.evo?'★+':'+')+w.lv)", k)
        aft = await ev("[...document.querySelectorAll('.fc-a')].map(e=>e.classList.contains('x')?'x':e.innerText.trim())")
        cap = await txt('.fc-cap'); back = await ev("(k)=>Core.upSpent(Core.S.slots[k])", k); np = len([x for x in TEAM[k][3] if x])
        wide = await ev("[...document.querySelectorAll('.fc-c small,.fc-c > b,.fc-cap b,.fc-cap i')].every(e=>{const r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();return r.left>=p.left-.5&&r.right<=p.right+.5})")
        ok = aft == want + ['x'] and names[k] in cap and str(back) in cap.replace(',', '') and (f'파츠 {np}개는 인벤토리로' if np else '달린 파츠 없음') in cap and '50%' in cap and (await txt('[data-act=fcOk]')) == f'{names[k]} 보내기' and await ev(POS) == p0 and wide
        if not ok: bad.append([k, aft, want, cap, wide, await ev(POS) == p0])
        if k != 2: await shot(f'pick{k}')
    check(not bad, f'{TH}: 고를 때마다 보낸 뒤의 칸·돌려받는 것이 맞고 자리는 그대로 {bad}')
    # 보내기: 2번째(드론)
    await tap('[data-fcw="1"]'); g0, back = await ev("[Core.S.gold, Core.upSpent(Core.S.slots[1])]")
    await tap('[data-act=fcOk]', 500)
    st = await ev("({t:Core.S.slots.map(w=>w&&w.type),g:Core.S.gold,p:Core.S.inv.filter(Boolean).map(p=>p.id),f:Core.S.fcP,o:document.querySelector('#overlay').hidden})")
    check(st['t'] == ['blaster', 'rail', 'blade', 'shotgun', None] and st['g'] == g0 + back and st['p'] == ['multi', 'boom', 'frost'] and not st['f'] and st['o'], f'{TH}: 보내면 그림대로 {st}')
    await shot('done')
    # 인벤토리에 한 칸만 남음
    await ev("Core.S.prep.phase==='rest'||Core.test.endWave()"); await pg.wait_for_timeout(300)
    await pact(14); await tap('[data-fcw="0"]', 500)
    check('자리가 없는 파츠 2개는 게이지로' in await txt('.fc-cap') and await ev("(()=>{const r=document.querySelector('.fc-cap i.no').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()"), f'{TH}: 자리가 없는 파츠 알림')
    await shot('full')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:2]}')
    # 저장: 고르는 중에 닫았다 열어도 이 창으로
    await pg.goto(url); await pg.wait_for_timeout(500)
    await ev("__game.start(false)"); await pg.wait_for_timeout(500)
    await ev("(()=>{const S=Core.S;S.pacts=['focus'];S.fcP=1;window.dispatchEvent(new Event('pagehide'))})()")
    await pg.reload(); await pg.wait_for_timeout(900); await tap('[data-act=resume]', 500)
    check(await ev("!!document.querySelector('.fcv') && document.querySelectorAll('.fc-c[data-fcw]').length === 5"), f'{TH}: 이어하기에서도 고르는 창')
    check(not errs, f'{TH}: 이어하기 오류 없음 {errs[:2]}')
    await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS: await run(b, TH)
        await b.close()
    print('FAILS', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
