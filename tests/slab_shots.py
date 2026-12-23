"""깬 석판 블록 그림 (T41): 석판 각인기의 석판을 망치로 깬 뒤의 블록. 이어진 것·안 이어진 것, 깨기 전 석판과 함께 판을 찍는다.
   실행 (먼저 python build.py): python tests/slab_shots.py [테마,…=paper,navy] [rm]
   결과: dist/slab/<테마>[_rm]_<n>.png (판), <테마>_zoom.png (블록 몇 개 확대), 모두 모은 dist/slab/sheet.png"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.environ.get('SD_ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RM = 'rm' in sys.argv; A = [a for a in sys.argv[1:] if a != 'rm']
THEMES = (A[0] if A else 'paper,navy').split(',')
OUT = os.path.join(ROOT, 'dist', 'slab'); os.makedirs(OUT, exist_ok=True)
VW, VH = 390, 760
# 무기 칸 [레이저, 전격기, 산탄포, 블래스터(석판 각인기), 펄스]. 깬 석판: 8·13 블래스터(이어짐), 21 레이저·19 펄스(안 이어짐), 깨기 전 석판 16
SET = """(()=>{const S=Core.S;S.cheat.god=true;S.spawnAcc=-1e9;S.enemies=[];
  ['laser','tesla','shotgun','blaster','pulse'].forEach((t,k)=>{const w=Core.newWeapon(t);w.lv=w.hi=12;S.slots[k]=w;Core.dirty(w);});
  S.slots[3].parts[0]={kind:'p',id:'slab',g:3};Core.dirty(S.slots[3]);if(S.prep.rdy)S.prep.rdy=0.01;
  const b=S.m3,T=S.slots.map(w=>w.type),n=[1,2,0,3,2];
  for(let i=0;i<b.g.length;i++){const o=b.g[i],c=i%b.C,r=Math.floor(i/b.C);o.st=0;o.pt=0;delete o.sv;delete o.svx;delete o.hm;delete o.gh;delete o.sl;delete o.ru;o.s=r<n[c]?T[c]:T[(c+1+(r%2))%5];}
  for(const [i,t] of [[8,'blaster'],[13,'blaster'],[21,'laser'],[19,'pulse']]){b.g[i].s=t;b.g[i].sv=t;}
  b.g[16].st=1;b.g[16].sv='blaster';b.g[16].s='blaster';S.slotDirty=true;})()"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []; ims = []
        for th in THEMES:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=3, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
            pg = await c.new_page(); pre = th + ('_rm' if RM else '')
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1')")
            await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
            await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
            if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(300)
            await pg.evaluate(SET); await pg.wait_for_timeout(1800)
            bx = await pg.evaluate("(()=>{const q=document.querySelector('#m3cv').getBoundingClientRect();return {x:q.x,y:q.y,width:q.width,height:q.height}})()")
            for k in range(3):
                f = os.path.join(OUT, f'{pre}_{k}.png'); await pg.screenshot(path=f, clip=bx); ims.append(f) if k == 0 else None
                await pg.wait_for_timeout(450)
            cw, ch = bx['width'] / 5, (bx['height'] - 6) / 5
            z = {'x': bx['x'] + cw * 1, 'y': bx['y'] + 6 + ch * 1, 'width': cw * 4, 'height': ch * 4}   # 1~4열, 1~4행
            f = os.path.join(OUT, f'{pre}_zoom.png'); await pg.screenshot(path=f, clip=z); ims.append(f)
            await c.close()
        await b.close()
    fs = [Image.open(f) for f in ims]; W = max(i.width for i in fs); H = max(i.height for i in fs)
    cols = 2; rows = (len(fs) + 1) // 2; sh = Image.new('RGB', (W * cols, H * rows), 'white')
    for k, im in enumerate(fs): sh.paste(im, ((k % cols) * W, (k // cols) * H))
    sh.save(os.path.join(OUT, 'sheet.png'))
    print('오류', errs[:3] if errs else '없음')
    if errs: sys.exit(1)
asyncio.run(main())
