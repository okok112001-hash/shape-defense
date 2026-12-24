"""게임 오버 장면 검사와 캡처 (T73f-그림): 최고 기록 / 아닌 판 / 첫 기록 / 웨이브가 같은 판, 웨이브 1·세 자리, 거래 0~28개, 무기 4개(집중), 진화가 섞인 무기, 테스트 모드, 그만하기,
   실제로 기지가 무너지는 판, 버튼이 처음부터 눌림, 기록 공유 창, 무기 고르기에서 뒤로, 다시하기·처음으로 뒤의 다음 판, 화면 크기 바뀜, 움직임 줄이기.
   실행 (저장소 루트, 먼저 python build.py): python tests/over_shots.py [테마,…] [가로 세로]
   결과: dist/over/<테마>_<가로>_<경우>.png, seq_<경우>.png (등장 연출), sheet_<테마>_<가로>.png (한눈에)"""
import asyncio, io, json, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT / 'dist' / 'over'; OUT.mkdir(parents=True, exist_ok=True)
URL = (ROOT / 'next/index.html').as_uri()
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
SIZES = [(int(sys.argv[2]), int(sys.argv[3]))] if len(sys.argv) > 3 else [(390, 844), (360, 640)]
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
W1, W2 = ['blaster', 'mortar', 'tesla', 'rail', 'acid'], ['shotgun', 'laser', 'blade', 'drone', 'cloud']
MIX = dict(ws=W1, lv=[[74, 0], [62, 1], [50, -1], [71, 1], [48, -1]], d=[8.2e6, 3.1e6, 1.4e6, 5.6e6, 6.1e5], k=[1201, 344, 520, 233, 41], b=[12, 34000], n=27, t=2491, kt=2351)
RAW = dict(ws=W2, lv=[[3, -1], [1, -1], [1, -1], [2, -1], [1, -1]], d=[820, 110, 240, 90, 12], k=[9, 1, 3, 0, 0], b=[0, 0], n=1, t=41, kt=13)
BIG = dict(ws=W2, lv=[[134, 1], [121, 0], [117, 1], [120, 0], [109, 1]], d=[4.4e10, 3.1e9, 1.9e10, 5.6e8, 9.94e7], k=[10231, 9344, 7520, 5233, 2041], b=[1200, 3.4e7], n=128, t=12831, kt=35564)
B14, B41 = dict(wave=14, t=1500, kills=912, boss=9), dict(wave=41, t=3900, kills=5120, boss=30)
ALL = "Core.PACT_IDS.filter(p=>p!=='focus')"
# 이름: (판, 이전 최고 기록, 거래, 덧붙임)
CASES = {'best': (MIX, B14, ['interest', 'long'], ''), 'lose': (MIX, B41, ['interest', 'long', 'path', 'loan'], ''), 'first1': (RAW, None, [], ''), 'tie': (MIX, dict(B14, wave=27, t=2700), [], ''),
         'big': (BIG, B41, ALL + '.slice(0,8)', ''), 'focus': (MIX, B41, ['focus', 'interest'], 'S.slots[4]=null;'), 'all': (MIX, B41, ALL, ''), 'quit': (MIX, B41, ['long'], 'quit')}
def setup(c, pacts, extra, test=False):
    return f"""(()=>{{const c={json.dumps(c)};__game.start({'true' if test else 'false'},c.ws);const S=Core.S;S.wn=c.n;S.t=(S.prep?S.prep.rest:0)+c.t;S.kills=c.kt;
      S.slots.forEach((w,i)=>{{w.lv=w.hi=c.lv[i][0];if(c.lv[i][1]>=0){{w.evo=true;w.form=c.lv[i][1];w.sk={{}};}}w.dealt=c.d[i];w.kills=c.k[i];}});S.base.kills=c.b[0];S.base.dealt=c.b[1];S.dealt=c.d.reduce((a,b)=>a+b,0)+c.b[1];
      S.pacts={pacts if isinstance(pacts, str) else json.dumps(pacts)};{'' if extra == 'quit' else extra + 'S.hp=0;S.over=true;'}}})()"""
