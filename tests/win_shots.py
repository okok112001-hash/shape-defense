"""게임의 모든 창을 한 번씩 띄워 찍고, 창 규칙(CLAUDE.md '창 규칙', T73g)을 표로 보고 검사한다.
   표: 창마다 제목, 아래 버튼(차례·폭·모양), 바깥을 누르면 닫히는지. 규칙 검사는 묻는 창·수량 고르기·승급·골동품 창·금고 결과(ASK)에만 하고 나머지는 표로만 본다.
   실행 (저장소 루트, 먼저 python build.py): python tests/win_shots.py [테마,…=paper] [가로 세로=390 844] [only=이름,…] [html=다른 빌드의 index.html] [out=폴더 이름] [norule]
   결과: dist/win/<폴더=now>/<테마>_<가로>x<세로>_<이름>.png, 한눈에 보는 그림 <테마>_<가로>x<세로>_sheet.png, 표 <테마>_<가로>x<세로>.txt. 실패하면 FAIL 줄과 종료 코드 1
   새 창을 만들면 WINS 에 한 줄, 묻는 창이면 ASK 에도 이름을 더한다."""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
O = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a); A = [a for a in sys.argv[1:] if '=' not in a and a != 'norule']; RULE = 'norule' not in sys.argv
THS = (A[0] if A else 'paper').split(','); VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (390, 844)
URL = pathlib.Path(O.get('html') or os.path.join(ROOT, 'next', 'index.html')).resolve().as_uri()
OUT = os.path.join(ROOT, 'dist', 'win', O.get('out', 'now')); os.makedirs(OUT, exist_ok=True)
ONLY = [x for x in O.get('only', '').split(',') if x]
fails = []
def check(ok, m):
    if not ok: fails.append(m); print('FAIL ' + m)

SETUP = """()=>{const S=Core.S,p=(id,g)=>({kind:'p',id,g}),it=(id,n=1)=>({kind:'i',id,g:2,n});
  S.cheat.god=true;S.cheat.gold=false;S.cheat.succ=true;S.chOff=null;S.pendingAug=null;S.pendingPact=null;S.augQ=null;S.fcP=0;S.crP=null;S.mc=null;
  [['blaster',34],['laser',47],['rail',50],['acid',22],['tesla',41]].forEach(([t,l],k)=>{const w=Core.newWeapon(t);w.lv=w.hi=l;S.slots[k]=w});
  S.slots[1].parts=[p('ember',1),p('light',0),p('frost',2)];S.base.parts[0]=p('wire',1);
  S.pacts=['interest','long'];S.bank=1200;S.gold=2450;S.prep.up=0;if(S.shop)S.shop.seen=0;
  S.inv.fill(null);S.inv[0]=p('ember',2);S.inv[1]=p('light',0);S.inv[2]=p('stun',1);S.inv[3]=p('wire',2);S.inv[4]=it('pouch',18);S.inv[5]=it('pbox',7);S.inv[6]=it('wanted');S.inv[7]=it('stone',8);S.inv[8]=it('jar');S.inv[9]=it('lamp');S.inv[10]=it('twin');
  for(const w of S.slots)Core.dirty(w);Core.bdirty();S.invDirty=S.slotDirty=true}"""
