"""특별 파츠 (T18) 그림 검사와 캡처: 파츠 아이콘과 모서리 출처 표시(인벤토리·대장간), 석판 각인기의 돌, 무기 칸 위의 충전 코일·순발 회로·사신의 서약·유격 동력기.
   실행 (저장소 루트, 먼저 python build.py): python tests/sp_shots.py [테마들 쉼표로, 기본 paper,navy] [rm]
   결과: dist/sp/<테마>_<이름>.png, 실패하면 FAIL 줄과 종료 코드 1"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'sp'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
RM = 'rm' in sys.argv[2:]
VW, VH = 390, 760
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def run(b, TH):
    c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if RM else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}'); localStorage.setItem('shape-defense-mute','1');")
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(600)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(500)
    if await pg.query_selector('[data-act=pickRnd]'): await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(250); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(700)   # 시작 무기 고르기
    ev, wait = pg.evaluate, pg.wait_for_timeout
    pre = f'{TH}{"_rm" if RM else ""}_'
    y0 = await ev("document.getElementById('weapons').getBoundingClientRect().top") - 66
    async def shot(tag, full=False, h=None):
        await pg.screenshot(path=os.path.join(OUT, pre + tag + '.png'), clip=None if full else {'x': 0, 'y': y0, 'width': VW, 'height': h or VH - y0})
    # 무기 칸: 충전 코일(끊김) / 순발 회로 / 사신의 서약 / 석판 각인기 / 충전 코일(이어짐)
    await ev("""(()=>{const S=Core.S;S.cheat.god=true;S.spawnAcc=-1e9;S.enemies=[];
      ['laser','tesla','shotgun','blaster','pulse'].forEach((t,k)=>{const w=Core.newWeapon(t);w.lv=w.hi=12+k;S.slots[k]=w;});
      const P=id=>({kind:'p',id,g:3}),s=S.slots;s[0].parts[0]=P('coil');s[1].parts[0]=P('quick');s[2].parts[0]=P('clutch');s[3].parts[0]=P('slab');s[4].parts[0]=P('coil');
      s.forEach(w=>Core.dirty(w));if(S.prep.rdy)S.prep.rdy=0.01;
      window.__set=(n)=>{const b=S.m3,T=s.map(w=>w.type);for(let i=0;i<b.g.length;i++){const o=b.g[i],c=i%b.C,r=Math.floor(i/b.C);o.st=0;delete o.sv;o.s=r<n[c]?T[c]:T[(c+1+(r%2))%5];}
        for(const [i,t] of [[8,'blaster'],[13,'blaster'],[20,'blaster']]){b.g[i].st=1;b.g[i].sv=t;b.g[i].s=t;}};
      window.__set([0,3,2,3,0]);S.slotDirty=true;})()""")
    await wait(700); await shot('1_carve')
    await wait(1900); await shot('2_charging')                      # 코일 둘 다 감기는 중, 두건 표식
    await ev("(()=>{const S=Core.S;S.slots[0].chg=Core.COIL.cap;window.__set([0,2,2,3,3]);})()")   # 순발 켜짐, 5번 코일은 쏘며 풀림
    await wait(130); await shot('3_quick_start')
    await wait(900); await shot('4_quick_on')
    await wait(1500); await shot('5_quick_late')
    slot = "[data-slot='2']"
    await pg.tap(slot); await wait(350); await shot('6_clutch_sel')
    check(await ev("Core.clutchReady(2)"), f'{TH}: 사신의 서약 준비')
    await pg.tap(slot)
    for i, t in enumerate([40, 60, 60, 250, 1200, 1500]):
        await wait(t); await shot(f'7_clutch_{i}')
    check(await ev("Core.S.slots[2].cbT > 0"), f'{TH}: 사신의 서약 켜짐')
    await wait(1500); await shot('8_clutch_end')
    check(await ev("!(Core.S.slots[2].cbT > 0) && !Core.clutchReady(2)"), f'{TH}: 사신의 서약 끝남, 웨이브에 한 번')
    # 유격 동력기: 남은 시간이 다른 칸들, 옮긴 순간, 끝난 뒤
    await ev("(()=>{const S=Core.S;S.slots.forEach(w=>{w.parts=[{kind:'p',id:'roam',g:3},null,null];w.cbT=0;Core.dirty(w);});S.slotDirty=true;S.slots[4].mvT=3;})()")
    await wait(900); await ev("Core.S.slots[3].mvT=3"); await wait(900); await ev("Core.S.slots[2].mvT=3"); await wait(300)
    await ev("Core.swapSlots(0,1);Core.S.slotDirty=true")
    for i, t in enumerate([40, 60, 500, 1200]):
        await wait(t); await shot(f'r_roam_{i}', h=170)
    await wait(2600); await shot('r_roam_end', h=170)
    check(await ev("Core.S.slots.every(w => !(w.mvT > 0))"), f'{TH}: 유격 동력기 끝남')
    await ev("(()=>{const S=Core.S;S.slots.forEach((w,k)=>{w.parts=[{kind:'p',id:['coil','quick','clutch','slab','coil'][k],g:3},null,null];Core.dirty(w);});S.slotDirty=true;})()")
    # 정비 시간: 인벤토리와 대장간
    await ev("""(()=>{const S=Core.S,wv=S.wave;S.inv=Array(15).fill(null);Core.SP_IDS.forEach((id,i)=>S.inv[i]={kind:'p',id,g:3});S.inv[13]={kind:'p',id:'core',g:3};S.inv[14]={kind:'p',id:'heat',g:2};
      S.base.parts[0]={kind:'p',id:'heart',g:3};S.base.parts[1]={kind:'p',id:'medal',g:3};S.slots[2].parts[1]={kind:'p',id:'mimic',g:3};S.slots[2].parts[2]={kind:'p',id:'heat',g:2};Core.dirty(S.slots[2]);
      S.wt=wv.t0+Core.PREP.spawnT;wv.bq=[];S.pendingBoss=null;S.enemies=[];S.invDirty=true;})()""")
    await wait(3200); await shot('9_inv')
    check(await ev("document.querySelectorAll('#bottom .spm').length") == await ev("Core.S.inv.filter(p=>p&&p.kind==='p'&&Core.PARTS[p.id].sp).length"), f'{TH}: 인벤토리 특별 파츠마다 출처 표시')
    check(await ev("document.getElementById('spCv').hidden"), f'{TH}: 정비 때 무기 칸 그림 없음')
    await pg.tap('#forgeBtn'); await wait(500); await ev("document.querySelector('[data-fw=\"2\"]').click()"); await wait(500); await shot('a_forge_w', True)
    await ev("[...document.querySelectorAll('.fg-tabs button')][1].click()"); await wait(500); await shot('b_forge_b', True)
    check(not errs, f'{TH}: 페이지 오류 {errs[:3]}'); await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for TH in THS: await run(b, TH)
        await b.close()
    if fails: print('실패', len(fails)); sys.exit(1)
asyncio.run(main())
