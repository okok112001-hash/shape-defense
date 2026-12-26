"""블래스터 연출 캡처 (T82-그림). 먼저 python build.py
   가상 시계로 1/60초씩 정확히 흘리며 찍어, 다른 작업이 CPU 를 써도 같은 장면이 나온다. 장면마다 필요한 자리만 잘라 한 장(한 줄 N 칸)으로.
   python tests/blaster_fx_shots.py [테마,…=paper,navy] [장면,…=모두] [가로 세로=390 844]  -> dist/blfx/<테마>_<장면>.png, 오류가 있으면 FAIL
   환경변수 STEP=1: 모든 장면을 1/60초 간격으로(N=칸 수 와 함께). RM=1: 움직임 줄이기. PAGE=경로: 다른 html (기본 next/index.html)"""
import asyncio, base64, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist' / 'blfx'; OUT.mkdir(parents=True, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
VW, VH = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (390, 844)
CLOCK = """(()=>{const q=[];window.requestAnimationFrame=cb=>{q.push(cb);return q.length;};window.__ts=1000;performance.now=()=>window.__ts;
  window.__tick=n=>{for(let i=0;i<n;i++){window.__ts+=1000/60;for(const cb of q.splice(0))cb(window.__ts);}};})();"""
COL = [[250, .82], [262, .68], [240, .55], [255, .42]]
SIDE = [[150, .5], [165, .36], [350, .46], [342, .33], [140, .3], [360, .22]]
HG = lambda n, l=2, s=0, age=1: f"for(let i=0;i<{n};i++)w.hg=(w.hg||[]).concat({{l:{l},i,x:{l}*100+50+[0,-30,30,-15,15][i%5],d:62+19*(Math.floor(i/5)*2+(i%5<3?0:1)),t:S.t-{age},f:2,s:{s}}});"
# 장면: (찍은 스킬, 형태, 적 [x, 위에서의 비율, 종류], 준비 JS, 시작 조건 JS, 한 칸 사이 프레임, 칸 수, 자를 자리 [왼, 기지 위로 위 끝, 오른, 아래 끝], 배율)
Z = {
  'hang': ('{hang:3}', 0, [], HG(6) + 'w.hg.push({l:2,i:6,x:220,d:100,t:S.t,f:2,s:0},{l:2,i:7,x:280,d:100,t:S.t+.05,f:2,s:0})', '1', 1, 12, [175, 190, 325, -2], 1.6),            # 걸리는 순간
  'wall': ('{hang:3}', 0, [], HG(15), '1', 4, 4, [150, 200, 350, -2], 2.4),                                                    # 다 쌓인 벽
  'touch': ('{hang:3}', 0, [[238, .5], [262, .46, 'heavy']], HG(15) + "w.cd=99;S.enemies.forEach((e,i)=>{e.y=H-152-i*34;e.speed=.09})", "w.hg.length<15", 2, 12, [160, 230, 340, 30], 1.5),   # 닿아 깨짐
  'rain': ('{hang:3,spray:3,bltrain:1}', 0, COL[1:] + SIDE, HG(15) + "w.cd=0;w.bl=.5", "w.bl<.42", 3, 16, [90, 490, 410, -2], .8),   # 고개를 돌려 한꺼번에
  'turn': ('{hang:3,spray:3,bltrain:1}', 0, COL[1:] + SIDE, HG(15) + "w.cd=0;w.bl=.5", "w.bl<.36", 3, 12, [170, 200, 330, 20], 1.7),
  'lastbelt': ('{hang:3,spray:3,lastbelt:2}', 0, COL[1:] + SIDE, HG(4) + 'w.cd=0;w.bl=.03', 'w.lb>0', 2, 12, [110, 170, 390, -2], 1),
  'trcwake': ('{hang:3,tracer:3}', 0, COL[1:], HG(12) + "w.n=C.BL.trN[2]-1;w.cd=0", 'S.bullets.some(b=>b.trc)', 1, 12, [170, 330, 330, -2], 1.3),
  'hgend': ('{hang:3}', 0, [], HG(9) + "setTimeout(()=>0);for(const q of w.hg)S.fx.push({k:'hgx',d:.35,t:.35,x:q.x,y:H-q.d,c:'#6ee7ff'});w.hg=null", '1', 2, 10, [175, 160, 325, -2], 1.6),
  'shards': ('{stick:3}', 1, [[45, .3], [120, .3], [200, .3], [285, .3], [380, .3, 'heavy'], [60, .42, 'runner'], [140, .42, 'swarm'], [250, .52, 'charge'], [420, .42]], "w.cd=99;S.enemies.forEach((e,i)=>{e.pf=[1,2,3,4,4,3,4,4,4][i];e.pfS=C.stats(w)})", '1', 9, 2, [0, 420, 500, 270], 2),
  'old': ('{stick:3,uboom:3,oldshard:1}', 1, [[45, .3], [120, .3], [200, .3], [285, .3], [380, .3, 'heavy'], [60, .42, 'runner'], [140, .42, 'swarm'], [250, .52, 'charge'], [420, .42]], "w.cd=99;S.enemies.forEach((e,i)=>{e.pf=[3,6,10,14,12,11,9,13,8][i];e.pfS=C.stats(w)})", '1', 9, 2, [0, 420, 500, 270], 2),
  'boom5': ('{stick:3}', 1, [[250, .4]], "w.cd=99;const e=S.enemies[0];e.pf=4;e.pfS=C.stats(w);__at=()=>C.test.pfAdd(e,C.stats(w),1)", "__at&&(__at(),1)", 1, 16, [170, 400, 330, 240], 1.2),
  'chain': ('{stick:3,uboom:3}', 1, [[250, .4], [205, .42], [292, .37], [240, .34], [180, .35], [320, .43]], "w.cd=99;S.enemies.forEach((e,i)=>{e.pf=[4,3,2,1,0,0][i];e.pfS=C.stats(w)});const e=S.enemies[0];__at=()=>C.test.pfAdd(e,C.stats(w),1)", "__at&&(__at(),1)", 2, 14, [120, 440, 380, 210], 1),
  'boom15': ('{stick:3,uboom:3,oldshard:1}', 1, [[250, .4], [185, .42], [312, .37], [240, .3]], "w.cd=99;S.enemies.forEach((e,i)=>{e.pf=[14,3,6,0][i];e.pfS=C.stats(w)});const e=S.enemies[0];__at=()=>C.test.pfAdd(e,C.stats(w),1)", "__at&&(__at(),1)", 2, 16, [120, 440, 380, 210], 1),
  'dead': ('{stick:3,uboom:3,oldshard:1}', 1, [[250, .4], [185, .42], [312, .37], [240, .3], [215, .47], [290, .47]], "w.cd=99;S.enemies.forEach((e,i)=>{e.pf=[10,0,0,0,0,0][i];e.pfS=C.stats(w)});const e=S.enemies[0];__at=()=>{e.hp=1;C.hit(e,9,C.stats(w),true,true)}", "__at&&(__at(),1)", 2, 16, [120, 440, 380, 210], 1),
  'move': ('{stick:3,uboom:3,pfmove:1}', 1, [[250, .4], [165, .38], [330, .3]], "w.cd=99;S.enemies.forEach((e,i)=>{e.pf=[4,0,0][i];e.pfS=C.stats(w)});const e=S.enemies[0];__at=()=>{e.hp=1;C.hit(e,9,C.stats(w),true,true)}", "__at&&(__at(),1)", 2, 14, [120, 440, 380, 210], 1),
  'back': ('{stick:3,backbl:2}', 1, [[250, .62], [262, .52], [238, .43], [255, .35]], "w.cd=99;const e=S.enemies[0];e.pf=4;e.pfS=C.stats(w);__at=()=>C.test.pfAdd(e,C.stats(w),1)", "__at&&(__at(),1)", 2, 16, [180, 430, 320, 140], 1.1),
  'play0': ('{hang:3,spray:3,bltrain:1,tracer:3,lastbelt:2}', 0, COL[1:] + SIDE, HG(8) + 'w.cd=0', '1', 12, 8, [0, 530, 500, -2], .62),
  'play1': ('{stick:3,uboom:3,oldshard:1,deepst:3,backbl:2}', 1, [[250, .7], [222, .6], [268, .52], [240, .44], [262, .36], [205, .5], [300, .45]], 'w.cd=0', '1', 25, 8, [0, 530, 500, -2], .62),
}
ONLY = [n for n in (sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] else Z)]
fails = 0
SETUP = """([sk,form,foes])=>{const C=Core,S=C.S,H=C.H;C.seed(7);S.cheat.god=true;S.prep.rdy=0;S.prep.phase='wave';if(S.wave){S.wave.bq=[];S.wave.sT=-1;}S.spawnAcc=-1e9;S.crQ=0;S.pendingBoss=null;S.nextBoss=1e9;S.enemies.length=0;S.fx=[];S.bullets.length=0;S.pools=[];
  for(const [x,y,t] of foes){const e=C.spawn(t||'basic',Math.floor(x/100));e.x=x;e.y=H*y;e.speed=0;e.hp=e.maxHp=1e12;e.elite=0;}
  for(let k=0;k<5;k++)if(S.slots[k])S.slots[k].cd=1e9;
  const w=C.newWeapon('blaster');w.evo=true;w.form=form;w.lv=w.hi=95;w.skp=14;w.sk=eval('('+sk+')');w.augs=[];w.parts=[];w.cd=1e9;S.slots[2]=w;C.dirty(w);S.slotDirty=true;
  for(let r=0;r<4;r++){const o=S.m3.g[r*S.m3.C+2];if(o){o.s='blaster';o.st=0;}}
  window.__w=w;window.__at=null;__tick(20);}"""