async def page(b, th, w, h, best, rm=False, z=2):
    c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=z, has_touch=True, is_mobile=True, reduced_motion='reduce' if rm else 'no-preference')
    js = f"if(!sessionStorage.x){{sessionStorage.x=1;localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');"
    if best: js += f"localStorage.setItem('shape-defense-best',JSON.stringify({json.dumps(best)}));"
    await c.add_init_script(js + '}'); g = await c.new_page(); g.errs = []
    g.on('pageerror', lambda e: g.errs.append(str(e))); g.on('console', lambda m: g.errs.append(m.text) if m.type == 'error' else None)
    await g.goto(URL); await g.wait_for_timeout(500); return c, g
FIT = """() => { const R = e => e.getBoundingClientRect(), q = s => [...document.querySelectorAll(s)], a = R(document.querySelector('#app')), m = document.querySelector('.ovm'), u = a.width / 374, W = q('.ov-w'), K = q('.ov-k'), t = R(document.querySelector('.ov-n')), n = q('.ov-n text').map(R);
  const top = [...m.querySelectorAll('button')].every(b => { const r = R(b), x = r.left + r.width / 2, y = r.top + r.height / 2; return r.bottom <= a.bottom + .5 && r.height >= 44 && b.contains(document.elementFromPoint(x, y)); });
  return { btn: top, fit: m.scrollHeight <= m.clientHeight + 1, col: W.every(w => w.scrollWidth <= w.clientWidth + 1), num: Math.min(...n.map(r => r.top)) >= a.top, at: W.every((w, k) => Math.abs(R(w).left + R(w).width / 2 - a.left - (k + .5) * a.width / 5) < 1.5),
    lip: Math.min(...K.map(k => R(k).top + R(k).height)) , mtop: R(m).top, foot: Math.max(...q('.ov-r svg g, .ov-k svg').map(e => R(e).bottom)) - R(W[0]).top, wn: q('.ov-k').length, txt: m.textContent.replace(/\\s+/g, ' ') }; }"""
async def tap(g, s, w=350): await g.tap(s); await g.wait_for_timeout(w)
async def over(g, n, test=False):
    c, best, pacts, extra = CASES[n]; await g.evaluate(setup(c, pacts, extra, test))
    if extra == 'quit': await g.wait_for_timeout(200); await tap(g, '#pauseBtn'); await tap(g, '[data-act=quit]'); await g.tap('[data-act=quitOk]')
    await g.wait_for_function("!!document.querySelector('.ovm')")
