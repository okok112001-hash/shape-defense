"""스킬 창 캡처 (T15g). python tests/skill_shots.py <base 또는 후보 이름> [테마,..] [dsf] [장면들]   (먼저 python build.py)
   base 는 지금 게임 그대로. 후보 X 는 CAND_DIR(기본 dist/t15g) 의 common.css + cand_X.css, cand_X.js + common.js 를 페이지에 넣는다
   (T15g 후보 방식: common.js 가 MutationObserver 로 .modal.skm 을 다시 그림).
   결과: dist/skill/<후보>_<테마>_<가로>_<장면>.png 와 _crop.png (창만), 창 높이가 화면에 드는지 줄로 찍음
   장면: a 찍은 칸·찍을 수 있는 칸·잠긴 칸·궁극이 다 보이는 상태(레이저), b 막 진화(펄스, 포인트 3), c 다 찍음에 가까움(전격기, 포인트 0),
   d 잠긴 궁극을 고름(설명 칸 잠김), e 다 찍은 궁극을 고름(설명 칸 최대), f 가장 긴 줄 이름(전격기 '떠돌이 번개', 세 줄 모두 찍음)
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
      'f': (3, 'tesla', 100, 20, [[4, 1, 0], [2, 0, 0], [5, 5, 1]], '2:0')}

async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=DSF, has_touch=True, is_mobile=True,
                            reduced_motion='reduce' if RM else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}')")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'index.html').as_uri()); await pg.wait_for_timeout(600)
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
      for (const k in sc){if(k==='d'||k==='e')continue;const [i,t,lv,skp,sk]=sc[k];const w=S.slots[i];w.type=t;w.evo=true;w.lv=lv;w.hi=lv;w.skp=skp;w.sk=sk.map(r=>r.slice());w.parts=[P('dmg',2),P('crit',1),null];w.augs=[];}
      S.slots.forEach(w=>Core.dirty(w));S.invDirty=true;S.slotDirty=true;}""", {k: v for k, v in SC.items()})
    await pg.wait_for_timeout(2600)
    await pg.tap('#fieldWrap', position={'x': 30, 'y': 30}); await pg.wait_for_timeout(200)
    for sc in SCENES:
        k, _, _, _, _, sel = SC[sc]
        await pg.tap('#forgeBtn'); await pg.wait_for_timeout(300)
        if await ev("!!Core.S.pendingAug"): await ev("Core.S.pendingAug=null")
        await pg.tap(f'[data-fw="{k}"]'); await pg.wait_for_timeout(250)
        await pg.tap('[data-act=skOpen]'); await pg.wait_for_timeout(700)
        if sel:
            await pg.tap(f'[data-sk="{sel}"]'); await pg.wait_for_timeout(400)
        await pg.wait_for_timeout(int(os.environ.get('WAIT', '300')))
        await pg.screenshot(path=os.path.join(OUT, f'{CAND}_{TH}_{VW}_{sc}.png'))
        r = await ev("(()=>{const m=document.querySelector('.modal.skm').getBoundingClientRect();return [m.x,m.y,m.width,m.height]})()")
        await pg.screenshot(path=os.path.join(OUT, f'{CAND}_{TH}_{VW}_{sc}_crop.png'), clip={'x': r[0], 'y': r[1], 'width': r[2], 'height': r[3]})
        ov = await ev("(()=>{const m=document.querySelector('.modal.skm');return [m.scrollHeight,m.clientHeight,innerHeight,Math.round(m.getBoundingClientRect().bottom)]})()")
        print(TH, sc, 'modal scrollH/clientH/innerH/bottom', ov)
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
