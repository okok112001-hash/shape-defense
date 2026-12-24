"""통장 (T48, 이자 거래) 검사와 캡처: 웨이브를 막으면 이자가 통장에 붙음, 정비 카드의 통장 줄, 통장 창의 넣기·빼기, 웨이브 중에는 못 함.
   통장은 최대 이자가 나오는 4000 까지만 차고 넘친 이자는 바로 재화로, 예전 저장의 넘친 통장도 다음 이자 때 (T73b).
   펼친 통장 창 (T73b-그림): 지난 이자 기록과 다음 이자 줄, 가득 차면 도장, 글이 칸을 넘지 않는지. 넘친 이자의 동전: 닿을 때마다 상점 버튼의 재화가 오르고,
   도중에 다른 창을 열거나 다음 웨이브를 눌러도 숫자가 맞고 동전이 안 남는지.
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
# 통장 줄은 꼭 [data-act=bankOpen] 으로 누른다: .wr-bk 는 상인 줄도 같은 모양이라, 웨이브 5쯤에 상인이 오면(15%) 상인 창이 열려 닫기(bankNo)를 기다리다 멈췄다
YS = "JSON.stringify([...document.querySelectorAll('.modal.bank .btn')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width].map(Math.round)}))"   # 버튼 자리
ROWS = "[...document.querySelectorAll('.bk-n:not(.hd)')].map(e=>[...e.children].map(c=>c.textContent).join('|'))"   # 장부의 줄: 웨이브|통장에|재화로
FIT = """(()=>{const B=document.querySelector('.bk-b').getBoundingClientRect(),M=document.querySelector('.modal.bank').getBoundingClientRect(),A=document.querySelector('#app').getBoundingClientRect(),o=[];
  for(const e of document.querySelectorAll('.modal.bank .bk-n>span,.modal.bank small,.modal.bank b,.modal.bank .btn'))if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')o.push(e.textContent);
  const c=(a,b)=>{const p=a.getBoundingClientRect(),q=b.getBoundingClientRect();return p.right>q.left+1};for(const r of document.querySelectorAll('.bk-n')){const s=r.children;if(c(s[0],s[1])||c(s[1],s[2]))o.push(r.textContent)}
  const g=document.createRange();for(const r of document.querySelectorAll('.bk-n>span+span')){g.selectNodeContents(r);const w=g.getBoundingClientRect();if(w.width&&w.left<r.previousElementSibling.getBoundingClientRect().right-8)o.push('넘침 '+r.textContent)}
  if(M.top<A.top||M.bottom>A.bottom||B.left<A.left||B.right>A.right)o.push('화면 밖');return o})()"""   # 넘치는 글이나 화면 밖으로 나간 것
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
    t = await ev("(document.querySelector('[data-act=bankOpen]')||{}).textContent||''")
    check('260' in t and '통장' in t, f'{TH}: 정비 카드 통장 줄 {t!r}')
    await shot('1_prep')
    await tap('[data-act=bankOpen]'); await pg.wait_for_timeout(500)
    check(await ev("!!document.querySelector('.modal.bank')"), f'{TH}: 통장 창')
    await shot('2_bank'); r = await ev(ROWS); check(r == ['1|+60|', '다음|+78|'], f'{TH}: 장부 {r}'); f = await ev(FIT); check(not f, f'{TH}: 넘치는 글 없음 {f}')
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
    await ev("(()=>{const S=Core.S;S.gold=9000;S.bank=0;S.invDirty=true})()"); await tap('[data-act=bankNo]'); await tap('[data-act=bankOpen]', 700)
    check(await ev("!document.querySelector('.bk-st.on')"), f'{TH}: 가득 차기 전에는 도장이 없음')
    await dep(0, 1); check(await ev("!!document.querySelector('.bk-st.on')"), f'{TH}: 가득 차면 도장'); s = await ev("[Core.S.gold,Core.S.bank,document.getElementById('bkG').textContent,document.getElementById('bkB').textContent]")
    check(s == [5000, 4000, '◆ 5000', '◆ 4000'], f'{TH}: 가득 {s}'); await shot('4_full')
    check(await ev("[...document.querySelectorAll('.modal.bank .bk-g')].map(e=>[...e.querySelectorAll('.btn')].map(b=>b.disabled))") == [[True, True], [False, False]], f'{TH}: 가득이면 넣기는 못 누름')
    check(await ev(YS) == y0, f'{TH}: 버튼 자리 그대로')
    await ev("Core.S.bank=3500;1"); await tap('[data-act=bankNo]'); await tap('[data-act=bankOpen]', 700); r = await ev(ROWS); check(r[-1] == '다음|+500|+550', f'{TH}: 넘칠 이자 미리 보기 {r}'); await shot('5_over')
    # 넘친 이자: 웨이브를 막으면 가득 채우고 나머지는 재화로. 가득인 통장, 예전 저장(4420)도
    async def wave(bank, gold):
        await ev(f"(()=>{{const S=Core.S;S.bank={bank};S.gold={gold};S.chOff=null;Core.prepGo();S.prep.rdy=0;S.spawnAcc=-1e9}})()"); await pg.wait_for_timeout(500); g = await ev("Core.S.gold"); await ev(END)
        await pg.wait_for_function("Core.S.prep.phase==='rest'", polling=20); r = await ev("[Core.S.bank,Core.S.gold]"); await pg.wait_for_timeout(4500)
        return [r[0], r[1] - g], await ev("[document.getElementById('intrNext').textContent,document.getElementById('intrNext').getBoundingClientRect().height,Core.S.bank]")
    await tap('[data-act=bankNo]')
    for bank, want, tx in ((3500, [4000, 550], '가득'), (4000, [4000, 1200], '가득'), (4420, [4000, 1620], '가득'), (3000, [3900, 0], '3900')):
        r, q = await wave(bank, 100); check(r == want and tx in q[0] and q[1] < 20, f'{TH}: 통장 {bank} → {r}, 한 줄 {q}')
    await shot('6_row'); await ev("Core.S.bank=4420;1"); await pg.wait_for_timeout(300); t = await ev("document.getElementById('intrNext').textContent"); check('4420' in t, f'{TH}: 예전 저장의 통장은 그대로 보임 {t!r}')
    await tap('[data-act=bankOpen]', 700); await shot('7_old'); r = await ev(ROWS)
    check(r == ['2|+500|+550', '3||+1200', '4|−420|+1620', '5|+900|', '다음|−420|+1620'], f'{TH}: 지난 이자 네 줄과 다음 {r}'); f = await ev(FIT); check(not f, f'{TH}: 넘치는 글 없음 {f}')
    # 기록이 없는 저장(이자를 받기 전, 기록을 남기기 전)
    for js, want in (("S.intr=null;delete S.intrL;S.bank=0;S.gold=0", ['다음|0|']), ("S.intr={n:7,v:300,g:0};delete S.intrL;S.bank=1300;S.gold=99999", ['7|+300|', '다음|+390|'])):
        await ev("(()=>{const S=Core.S;" + js + "})()"); await tap('[data-act=bankNo]'); await tap('[data-act=bankOpen]', 700); r = await ev(ROWS); f = await ev(FIT)
        check(r == want and not f, f'{TH}: 기록 없는 저장 {r} {f}'); await shot('8_none' if want[0][0] == '다' else '9_one')
    check(await ev(YS) == y0, f'{TH}: 버튼 자리 그대로 (빈 통장·큰 수)')
    await tap('[data-act=bankNo]')
    # 넘친 이자의 동전 (T73b-그림): 상점 버튼의 재화는 동전이 닿을 때 오른다
    G, FLY = "document.getElementById('goldHave').textContent", "(()=>{const c=document.getElementById('bkLayer');return !!c&&!c.hidden})()"
    async def over(bank=3500, gold=100):
        await ev(f"(()=>{{const S=Core.S;S.bank={bank};S.gold={gold};S.mc=null;S.chOff=null;Core.prepGo();S.prep.rdy=0;S.spawnAcc=-1e9}})()"); await pg.wait_for_timeout(500); await ev(END)
        await ev("Core.S.chOff=null;1"); await pg.wait_for_function(FLY, polling=20)
    real = "'◆ '+Math.floor(Core.S.gold)"
    await over(); seen = [await ev(G)]
    while await ev(FLY): seen.append(await ev(G)); await pg.wait_for_timeout(30)
    v = [int(x[2:]) for x in seen] + [int((await ev(G))[2:])]; u = sorted(set(v))
    check(v == sorted(v) and v[0] == v[-1] - 550 and len(u) > 2 and v[-1] == await ev("Math.floor(Core.S.gold)"), f'{TH}: 상점 버튼의 재화가 차례로 오름 {u}')
    for nm, js in (('상점', "document.querySelector('[data-act=shop]').click()"), ('대장간', "document.querySelector('[data-act=forge]').click()"), ('통장', "document.querySelector('[data-act=bankOpen]').click()"), ('다음 웨이브', "Core.prepGo()"), ('도전 창', "Core.S.chOff={c:['regen','guard'],t:0};Core.prepGo()")):
        for w in (150, 1000):   # 통장으로 날 때, 튀어나올 때
            await over(4420 if w == 150 else 3500); await pg.wait_for_timeout(w); fly = await ev(FLY); await ev(js); await pg.wait_for_timeout(250)
            t = await ev(f"[{G if '웨이브' not in nm else real}, {real}, {FLY}, Core.S.bank]"); check(fly and t[0] == t[1] and not t[2] and t[3] == 4000, f'{TH}: 도중에 {nm} ({w}ms) {t}')
            if nm == '통장': check(await ev("document.getElementById('bkB').textContent") == '◆ 4000' and await ev("document.getElementById('bkG').textContent") == t[1], f'{TH}: 열린 통장의 숫자')
            if nm == '도전 창': await ev("Core.chalAnswer(false)"); await pg.wait_for_timeout(700)
            elif nm != '다음 웨이브': await ev("(document.querySelector('[data-act=shopNo],[data-act=bankNo],[data-act=wclose],[data-act=fclose]')||document.querySelector('#overlay .x')||{click(){}}).click()"); await pg.wait_for_timeout(250)
    if await ev("Core.S.prep.phase!=='rest'"): await ev(END); await pg.wait_for_function("Core.S.prep.phase==='rest'", polling=20); await ev("Core.S.chOff=null;1"); await pg.wait_for_timeout(4000)
    await tap('[data-act=bankOpen]')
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
