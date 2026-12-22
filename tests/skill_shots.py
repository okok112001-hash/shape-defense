"""스킬 창 캡처 (T15g). python tests/skill_shots.py <base 또는 후보 이름> [테마,..] [dsf] [장면들]   (먼저 python build.py)
   base 는 지금 게임 그대로. 후보 X 는 CAND_DIR(기본 dist/t15g) 의 common.css + cand_X.css, cand_X.js + common.js 를 페이지에 넣는다
   (T15g 후보 방식: common.js 가 MutationObserver 로 .modal.skm 을 다시 그림).
   결과: dist/skill/<후보>_<테마>_<가로>_<장면>.png 와 _crop.png (창만), 창 높이가 화면에 드는지 줄로 찍음
   장면: a 찍은 칸·찍을 수 있는 칸·잠긴 칸·궁극이 다 보이는 상태(레이저), b 막 진화(펄스, 포인트 3), c 다 찍음에 가까움(전격기, 포인트 0),
   d 잠긴 궁극을 고름(설명 칸 잠김), e 다 찍은 궁극을 고름(설명 칸 최대), f 가장 긴 줄 이름(전격기 '떠돌이 번개', 세 줄 모두 찍음),
   (T37: 창은 첫 화면(가지만)으로 열리고, 장면은 그 노드의 가지 화면으로 들어가 찍는다. w~z 는 첫 화면)
   g~j T33a 시험용 나무(가지 5개·깊이 5·택일 고름 / 가지 3개 택일 고르기 전 / 고른 뒤 / 택일 확인 창), k·l 블래스터 나무(T33e, 택일 고른 뒤 / 택일 확인 창), m 산탄포, n 레이저, o·p 펄스 나무(T33h, 택일 고른 뒤 / 확인 창), q·r 박격포 나무(T33i), s·t 전격기 나무(T33j)
   VW, VH 환경 변수로 화면 크기 (기본 390x760), RM=1 움직임 줄이기"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.join(ROOT, os.environ.get('CAND_DIR', os.path.join('dist', 't15g')))
CAND = sys.argv[1] if len(sys.argv) > 1 else 'base'
THS = (sys.argv[2] if len(sys.argv) > 2 else 'paper,navy,sand').split(',')
DSF = float(sys.argv[3]) if len(sys.argv) > 3 else 2
SCENES = (sys.argv[4] if len(sys.argv) > 4 else 'abc')
OUT = os.path.join(ROOT, 'dist', 'skill'); os.makedirs(OUT, exist_ok=True)
VW, VH = int(os.environ.get('VW', 390)), int(os.environ.get('VH', 760))
RM = os.environ.get('RM') == '1'
# 장면: 칸, 무기, 강화, 포인트, 찍은 랭크, 고른 노드
SC = {'a': (0, 'laser', 75, 15, [[5, 5, 1], [1, 0, 0], [0, 0, 0]], '1:0'),
      'b': (1, 'pulse', 15, 3, [[0, 0, 0], [0, 0, 0], [0, 0, 0]], None),
      'c': (2, 'tesla', 100, 20, [[5, 5, 1], [5, 2, 0], [0, 0, 0]], '1:1'),
      'd': (0, 'laser', 75, 15, [[5, 5, 1], [1, 0, 0], [0, 0, 0]], '1:2'),
      'e': (0, 'laser', 75, 15, [[5, 5, 1], [1, 0, 0], [0, 0, 0]], '0:2'),
      'f': (3, 'tesla', 100, 20, [[4, 1, 0], [2, 0, 0], [5, 5, 1]], '2:0'),
      # T33a 시험용 나무 (실제 무기 나무가 아님. 화면 모양 확인용): g 가지 5개·깊이 5·갈라짐·택일 고름, h 가지 3개·택일 고르기 전, i 택일 고른 뒤, j 택일 확인 창
      'g': (4, 'acid', 100, 20, {'gatling': 3, 'heatw': 1, 'stick': 2, 'pfspread': 3, 'turret': 2, 'drone': 1, 'slugb': 1, 'mineb': 2, 'quickm': 3}, 'drone', 'g'),
      'h': (4, 'acid', 60, 12, {'holdb': 3, 'lens': 3, 'meltb': 2}, 'always', 'h'),
      'i': (4, 'acid', 80, 16, {'holdb': 3, 'lens': 3, 'prismb': 2, 'meltb': 2, 'ember': 1}, 'always', 'h'),
      'j': (4, 'acid', 60, 12, {'holdb': 3, 'lens': 3, 'meltb': 2}, 'prismb', 'h', 'ask'),
      # T33e 블래스터 나무 (실제 나무, live = 나무를 바꾸지 않고 그 칸에 무기만 놓음): k 택일 고른 뒤 세 가지에 찍음, l 택일 확인 창
      'k': (4, 'blaster', 100, 20, {'gatling': 3, 'spray': 1, 'heatw': 1, 'turret': 3, 'twinturr': 1, 'stick': 3, 'pfspread': 2}, 'uboom', 'live'),
      'l': (4, 'blaster', 100, 20, {'gatling': 3, 'spray': 1, 'turret': 3, 'twinturr': 1}, 'volley', 'live', 'ask'),
      # T33f 산탄포 나무: m 세 가지에 찍음
      'm': (4, 'shotgun', 100, 20, {'slugb': 3, 'twoshot': 1, 'homer': 1, 'flameb': 3, 'sea': 2, 'mineb': 3, 'quickm': 2}, 'chainm', 'live'),
      # T33g 레이저 나무: n 네 가지에 찍음 (가지 4개)
      'n': (4, 'laser', 100, 20, {'holdb': 3, 'lens': 2, 'always': 1, 'prismb': 3, 'mirror': 2, 'meltb': 3, 'frostb': 3}, 'frostsp', 'live'),
      # T33h 펄스 나무: o 택일 둘 고른 뒤 네 가지에 찍음, p 택일 확인 창
      'o': (4, 'pulse', 100, 20, {'novab': 3, 'echo': 2, 'afterg': 1, 'orbb': 1, 'fieldb': 3, 'well': 2, 'antigrav': 1, 'buffer': 3}, 'guard', 'live'),
      'p': (4, 'pulse', 100, 20, {'novab': 3, 'echo': 2, 'fieldb': 3, 'well': 2}, 'collapse', 'live', 'ask'),
      # T33i 박격포 나무: q 택일 둘 고른 뒤 네 가지에 찍음, r 택일 확인 창
      'q': (4, 'mortar', 100, 20, {'nukeb': 3, 'shockw': 2, 'fallout': 1, 'carpet': 3, 'missile': 3, 'crackb': 3, 'aftersh': 2}, 'mirv', 'live'),
      'r': (4, 'mortar', 100, 20, {'crackb': 3, 'aftersh': 2, 'nukeb': 3}, 'delayf', 'live', 'ask'),
      # T33j 전격기 나무: s 택일 고른 뒤 네 가지에 찍음, t 택일 확인 창
      's': (4, 'tesla', 100, 20, {'thunderb': 3, 'chainb': 3, 'multid': 2, 'stepup': 1, 'arcb': 1, 'ballb': 3, 'spark': 2, 'devour': 1}, 'longarc', 'live'),
      't': (4, 'tesla', 100, 20, {'ballb': 3, 'spark': 2, 'chainb': 3}, 'twinball', 'live', 'ask'),
      # T33l 산성 분사기 나무: u 네 가지에 찍음 (왕수 고름)
      'u': (4, 'acid', 100, 20, {'strongac': 3, 'dsvb': 2, 'wangsu': 1, 'rainb': 3, 'stickac': 3, 'expose': 1, 'blob': 3}, 'wangsu', 'live'),
      # T33k 저격포 나무: v 네 가지에 찍음 (표지기 가지 고름)
      'v': (4, 'rail', 100, 20, {'overkill': 3, 'relay': 2, 'streak': 1, 'laserm': 3, 'markv': 2, 'burst': 3, 'beacon': 3}, 'bwatch', 'live'),
      # T37 첫 화면(가지만): w 펄스(가지 5, 오각형), x 블래스터(가지 3, 삼각형), y 레이저(가지 4, 마름모), z 막 진화한 산성(포인트 3, 모든 가지가 숨 쉼)
      'w': (4, 'pulse', 100, 20, {'novab': 3, 'echo': 2, 'afterg': 1, 'orbb': 1, 'fieldb': 3, 'well': 2, 'antigrav': 1, 'buffer': 3}, 'well', 'live', 'ov'),
      'x': (4, 'blaster', 100, 16, {'gatling': 3, 'spray': 1, 'heatw': 1, 'turret': 3, 'twinturr': 1}, None, 'live', 'ov'),
      'y': (4, 'laser', 100, 20, {'holdb': 3, 'lens': 2, 'always': 1, 'prismb': 3, 'mirror': 2, 'meltb': 3, 'frostb': 3}, 'mirror', 'live', 'ov'),
      'z': (4, 'acid', 15, 3, {}, None, 'live', 'ov'),
      # T37 갈라지는 가지(2열) 화면: A 펄스 특이점, 택일 고르기 전
      'A': (4, 'pulse', 100, 20, {'novab': 3, 'echo': 2, 'fieldb': 3, 'well': 2}, 'collapse', 'live')}
TREES = """window.__trees={
  g: Core.TREE([Core.LINE('탄막', [Core.SN('gatling', 3), Core.SN('heatw', 2), Core.SN('spray', 1, 3)]),
    Core.LINE('빛살', [Core.SN('stick', 2), Core.SN('pfspread', 3), Core.SN('uboom', 1, 3, {alt: 'a'}), Core.SN('turret', 2, 1, {par: 'pfspread', alt: 'a'}), Core.SN('drone', 3), Core.SN('twinturr', 1, 3)]),
    Core.LINE('강타', [Core.SN('slugb', 3), Core.SN('twoshot', 1, 2)]), Core.LINE('용의 숨결', [Core.SN('flameb', 3)]),
    Core.LINE('함정', [Core.SN('mineb', 2), Core.SN('quickm', 3), Core.SN('chainm', 1, 2)])]),
  h: Core.TREE([Core.LINE('끈질긴 빛', [Core.SN('holdb', 3), Core.SN('lens', 3), Core.SN('always', 1, 3, {alt: 'x'}), Core.SN('prismb', 3, 1, {par: 'lens', alt: 'x'}), Core.SN('mirror', 2)]),
    Core.LINE('달군 바닥', [Core.SN('meltb', 2), Core.SN('ember', 3), Core.SN('vanish', 1, 3)]),
    Core.LINE('대폭발', [Core.SN('novab', 3), Core.SN('afterg', 2)])])};"""

async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=DSF, has_touch=True, is_mobile=True,
                            reduced_motion='reduce' if RM else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}')")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    if CAND != 'base':
        css = open(os.path.join(HERE, 'common.css'), encoding='utf-8').read()
        cp = os.path.join(HERE, f'cand_{CAND}.css')
        if os.path.exists(cp): css += open(cp, encoding='utf-8').read()
        await pg.add_style_tag(content=css)
        await pg.evaluate(f"window.T15G_CAND={CAND!r}")
        jp = os.path.join(HERE, f'cand_{CAND}.js')
        if os.path.exists(jp): await pg.add_script_tag(content=open(jp, encoding='utf-8').read())
        await pg.add_script_tag(content=open(os.path.join(HERE, 'common.js'), encoding='utf-8').read())
    await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
    ev = pg.evaluate
    import json
    await ev("""(sc)=>{const S=Core.S,wv=S.wave;S.cheat.god=true;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;S.enemies=[];S.gold=1e6;S.shards=20000;
      const P=(id,g)=>({kind:'p',id,g});
      for (const k in sc){if(k==='d'||k==='e'||sc[k][6])continue;const [i,t,lv,skp,sk]=sc[k];const w=S.slots[i];w.type=t;w.evo=true;w.lv=lv;w.hi=lv;w.skp=skp;Core.skLines(w,sk);w.parts=[P('heat',2),P('lone',1),null];w.augs=[];}
      S.slots.forEach(w=>Core.dirty(w));S.invDirty=true;S.slotDirty=true;}""", {k: v for k, v in SC.items()})
    await ev(TREES)
    await pg.wait_for_timeout(2600)
    await pg.tap('#fieldWrap', position={'x': 30, 'y': 30}); await pg.wait_for_timeout(200)
    for sc in SCENES:
        k, ty, lv, skp, sk, sel = SC[sc][:6]
        tr = SC[sc][6] if len(SC[sc]) > 6 else None
        if tr:   # 시험용 나무를 그 무기 종류에 넣는다
            await ev("""([k,ty,lv,skp,sk,tr])=>{const S=Core.S;if(tr!=='live')Core.SKILLS[ty]=window.__trees[tr];const w=S.slots[k];w.type=ty;w.evo=true;w.lv=lv;w.hi=lv;w.skp=skp;w.sk=Object.assign({},sk);w.augs=[];Core.dirty(w);S.slotDirty=true;}""", [k, ty, lv, skp, sk, tr])
            await pg.wait_for_timeout(300)
        if sel and ':' in sel:
            l, t = sel.split(':'); sel = await ev(f"Core.SKILLS[{ty!r}].br[{l}].ids[{t}]")
        await pg.tap('#forgeBtn'); await pg.wait_for_timeout(300)
        if await ev("!!Core.S.pendingAug"): await ev("Core.S.pendingAug=null")
        await pg.tap(f'[data-fw="{k}"]'); await pg.wait_for_timeout(250)
        await pg.tap('[data-act=skOpen]'); await pg.wait_for_timeout(700)
        ov = len(SC[sc]) > 7 and SC[sc][7] == 'ov'
        if not ov:   # T37: 첫 화면에서 그 노드의 가지로 (고른 노드가 없으면 첫 가지)
            bi = await ev(f"Core.SKILLS[{ty!r}].by[{sel!r}].br") if sel else 0
            await pg.tap(f'[data-skc="{bi}"]'); await pg.wait_for_timeout(250)
            if await ev("!!document.querySelector('[data-act=skGo]')"): await pg.tap('[data-act=skGo]'); await pg.wait_for_timeout(400)
        if sel and ov:   # 첫 화면에서 그 노드의 가지 칸을 눌러 소개를 띄움
            bi = await ev(f"Core.SKILLS[{ty!r}].by[{sel!r}].br")
            await pg.tap(f'[data-skc="{bi}"]'); await pg.wait_for_timeout(400)
        elif sel:
            await pg.tap(f'[data-sk="{sel}"]'); await pg.wait_for_timeout(400)
        if len(SC[sc]) > 7 and SC[sc][7] == 'ask':
            await pg.tap('[data-act=skUp]'); await pg.wait_for_timeout(400)
        await pg.wait_for_timeout(int(os.environ.get('WAIT', '300')))
        await pg.screenshot(path=os.path.join(OUT, f'{CAND}_{TH}_{VW}_{sc}.png'))
        r = await ev("(()=>{const m=document.querySelector('.modal.skm').getBoundingClientRect();return [m.x,m.y,m.width,m.height]})()")
        await pg.screenshot(path=os.path.join(OUT, f'{CAND}_{TH}_{VW}_{sc}_crop.png'), clip={'x': r[0], 'y': r[1], 'width': r[2], 'height': r[3]})
        ov = await ev("(()=>{const m=document.querySelector('.modal.skm');return [m.scrollHeight,m.clientHeight,innerHeight,Math.round(m.getBoundingClientRect().bottom)]})()")
        print(TH, sc, 'modal scrollH/clientH/innerH/bottom', ov)
        if await ev("!!document.querySelector('[data-act=skAltNo]')"): await pg.tap('[data-act=skAltNo]'); await pg.wait_for_timeout(250)
        await pg.tap('[data-act=skClose]'); await pg.wait_for_timeout(250)
        await pg.tap('[data-act=wclose]'); await pg.wait_for_timeout(250)
    print(TH, 'errors', errs[:3])
    await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS: await run(b, TH)
        await b.close()
asyncio.run(main())