# 이름: (여는 차례, 창). 차례의 글은 '!' 로 시작하면 실행할 코드, 수는 기다리는 ms, 나머지는 누를 곳
def P(*a): return ['#pauseBtn', *a]
def I(i, *a): return [f'[data-inv="{i}"]', *a]
FG = ['[data-act=forge]']
def T(js, *a): return ['!document.querySelector("[data-act=testOpen]").click()', '!' + js, '!document.querySelector("[data-act=testClose]").click()', 1500, *a]   # 스스로 뜨는 창: 테스트 창을 여닫아 다시 그리게 한다
WINS = [
    ('pause', P()), ('quit', P('[data-act=quit]')), ('restart', P('[data-act=restart]')), ('tut', P('[data-act=help]', '[data-act=tutPlay]')),
    ('opts', P('[data-act=opts]')), ('theme', P('[data-act=theme]')), ('help', P('[data-act=help]')), ('helppg', P('[data-act=help]', '[data-hp="1"]')),
    ('ask', ['#prepBar [data-act=prepGo]']), ('ask1', ['!Core.S.inv.fill(null);Core.S.prep.up=1;Core.S.invDirty=true', '#prepBar [data-act=prepGo]']),
    ('prom', I(0, '[data-act=promote]')), ('promsh', ['!Core.S.inv[7].n=1;Core.S.invDirty=true', *I(0, '[data-act=promote]')]), ('promli', I(7, '[data-slot="1"]')), ('promlic', I(7, '[data-slot="1"]', '[data-prm]')),
    ('shop', ['[data-act=shop]']), ('shopq', ['!Core.S.shop.it[3]={k:"i",id:"stone",price:150,n:5}', '[data-act=shop]', '[data-shb="3"]']), ('pouch', I(4, '[data-act=useItem]')), ('pbox', I(5, '[data-act=useItem]')),
    ('boxres', I(5, '[data-act=useItem]', '[data-act=pouchOk]', 4000)),
    ('bank', ['[data-act=bankOpen]', 700]), ('want', I(6, '[data-act=useItem]')), ('jar', I(8, '[data-act=useItem]')), ('lamp', I(9, '[data-act=useItem]')), ('twin', I(10, '[data-act=useItem]')),
    ('see', ['!Core.S.flr=2;Core.S.slotDirty=true;Core.S.wd="ghost"', 300, '#prepBar .wr-ft']),
    ('forge', FG + ['[data-fw="1"]']), ('forgeb', FG + ['[data-ft=b]']), ('forgem', FG + ['[data-ft=m]']), ('part', FG + ['[data-fw="1"]', '[data-wpart="0"]', '.pt-l .prow']), ('partin', I(0, '[data-slot="1"]')),
    ('swap', FG + ['[data-fw="1"]', '[data-act=swOpen]', '[data-swt]']), ('evo', FG + ['[data-fw="2"]', '[data-act=evoOpen]']),
    ('skill', ['!Core.S.gold=9e3;Core.evolve(2,0);Core.S.slotDirty=true', *FG, '[data-fw="2"]', '[data-act=skOpen]', 400]),
    ('barter', ['!Core.test.merchant("barter")', 500, '[data-act=mcOpen]']), ('black', ['!Core.S.wn=12;Core.test.merchant("black")', 500, '[data-act=mcOpen]']), ('smith', ['!Core.test.merchant("smith")', 500, '[data-act=mcOpen]']), ('antique', ['!Core.test.merchant("antique")', 500, '[data-act=mcOpen]']),
    ('aug', T('Core.S.pendingAug={slot:0,lv:30,options:[{id:"a_dmg",g:1},{id:"a_crit",g:2},{id:"a_mob",g:0}]}')), ('augset', T('Core.S.pendingAug={slot:0,lv:30,options:[{id:"a_dmg",g:1},{id:"a_crit",g:2},{id:"a_mob",g:0}]}', '.agp .aug', 500)), ('augskip', T('Core.S.pendingAug={slot:0,lv:30,options:[{id:"a_dmg",g:1},{id:"a_crit",g:2},{id:"a_mob",g:0}]}', '[data-act=skipAug]', 500)),
    ('pact', T('Core.S.pendingPact=["interest","loan"]')), ('pactno', T('Core.S.pendingPact=["interest","loan"]', '[data-act=pactSkip]', 500)),
    ('pactview', ['#pactMark']), ('focus', T('Core.S.fcP=1')), ('draft', T('Core.S.crP={g:2,ids:["ember","frost"]}')),
    ('over', P('[data-act=quit]', '[data-act=quitOk]', 2300)), ('share', P('[data-act=quit]', '[data-act=quitOk]', 2300, '!delete HTMLAnchorElement.prototype.download', '[data-act=share]', 900)),
]
# 규칙을 검사하는 창: 이름 → 하려던 일의 모양 (p 강조색으로 칠함, d 붉은 테두리), 바깥을 누른 뒤 남는 창
ASK = {'quit': ('d', '.pausem'), 'restart': ('d', '.pausem'), 'tut': ('p', '.pausem'), 'augskip': ('d', '.agp'), 'ask': ('p', None), 'ask1': ('p', None), 'prom': ('p', None), 'promsh': ('p', None), 'promlic': ('p', '.prm .plist'),
       'shopq': ('p', '.modal.shop'), 'pouch': ('p', None), 'pbox': ('p', None), 'boxres': ('p', None), 'jar': ('p', None), 'lamp': ('p', None), 'twin': ('p', None)}
