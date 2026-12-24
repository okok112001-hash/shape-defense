"""대장간 (T13e) 검사와 캡처. 정비 시간에 대장간을 열고 모든 기능을 한 번씩 실행한다:
   무기 탭(무기 바꾸기, 강화, 파츠 장착·해제, 장착 해제 없음, 무기를 인벤토리로 끌어도 안 들어감, 진화, 스킬), 기지 탭(강화, 기지 파츠 장착), 용해로 탭(고르기, 등급으로 선택, 분해, 제조. 자세한 것은 cut_shots.py),
   웨이브 중 잠금, 무기 두 번 누르기로 열기, 바깥 누르면 닫기, 다시 열면 마지막 탭.
   실행 (저장소 루트, 먼저 python build.py): python tests/forge_shots.py [테마들 쉼표로, 기본 paper,navy] [가로 세로]
   결과: dist/forge/shot_<테마>_<번호>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'forge')
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (390, 760)
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def run(b, TH, full):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=1, has_touch=True, is_mobile=True)
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}')")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
    if await pg.query_selector('[data-act=pickRnd]'):   # 시작 무기 고르기: 무작위로 채우고 시작, 준비 시간은 건너뜀
        await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(250); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(600)
        await pg.evaluate("Core.S.prep && (Core.S.prep.rdy = 0)")
    ev = pg.evaluate
    n = [0]
    async def shot(tag):
        n[0] += 1; await pg.wait_for_timeout(250)
        await pg.screenshot(path=os.path.join(OUT, f'shot_{TH}_{VW}_{n[0]:02d}_{tag}.png'))
    async def tap(sel_):
        await pg.tap(sel_); await pg.wait_for_timeout(180)
    async def pick_aug():   # 증강 창: 나타난 뒤 0.4초가 지나야 누를 수 있다
        await pg.wait_for_timeout(1100); await tap('[data-aug="0"]'); await pg.wait_for_timeout(450); await tap('[data-act=augOk]')
    has = lambda sel_: ev(f"!!document.querySelector({sel_!r})")
    # 웨이브 중: 대장간이 없고(판), 무기를 두 번 눌러도 안 열린다
    await ev("(()=>{const S=Core.S;S.cheat.god=true;})()")
    await tap('[data-slot="0"]'); await tap('[data-slot="0"]')
    check(not await has('.modal.fg'), '웨이브 중에는 무기를 두 번 눌러도 대장간이 안 열림')
    # 정비로: 적을 다 나오게 하고 지운다. 재화, 파츠 몇 개
    await ev("""(()=>{const S=Core.S,wv=S.wave;S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;S.enemies=[];S.gold=20000;S.melt=40;
      const P=(id,g)=>({kind:'p',id,g});S.inv=Array(15).fill(null);[P('crowd',1),P('lone',2),P('wire',2),P('heat',0),P('hunt',0),P('crowd',0),P('kboom',0)].forEach((it,i)=>S.inv[i]=it);
      const w=S.slots[1];w.lv=99;w.hi=95;Core.dirty(w);const v=S.slots[2];v.lv=23;v.hi=20;Core.dirty(v);S.invDirty=true;S.slotDirty=true;})()""")
    await pg.wait_for_timeout(2600)
    await pg.tap('#fieldWrap', position={'x': 30, 'y': 30}); await pg.wait_for_timeout(200)   # 웨이브 때 고른 무기 칸 선택 풀기
    check(await ev("Core.S.prep.phase") == 'rest', '정비 시간')
    check(await has('#forgeBtn') and await has('#shopBtn') and not await has('#upBtn') and not await has('[data-act=meltOn]') and not await has('.bbtn'),
          '아래 버튼은 상점과 대장간 둘 (강화·용해로·기지 버튼 없음)')
    if full: await shot('prep')
    # 대장간 열기: 첫 무기, 무기 탭
    await tap('#forgeBtn')
    check(await has('.modal.fg') and await ev("document.querySelector('.fg-tabs .on').dataset.ft") == 'w', '대장간 버튼: 무기 탭으로 열림')
    t = await ev("document.querySelector('.fg-up').innerText+(document.querySelector('.fgs .sc-g').innerText.includes('◆')?' 재화':'')")   # 보유 재화는 장면 위쪽에
    check('재화' in t and '비용' in t and '성공 확률' in t, '강화 버튼에 재화·비용·성공 확률 ' + t.replace('\n', ' '))
    check(await ev("!!document.querySelector('.fg-tabs [data-ft=w] svg') && !!document.querySelector('.fg-tabs [data-ft=b] svg') && !!document.querySelector('.fg-tabs [data-ft=m] svg')"), '탭 세 개에 그림')
    check(not await ev("/게이지|조각 \\d/.test(document.querySelector('.fg-head').innerText)"), '머리에 조각·게이지 숫자 없음')
    await shot('w0')
    # T16b: 무기 설명·안내 문구 없음, 빈 파츠 칸 표시(인벤토리에 달 수 있는 파츠가 있을 때만), 알림은 겹쳐 뜨고 강화 버튼을 밀지 않음
    desc0 = await ev("Core.WEAPONS[Core.S.slots[0].type].desc")
    card = await ev("document.querySelector('.fg-card').innerText")
    check(desc0 not in card and '파츠 칸을 누르면' not in card, '대장간에 무기 설명·안내 문구 없음')
    check(await ev("document.querySelector('#wmInfo').offsetHeight") == 0, '알림이 없으면 알림 자리 없음')
    check(await ev("Core.S.slots[0].parts.includes(null)") and await has('.fpt.empty.can .fpa') and await ev("[...document.querySelectorAll('.fpt.empty')].every(e=>e.querySelector('.gpt')&&e.textContent.includes('파츠'))"), '빈 칸 + 달 수 있는 파츠 있음: 표시 (그림과 글도 남음)')
    await ev("(()=>{const S=Core.S;window.__inv=S.inv.slice();S.inv=S.inv.map(x=>x&&x.kind==='p'&&!Core.PARTS[x.id].base?null:x);S.invDirty=true;})()")
    await tap('[data-fw="1"]'); await tap('[data-fw="0"]')
    check(not await has('.fpt.empty.can') and await has('.fpt.empty .gpt'), '달 수 있는 파츠 없음: 표시 없음')
    await shot('w0none')
    await ev("(()=>{const S=Core.S;S.inv=Array(15).fill(null);S.inv[0]={kind:'p',id:'spread',g:1};S.invDirty=true;})()")
    area0 = await ev("!!Core.stats(Core.S.slots[0]).capOn")
    await tap('[data-fw="1"]'); await tap('[data-fw="0"]')
    check(await has('.fpt.empty.can') == area0, f'범위 무기 전용 파츠만 있을 때: 범위 무기({area0})에만 표시')
    await ev("(()=>{const S=Core.S;S.inv=window.__inv;S.invDirty=true;})()")
    await tap('[data-fw="1"]'); await tap('[data-fw="0"]')
    y0 = await ev("document.querySelector('.fg-up').getBoundingClientRect().y")
    await ev("Core.S.gold=0"); await tap('[data-act=wup]')
    check(await ev("document.querySelector('#wmInfo').innerText.includes('부족')") and await ev("document.querySelector('.fg-up').getBoundingClientRect().y") == y0, '알림은 카드 위에 겹쳐 뜨고 강화 버튼은 그대로')
    await shot('w0msg')
    await ev("Core.S.gold=20000"); await pg.wait_for_timeout(2600)
    # 무기 바꾸기 → 49강 무기 강화 (50강) → 증강 고르기 창이 뜨면 고름
    await ev("(()=>{const w=Core.S.slots[1];w.lv=w.hi=49;Core.dirty(w)})()")
    await tap('[data-fw="1"]')
    check(await ev("document.querySelector('.fg-chip.on').dataset.fw") == '1', '무기 고르기 줄로 다른 무기')
    lv0 = 49; sh0 = await ev("Core.S.gold")
    await ev("Core.S.cheat.succ=true")
    await tap('[data-act=wup]')
    check(await ev("Core.S.slots[1].lv") == lv0 + 1 and await ev("Core.S.gold") < sh0, f'강화 {lv0} -> {await ev("Core.S.slots[1].lv")}, 재화 줄어듦')
    if await ev("!!Core.S.pendingAug"):
        await pick_aug()
        check(not await ev("!!Core.S.pendingAug") and await has('.modal.fg'), '증강을 고르고 대장간으로 돌아옴')
    check(await ev("document.querySelector('.fg-up').disabled") and await has('[data-act=evoOpen]'), '50강: 강화는 멈추고 진화 버튼')
    await shot('w100')
    # 진화
    await tap('[data-act=evoOpen]'); await tap('[data-evf="0"]'); await tap('[data-act=evoOk]'); await pg.wait_for_timeout(400)
    check(await ev("Core.S.slots[1].evo === true"), '진화')
    await pg.wait_for_timeout(2900); check(await has('.modal.skm'), '진화 연출 뒤 스킬 창이 이어서 뜸'); await tap('[data-act=skClose]')
    await tap('[data-slot="1"]'); await tap('[data-slot="1"]')
    check(await has('.modal.fg') and await ev("document.querySelector('.fg-chip.on').dataset.fw") == '1', '무기를 두 번 누르면 그 무기의 대장간')
    check(await has('[data-act=skOpen]'), '진화한 무기: 스킬 버튼')
    await tap('[data-act=skOpen]')
    check(await has('.modal.skm .skfoot') and await has('[data-act=skUp]'), '스킬 창 열림 (형태의 나무)')
    await tap('[data-act=skClose]')
    check(await has('.modal.fg'), '스킬 창 닫으면 대장간')
    # 파츠: 빈 칸을 누르면 인벤토리 파츠 목록 → 장착 → 해제
    await tap('[data-fw="2"]')
    np0 = await ev("Core.S.slots[2].parts.filter(Boolean).length")
    await tap('.fpt.empty'); await tap('[data-wput]')
    check(await ev("Core.S.slots[2].parts.filter(Boolean).length") == np0 + 1 and await has('.modal.fg'), '파츠 장착 (대장간 안)')
    await shot('wpart')
    await tap('.fpt:not(.empty)'); await pg.wait_for_timeout(250); await tap('[data-act=wdetach]')   # 파츠 창은 연 직후 0.35초 안 눌림
    check(await ev("Core.S.slots[2].parts.filter(Boolean).length") == np0, '파츠 해제')
    # 인벤토리에서 무기 칸으로 바로 장착 (대장간 밖)
    await tap('[data-act=wclose]')
    check(not await has('.modal.fg'), '닫기')
    ip = await ev("Core.S.inv.findIndex(x=>x&&x.kind==='p'&&!Core.PARTS[x.id].base)")
    await tap(f'[data-inv="{ip}"]'); await tap('[data-slot="3"]')
    check(await ev("Core.S.slots[3].parts.filter(Boolean).length") >= 1, '인벤토리 파츠 → 무기 칸 바로 장착 (그대로)')
    # 기지 탭: 다시 열면 마지막 탭(무기), 기지 탭 강화, 기지 파츠
    await tap('#forgeBtn')
    check(await ev("document.querySelector('.fg-tabs .on').dataset.ft") == 'w' and await ev("document.querySelector('.fg-chip.on').dataset.fw") == '2', '다시 열면 마지막 탭·무기')
    await tap('[data-ft=b]')
    bl = await ev("Core.S.base.lv")
    await tap('[data-act=bup]')
    check(await ev("Core.S.base.lv") == bl + 1, '기지 강화')
    if await ev("!!Core.S.pendingAug"): await pick_aug()
    await tap('.fpt.empty'); await tap('[data-wput]')
    check(await ev("Core.S.base.parts.filter(Boolean).length") == 1, '기지 파츠 장착')
    check('모든 무기와 기지에 적용' in await ev("document.querySelector('.fg-card').innerText") and '칸을 누르면' not in await ev("document.querySelector('.fg-card').innerText"), '기지 탭: 효과 범위 한 줄만')
    await shot('base')
    # 바깥을 누르면 닫힘, 다시 열면 기지 탭
    await ev("document.getElementById('overlay').dispatchEvent(new MouseEvent('click',{bubbles:true}))")   # 창 바깥(어두운 바탕)을 누름
    await pg.wait_for_timeout(150)
    check(not await has('.modal.fg'), '바깥을 누르면 닫힘')
    await tap('#forgeBtn')
    check(await ev("document.querySelector('.fg-tabs .on').dataset.ft") == 'b', '다시 열면 기지 탭')
    # 용해로 탭: 게이지, 고르기, 분해, 등급으로 선택, 제조
    await tap('[data-ft=m]')
    check(await has('.fgm .fur-t') and '게이지' in await ev("document.querySelector('.fgm .fur-t').innerText"), '용해로 탭에 게이지')
    cells = await ev("[...document.querySelectorAll('#overlay .cell.meltable')].map(e=>e.dataset.inv).sort((a,b)=>Core.S.inv[a].g-Core.S.inv[b].g)")   # 낮은 등급부터 (영웅 이상은 한 번 더 눌러야 함)
    await tap(f'#overlay [data-inv="{cells[0]}"]')
    check(await ev("document.querySelectorAll('#overlay .cell.msel').length") == 1, '녹일 것 고르기')
    await shot('melt')
    m0 = await ev("Core.S.melt||0"); k0 = await ev("Core.S.inv.filter(Boolean).length")
    await tap('[data-act=meltBulk]')
    check(await ev("Core.S.melt||0") > m0 and await ev("Core.S.inv.filter(Boolean).length") == k0 - 1, '고른 하나 분해')
    k1 = await ev("Core.S.inv.filter(Boolean).length")
    await ev("(()=>{const i=Core.S.inv.indexOf(null);Core.S.inv[i]={kind:'p',id:'heat',g:0}})()"); c0 = await ev("Core.S.inv.filter(o=>Core.meltPick(o,0)).length")
    await tap('[data-act=meltBulk]'); check(await ev("Core.S.inv.filter(Boolean).length") == k1 + 1, '안 고르고 분해: 아무것도 안 녹음')
    await tap('[data-act=meltSel]'); await tap('[data-act=meltBulk]')
    check(await ev("Core.S.inv.filter(Boolean).length") == k1 + 1 - c0, f'선택(일반까지)·분해: {c0}개')
    await ev("Core.S.melt=500"); await tap('[data-ft=w]'); await tap('[data-ft=m]')
    k2 = await ev("Core.S.inv.filter(Boolean).length")
    await tap('[data-act=craft]')
    check(await ev("Core.S.inv.filter(Boolean).length") == k2 + 1, '제조')
    await shot('melt2')
    # 장착 해제 없음 (연결 모드: 무기는 인벤토리에 들어가지 않는다)
    await tap('[data-ft=w]'); await tap('[data-fw="4"]')
    check(not await has('[data-act=wunequip]'), '장착 해제 버튼 없음')
    await tap('[data-act=wclose]')
    # 무기 칸을 인벤토리로 끌어도 들어가지 않음
    async def drag_to(src_js, dst_js):
        a = await ev(f"(()=>{{const r=({src_js}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()")
        bb = await ev(f"(()=>{{const r=({dst_js}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()")
        await pg.mouse.move(a[0], a[1]); await pg.mouse.down()
        for i in range(1, 9):
            await pg.mouse.move(a[0] + (bb[0] - a[0]) * i / 8, a[1] + (bb[1] - a[1]) * i / 8); await pg.wait_for_timeout(30)
        await pg.mouse.up(); await pg.wait_for_timeout(600)   # 끌기 직후 0.4초의 누름은 무시된다
    t3, t2 = await ev("Core.S.slots[3].type"), await ev("Core.S.slots[2].type")
    await drag_to("document.querySelector('[data-slot=\"3\"]')", "document.querySelector('[data-slot=\"2\"]')")
    check(await ev("Core.S.slots[2].type") == t3 and await ev("Core.S.slots[3].type") == t2, '무기 칸끼리 끌면 바뀜 (끌기 확인)')
    await drag_to("document.querySelector('[data-slot=\"3\"]')", "[...document.querySelectorAll('#bottom [data-inv]')].find(e=>!Core.S.inv[+e.dataset.inv])")
    check(await ev("!!Core.S.slots[3] && !Core.S.inv.some(x=>x&&x.kind==='w')"), '무기 칸을 인벤토리로 끌어도 그대로')
    # 다음 웨이브: 대장간을 열어 둔 채 시작할 수 없게 창이 덮는다. 닫고 시작하면 대장간 버튼이 잠김
    await pg.evaluate("Core.S.prep.up=1"); await tap('[data-act=prepGo]'); await pg.wait_for_timeout(300)
    if await has('[data-act=prepAskGo]'): await tap('[data-act=prepAskGo]')   # 아직 할 수 있는 것이 있으면 묻는 창 (재화가 남음 등)
    await pg.wait_for_timeout(500)
    check(await ev("Core.S.prep.phase") == 'wave' and not await has('#forgeBtn'), '웨이브 시작: 판이 나오고 대장간 버튼 없음')
    check(not errs, f'페이지 오류 없음 {errs[:2]}')
    await c.close()

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for i, TH in enumerate(THS):
            print('==', TH, VW, VH)
            await run(b, TH, i == 0)
        await b.close()
    print('FAILS', len(fails))
    sys.exit(1 if fails else 0)
asyncio.run(main())