RUN = """([pre,cond,gap,n,crop,k])=>{const C=Core,S=C.S,H=C.H,w=__w,cv=document.getElementById('field'),z=cv.width/C.W;eval(pre);let ok=0;
  for(let i=0;i<240&&!ok;i++){if(eval(cond))ok=1;else __tick(1);}
  const cw=Math.round((crop[2]-crop[0])*z*k),ch=Math.round((crop[1]-crop[3])*z*k),per=Math.min(n,Math.max(1,Math.floor(2400/(cw+4)))),s=document.createElement('canvas');s.width=per*(cw+4)-4;s.height=Math.ceil(n/per)*(ch+4)-4;const g=s.getContext('2d');g.fillStyle='#ff00ff';g.fillRect(0,0,s.width,s.height);
  const bg=getComputedStyle(document.getElementById('fieldWrap')).backgroundColor,bb=getComputedStyle(document.body).backgroundColor;
  for(let i=0;i<n;i++){__tick(gap);const x=i%per*(cw+4),y=Math.floor(i/per)*(ch+4);g.fillStyle=bb;g.fillRect(x,y,cw,ch);g.fillStyle=bg;g.fillRect(x,y,cw,ch);g.drawImage(cv,crop[0]*z,(H-crop[1])*z,(crop[2]-crop[0])*z,(crop[1]-crop[3])*z,x,y,cw,ch);}
  return [ok,s.toDataURL('image/png')];}"""