async def shots(b, th, w, h):
    im = []
    for n, (c, best, pacts, extra) in CASES.items():
        x, g = await page(b, th, w, h, best); await over(g, n); r = await g.evaluate(FIT)
        check(r['btn'], f'{th} {w} {n}: 버튼이 연출 중에도 다 보이고 바로 눌림')
        await g.wait_for_timeout(1900); r = await g.evaluate(FIT); nw = n in ('best', 'first1', 'tie', 'big')
        check(r['btn'] and r['fit'] and r['col'] and r['num'] and r['at'] and r['foot'] < 6 and not g.errs, f"{th} {w} {n}: 자리 {({k: v for k, v in r.items() if k != 'txt'})} {g.errs[:1]}")
        e = await g.evaluate("({nw:document.querySelector('#ovr').classList.contains('nw'),rb:!!document.querySelector('.ov-rb'),bo:!!document.querySelector('#ovr .tt-bo'),fell:document.querySelector('#ovr').classList.contains('fell'),n:[...document.querySelectorAll('.ov-n text')].pop().textContent,wn:String(Core.S.wn),w:document.querySelectorAll('.ov-w:not(.no)').length,ba:JSON.parse(localStorage.getItem('shape-defense-best')||'{}').wave})")
        check(e['nw'] == nw == e['rb'] and e['bo'] != nw and e['fell'] == (n != 'quit') and e['n'] == (e['wn'] if n == 'quit' else str(c['n'])) and e['w'] == (4 if n == 'focus' else 5) and e['ba'] == (c['n'] if nw else best['wave']), f'{th} {w} {n}: {e}')
        want = {'best': '이전 최고 웨이브14', 'lose': '최고 웨이브41', 'tie': '이전 최고 시간45:00', 'focus': '폐쇄된 칸'}.get(n)
        if want: check(want in r['txt'], f'{th} {w} {n}: "{want}"')
        f = OUT / f'{th}_{w}_{n}.png'; await g.screenshot(path=str(f)); im.append(Image.open(f).convert('RGB')); await x.close()
    c, g = await page(b, th, w, h, B14); await over(g, 'best', True); await g.wait_for_timeout(1900); r = await g.evaluate(FIT); f = OUT / f'{th}_{w}_test.png'; await g.screenshot(path=str(f)); im.append(Image.open(f).convert('RGB'))
    check('기록 저장 안 함' in r['txt'] and '기록 공유' not in r['txt'] and r['btn'] and r['fit'] and await g.evaluate("JSON.parse(localStorage.getItem('shape-defense-best')).wave===14&&!document.querySelector('.ov-rb')"), f'{th} {w} 테스트 모드: 기록 안 남음'); await c.close()
    s = [m.resize((w, h)) for m in im]; S = Image.new('RGB', (w * 5, h * 2)); [S.paste(m, (i % 5 * w, i // 5 * h)) for i, m in enumerate(s)]; S.save(OUT / f'sheet_{th}_{w}.png')
async def seq(b, th, n):                 # 등장 연출: 모든 움직임을 멈추고 시각을 옮겨 가며
    c, g = await page(b, th, 390, 844, CASES[n][1], z=1); await over(g, n); im = []; await g.wait_for_timeout(450)
    for t in (60, 200, 300, 380, 460, 540, 640, 760, 900, 1050, 1250, 1600):
        await g.evaluate("t=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=t})", t); await g.wait_for_timeout(40); im.append(Image.open(io.BytesIO(await g.screenshot())).convert('RGB').crop((0, 0, 390, 640)))
    S = Image.new('RGB', (390 * 6, 1280)); [S.paste(m, (i % 6 * 390, i // 6 * 640)) for i, m in enumerate(im)]; S.save(OUT / f'seq_{n}.png'); await c.close()
async def flow(b, th):
    c, g = await page(b, th, 390, 844, B14); ev = g.evaluate
    bar = lambda: ev("(document.querySelector('meta[name=\"theme-color\"]')||{}).content")
    # 실제로 기지가 무너지는 판
    await ev("(()=>{__game.start(false,['pulse','shotgun','blaster','tesla','laser']);const S=Core.S;S.wn=3;S.prep.rdy=0;S.hp=.01;})()")
    await g.wait_for_function("Core.S.enemies.length>0", timeout=15000); await ev("Core.S.enemies.forEach(e=>{e.y=Core.S.enemies.length?9999:e.y})")
    await g.wait_for_function("__game.mode==='over'", timeout=15000); await g.wait_for_timeout(60)
    check(await ev("document.querySelector('#ovr').classList.contains('fell')"), '적이 기지에 닿아 무너지면 장면이 열림'); await g.wait_for_timeout(1900)
    check(await bar() == '#10162a', '주소창 색은 밤하늘')
    check(await ev("document.getAnimations().every(a=>a.effect.getKeyframes().every(k=>Object.keys(k).every(p=>['offset','easing','composite','computedOffset','transform','opacity','strokeDashoffset'].includes(p))))"), '움직임은 transform·opacity 만 (월계 줄기만 한 번 그려짐)')
    a = await ev("(()=>{const x=document.querySelector('#ovr .tt-s');x.mark=1;return performance.now()})()")
    await tap(g, '[data-act=restart]'); check(await ev("!!document.querySelector('.wpk')&&!document.querySelector('#ovr').hidden"), '다시하기: 무기 고르기 뒤에 장면이 남음'); await g.screenshot(path=str(OUT / f'{th}_pick.png'))
    await tap(g, '[data-act=pickBack]'); check(await ev("!!document.querySelector('.ovm')&&!document.querySelector('.ovm.in')&&document.querySelector('#ovr .tt-s').mark===1"), '뒤로: 장면을 다시 만들지 않고 연출도 되풀이 안 함')
    await g.wait_for_timeout(300); await tap(g, '[data-act=share]', 450); r = await ev("(()=>{const t=document.querySelector('#toast'),r=t.getBoundingClientRect();return {t:t.textContent,on:t.classList.contains('show')&&r.top>=0&&r.bottom<200}})()")
    check('저장했습니다' in r['t'] and r['on'], f'기록 공유: 알림이 장면 위에 보임 {r}'); await g.screenshot(path=str(OUT / f'{th}_saved.png'))
    await ev("(()=>{const o=document.createElement.bind(document);document.createElement=t=>{const e=o(t);if(t==='a')Object.defineProperty(e,'click',{value:()=>{throw 1}});return e;}})()")   # 내려받기를 못 하는 화면: 이미지 창이 뜬다
    await tap(g, '[data-act=share]', 500); check(await ev("!!document.querySelector('.sharev img')&&!document.querySelector('#ovr').hidden"), '기록 공유: 이미지 창'); await g.screenshot(path=str(OUT / f'{th}_share.png'))
    await tap(g, '[data-act=shareClose]'); check(await ev("!!document.querySelector('.ovm')&&document.querySelector('#ovr .tt-s').mark===1"), '이미지 창을 닫으면 그대로')
    await g.set_viewport_size({'width': 360, 'height': 700}); await g.wait_for_timeout(300); r = await ev(FIT); check(r['btn'] and r['fit'] and r['at'] and r['foot'] < 6, f'크기를 바꿔도 자리 맞음')
    await g.set_viewport_size({'width': 390, 'height': 844}); await g.wait_for_timeout(300)
    for s in ('restart', 'pickRnd', 'pickGo'): await tap(g, f'[data-act={s}]', 150)
    await g.wait_for_timeout(700); check(await ev("__game.mode==='play'&&document.querySelector('#ovr').hidden&&!document.querySelector('#ovr').firstChild&&document.querySelector('#overlay').hidden&&Core.S.wn<=1&&!Core.S.over") and await bar() != '#10162a', '다시하기: 다음 판이 시작되고 장면은 비워짐')
    await ev("(()=>{const S=Core.S;S.hp=0;S.over=true})()"); await g.wait_for_timeout(1500); check(await ev("document.querySelector('#ovr').classList.contains('in')&&!!document.querySelector('.ovm')"), '다음 판이 끝나면 다시 열림')
    await tap(g, '[data-act=home]', 700); check(await ev("!!__ttl.s&&!!document.querySelector('.modal.start')&&document.querySelector('#ovr').hidden&&!document.querySelector('#ovr').firstChild"), '처음으로: 첫 화면'); await g.screenshot(path=str(OUT / f'{th}_home.png'))
    check(not g.errs, f'페이지 오류 없음 {g.errs[:2]}'); await c.close()
    # 손가락이 닿아 있는 채로 끝나면 떼는 것이 버튼을 누르지 않는다
    c, g = await page(b, th, 390, 844, B14); await g.evaluate(setup(MIX, [], '')
        .replace('S.hp=0;S.over=true;', 'setTimeout(()=>{S.hp=0;S.over=true},300);')); box = {'x': 100, 'y': 800}
    cdp = await c.new_cdp_session(g); await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [box]}); await g.wait_for_timeout(700)
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await g.wait_for_timeout(300)
    check(await g.evaluate("__game.mode==='over'&&!!document.querySelector('.ovm')"), '끝나는 순간 닿아 있던 손가락을 떼도 버튼이 안 눌림'); await c.close()
    c, g = await page(b, th, 390, 844, B41, rm=True); await over(g, 'lose'); await g.wait_for_timeout(300); a = await g.screenshot(); await g.wait_for_timeout(700); z = await g.screenshot(path=str(OUT / 'rm.png')); check(a == z, '움직임 줄이기: 처음부터 멈춘 그림'); await c.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS:
            for w, h in SIZES: await shots(b, th, w, h)
        for n in ('lose', 'best'): await seq(b, THS[0], n)
        await flow(b, THS[0]); await b.close()
asyncio.run(main())
print('실패 ' + str(len(fails)) if fails else '모두 통과'); sys.exit(1 if fails else 0)
