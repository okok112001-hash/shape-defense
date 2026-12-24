"""액티브 표시 '톡톡 단추' (T70-그림): 스킬 노드·설명·택일 확인 창·파츠 칸·도움말에 같은 표시가 붙고, 글자 '(액티브, N초마다)' 는 표시 + 'N초마다' 로 보이는지.
   실행 (저장소 루트, 먼저 python build.py): python tests/act_mark_shots.py [테마,…=paper] [가로 세로=390 760]
   결과: dist/actmark/<테마>_<가로>_sheet.png (장면별 png 도), 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'actmark'); os.makedirs(OUT, exist_ok=True)
A = sys.argv[1:]
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (390, 760)
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.enemies=[]})()"
# 무기 칸마다 [종류, 형태, 찍은 노드], 볼 액티브 노드, 글에 남는 말
W = [('mortar', 0, "{nukeb:2}", 'nukeb'), ('pulse', 0, "{fieldb:3,well:2}", 'antigrav'), ('acid', 0, "{}", 'wangsu'), ('blade', 0, "{}", 'onestroke'), ('pulse', 1, "{}", 'timewarp')]
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def theme(b, th, errs):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = await c.new_page(); ev = pg.evaluate; fs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
    async def shot(n):
        f = os.path.join(OUT, f'{th}_{VW}_{n}.png'); await pg.screenshot(path=f); fs.append(f)
    async def tap(s, t=300): await pg.tap(s); await pg.wait_for_timeout(t)
    await tap('[data-act=help]'); await tap('[data-hp="0"]')
    check(await ev("(()=>{const b=[...document.querySelectorAll('.hnt b')].find(b=>b.textContent.includes('액티브'));if(!b||!b.querySelector('.acs'))return false;b.parentNode.scrollIntoView({block:'center'});return true})()"), f'{th}: 도움말의 액티브에 표시')
    await pg.wait_for_timeout(200); await shot('help')
    while await pg.query_selector('[data-act=helpBack]'): await tap('[data-act=helpBack]')
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 900)
    await ev(END); await pg.wait_for_timeout(2800)
    slots = ','.join(f"['{t}',{f},{sk}]" for t, f, sk, _ in W)
    await ev("(()=>{const S=Core.S;S.chOff=null;S.gold=9e4;S.inv.fill(null);S.inv[0]={kind:'p',id:'clutch',g:3};S.inv[1]={kind:'p',id:'core',g:3};"
             f"[{slots}].forEach((t,k)=>{{const w=Core.newWeapon(t[0]);w.lv=w.hi=95;w.evo=1;w.form=t[1];w.skp=10;w.sk=t[2];S.slots[k]=w}});"
             "S.slots[0].parts[0]={kind:'p',id:'clutch',g:3};S.slots.forEach(w=>Core.dirty(w));S.invDirty=true;S.slotDirty=true})()"); await pg.wait_for_timeout(400)
    await tap('[data-inv="0"]'); await shot('part')
    check(await ev("!!document.querySelector('[data-inv=\"0\"] .acm .acs')&&!document.querySelector('[data-inv=\"1\"] .acm')"), f'{th}: 인벤토리의 사신의 서약에만 표시')
    t = await ev("(()=>{const x=document.querySelector('#fInfo .acx');return x&&x.querySelector('.acs')?x.textContent:''})()"); check(t == '웨이브마다 한 번', f'{th}: 파츠 설명은 표시 + 글 [{t}]')
    await tap('[data-inv="0"]'); await tap('#forgeBtn'); await tap('[data-fw="0"]')
    check(await ev("!!document.querySelector('.fpt .acm .acs')"), f'{th}: 대장간의 파츠 칸에 표시')
    for k, (_, _, _, id) in enumerate(W):
        await tap(f'[data-fw="{k}"]'); await tap('[data-act=skOpen]', 500); await tap(f'[data-sk="{id}"]'); await shot(id)
        act = id != 'timewarp'
        check(await ev("[...document.querySelectorAll('.sknd')].filter(e=>e.querySelector('.acm')).map(e=>e.dataset.sk).join()") == (id if act else ''), f'{th} {id}: 액티브 노드에만 표시')
        r = await ev("(()=>{const x=[...document.querySelectorAll('.skrows .acx')].map(e=>(e.querySelector('.acs')?'':'!')+e.textContent),d=document.querySelector('.skrows').textContent;return [x[0]||'',d.includes('(액티브')]})()")
        check((r[0].endswith('초마다') if act else r[0] == '액티브') and not r[1], f'{th} {id}: 설명은 표시 + 글 [{r[0]}]')
        o = await ev("(()=>{const m=document.querySelector('.sknd .acm');if(!m)return null;const a=m.getBoundingClientRect(),t=document.querySelector('.skbody').getBoundingClientRect(),n=m.parentNode,hit=[...n.querySelectorAll('.sklock,.skcost')].some(e=>{const r=e.getBoundingClientRect();return r.left<a.right&&r.right>a.left&&r.top<a.bottom&&r.bottom>a.top});return [a.left>=t.left&&a.top>=t.top,hit]})()")
        if act: check(o == [True, False], f'{th} {id}: 표시가 나무 안에 있고 자물쇠·점수와 안 겹침')
        if id == 'antigrav':
            await tap('[data-act=skUp]'); await shot('ask'); check(await ev("document.querySelectorAll('.skac .acm').length===1&&!!document.querySelector('.skac.go .acm')"), f'{th}: 택일 확인 창의 반중력에 표시'); await tap('[data-act=skAltNo]')
        await tap('[data-act=skClose]')
    # 암시장 (T68b): 파는 사신의 서약과, 흠집 표식(왼쪽 위의 떨어진 귀, 이때 액티브 표시는 왼쪽 아래)이 같이 붙은 인벤토리 칸
    await tap('[data-act=wclose]')
    await ev("(()=>{const S=Core.S;S.mcMet=[];S.mc={id:'black',seen:0,stay:1,g:[]};S.mc.g=[{k:'p',id:'clutch',g:3,n:1,fl:1,v:1250},{k:'p',id:'coil',g:3,n:1,fl:0,v:2500}];S.inv[0].fl=S.wn+4;S.invDirty=true})()"); await pg.wait_for_timeout(500)
    await tap('#prepBar .wr-mc', 500); await shot('black')
    r = await ev("(()=>{const q=(s)=>{const e=document.querySelector(s);return e&&e.getBoundingClientRect()},a=q('[data-bki=\"0\"] .acm'),f=q('[data-bki=\"0\"] .flm .h');return [[...document.querySelectorAll('.bkr .acs')].filter(e=>e.getBoundingClientRect().width>0).length,!!a&&!!f&&a.top>=f.bottom]})()")
    check(r == [1, True], f'{th}: 암시장의 사신의 서약은 설명에만 표시, 내 칸에서 흠집 표식과 안 겹침 {r}')
    ims = [Image.open(f).convert('RGB') for f in fs]; w, h = ims[0].size; s = Image.new('RGB', (w * 4, h * ((len(ims) + 3) // 4)), '#888')
    for i, m in enumerate(ims): s.paste(m, ((i % 4) * w, (i // 4) * h))
    s.resize((s.width // 2, s.height // 2)).save(os.path.join(OUT, f'{th}_{VW}_sheet.png'))
    await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for th in THEMES: await theme(b, th, errs)
        await b.close(); check(not errs, f'페이지 오류 없음 {errs[:2]}')
    print('FAIL' if fails else 'all ok'); sys.exit(1 if fails else 0)
asyncio.run(main())
