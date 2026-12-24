"""흠집 난 파츠의 표식 (T78) 캡처와 검사: 인벤토리, 무기 칸, 기지 띠, 대장간(무기·기지), 파츠 창, 암시장, 장인, 골동품 창.
   실행 (저장소 루트, 먼저 python build.py): python tests/flaw_shots.py [테마,…] [가로 세로]
   결과: dist/flaw/<테마>_<장면>.png 와 모아 보기 sheet_<테마>.png"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'flaw')
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
SET = """()=>{const C=Core,S=C.S,n=S.wn,B=C.BASE_PART_IDS,P=(id,g,l,cp)=>Object.assign({kind:'p',id,g},l?{fl:n+l}:{},cp?{cp:1}:{}),Q=(id,g,l,cp)=>{const o=P(id,g,l,cp);delete o.kind;return o};
  S.gold=9000; S.inv.fill(null);
  [P('coil',3,5),P('reso',3,4),P('clutch',3,3),P('heat',1,2,1),P('light',0,1,1),P(B[0],3,5),P(B[1],2,3,1),P(B[2],1,1,1),P('heat',3),P(B[3],3),P('heat',2,3,1),P('bugle',3,1),{kind:'i',id:'club',g:0,n:1}].forEach((o,i)=>{if(!C.PARTS[o.id]&&o.kind==='p')throw o.id;S.inv[i]=o});
  S.slots.forEach(w=>{w.lv=w.hi=12;C.dirty(w)});
  S.slots[0].parts=[Q('reso',3,5),Q('heat',2,2,1),Q('light',1)]; S.slots[1].parts=[Q('coil',3,1),null,null]; C.dirty(S.slots[0]); C.dirty(S.slots[1]);
  S.base.lv=12; S.base.parts=[Q(B[0],3,5),Q(B[1],2,3,1),Q(B[2],1,1,1),Q(B[3],3)]; S.invDirty=true; S.slotDirty=true;}"""
async def run(p, TH):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');localStorage.setItem('shape-defense-opts','{{\"askUp\":false,\"askPart\":false,\"askGen\":false}}');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
    ev = pg.evaluate; shots = []
    async def shot(n):
        f = os.path.join(OUT, f'{TH}_{n}.png'); await pg.screenshot(path=f); shots.append(f)
    async def tap(s, w=300):
        await pg.tap(s); await pg.wait_for_timeout(w)
    async def redraw():
        await tap('[data-inv="14"]', 80); await tap('[data-inv="14"]', 250)
    async def fit(n):   # 표식이 칸 밖으로 나가거나 커지지 않았는지, 한 칸에 하나인지
        r = await ev("""[...document.querySelectorAll('.flm')].filter(e=>e.getClientRects().length).map(e=>{const a=e.getBoundingClientRect(),q=e.parentElement.getBoundingClientRect();return [a.left-q.left,a.top-q.top,q.right-a.right,q.bottom-a.bottom,e.parentElement.querySelectorAll(':scope>.flm').length].map(v=>Math.round(v*10)/10)})""")
        check(r and all(min(x[:4]) >= -8 and x[4] == 1 for x in r), f'{TH} {n}: 표식 {len(r)}개가 칸 안에 하나씩 {"" if r and all(min(x[:4]) >= -8 and x[4] == 1 for x in r) else r}')
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
    await ev("""(()=>{const S=Core.S;S.wn=9;S.prep.rdy=0;})()"""); await pg.wait_for_timeout(300)
    await ev("""(()=>{const S=Core.S,wv=S.wave;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;for(const e of S.enemies)e.dead=true;S.enemies=[];})()""")
    await pg.wait_for_function("Core.S.prep.phase==='rest'"); await pg.wait_for_timeout(2300)
    await ev(SET); await redraw(); await shot('1_main'); await fit('정비 화면')
    await tap('[data-inv="0"]'); await shot('2_sel'); await tap('[data-inv="0"]')
    await tap('[data-slot="0"]', 100); await tap('[data-slot="0"]', 700)
    if not await ev("!!document.querySelector('.modal.fg')"): await tap('[data-act=forge]', 700)
    await shot('3_forge'); await fit('대장간 무기')
    await tap('.fpt', 500); await shot('4_part'); await fit('파츠 창'); await tap('[data-act=ptNo]', 400)
    await ev("[...document.querySelectorAll('#overlay button')].find(b=>b.textContent.trim()==='닫기').click()"); await pg.wait_for_timeout(400)
    await tap('#band .bb-hd', 700); await shot('5_base'); await fit('대장간 기지')
    await ev("[...document.querySelectorAll('#overlay button')].find(b=>b.textContent.trim()==='닫기').click()"); await pg.wait_for_timeout(400)
    for i, (m, st) in enumerate([('black', "M.g=[{k:'p',id:'unload',g:3,n:1,fl:1,v:1250},{k:'p',id:'coil',g:3,n:1,fl:1,v:1250}].map((o,i)=>Object.assign(o,{id:Core.blackIds()[i]||o.id}));"), ('smith', "M.jobs=['aup','aswap','part'];")]):
        await ev(f"(()=>{{const S=Core.S;S.mc={{id:'{m}',seen:0,stay:1,g:[]}};const M=S.mc;{st}S.invDirty=true}})()"); await redraw(); await pg.wait_for_timeout(500)
        await ev("(document.querySelector('[data-act=mcOpen]')||document.querySelector('#mcGuest')).click()"); await pg.wait_for_timeout(700); await shot(f'6_{m}')
        if m == 'smith': await ev("[...document.querySelectorAll('.sm-j')].pop().click()"); await pg.wait_for_timeout(300); await shot('6_smith')
        await fit(m)
        await pg.wait_for_timeout(500); await ev("document.querySelector('[data-act=mcNo]').click()"); await pg.wait_for_timeout(300)
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await b.close()
    im = [Image.open(f).convert('RGB').resize((VW, VH)) for f in shots]
    s = Image.new('RGB', (VW * len(im), VH), 'white'); [s.paste(x, (i * VW, 0)) for i, x in enumerate(im)]; s.save(os.path.join(OUT, f'sheet_{TH}.png'))
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        for TH in THS: await run(p, TH)
    print('FAILS', len(fails))
asyncio.run(main())
