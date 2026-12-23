"""꾹 누르기 연속 (T14c)과 목표 단계까지 (T53b3) 검사와 캡처. 대장간의 강화 버튼으로 잰다.
   꾹 누르기: 짧게 누르면 한 번, 꾹 누르면 반복(0.35초 뒤 초당 4번, 1.5초 뒤 초당 10번), 손을 뗀 뒤 한 번 더 실행되지 않음,
   멈춤 조건(재화 부족, 버튼 밖, 증강 창과 그 누름으로 카드가 골라지지 않음), 누르는 동안 버튼이 그대로(다시 만들지 않음),
   합친 알림 한 줄, 3초 안에 6번 두드리면 손가락 시범(누르면 사라짐, 같은 정비에 두 번은 안 뜸, 꾹 누르기를 한 번 하면 새로 고침 뒤에도 안 뜸), 손가락이 화면 안.
   목표 단계까지: 다음 증강 단계에서 멈추고 증강 창, 다시 누르거나 강화 버튼을 누르면 멈춤(강화가 더 되지 않음), 재화 부족, 다른 탭을 누르면 멈추고 그 탭으로,
   진화한 무기는 스킬 포인트에서 스킬 창, 기지도 같음, 적힌 재화가 실제 평균과 맞음. 페이지 오류 0.
   캡처: 0.1배로 늦춰 0.1초 간격 (손가락 시범, 짧게 누르기, 꾹 누르기, 목표 단계까지), 버튼 주변만 잘라 한 장에.
   실행 (저장소 루트, 먼저 python build.py): python tests/hold_shots.py [테마들 쉼표로, 기본 paper,navy] [rm] [가로x세로] [noshots|nochecks]
   결과: dist/hold/sheet_<장면>_<테마>[_rm]_<가로>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'hold')
THS = (sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else 'paper,navy').split(',')
RM = 'rm' in sys.argv[2:]
SHOTS = 'noshots' not in sys.argv[2:]
CHECKS = "nochecks" not in sys.argv[2:]
VW, VH = next(([int(v) for v in a.split('x')] for a in sys.argv[2:] if 'x' in a), (390, 760))
SLOW = 0.1
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def setup(b, TH, rm, known=False):   # known: 꾹 누르기를 해 본 사람
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=1, has_touch=True, is_mobile=True,
                            reduced_motion='reduce' if rm else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');" + ("localStorage.setItem('shape-defense-hold','1')" if known else ''))
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await start(pg)
    return c, pg, errs

async def start(pg):
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
    if await pg.query_selector('[data-act=pickRnd]'):   # 시작 무기 고르기: 무작위로 채우고 시작, 준비 시간은 건너뜀
        await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(250); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(600)
        await pg.evaluate("Core.S.prep && (Core.S.prep.rdy = 0)")
    # 정비로: 적을 다 나오게 하고 지운다. 재화 넉넉히, 강화 100%
    await pg.evaluate("""(()=>{const S=Core.S,wv=S.wave;S.cheat.god=true;S.cheat.succ=true;S.cheat.gold=false;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;S.enemies=[];
      S.gold=1e9;})()""")
    await pg.wait_for_timeout(2600)
    await pg.tap('#fieldWrap', position={'x': 30, 'y': 30}); await pg.wait_for_timeout(300)

ST = """(()=>{const S=Core.S,w=S.slots[0],n=document.querySelector('.hkn');return {up:S.prep.up||0,gold:S.gold,lv:w.lv,blv:S.base.lv,
  aug:!!S.pendingAug,augWin:!!document.querySelector('[data-aug]'),augSel:!!document.querySelector('.aug.sel'),
  wm:(document.getElementById('wmInfo')||{}).textContent||'',goal:(document.querySelector('[data-goal]')||{}).innerText||'',run:!!document.querySelector('.fg-goal.run'),
  demo:!!document.querySelector('.hkdemo'),fx:document.querySelectorAll('.hkfx').length,cnt:n&&n.classList.contains('on')?n.textContent:'',
  key:localStorage.getItem('shape-defense-hold')}})()"""
CENTER = "(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})"

async def down(cdp, x, y): await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
async def up(cdp): await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
async def press(pg, cdp, x, y, ms):
    await down(cdp, x, y); await pg.wait_for_timeout(ms); await up(cdp)

async def forge(pg, lv=20, hi=100, gold=1e6, more=''):
    """0번 무기의 대장간을 lv 강으로 연다 (hi: 이미 받은 증강 단계)"""
    await pg.evaluate(f"(()=>{{const S=Core.S,w=S.slots[0];w.lv={lv};w.hi={hi};S.gold={gold};{more};Core.dirty(w);S.slotDirty=true;}})()")
    if not await pg.query_selector('.modal.fg'): await pg.tap('#forgeBtn'); await pg.wait_for_timeout(350)
    if not await pg.query_selector('[data-fw]'): await pg.tap('[data-ft=w]'); await pg.wait_for_timeout(200)
    await pg.tap('[data-fw="1"]'); await pg.wait_for_timeout(200); await pg.tap('[data-fw="0"]'); await pg.wait_for_timeout(250)
    return await pg.evaluate(CENTER + "('[data-hold=wup]')")

async def skip_aug(pg):   # 증강 창: 건너뛰기 (나타난 뒤 0.4초가 지나야 누를 수 있다)
    await pg.wait_for_timeout(600); await pg.tap('[data-act=skipAug]'); await pg.wait_for_timeout(600); await pg.tap('[data-act=skipOk]'); await pg.wait_for_timeout(300)

async def checks(b, TH):
    c, pg, errs = await setup(b, TH, RM)
    ev = pg.evaluate; cdp = await c.new_cdp_session(pg)
    st = lambda: ev(ST)
    gx, gy = await forge(pg)
    # 1) 3초 안에 6번 두드리면 손가락 시범
    s0 = await st()
    for i in range(6):
        await press(pg, cdp, gx, gy, 60); await pg.wait_for_timeout(140)
    s = await st(); check(s['up'] - s0['up'] == 6, f'{TH} 짧게 6번: 강화 {s["up"] - s0["up"]}번 (6)')
    await pg.wait_for_timeout(700)
    s = await st(); check(s['demo'], f'{TH} 6번 두드리고 멈추면 손가락 시범')
    await pg.wait_for_timeout(500)
    ext = await ev("""(()=>{const a=document.getElementById('app').getBoundingClientRect(),f=document.querySelector('.hkfg svg');if(!f)return null;const r=f.getBoundingClientRect();
      return [r.left-a.left,a.right-r.right,r.top-a.top,a.bottom-r.bottom]})()""")
    check(ext is not None and min(ext) >= 0, f'{TH} 손가락이 화면 안 {ext and [round(v) for v in ext]}')
    u1 = (await st())['up']
    await pg.tap('.modal.fg .fg-name .nm'); await pg.wait_for_timeout(300)
    s = await st(); check(not s['demo'] and s['up'] == u1, f'{TH} 다른 곳을 누르면 시범이 사라짐, 실행은 안 됨 (demo {s["demo"]})')
    for i in range(6):
        await press(pg, cdp, gx, gy, 60); await pg.wait_for_timeout(140)
    await pg.wait_for_timeout(900)
    check(not (await st())['demo'], f'{TH} 같은 정비에서는 시범이 다시 안 뜸')
    # 2) 꾹 누르기 2초: 0.35 0.6 0.85 1.1 1.35 1.6 1.85 1.95 → 8번
    await forge(pg); s0 = await st()
    await ev("document.querySelector('[data-hold=wup]').__tag=5")
    await down(cdp, gx, gy); await pg.wait_for_timeout(1900)
    sm = await st(); tag = await ev("document.querySelector('[data-hold=wup]').__tag")
    await pg.wait_for_timeout(100); await up(cdp); await pg.wait_for_timeout(250)
    s = await st(); n = s['up'] - s0['up']
    check(7 <= n <= 9 and s['lv'] == 20 + n, f'{TH} 꾹 2초: 강화 {n}번 (8 근처), {s["lv"]}강')
    check(tag == 5, f'{TH} 누르는 동안 강화 버튼이 그대로 ({tag})')
    check(sm['cnt'].startswith('×') and int(sm['cnt'][1:]) >= 6, f'{TH} 반복 중 귀퉁이 횟수 {sm["cnt"]}')
    check(f'강화 {n}번: +{n}' in s['wm'], f'{TH} 합친 알림: {s["wm"]}')
    check(s['key'] == '1', f'{TH} 꾹 누르기를 하면 저장 ({s["key"]})')
    await pg.wait_for_timeout(600)
    check((await st())['up'] == s['up'], f'{TH} 손을 뗀 뒤 한 번 더 실행되지 않음')
    # 버튼 안에서 움직여도 이어지고, 버튼 밖으로 나가면 멈춘다 (사용자 2026-12-20)
    bw, bh = await ev("(()=>{const r=document.querySelector('[data-hold=wup]').getBoundingClientRect();return [r.width,r.height]})()")
    mv = lambda x, y: cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y}]})
    s0 = await st(); await down(cdp, gx, gy); await pg.wait_for_timeout(500)
    await mv(gx + bw * 0.4, gy + bh * 0.3); await pg.wait_for_timeout(700)
    s1 = await st(); n1 = s1['up'] - s0['up']
    check(n1 >= 4, f'{TH} 버튼 안에서 움직여도 반복 ({n1}번)')
    await mv(gx, gy - bh - 30); await pg.wait_for_timeout(600)
    s2 = await st(); await up(cdp); await pg.wait_for_timeout(300); s3 = await st()
    check(s2['up'] - s1['up'] <= 1 and s3['up'] == s2['up'], f'{TH} 버튼 밖으로 나가면 멈춤 (더 {s2["up"] - s1["up"]}, 뗀 뒤 {s3["up"] - s2["up"]})')
    await pg.wait_for_timeout(600)
    # 3) 짧게 누르면 한 번, 빠르기
    s0 = await st(); await press(pg, cdp, gx, gy, 120); await pg.wait_for_timeout(300)
    check((await st())['up'] - s0['up'] == 1, f'{TH} 짧게 누르면 한 번')
    await pg.wait_for_timeout(1200)
    check((await st())['fx'] == 0, f'{TH} 빛이 빠지면 요소가 남지 않음')
    await forge(pg); await down(cdp, gx, gy); await pg.wait_for_timeout(2000); a = (await st())['up']
    await pg.wait_for_timeout(1000); r = (await st())['up'] - a; await up(cdp); await pg.wait_for_timeout(300)
    check(7 <= r <= 12, f'{TH} 1.5초 뒤 빠르기: 1초에 {r}번 (10)')
    # 4) 재화 부족: 두 번만 할 수 있는 재화
    await forge(pg, 12, 100, 'Core.CFG.upCost*2+3')
    await down(cdp, gx, gy); await pg.wait_for_timeout(1300); s1 = await st(); await up(cdp); await pg.wait_for_timeout(300); s = await st()
    check(s1['lv'] == 14 and s['lv'] == 14, f'{TH} 재화 부족에서 멈춤: {s1["lv"]} (14)')
    check('재화 부족' in s['wm'], f'{TH} 멈춘 까닭: {s["wm"]}')
    # 5) 증강: 18 → 20 에서 멈추고, 그 누름으로 카드가 골라지지 않음 (T17a)
    await forge(pg, 18, 18)
    await down(cdp, gx, gy); await pg.wait_for_timeout(1400); s1 = await st()
    await up(cdp); await pg.wait_for_timeout(400); s = await st()
    check(s1['lv'] == 20 and s1['aug'] and s1['augWin'], f'{TH} 증강에서 멈춤, 누르는 중에도 증강 창이 바로 뜸 (lv {s1["lv"]}, 창 {s1["augWin"]})')
    check(s['augWin'] and not s['augSel'], f'{TH} 손을 떼도 카드가 골라지지 않음 (창 {s["augWin"]}, 고름 {s["augSel"]})')
    await pg.wait_for_timeout(500)
    check(not errs, f'{TH} 페이지 오류 {errs[:3]}')
    await c.close()

    # 6) 목표 단계까지 (T53b3). 같은 화면에서 꾹 누르기를 해 본 뒤에는 시범이 안 뜨는 것도 본다
    c, pg, errs = await setup(b, TH, RM, True)
    ev = pg.evaluate; cdp = await c.new_cdp_session(pg)
    gx, gy = await forge(pg)
    for i in range(7):
        await press(pg, cdp, gx, gy, 60); await pg.wait_for_timeout(140)
    await pg.wait_for_timeout(900)
    check(not (await st())['demo'], f'{TH} 꾹 누르기를 해 본 뒤에는 시범이 안 뜸')
    GO = '[data-goal=wup]'
    await forge(pg, 23, 20); s = await st()
    ov = await ev("(()=>{const m=document.querySelector('.modal.fg'),q=[...document.querySelectorAll('.fg-upr .btn, .fg-upr .btn > *')];return [m.scrollHeight-m.clientHeight,...q.map(e=>e.scrollWidth-e.clientWidth)]})()")
    check(s['goal'].startswith('30강까지'), f'{TH} 목표 버튼: {s["goal"]!r}')
    check(max(ov) <= 1, f'{TH} 강화 줄이 넘치지 않음 {ov}')
    await pg.tap(GO); await pg.wait_for_timeout(300); s1 = await st()
    check(s1['run'] and '멈춤' in s1['goal'] and s1['lv'] > 23, f'{TH} 누르면 이어짐: {s1["goal"]!r} {s1["lv"]}강')
    await pg.wait_for_function("Core.S.pendingAug", timeout=5000); await pg.wait_for_timeout(300); s = await st()
    check(s['lv'] == 30 and s['augWin'] and not s['augSel'], f'{TH} 다음 증강 단계에서 멈추고 증강 창 (lv {s["lv"]})')
    await skip_aug(pg)
    # 다시 누르면 멈춤, 강화 버튼을 눌러도 멈추기만
    for sel, nm in ((GO, '목표 버튼'), ('[data-hold=wup]', '강화 버튼')):
        await forge(pg, 31, 31, 1e6); await ev("(()=>{Core.S.cheat.succ=false;})()")
        await pg.tap(GO); await pg.wait_for_timeout(450); await pg.tap(sel); s1 = await st(); await pg.wait_for_timeout(600); s = await st()
        check(s1['up'] == s['up'] and not s['run'] and '40강까지' in s['goal'], f'{TH} 이어지는 중 {nm}을 누르면 멈춤 (더 {s["up"] - s1["up"]}번, {s["goal"]!r})')
        await ev("(()=>{Core.S.cheat.succ=true;})()")
    # 재화 부족
    await forge(pg, 41, 41, 'Core.CFG.upCost*3+4'); await pg.tap(GO); await pg.wait_for_timeout(900); s = await st()
    check(s['lv'] == 44 and not s['run'] and '재화 부족' in s['wm'], f'{TH} 재화가 모자라면 멈춤: {s["lv"]} (44) {s["wm"]}')
    await pg.tap(GO); await pg.wait_for_timeout(200); s = await st()
    check('재화가 부족합니다' in s['wm'] and s['lv'] == 44, f'{TH} 모자랄 때 누르면 알림: {s["wm"]}')
    # 다른 탭을 누르면 멈추고 그 탭으로
    await forge(pg, 31, 31, 1e6); await ev("Core.S.cheat.succ=false"); await pg.tap(GO); await pg.wait_for_timeout(350); await pg.tap('[data-ft=b]'); await pg.wait_for_timeout(200)
    u0 = (await st())['up']; await pg.wait_for_timeout(400)
    check(await ev("document.querySelector('.fg-tabs .on').dataset.ft") == 'b' and (await st())['up'] == u0, f'{TH} 다른 탭을 누르면 멈추고 그 탭으로')
    await ev("Core.S.cheat.succ=true")
    # 기지
    b0 = (await st())['blv']; await pg.tap('[data-goal=bup]'); await pg.wait_for_function("Core.S.pendingAug", timeout=6000); s = await st()
    check(s['blv'] == (b0 // 10 + 1) * 10 and s['aug'], f'{TH} 기지: {b0} → {s["blv"]}')
    await skip_aug(pg)
    # 적힌 재화가 실제 평균과 맞나 (31 → 40, 도구에서 직접 굴림)
    q = await ev("""(()=>{const S=Core.S,w=S.slots[0];S.cheat.succ=false;w.lv=30;w.hi=100;Core.dirty(w);const e=Core.goalInfo(w).cost;let sum=0;const N=400;
      for(let i=0;i<N;i++){w.lv=30;S.gold=1e6;while(w.lv<40)Core.upgrade(0);sum+=1e6-S.gold;}S.cheat.succ=true;return [e,sum/N]})()""")
    check(abs(q[0] / q[1] - 1) < 0.06, f'{TH} 적힌 재화 {q[0]:.0f} / 실제 평균 {q[1]:.0f}')
    # 진화한 무기: 스킬 포인트(5강)에서 멈추고, 연출 다음에 스킬 창 (꾹 누르기 T14a, 목표 단계까지)
    SK = "(()=>{const w=Core.S.slots[0];return {lv:w.lv,spent:Object.values(w.sk).reduce((a,b)=>a+b,0),sk:!!document.querySelector('.modal.skm')}})()"
    gx, gy = await forge(pg, 53, 53, 1e6, 'w.evo=true;w.form=0;w.sk={};w.skp=1')
    await down(cdp, gx, gy); await pg.wait_for_timeout(1500); k1 = await ev(SK)
    await up(cdp); await pg.wait_for_timeout(1000); k2 = await ev(SK)
    check(k1['lv'] == 55 and not k1['sk'], f'{TH} 스킬 포인트에서 멈춤, 누르는 동안 창 안 뜸 ({k1})')
    check(k2['sk'] and k2['spent'] == 0, f'{TH} 손을 떼면 스킬 창, 찍히지 않음 ({k2})')
    await pg.tap('[data-act=skClose]'); await pg.wait_for_timeout(300)
    s = await st(); check(s['goal'].startswith('60강까지'), f'{TH} 진화한 무기의 목표: {s["goal"]!r}')
    await pg.tap(GO); await pg.wait_for_timeout(2300); k = await ev(SK)
    check(k['lv'] == 60 and k['sk'], f'{TH} 진화한 무기: 스킬 포인트에서 스킬 창 ({k})')
    await pg.tap('[data-act=skClose]'); await pg.wait_for_timeout(300)
    # 50강 (진화 차례): 목표 버튼 없음
    await forge(pg, 48, 100, 1e6, 'w.evo=false;w.form=null;w.sk=null'); await pg.tap(GO); await pg.wait_for_timeout(900); s = await st()
    check(s['lv'] == 50 and s['goal'] == '', f'{TH} 50강이면 목표 버튼 없음 (lv {s["lv"]}, {s["goal"]!r})')
    # 기지 강화 꾹
    await pg.tap('[data-ft=b]'); await pg.wait_for_timeout(300)
    b0 = (await st())['blv']; bx, by = await ev(CENTER + "('[data-hold=bup]')")
    await down(cdp, bx, by); await pg.wait_for_timeout(700); await up(cdp); await pg.wait_for_timeout(300)
    b1 = (await st())['blv']
    check(b1 - b0 == 2, f'{TH} 기지 강화 꾹 0.7초: +{b1 - b0}')
    check(not errs, f'{TH} 페이지 오류(목표 단계까지) {errs[:3]}')
    await c.close()

SLOWJS = f"""(()=>{{const o=performance.now.bind(performance),b=o();performance.now=()=>b+(o()-b)*{SLOW};
  const st=window.setTimeout;window.setTimeout=(f,d,...a)=>st(f,(d||0)/{SLOW},...a);}})()"""
async def film(pg, ev, name, TH, box, plan):
    """plan: [(시각 초, 할 일 또는 None)], 시각마다 찍는다"""
    t0 = await ev("performance.now()"); frames = []
    for t, f in plan:
        await pg.wait_for_function(f"performance.now()-{t0}>={t*1000}", polling=5)
        if f: await f()
        el = await ev(f"performance.now()-{t0}")
        p = os.path.join(OUT, f'{name}_{TH}{"_rm" if RM else ""}_{VW}_{int(round(t*100)):03d}.png'); await pg.screenshot(path=p)
        frames.append((p, el / 1000))
    x, y, w, h = [int(v) for v in box]
    x = max(0, x); y = max(0, y)
    cols = 6; rows = (len(frames) + cols - 1) // cols; k = min(1.0, 300 / w); fw, fh = int(w * k), int(h * k)
    sheet = Image.new('RGB', (cols * fw, rows * (fh + 16)), 'white'); d = ImageDraw.Draw(sheet)
    for i, (p, el) in enumerate(frames):
        im = Image.open(p).convert('RGB'); px = (i % cols) * fw; py = (i // cols) * (fh + 16)
        sheet.paste(im.crop((x, y, x + w, y + h)).resize((fw, fh)), (px, py + 16)); d.text((px + 4, py + 2), f'{el:.2f}s', fill='black')
        os.remove(p)
    sp = os.path.join(OUT, f'sheet_{name}_{TH}{"_rm" if RM else ""}_{VW}.png'); sheet.save(sp); print(sp)

async def shots(b, TH):
    async def slow(more=''):
        c, pg, errs = await setup(b, TH, RM); cdp = await c.new_cdp_session(pg)
        x, y = await forge(pg, 21, 21, 1e6, more)
        box = await pg.evaluate("(()=>{const m=document.querySelector('.modal.fg').getBoundingClientRect(),r=document.querySelector('[data-hold=wup]').getBoundingClientRect();return [m.x,r.y-150,m.width,r.height+170]})()")
        async def go(): await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', {'playbackRate': SLOW}); await pg.evaluate(SLOWJS)
        return c, pg, errs, cdp, x, y, box, go
    # 손가락 시범 (실제 시간으로 두드린 뒤 늦춘다), 짧게 누르기 (빛이 차다 말고 빠짐)
    c, pg, errs, cdp, x, y, box, go = await slow()
    async def dn(): await down(cdp, x, y)
    async def upp(): await up(cdp)
    for i in range(6):
        await press(pg, cdp, x, y, 60); await pg.wait_for_timeout(140)
    await go(); await film(pg, pg.evaluate, 'demo', TH, box, [(0.06 + 0.15 * i, None) for i in range(24)])
    await pg.wait_for_timeout(3000)
    await film(pg, pg.evaluate, 'tap', TH, box, [(0.0, dn), (0.05, None), (0.1, None), (0.15, upp)] + [(0.15 + 0.06 * i, None) for i in range(1, 9)])
    await c.close()
    # 꾹 누르기 (0.1배: 0.35초 = 실제 3.5초)
    c, pg, e2, cdp, x, y, box, go = await slow(); await go()
    plan = [(0.0, dn)] + [(0.1 * i, None) for i in range(1, 4)] + [(0.36 + 0.12 * i, None) for i in range(14)]
    plan[-4] = (plan[-4][0], upp)
    await film(pg, pg.evaluate, 'up', TH, box, plan); await c.close()
    # 목표 단계까지: 실패도 섞이게
    c, pg, e3, cdp, x, y, box, go = await slow('S.cheat.succ=false;w.lv=41;w.hi=41'); await go()
    async def goal(): await pg.evaluate("document.querySelector('[data-goal=wup]')?.click()")
    async def stop(): await pg.evaluate("document.querySelector('[data-goal=wup]')?.click()")
    plan = [(0.0, None), (0.02, goal)] + [(0.1 + 0.11 * i, None) for i in range(16)] + [(1.95, stop), (2.1, None), (2.4, None)]
    await film(pg, pg.evaluate, 'goal', TH, box, plan)
    print(TH, 'errors', len(errs) + len(e2) + len(e3), (errs + e2 + e3)[:3])
    await c.close()

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS:
            if CHECKS: await checks(b, TH)
            if SHOTS: await shots(b, TH)
        await b.close()
    print('FAILS', len(fails))
    sys.exit(1 if fails else 0)
asyncio.run(main())