async def main():
    global fails
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS:
            c = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if os.environ.get('RM') else 'no-preference')
            await c.add_init_script(f"for(const k of ['shape-defense-','shape-defense-next-']){{localStorage.setItem(k+'theme','{th}');localStorage.setItem(k+'mute','1');localStorage.setItem(k+'tut','1');}}")
            await c.add_init_script(CLOCK)
            pg = await c.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.goto((ROOT / os.environ.get('PAGE', 'next/index.html')).as_uri()); await pg.evaluate('__tick(30)')
            for q in ('[data-act=opts]', '[data-act="testStart"]', '[data-act=pickRnd]', '[data-act=pickGo]'):
                await pg.evaluate("(q)=>{const e=document.querySelector(q);e&&e.click();__tick(40)}", q)
            for n in ONLY:
                sk, form, foes, pre, cond, gap, num, crop, k = Z[n]
                if os.environ.get('STEP'): gap = 1
                num = int(os.environ.get('N', num))
                await pg.evaluate(SETUP, [sk, form, foes]); await pg.wait_for_timeout(30)   # 빛 번짐 그림을 굽는 동안 잠깐
                ok, url = await pg.evaluate(RUN, [pre, cond, gap, num, crop, k])
                f = OUT / f'{th}_{n}.png'; f.write_bytes(base64.b64decode(url.split(',')[1]))
                bad = errs or not ok; fails += bool(bad); print('FAIL' if bad else 'ok  ', f, errs[:2], '' if ok else '장면이 안 나옴'); errs.clear()
            await c.close()
        await b.close()
    sys.exit(1 if fails else 0)
asyncio.run(main())
