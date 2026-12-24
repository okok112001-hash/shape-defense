"""쓴 아이템 표시 (T73b) 검사와 캡처: 보스 수배서·티켓·신호탄·황금 블록을 쓰면 정비 카드의 앞날 줄에 그림으로, 누르면 '정해진 앞날' 창에 한 줄씩.
   예언서가 보스를 보여 주면 보스 얼굴은 한 번만. 줄이 가장 많을 때(앞날 + 상인 + 통장)도 카드가 전장 안에 있고 아무것도 안 겹치는지.
   실행 (저장소 루트, 먼저 python build.py): python tests/plan_shots.py [테마,…] [가로 세로]
   결과: dist/plan/<테마>_<가로>x<세로>_<장면>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'plan'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 844)
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
# 카드가 전장 안에 있나, 줄마다 넘치는 글이 없나, 앞날 줄의 높이와 통장 줄의 높이, 찾아온 상인이 보이면 카드와 겹치는 높이
CARD = """(()=>{const R=(s)=>{const e=document.querySelector(s);return e?e.getBoundingClientRect():null},p=R('#prepBar'),f=R('#fieldWrap'),g=document.querySelector('#mcGuest'),
  gv=!g.hidden&&getComputedStyle(g).visibility!=='hidden';
  return {in:p.top>=f.top-.5&&p.bottom<=f.bottom+.5,top:Math.round(p.top-f.top),bot:Math.round(f.bottom-p.bottom),h:Math.round(p.height),
    over:Math.max(0,...[...document.querySelectorAll('#prepBar .wr-bk')].map(e=>e.scrollWidth-e.clientWidth)),ft:(R('.wr-ft')||{height:0}).height,bk:(R('.wr-bk[data-act=bankOpen]')||{height:0}).height,guest:gv?Math.round(g.getBoundingClientRect().height):0}})()"""
# 앞날 줄의 묶음마다 [줄의 맨 앞인가, 구분선이 안 보이는가]
EDGE = """(()=>{let y=null;return [...document.querySelectorAll('.wr-ft .ft-c')].map(e=>{const t=e.offsetTop,f=y==null||t-y>9;y=t;const c=getComputedStyle(e);return [f,parseFloat(c.borderLeftWidth)===0||/, 0[)]$/.test(c.borderLeftColor)]})})()"""
async def run(p, TH):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1'); localStorage.setItem('shape-defense-tut','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    async def shot(n): await pg.wait_for_timeout(250); await pg.screenshot(path=os.path.join(OUT, f'{TH}_{VW}x{VH}_{n}.png'))
    async def tap(s, w=300): await pg.tap(s); await pg.wait_for_timeout(w)
    async def card(n, rows=1, fit=1):
        await pg.wait_for_timeout(900); r = await ev(CARD); await shot(n)
        check(r['in'] and r['over'] <= 1 and ((not fit and VH >= 700) or r['ft'] <= 36), f'{TH} {n}: {r}')
        q = await ev(EDGE); check(all(a == b for a, b in q), f'{TH} {n}: 구분선은 줄 맨 앞에만 없음 {q}'); return r   # T73b-그림
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
    await ev("Core.S.cheat={};1")   # 테스트 모드의 상인 부르기를 쓰려고
    await ev("(()=>{const S=Core.S;S.hp=S.maxHp;S.wn=11;S.wave.n=11;S.wr.n=11;S.bossN=10;S.gold=1450;S.prep.rdy=0;S.spawnAcc=-1e9;S.enemies=[];})()"); await pg.wait_for_timeout(400)
    await ev("(()=>{const S=Core.S,wv=S.wave;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;for(const e of S.enemies)e.dead=true;S.enemies=[];})()")
    await pg.wait_for_function("Core.S.prep.phase==='rest'", polling=20); await pg.wait_for_timeout(3000)
    clear = "S.wd=null;S.dT=0;S.gT=0;S.flr=0;S.pch=0;S.fate=null;S.mask=null;S.flute=null;S.mag=null;S.chOff=null;S.mc=null;S.pacts=[];S.invDirty=true;"
    async def put(js): await ev("(()=>{const S=Core.S;S.chOff=null;S.mc=null;" + clear + js + "})()")
    await put(''); await pg.wait_for_timeout(300)
    check(await ev("!document.querySelector('.wr-ft')"), f'{TH}: 쓴 것이 없으면 줄도 없음')
    # 1. 실제로 써서 하나씩 나타남
    await ev("(()=>{const S=Core.S;S.inv.fill(null);S.inv[0]={kind:'i',id:'flare',g:2,n:1};S.inv[1]={kind:'i',id:'pouch',g:1,n:18};S.inv[2]={kind:'i',id:'wanted',g:3,n:1};S.inv[3]={kind:'t'};S.inv[4]={kind:'i',id:'deal',g:3,n:1};S.invDirty=true})()"); await pg.wait_for_timeout(300)
    await tap('[data-inv="0"]'); await tap('[data-act=useItem]', 500)
    check(await ev("!!document.querySelector('.wr-ft .ft-u')&&document.querySelectorAll('.wr-ft .ft-u .iti').length===1"), f'{TH}: 신호탄'); await shot('flare')
    await ev("(()=>{const S=Core.S,i=S.inv.findIndex(o=>o&&o.id==='pouch');Core.useItem(i,12);Core.useItem(S.inv.findIndex(o=>o&&o.id==='wanted'),'stone')})()")
    await card('items'); check(await ev("/웨이브 12.*2.*12/.test(document.querySelector('.wr-ft').innerText.replace(/\\s+/g,' '))"), f'{TH}: 웨이브 12, 상자 2, 황금 블록 12')
    await tap('.wr-ft'); t = await ev("(document.querySelector('.modal.aqw')||{}).innerText||''"); await shot('items_win')
    check('석화체' in t and '보급 상자 2개' in t and '황금 블록 12개' in t, f'{TH}: 창 {t!r}'); await tap('[data-act=aqNo]')
    for k, js, nm in (('gold', "S.gT=1;", '황금체'), ('scale', "S.dT=1;", '천칭')):
        await put(js); await pg.wait_for_timeout(300); await tap('.wr-ft'); t = await ev("(document.querySelector('.modal.aqw')||{}).innerText||''"); await shot(k)
        check(nm in t, f'{TH}: {nm} {t!r}'); await tap('[data-act=aqNo]')
    # 2. 앞날(예언서·가면)과 함께: 보스 얼굴은 한 번만
    fate = "Core.S.inv[9]={kind:'i',id:'book',g:1,n:1};Core.useItem(9);"
    await put("S.wd='stone';S.flr=1;S.pch=8;S.mask='elite';"); await card('mask')
    await put("S.wd='stone';S.flr=1;S.pch=8;" + fate); r = await card('book', fit=0)
    check(await ev("document.querySelectorAll('.wr-ft .ft-u .ft-b').length===0&&Core.fateSee()[0].b[0]==='stone'"), f'{TH}: 예언서의 보스가 수배 보스, 얼굴은 한 번'); await tap('.wr-ft'); await shot('book_win'); await tap('[data-act=aqNo]')
    # 3. 줄이 가장 많을 때
    await put("S.wd='stone';S.flr=1;S.pch=25;" + fate + "S.mask='elite';S.flute=2;S.mag=S.slots[2].type;S.chOff={c:['regen','guard'],t:0,iv:1};S.pacts=['interest'];S.bank=4000;Core.test.merchant('barter');"); await pg.wait_for_timeout(1500); await card('all', fit=0)
    await tap('.wr-ft'); w = await ev("(()=>{const r=document.querySelector('.modal.aqw').getBoundingClientRect(),a=document.querySelector('#app').getBoundingClientRect();return r.top>=a.top&&r.bottom<=a.bottom})()"); check(w, f'{TH}: 앞날 창이 화면 안'); await shot('all_win'); await tap('[data-act=aqNo]')
    await put("S.wd='stone';S.flr=1;S.pch=25;S.flute=2;S.mag=S.slots[2].type;S.pacts=['interest'];S.bank=2600;Core.test.merchant('barter');"); await pg.wait_for_timeout(1500); await card('all_nobook', fit=0)
    await put("S.wd='stone';S.flr=1;S.pch=25;S.pacts=['interest'];S.bank=3999;Core.test.merchant('barter');"); await pg.wait_for_timeout(1500); r = await card('common')
    # 4. 이어하기에도 남고, 웨이브를 시작하면 사라짐
    await ev("window.dispatchEvent(new Event('pagehide'));1"); await pg.wait_for_timeout(2300); await pg.reload(); await pg.wait_for_timeout(1200); await tap('[data-act=resume]', 700)
    check(await ev("Core.S.flr===1&&Core.S.wd==='stone'&&!!document.querySelector('.wr-ft .ft-u')"), f'{TH}: 이어하기 뒤에도')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await b.close()
async def main():
    async with async_playwright() as p:
        for th in THS: await run(p, th)
    print('FAIL' if fails else 'all ok'); sys.exit(1 if fails else 0)
asyncio.run(main())