INFO = """()=>{const o=document.querySelector('#overlay');if(o.hidden)return null;
  const q=o.querySelector('.shq .qty-c, .skask')||o.firstElementChild,box=q.getBoundingClientRect(),vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
  const t=[...q.querySelectorAll('h2,.wm-head .nm,.qty-h b,.ask-msg')].find(vis),tr=t&&t.getBoundingClientRect();
  const kind=(e)=>{const c=e.classList;return e.disabled||c.contains('off')?'off':c.contains('danger')?'d':c.contains('primary')||c.contains('pv-ok')?'p':c.contains('ember')?'e':'n'};
  const x=[...q.querySelectorAll('.x')].find(vis);
  const bs=[...q.querySelectorAll('[data-act]')].filter(e=>vis(e)&&!e.matches('.x,.mst *,.orow')).map(e=>{const r=e.getBoundingClientRect();return {t:e.innerText.replace(/\\s+/g,' ').trim(),k:kind(e),x:r.x,y:r.y,w:r.width,h:r.height,a:e.dataset.act}});
  return {title:t?t.innerText.replace(/\\s+/g,' ').trim():'',tx:tr?Math.round(tr.x-box.x):null,ty:tr?Math.round(tr.y-box.y):null,fs:t?getComputedStyle(t).fontSize:'',al:t?getComputedStyle(t).textAlign:'',
    box:[box.x,box.y,box.width,box.height].map(Math.round),x:x?x.innerText.trim():'',bs,over:[q.scrollHeight-q.clientHeight,q.scrollWidth-q.clientWidth],html:o.firstElementChild.className}}"""

