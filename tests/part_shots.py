"""파츠 창 (T73c) 검사와 캡처. 대장간의 파츠 칸, 인벤토리 → 가득 찬 무기(누르기·끌어 놓기), 기지 띠, 기지 탭 어디서 들어와도 같은 창인지,
   이미 정해진 쪽만 골라져 있는지, 목록 차례(잘 맞는 것 → 등급), 빈 칸은 바로 장착, 해제·승급, 하나만 다는 파츠·흠집·복제품,
   무엇을 골라도 칸·줄·버튼 자리가 그대로인지, 기지 탭에 거래 목록이 없고 강화 버튼이 보이는지.
   실행 (저장소 루트, 먼저 python build.py): python tests/part_shots.py [테마들 쉼표로, 기본 paper,navy] [가로 세로]
   결과: dist/part/<테마>_<가로>x<세로>_<번호>_<이름>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'part'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 844)
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

SETUP = """(()=>{const S=Core.S;S.cheat.god=true;Core.test.endWave();S.gold=1e4;
  ['blade','mortar','rail','laser','blaster'].forEach((t,k)=>{const w=Core.newWeapon(t);w.lv=w.hi=[47,30,22,41,12][k];S.slots[k]=w;Core.dirty(w)});
  S.pacts=['interest','long','path','loan'];})()"""
INV = "(L)=>{const S=Core.S;S.inv=Array(15).fill(null);L.forEach((it,i)=>S.inv[i]=it);S.invDirty=S.slotDirty=true}"
PARTS = "([k,L])=>{const S=Core.S,t=k==='base'?S.base:S.slots[k];t.parts=t.parts.map((_,i)=>L[i]||null);if(k==='base')t._s=null;else Core.dirty(t)}"
P = lambda id, g, **k: dict(kind='p', id=id, g=g, **k)
FULL15 = [P('glass', 0), P('light', 2), P('spread', 1), P('gamble', 1), P('bugle', 3), P('reso', 3), P('ember', 0), P('ember', 3), P('frost', 3), P('crowd', 1), P('lone', 2), P('slab', 3), P('light', 0), P('spread', 3), P('glass', 2)]
# 창 안의 자리: 창 위 끝, 파츠 칸, 목록의 줄(스크롤을 뺀 자리), 버튼
POS = """()=>{const m=document.querySelector('.modal.ptw'),l=m.querySelector('.pt-l'),y=(e)=>Math.round(e.getBoundingClientRect().y),
  o={top:y(m),slot:[...m.querySelectorAll('.fpt')].map(y),row:[...l.querySelectorAll('.prow')].map(e=>y(e)+l.scrollTop)},b=m.querySelector('[data-act=ptOk]');if(b)o.ok=y(b),o.x=[...m.querySelectorAll('.ptb .btn')].map(e=>Math.round(e.getBoundingClientRect().x));return o}"""

async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1')")
    pg = await c.new_page(); errs = []; ev = pg.evaluate; n = [0]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    async def shot(tag):
        n[0] += 1; await pg.wait_for_timeout(300); await pg.screenshot(path=os.path.join(OUT, f'{TH}_{VW}x{VH}_{n[0]:02d}_{tag}.png'))
    async def tap(q, w=420): await pg.tap(q, timeout=4000); await pg.wait_for_timeout(w)
    async def inv(L): await ev(INV, L); await pg.wait_for_timeout(250)
    async def parts(k, L): await ev(PARTS, [k, L]); await pg.wait_for_timeout(100)
    has = lambda q: ev('(q)=>!!document.querySelector(q)', q)
    txt = lambda q: ev('(q)=>(document.querySelector(q)||{}).innerText||""', q)
    ids = lambda k: ev("(k)=>(k==='base'?Core.S.base:Core.S.slots[k]).parts.map(p=>p&&p.id+p.g)", k)
    seen = lambda: ev("""()=>{const m=document.querySelector('.modal.ptw');return {on:[...m.querySelectorAll('.fpt')].findIndex(e=>e.classList.contains('on')),sel:(m.querySelector('.prow.sel')||{dataset:{}}).dataset.wput??null,out:!!m.querySelector('.ptc.out'),in:!!m.querySelector('.ptc.in'),now:!!m.querySelector('.ptc.now'),go:!!m.querySelector('[data-act=ptOk]:not([disabled])')}}""")
    fits = lambda: ev("""()=>{const m=document.querySelector('.modal.ptw'),r=m.getBoundingClientRect(),o=document.querySelector('#overlay').getBoundingClientRect(),b=[...m.querySelectorAll('.fpt,.ptb .btn,.x')].every(e=>{const q=e.getBoundingClientRect();return q.top>=o.top&&q.bottom<=o.bottom&&q.left>=r.left&&q.right<=r.right});return b&&r.top>=o.top&&r.bottom<=o.bottom&&m.scrollWidth<=m.clientWidth+1}""")
    async def drag(a, q):
        A = await pg.locator(a).bounding_box(); B = await pg.locator(q).bounding_box()
        ax, ay, bx, by = A['x'] + A['width'] / 2, A['y'] + A['height'] / 2, B['x'] + B['width'] / 2, B['y'] + B['height'] / 2
        await pg.mouse.move(ax, ay); await pg.mouse.down()
        for i in range(1, 9): await pg.mouse.move(ax + (bx - ax) * i / 8, ay + (by - ay) * i / 8)
        await pg.mouse.up(); await pg.wait_for_timeout(500)

    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(400)
    await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
    await ev(SETUP); await pg.wait_for_timeout(2700); await pg.tap('#fieldWrap', position={'x': 30, 'y': 30}); await pg.wait_for_timeout(200)
    check(await ev("Core.S.prep.phase") == 'rest', f'{TH}: 정비 시간')
    bad = [x['id'] for x in FULL15 if not await ev("(i)=>!!Core.PARTS[i]", x['id'])]; check(not bad, f'{TH}: 검사에 쓰는 파츠가 모두 있음 {bad}')

    # 1. 대장간, 빈 칸: 고른 것 없이 목록만, 누르면 바로 장착하고 대장간으로
    await inv(FULL15); await parts(0, []); await tap('#forgeBtn'); await tap('[data-wpart="1"]')
    check(await has('.modal.ptw') and not await has('.ptd') and '누르면 장착' in await txt('.ptw > .wm-sec'), f'{TH}: 대장간 빈 칸: 목록만'); await shot('forge_empty15')
    o = await ev("""()=>[...document.querySelectorAll('.pt-l .prow')].map(e=>{const it=Core.S.inv[+e.dataset.wput];return [Core.partPicks(it.id,'blade',it.g)?1:0,it.g]})""")
    check(o == sorted(o, key=lambda x: (-x[0], -x[1])) and any(x[0] for x in o) and len(o) == len(await ev("Core.S.inv.filter(x=>x&&Core.partOn(x.id,'blade')).map(x=>1)")), f'{TH}: 잘 맞는 것 먼저, 그다음 등급 {o}')
    r0 = await ev("+document.querySelector('.pt-l .prow').dataset.wput"); w = await ev("(i)=>Core.S.inv[i].id+Core.S.inv[i].g", r0)
    await tap('.pt-l .prow'); check((await ids(0))[1] == w and not await has('.modal.ptw') and await has('.modal.fg'), f'{TH}: 빈 칸은 누르면 바로 장착, 대장간으로')
    # 2. 대장간, 찬 칸: 지금 파츠만 → 새 파츠를 고르면 견줌 → 교체
    await parts(0, [P('ember', 0), P('light', 1)]); await inv(FULL15)
    await tap('[data-wpart="0"]'); s = await seen(); check(s == dict(on=0, sel=None, out=False, **{'in': False}, now=True, go=False), f'{TH}: 대장간 찬 칸: 지금 파츠만 골라짐 {s}'); await shot('forge_cur'); a = await ev(POS)
    rows = await ev("[...document.querySelectorAll('.pt-l .prow')].map(e=>e.dataset.wput)"); same = True
    for i in rows:
        await tap(f'[data-wput="{i}"]', 60); q = await ev(POS); same &= all(q[k] == a[k] for k in a)
        same &= await ev("""()=>[...document.querySelectorAll('.ptc')].every(e=>e.scrollWidth<=e.clientWidth+1)""")
    check(same, f'{TH}: 새 파츠를 무엇으로 골라도 창·칸·줄·버튼 자리 그대로')
    await ev("document.querySelector('.pt-l').scrollTop=0"); await tap('[data-wput="4"]'); await shot('forge_long')
    await ev("document.querySelector('.pt-l').scrollTop=0"); await tap(f'[data-wput="{rows[1]}"]'); s = await seen(); check(s['on'] == 0 and s['sel'] == rows[1] and s['out'] and s['in'] and s['go'], f'{TH}: 견줌 {s}'); check('공격력' in await txt('.ptd .sdelta'), f'{TH}: 바뀌는 수치'); check(await fits(), f'{TH}: 화면 안'); await shot('forge_cmp')
    await tap('[data-wpart="1"]', 100); q = await ev(POS); check(all(q[k] == a[k] for k in a), f'{TH}: 다른 찬 칸을 골라도 자리 그대로')
    await tap('[data-wpart="2"]', 100); q = await ev(POS); check(all(q[k] == a[k] for k in a) and '장착' in await txt('[data-act=ptOk]'), f'{TH}: 새 파츠를 든 채 빈 칸을 고르면 장착 버튼, 자리 그대로'); await shot('forge_empty_new')
    await tap('[data-wpart="0"]'); w = await ev("(i)=>Core.S.inv[i].id+Core.S.inv[i].g", int(rows[1])); await tap('[data-act=ptOk]')
    check((await ids(0))[0] == w and await ev("(i)=>Core.S.inv[i].id", int(rows[1])) == 'ember' and await has('.modal.fg') and not await has('.modal.ptw'), f'{TH}: 교체하면 빠진 파츠는 인벤토리로, 대장간으로')
    # 3. 찬 칸으로 열고 빈 칸을 누름: 창·칸·줄 자리 그대로 (줄이 적어도)
    await inv([P('light', 2), P('gamble', 1)]); await tap('[data-wpart="0"]'); a = await ev(POS); await shot('forge_cur_few'); await tap('[data-wpart="2"]', 150); q = await ev(POS)
    check(a['top'] == q['top'] and a['slot'] == q['slot'] and a['row'] == q['row'] and not await has('.ptd'), f'{TH}: 찬 칸 → 빈 칸: 자리 그대로 {a} {q}'); await shot('forge_empty_few')
    # 4. 고를 것이 없음, 해제, 뒤로, 바깥
    await inv([]); await tap('[data-wpart="0"]'); check('없습니다' in await txt('.pt-l') and await fits(), f'{TH}: 고를 파츠 없음'); await shot('forge_none')
    await tap('[data-act=wdetach]'); check((await ids(0))[0] is None and await ev("!!Core.S.inv[0]") and await has('.modal.fg') and not await has('.modal.ptw'), f'{TH}: 해제하고 대장간으로')
    await tap('[data-wpart="0"]'); await tap('[data-act=ptNo]'); check(await has('.modal.fg') and not await has('.modal.ptw'), f'{TH}: 뒤로')
    await tap('[data-wpart="0"]'); await pg.touchscreen.tap(VW / 2, 5); await pg.wait_for_timeout(300); check(await has('.modal.fg') and not await has('.modal.ptw'), f'{TH}: 바깥을 누르면 이 창만 닫힘')
    await inv([P('light', 1)] * 15); await tap('[data-wpart="1"]'); await tap('[data-act=wdetach]'); check('빈 칸이 없어' in await txt('#toast') and await has('.modal.ptw'), f'{TH}: 인벤토리가 가득 차면 해제 안 됨'); await tap('[data-act=ptNo]')
    # 5. 승급
    await inv([P('light', 2), dict(kind='i', id='stone', g=1, n=5)]); await parts(0, [P('ember', 0), P('lone', 1), P('spread', 1)]); await tap('[data-wpart="0"]'); await shot('forge_stone')
    await tap('[data-act=promPart]'); check(await has('.prm .cmp'), f'{TH}: 승급 버튼'); await tap('[data-act=promNo]'); check(await has('.modal.ptw'), f'{TH}: 승급을 닫으면 파츠 창')
    await tap('[data-act=promPart]'); await tap('[data-act=promOk]', 2000); check((await ids(0))[0] == 'ember1', f'{TH}: 승급됨')
    if await has('.prm'): await tap('[data-act=promNo]')
    if await has('.modal.ptw'): await tap('[data-act=ptNo]')
    await tap('[data-act=wclose]')
    # 6. 인벤토리 → 가득 찬 무기: 새 파츠만 골라짐, 뺄 칸을 고르면 교체. 누르기와 끌어 놓기
    await inv(FULL15); await tap('[data-inv="1"]'); await tap('[data-slot="0"]', 100); await pg.tap('.ptw .fpt', timeout=2000) if await has('.modal.ptw') else None
    s = await seen(); check(s['on'] == -1, f'{TH}: 연 직후의 연타는 안 눌림'); await pg.wait_for_timeout(400)
    s = await seen(); check(s == dict(on=-1, sel='1', out=False, **{'in': True}, now=False, go=False) and '뺄 파츠' in await txt('.ptd .sdelta'), f'{TH}: 가득 찬 무기: 새 파츠만 골라짐 {s}'); check(await fits(), f'{TH}: 화면 안'); await shot('inv_full'); a = await ev(POS)
    await tap('[data-wpart="2"]'); q = await ev(POS); s = await seen(); check(s['go'] and s['on'] == 2 and all(q[k] == a[k] for k in a), f'{TH}: 뺄 칸을 고르면 교체 가능, 자리 그대로'); await shot('inv_cmp')
    await tap('[data-act=ptOk]'); check((await ids(0))[2] == 'light2' and not await has('.modal'), f'{TH}: 교체하고 닫힘')
    await drag('[data-inv="0"]', '[data-slot="0"]'); s = await seen(); check(s['sel'] == '0' and s['on'] == -1, f'{TH}: 끌어 놓아도 같은 창'); await tap('[data-act=ptNo]'); check(not await has('.modal'), f'{TH}: 닫기')
    # 해제한 뒤 새 파츠를 든 채 남아 빈 칸에 장착
    await inv([P('light', 2)]); await parts(0, [P('ember', 0), P('lone', 1), P('spread', 1)]); await tap('[data-inv="0"]'); await tap('[data-slot="0"]', 600); await tap('[data-wpart="1"]'); await tap('[data-act=wdetach]')
    check(await has('.modal.ptw') and '장착' in await txt('[data-act=ptOk]'), f'{TH}: 새 파츠를 든 채 해제하면 창이 남고 장착 버튼'); await tap('[data-act=ptOk]'); check((await ids(0))[1] == 'light2' and not await has('.modal'), f'{TH}: 빈 칸에 장착')
    # 7. 빈 칸이 있으면 바로 장착, 못 다는 파츠 거절
    await inv([P('light', 2), P('spread', 1), P('bugle', 3)]); await tap('[data-inv="0"]'); await tap('[data-slot="4"]'); check((await ids(4))[0] == 'light2' and not await has('.modal'), f'{TH}: 빈 칸이 있으면 바로 장착')
    ws = await ev("Object.keys(Core.PARTS).find(i=>Core.PARTS[i].ws&&!Core.partOn(i,'laser'))")
    await parts(3, [P('light', 0)] * 3); await inv([P(ws, 2)]); await tap('[data-inv="0"]'); await tap('[data-slot="3"]'); check(not await has('.modal') and '에만' in await txt('#toast'), f'{TH}: 듣지 않는 무기에는 거절 ({ws})'); await tap('[data-inv="0"]')   # 선택 풀기
    # 8. 하나만 다는 파츠: 이미 있는 칸이 골라져 있고, 다른 칸을 고르면 까닭
    await parts(0, [P('light', 0), P('gamble', 1), P('lone', 0)]); await inv([P('gamble', 3), P('lone', 3, fl=await ev("Core.S.wn+3")), P('ember', 2, fl=await ev("Core.S.wn+2"), cp=1)]); await tap('[data-inv="0"]'); await tap('[data-slot="0"]', 600)
    s = await seen(); check(s['on'] == 1 and s['go'], f'{TH}: 같은 주사위가 있으면 그 칸이 골라짐 {s}'); await shot('one'); await tap('[data-wpart="0"]'); s = await seen(); check(not s['go'] and '하나만' in await txt('.ptd .sdelta'), f'{TH}: 다른 칸이면 교체 안 되고 까닭'); await shot('one_no')
    await tap('[data-wput="1"]'); check('부서짐' in await txt('.ptc.in'), f'{TH}: 흠집 파츠'); await shot('flaw'); await tap('[data-wput="2"]'); check('복제품' in await txt('.ptc.in'), f'{TH}: 복제품'); await tap('[data-act=ptOk]')
    check(await ev("(()=>{const p=Core.S.slots[0].parts[0];return p.id==='ember'&&!!p.cp&&!!p.fl})()"), f'{TH}: 복제품 표시가 장착 뒤에도 남음')
    # 9. 기지: 띠의 찬 칸(누르기), 가득 찬 띠에 놓기, 대장간 기지 탭
    await parts('base', [P('wire', 1), P('heal', 1)]); await inv([P('wire', 3), P('filter', 1), P('alarm', 2), P('mold', 2), P('bturret', 3)])
    if await has('#band [data-bp="0"]'):
        await tap('[data-inv="0"]'); await tap('#band [data-bp="0"]', 700); s = await seen(); check(s['on'] == 0 and s['sel'] == '0' and s['go'], f'{TH}: 띠의 찬 칸: 둘 다 골라짐 {s}'); check(await fits(), f'{TH}: 화면 안'); await shot('band_cmp'); await tap('[data-act=ptNo]')
        await drag('[data-inv="0"]', '#band [data-bp="1"]'); s = await seen(); check(s['on'] == 1 and s['sel'] == '0', f'{TH}: 띠의 찬 칸에 끌어 놓기'); await tap('[data-act=ptOk]'); check((await ids('base'))[1] == 'wire3', f'{TH}: 기지 파츠 교체')
        await parts('base', [P('wire', 1), P('heal', 1), P('alarm', 0), P('filter', 0)]); await inv([P('mold', 2), P('filter', 1)]); await tap('[data-inv="0"]'); await tap('[data-act=bequip]' if await has('[data-act=bequip]') else '#band', 700); s = await seen(); check(s['on'] == -1 and s['sel'] == '0', f'{TH}: 가득 찬 기지: 새 파츠만'); await shot('band_full'); await tap('[data-act=ptNo]')
    await tap('#forgeBtn'); await tap('[data-ft=b]'); check(not await ev("document.querySelector('.modal.fg').innerText.includes('장기전')") and await ev("(()=>{const r=document.querySelector('.fg-up').getBoundingClientRect();return r.bottom<=innerHeight})()"), f'{TH}: 거래 4개여도 기지 탭에 강화 버튼이 보임'); await shot('forge_base')
    await tap('[data-wpart="1"]'); await tap('.pt-l .prow'); check((await seen())['out'] and await fits(), f'{TH}: 기지 탭의 찬 칸'); await shot('base_cmp'); await tap('[data-act=ptNo]')
    # 진화 무기의 장면
    await tap('[data-act=wclose]'); await ev("(()=>{const S=Core.S;S.slots.forEach((w,k)=>{w.evo=true;w.form=k%2;w.lv=w.hi=60;w.sk={};Core.dirty(w)});S.slotDirty=true})()"); await tap('#forgeBtn'); await tap('[data-ft=w]')
    for k in (1, 2, 4): await tap(f'[data-fw="{k}"]'); await tap('[data-wpart="0"]'); await shot(f'evo{k}'); await tap('[data-act=ptNo]')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}'); await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS: await run(b, TH)
        await b.close()
    print(f'\n{"실패 " + str(len(fails)) + "개" if fails else "모두 통과"}  (캡처: dist/part)')
    sys.exit(1 if fails else 0)
asyncio.run(main())
