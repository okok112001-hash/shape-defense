"""진화(형태 고르기)와 스킬 창 (T53c). 먼저 python build.py
   python tests/skill_shots.py [테마,…=paper] [가로 세로=390 760] [flow|forms|all]
   flow: 실제로 눌러 가며 확인 — 49강 잠김, 50강에서 형태 고르기, 진화 연출 뒤 스킬 창, 찍기, 택일 확인 창, 다 찍은 뒤 빛 꺼짐
   forms: 무기 8종의 형태 16개 창을 차례로 찍고 창·이름이 화면에 드는지 잰다
   결과: dist/skill/<테마>_<가로>_<이름>.png, <테마>_<가로>_forms.png(모아 보기). 실패하면 FAIL 줄과 종료 코드 1. RM=1 움직임 줄이기"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[1:]
WHAT = A.pop() if A and A[-1] in ('flow', 'forms', 'all') else 'all'
THEMES = (A[0] if A else 'paper').split(',')
VW, VH = (int(A[1]), int(A[2])) if len(A) > 2 else (390, 760)
OUT = os.path.join(ROOT, 'dist', 'skill'); os.makedirs(OUT, exist_ok=True)
sys.stdout.reconfigure(encoding='utf-8')
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.enemies=[]})()"
FIT = "(()=>{const m=document.querySelector('#overlay .modal, #overlay .evx'),r=m.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom),innerHeight,m.scrollHeight-m.clientHeight,Math.max(0,...[...m.querySelectorAll('*')].filter(e=>getComputedStyle(e).overflowX!=='visible'||e.matches('.evx-t,.sktb')).map(e=>e.scrollWidth-e.clientWidth))]})()"
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def theme(b, th, errs):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if os.environ.get('RM') == '1' else 'no-preference')
    pg = await c.new_page(); ev = pg.evaluate
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(500)
    async def shot(n):
        f = os.path.join(OUT, f'{th}_{VW}_{n}.png'); await pg.screenshot(path=f); return f
    async def tap(s, t=300): await pg.tap(s); await pg.wait_for_timeout(t)
    async def fit(n):
        r = await ev(FIT); check(r[0] >= 0 and r[1] <= r[2] and r[3] <= 1 and r[4] <= 1, f'{th} {n}: 창이 화면에 듦 (위 {r[0]}, 아래 {r[1]}/{r[2]}, 세로 넘침 {r[3]}, 가로 넘침 {r[4]})')
    await tap('[data-act=start]')
    await tap('[data-act=pickRnd]')
    await tap('[data-act=pickGo]', 900)
    await ev(END); await pg.wait_for_timeout(2800)
    await ev("(()=>{const S=Core.S;S.chOff=null;S.gold=9e4;['blaster','pulse','laser','tesla','acid'].forEach((t,k)=>{S.slots[k]=Core.newWeapon(t);S.slots[k].lv=S.slots[k].hi=49});S.slotDirty=true})()"); await pg.wait_for_timeout(200)
    if WHAT in ('flow', 'all'):
        await tap('#forgeBtn'); await tap('[data-fw="1"]'); await shot('forge49')
        check(await ev("!!document.querySelector('.evob.locked')&&document.querySelector('.evob').textContent.includes('49/50')"), f'{th}: 49강은 잠김, 49/50')
        await ev("(()=>{const w=Core.S.slots[1];w.lv=w.hi=50;Core.dirty(w)})()"); await tap('[data-fw="0"]'); await tap('[data-fw="1"]'); await shot('forge50')
        check(await ev("!!document.querySelector('.evob.ready')&&document.querySelector('.fg-up.max').textContent.includes('진화하면')"), f'{th}: 50강은 진화할 수 있고 강화는 멈춤')
        await tap('[data-act=evoOpen]', 400); await shot('evo0'); await fit('진화 창')
        check(await ev("document.querySelector('[data-act=evoOk]').disabled"), f'{th}: 형태를 고르기 전에는 진화할 수 없음')
        y0 = await ev("document.querySelector('[data-act=evoOk]').getBoundingClientRect().top")
        await tap('[data-evf="1"]'); await shot('evo2'); await tap('[data-evf="0"]'); await shot('evo1'); await fit('진화 창(고른 뒤)')
        check(abs(await ev("document.querySelector('[data-act=evoOk]').getBoundingClientRect().top") - y0) < 1, f'{th}: 형태를 바꿔 눌러도 버튼이 움직이지 않음')
        check(await ev("document.querySelector('[data-act=evoOk]').textContent") == '특이점으로 진화◆ 500', f'{th}: 버튼 글')
        g0 = await ev("Core.S.gold"); await tap('[data-act=evoOk]', 100)
        check(await ev(f"(()=>{{const w=Core.S.slots[1];return w.evo&&w.lv===50&&w.form===0&&w.skp===1&&Core.S.gold==={g0}-Core.CFG.evoCost}})()"), f'{th}: 진화 (단계 그대로, 1점, 재화)')
        await pg.wait_for_timeout(3200); await shot('evo_after'); check(await ev("!!document.querySelector('.modal.skm')"), f'{th}: 진화 연출 뒤 스킬 창이 이어서 뜸'); await fit('스킬 창')
        await tap('[data-act=skUp]', 400); check(await ev("JSON.stringify(Core.S.slots[1].sk)") == '{"fieldb":1}', f'{th}: 첫 노드 찍기'); await shot('sk1')
        await ev("(()=>{const w=Core.S.slots[1];w.lv=w.hi=95;w.skp=10;w.sk={fieldb:3,well:2};Core.dirty(w)})()"); await tap('[data-sk="collapse"]'); await tap('[data-act=skUp]'); await shot('ask')
        check(await ev("!!document.querySelector('.skask')&&!Core.S.slots[1].sk.collapse"), f'{th}: 택일은 한 번 더 물음'); await tap('[data-act=skAltNo]')
        check(await ev("!document.querySelector('.skask')&&!Core.S.slots[1].sk.collapse"), f'{th}: 취소하면 안 찍힘')
        await tap('[data-act=skUp]'); await tap('[data-act=skAltGo]', 700); check(await ev("Core.S.slots[1].sk.collapse===1&&document.querySelector('[data-sk=\"antigrav\"]').classList.contains('gone')"), f'{th}: 찍으면 다른 쪽이 옅어짐')
        await ev("0"); await tap('[data-sk="bhole"]')
        for _ in range(2): await tap('[data-act=skUp]', 250)
        await pg.wait_for_timeout(700); await shot('full'); check(await ev("Core.skillPoints(Core.S.slots[1]).left===0&&document.querySelector('.skfoot small').textContent==='10/13'"), f'{th}: 큰 줄기 8점 + 곁가지 2점, 남은 포인트 없음')
        await tap('[data-act=skClose]')
        # 다 찍은 형태 (지금은 받는 10점으로 못 채우지만 만일을 위해: 14점을 다 찍고 1점 남김): 빛이 꺼지고, 포인트를 더 받아도 창이 안 뜸
        await ev("(()=>{const S=Core.S,w=S.slots[2];w.evo=true;w.form=1;w.lv=w.hi=94;w.skp=15;w.sk={prismb:3,mirror:2,rainbow:1,scatter:3,gather:3};Core.dirty(w);S.cheat={succ:true};S.slotDirty=true})()")
        if not await pg.query_selector('[data-fw="2"]'): await tap('#forgeBtn')
        await tap('[data-fw="2"]'); check(await ev("!document.querySelector('.evob.skill.has')&&document.querySelector('.evob .ex-c b').textContent==='1'"), f'{th}: 다 찍은 형태는 포인트가 남아도 빛나지 않음'); await shot('forge_full')
        await tap('[data-act=wup]', 1300); check(await ev("Core.S.slots[2].lv===95&&Core.S.slots[2].skp===16&&!document.querySelector('.modal.skm')"), f'{th}: 쓸 데 없는 포인트로는 스킬 창이 안 뜸')
        await ev("(()=>{const w=Core.S.slots[2];w.lv=w.hi=99})()"); await tap('[data-act=wup]'); await tap('[data-act=wup]'); check(await ev("Core.S.slots[2].lv===101&&Core.S.slots[2].skp===16"), f'{th}: 100강 뒤에도 강화, 포인트는 없음')
        await ev("delete Core.S.cheat"); await tap('[data-act=wclose]')
    if WHAT in ('forms', 'all'):
        fs = []
        for t in await ev("Core.WEAPON_IDS"):
            for f in (0, 1):
                await ev(f"(()=>{{const S=Core.S,w=S.slots[0]=Core.newWeapon('{t}');w.evo=true;w.form={f};w.lv=w.hi=80;w.skp=7;const b=Core.SKILLS['{t}'].br[{f}];b.nodes.forEach((n,j)=>{{if(j<2)w.sk=Object.assign(w.sk||{{}},{{[n.id]:n.max}})}});Core.dirty(w);S.slotDirty=true}})()"); await pg.wait_for_timeout(120)
                await tap('#forgeBtn'); await tap('[data-fw="0"]', 150); await tap('[data-act=skOpen]', 900)
                n = await ev("(()=>{const l=[...document.querySelectorAll('.sknl')],q=l.map(e=>e.getBoundingClientRect());let hit=0;q.forEach((a,i)=>q.forEach((b,j)=>{if(j>i&&a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)hit++}));return [l.length,Core.skillInfo?document.querySelectorAll('.sknd').length:0,l.filter(e=>e.scrollWidth>e.clientWidth+1).length,hit]})()")
                check(n[0] == n[1] and n[2] == 0 and n[3] == 0, f'{th} {t}:{f}: 노드 이름 {n[0]}/{n[1]}, 잘림 {n[2]}, 겹침 {n[3]}'); await fit(f'{t}:{f}')
                fs.append(await shot(f'form_{t}_{f}')); await tap('[data-act=skClose]', 150); await tap('[data-act=wclose]', 150)
        im = [Image.open(f) for f in fs]; w, h = im[0].size; sh = Image.new('RGB', (w // 2 * ((len(im) + 1) // 2), h // 2 * 2))
        for i, m in enumerate(im): sh.paste(m.resize((w // 2, h // 2), Image.LANCZOS), ((i // 2) * (w // 2), (i % 2) * (h // 2)))
        sh.save(os.path.join(OUT, f'{th}_{VW}_forms.png'))
    await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for th in THEMES: await theme(b, th, errs)
        await b.close(); check(not errs, f'페이지 오류 {len(errs)} {errs[:3]}')
    print('FAIL', len(fails)) if fails else print('모두 통과')
    sys.exit(1 if fails else 0)
asyncio.run(main())