async def one(b, th, name, seq, tab, fs):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
    pg = await c.new_page(); errs = []; ev = pg.evaluate; wait = pg.wait_for_timeout
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(URL); await wait(500); real = name in ('over', 'share')   # 기록 공유는 테스트 게임에 없음
    if real: await pg.tap('[data-act=start]')
    else: await pg.tap('[data-act=opts]'); await pg.tap('[data-act=testStart]')
    await wait(300); await pg.tap('[data-act=pickRnd]'); await pg.tap('[data-act=pickGo]'); await wait(500)
    if not real:
        await ev("()=>{Core.S.wn=11;Core.S.wave.n=11;Core.S.prep.rdy=0;Core.S.cheat.god=true;Core.test.endWave()}"); await pg.wait_for_function("Core.S.prep.phase==='rest'"); await wait(2700)
        await ev(SETUP); await wait(350)
    for s in seq:
        if isinstance(s, int): await wait(s)
        elif s[0] == '!': await ev('()=>{' + s[1:] + '}'); await wait(150)
        else:
            try: await pg.locator(s).first.tap(timeout=2500)
            except Exception as e: check(False, f'{th} {name}: 누를 곳 없음 {s} {str(e)[:90]!r}'); break
            await wait(420)
    f = os.path.join(OUT, f'{th}_{VW}x{VH}_{name}.png'); await pg.screenshot(path=f); fs.append((name, f))
    r = await ev(INFO); g = await ev("Core.S.gold+'/'+Core.S.inv.map(o=>o&&(o.id+(o.n||'')+o.g)).join()+Core.S.over")
    if not r: check(False, f'{th} {name}: 창이 안 뜸'); await c.close(); return
    await pg.touchscreen.tap(4, VH / 2); await wait(450)
    z = await ev(INFO); out = '닫힘' if not z else '그대로' if z['html'].split(' ')[:3] == r['html'].split(' ')[:3] and z['title'] == r['title'] and len(z['bs']) == len(r['bs']) else '앞 창'
    bs = r['bs']; row = [x for x in bs if abs(x['y'] - bs[-1]['y']) < 6] if bs else []
    tab.append(f"{name:9} 제목 {r['title'][:16] or '-':16} ({r['tx']},{r['ty']} {r['fs']} {r['al']}) 위 {r['x'] or '-':3} 아래 " + ' | '.join(f"{x['t'][:14]}[{x['k']} {round(x['w'])}x{round(x['h'])}]" for x in (row if len(row) > 1 else bs[-3:])) + f"  바깥 {out}  창 {r['box']} 넘침 {r['over']}")
    if RULE and name in ASK:
        k, left = ASK[name]
        check(len(row) == 2 and row[0]['k'] == 'n' and row[0]['x'] < row[1]['x'] and (row[1]['k'] == k or row[1]['k'] == 'off' and name in ('promsh', 'lamp', 'twin', 'boxres')), f"{th} {name}: 왼쪽 그만두기, 오른쪽 하려던 일 {[(x['t'], x['k']) for x in row]}")
        check(len(row) == 2 and 1.5 < row[1]['w'] / row[0]['w'] < 1.9 and row[0]['h'] == row[1]['h'] >= 44, f"{th} {name}: 버튼 폭 1 : 1.7, 높이 44 이상 {[(round(x['w']), x['h']) for x in row]}")
        check(r['al'] in ('start', 'left') and r['ty'] is not None and r['ty'] < 40, f"{th} {name}: 제목은 왼쪽 위 {r['al']} {r['ty']}")
        check(r['over'][0] <= 1 and r['over'][1] <= 1 and r['box'][1] >= 0 and r['box'][1] + r['box'][3] <= VH, f"{th} {name}: 화면 안에 다 보임 {r['box']} {r['over']}")
        check(out == ('앞 창' if left else '닫힘') and (not left or await ev(f"!!document.querySelector('{left}')")), f'{th} {name}: 바깥을 누르면 그 창만 닫힘 ({out})')
        check(g == await ev("Core.S.gold+'/'+Core.S.inv.map(o=>o&&(o.id+(o.n||'')+o.g)).join()+Core.S.over"), f'{th} {name}: 바깥을 눌러 닫아도 잃는 것 없음')
    check(not errs, f'{th} {name}: 페이지 오류 {errs[:2]}'); await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS:
            tab, fs = [], []
            sem = asyncio.Semaphore(4)
            async def go(name, seq):
                async with sem:
                    try: await one(b, th, name, seq, tab, fs)
                    except Exception as e: check(False, f'{th} {name}: {str(e)[:200]!r}')
            await asyncio.gather(*[go(n, q) for n, q in WINS if not ONLY or n in ONLY])
            od = [n for n, _ in WINS]; fs.sort(key=lambda x: od.index(x[0])); tab.sort(key=lambda x: od.index(x.split(' ')[0]))
            print(f'== {th} {VW}x{VH}'); print('\n'.join(tab))
            if not ONLY: open(os.path.join(OUT, f'{th}_{VW}x{VH}.txt'), 'w', encoding='utf-8').write('\n'.join(tab))
            w = min(8, max(1, len(fs))); s = 0.62; W, H = int(VW * s), int(VH * s); sh = Image.new('RGB', (w * (W + 8), (len(fs) + w - 1) // w * (H + 24)), '#707886'); d = ImageDraw.Draw(sh)
            for i, (n, f) in enumerate(fs):
                x, y = i % w * (W + 8), i // w * (H + 24); d.text((x + 4, y + 5), n, fill='#fff'); sh.paste(Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS), (x, y + 20))
            sh.save(os.path.join(OUT, f'{th}_{VW}x{VH}{"_part" if ONLY else ""}_sheet.png'))
        await b.close()
    print('실패', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
