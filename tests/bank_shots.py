"""통장 (T48, 이자 거래) 검사와 캡처: 웨이브를 막으면 이자가 통장에 붙음, 정비 카드의 통장 줄, 통장 창의 넣기·빼기, 웨이브 중에는 못 함.
   통장은 최대 이자가 나오는 4000 까지만 차고 넘친 이자는 바로 재화로, 예전 저장의 넘친 통장도 다음 이자 때 (T73b).
   실행 (저장소 루트, 먼저 python build.py): python tests/bank_shots.py [테마,…] [가로 세로]
   결과: dist/bank/<테마>_<장면>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'bank'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
sys.stdout.reconfigure(encoding='utf-8')
fails = []
def check(ok, m):
    print(('  ok ' if ok else 'FAIL ') + m)
    if not ok: fails.append(m)
YS = "JSON.stringify([...document.querySelectorAll('.modal.bank .btn')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width].map(Math.round)}))"   # 버튼 자리
END = """(()=>{const S=Core.S,wv=S.wave;S.hp=S.maxHp;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;for(const e of S.enemies)e.dead=true;S.enemies=[];})()"""
async def run(p, TH):
    b = await p.chromium.launch()
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=1, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1'); localStorage.setItem('shape-defense-tut','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    ev = pg.evaluate
    async def shot(n): await pg.wait_for_timeout(250); await pg.screenshot(path=os.path.join(OUT, f'{TH}_{VW}x{VH}_{n}.png'))
    async def tap(s, w=250): await pg.tap(s); await pg.wait_for_timeout(w)
    await tap('[data-act=start]'); await tap('[data-act=pickRnd]'); await tap('[data-act=pickGo]', 600)
    await ev("(()=>{const S=Core.S;S.prep.rdy=0;S.pacts=['interest'];S.bank=200;S.gold=1000;})()")
    await pg.wait_for_timeout(1500)
    await ev(END)
    await pg.wait_for_function("Core.S.prep.phase==='rest'", polling=20)
    s = await ev("[Core.S.intr && Core.S.intr.v, Core.S.bank, Math.floor(Core.S.gold)]")
    check(s[0] == 60 and s[1] == 260, f'{TH}: 이자 60 이 통장에 붙음 {s}')
    await pg.wait_for_timeout(2600)
    t = await ev("(document.querySelector('.wr-bk')||{}).textContent||''")
    check('260' in t and '통장' in t, f'{TH}: 정비 카드 통장 줄 {t!r}')
    await shot('1_prep')
    await tap('.wr-bk')
    check(await ev("!!document.querySelector('.modal.bank')"), f'{TH}: 통장 창')
    await shot('2_bank')
    g0 = await ev("Math.floor(Core.S.gold)")
    y0 = await ev(YS); await pg.locator('.modal.bank .bk-g').nth(0).locator('.btn').nth(1).tap(); await pg.wait_for_timeout(250)
    s = await ev("[Math.floor(Core.S.gold), Core.S.bank]")
    check(s == [0, 260 + g0], f'{TH}: 가진 만큼 다 넣기 {s}')
    await pg.locator('.modal.bank .bk-g').nth(1).locator('.btn').nth(0).tap(); await pg.wait_for_timeout(250)
    h = (260 + g0) // 2
    s = await ev("[Math.floor(Core.S.gold), Core.S.bank]")
    check(s == [h, 260 + g0 - h], f'{TH}: 절반 빼기 {s}')
    await shot('3_after')
    # 가득까지만 (T73b)
    async def dep(r, k): await pg.locator('.modal.bank .bk-g').nth(r).locator('.btn').nth(k).tap(); await pg.wait_for_timeout(1500)
    await ev("(()=>{const S=Core.S;S.gold=9000;S.bank=0;S.invDirty=true})()"); await tap('[data-act=bankNo]'); await tap('.wr-bk')
    await dep(0, 1); s = await ev("[Core.S.gold,Core.S.bank,document.getElementById('bkG').textContent,document.getElementById('bkB').textContent]")
    check(s == [5000, 4000, '◆ 5000', '◆ 4000'], f'{TH}: 가득 {s}'); await shot('4_full')
    check(await ev("[...document.querySelectorAll('.modal.bank .bk-g')].map(e=>[...e.querySelectorAll('.btn')].map(b=>b.disabled))") == [[True, True], [False, False]], f'{TH}: 가득이면 넣기는 못 누름')
    check(await ev(YS) == y0, f'{TH}: 버튼 자리 그대로')
    await ev("Core.S.bank=3500;1"); await tap('[data-act=bankNo]'); await tap('.wr-bk'); t = await ev("document.querySelector('.bk-i').textContent"); check('1050' in t and '550' in t, f'{TH}: 넘칠 이자 미리 보기 {t!r}'); await shot('5_over')
    # 넘친 이자: 웨이브를 막으면 가득 채우고 나머지는 재화로. 가득인 통장, 예전 저장(4420)도
    async def wave(bank, gold):
        await ev(f"(()=>{{const S=Core.S;S.bank={bank};S.gold={gold};S.chOff=null;Core.prepGo();S.prep.rdy=0;S.spawnAcc=-1e9}})()"); await pg.wait_for_timeout(500); g = await ev("Core.S.gold"); await ev(END)
        await pg.wait_for_function("Core.S.prep.phase==='rest'", polling=20); r = await ev("[Core.S.bank,Core.S.gold]"); await pg.wait_for_timeout(4500)
        return [r[0], r[1] - g], await ev("[document.getElementById('intrNext').textContent,document.getElementById('intrNext').getBoundingClientRect().height,Core.S.bank]")
    await tap('[data-act=bankNo]')
    for bank, want, tx in ((3500, [4000, 550], '가득'), (4000, [4000, 1200], '가득'), (4420, [4000, 1620], '가득'), (3000, [3900, 0], '3900')):
        r, q = await wave(bank, 100); check(r == want and tx in q[0] and q[1] < 20, f'{TH}: 통장 {bank} → {r}, 한 줄 {q}')
    await shot('6_row'); await ev("Core.S.bank=4420;1"); await pg.wait_for_timeout(300); t = await ev("document.getElementById('intrNext').textContent"); check('4420' in t, f'{TH}: 예전 저장의 통장은 그대로 보임 {t!r}')
    await tap('.wr-bk'); await shot('7_old')
    await tap('[data-act=bankNo]')
    check(await ev("!document.querySelector('.modal.bank')"), f'{TH}: 닫기')
    await ev("Core.S.chOff=null;Core.prepGo()"); await pg.wait_for_timeout(300)
    check(await ev("!Core.bankOk() && !Core.bankMove(10).ok"), f'{TH}: 웨이브 중에는 못 함')
    check(not errs, f'{TH}: 페이지 오류 없음 {errs[:3]}')
    await b.close()
async def main():
    async with async_playwright() as p:
        for th in THS: await run(p, th)
    print('FAIL' if fails else 'all ok'); sys.exit(1 if fails else 0)
asyncio.run(main())
