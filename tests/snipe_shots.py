"""스나이퍼 스킬 연출 캡처 (T82-그림). 프레임을 직접 한 칸(1/60초)씩 넘기며 찍어, 컴퓨터가 바빠도 늘 같은 때를 찍는다. 먼저 python build.py
   python tests/snipe_shots.py [테마,…=paper,navy] [장면,…=모두] [html=next/index.html]  -> dist/snipe/<테마>_<장면>.png (페이지 오류가 있으면 FAIL)
   장면: crack 균열의 낌새와 부러짐 | crackb 적 종류마다 | bcrack 보스의 균열 여러 번 | ckill 균열로 쓰러짐 | wedge 쐐기탄이 박히고 파고들어 뚫고 나감 | wedge6 적 종류마다 여섯 개
         shard 블래스터 파편과 같이 | sleep 잠든 탄 (적 크기마다) | wake 깨어나 날아감 | hop 과잉 살상 + 증폭 전달 | hop0 과잉 살상만 | twin 이중 저격의 과잉 살상 | mark 조준 레이저 (예전과 같은지)
   환경변수 STEP=프레임 간격(장면의 기본값 대신), RM=1 움직임 줄이기, VP=360x640 (화면 크기), Z=확대 배율(기본 1), OUT=파일 이름 앞에 붙일 말"""
import asyncio, base64, os, sys, pathlib
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'dist' / 'snipe'
INIT = """(() => { const q = []; window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; }; window.__ts = 1000; performance.now = () => window.__ts;
  window.__tick = (n) => { for (let i = 0; i < n; i++) { window.__ts += 1000 / 60; for (const cb of q.splice(0)) cb(window.__ts); } }; })();"""
FIVE = "['basic','runner','swarm','heavy','split'].forEach((t,i)=>{const e=spawn(t,60+i*95,.42);const v=C.newWeapon('rail');v.evo=true;v.form=0;v.lv=v.hi=95;v.sk=Object.assign({},w.sk);v.cd=1e9;S.slots[i]=v;v.mk=e;v.mkN=%d;v.ckC=0;});"
CHIP = "set(e,'ckB',(e.ckB||0)+1);S.fx.push({k:'chip',d:.8,t:.8,x:e.x,y:e.y,r:e.r,et:e.type,boss:e.boss?1:0,e});"
HOPS = "[['basic',330,.62,7800],['heavy',120,.42,3300],['swarm',390,.3,1190],['heavy',250,.2,900],['basic',60,.7,300]].forEach(([t,x,y,h])=>{spawn(t,x,y).hp=h;S.enemies[S.enemies.length-1].maxHp=h;});w.cd=0"
# 장면마다: (자를 자리 [x, y, 너비, 높이]: 전장 좌표이고 y 만 높이 비율, 장 수, 줄마다 장 수, 프레임 간격, 찍은 스킬, 준비 JS, 프레임마다 JS)
#   JS 에서 쓰는 것: spawn(종류, x, y비율), set(물건, 이름, 값), w 스나이퍼, e0 처음 놓은 적, f 프레임 번호
Z = {
  'crack': ([150, .32, 200, 200], 24, 8, 3, '{laserm:3,markv:2,crack:1}', "const e=spawn('heavy',250,.45);w.mk=e;w.mkN=5;w.ckC=1;w.cd=0;e.hp=e.maxHp=5e11", "if(f===26)w.cd=0"),
  'crackz': ([200, .37, 100, 100], 16, 8, 5, '{laserm:3,markv:2,crack:1}', "const e=spawn('heavy',250,.45);w.mk=e;w.mkN=5;w.ckC=0", "const e=w.mk;if(f===6)w.ckC=1;if(f===30)w.ckC=2;if(f===60){w.ckC=0;" + CHIP + "}"),
  'crackb': ([10, .3, 480, 150], 12, 2, 9, '{laserm:3,markv:2,crack:1}', FIVE % 5, "if(f%18===0)S.slots.forEach(v=>{const e=v.mk;if((v.ckC=(v.ckC+1)%3)===0){" + CHIP + "}})"),
  'bcrack': ([120, .2, 260, 260], 15, 5, 14, '{laserm:3,markv:2,crack:1}', "const e=spawn('giant',250,.42);w.mk=e;w.mkN=5;w.ckC=0", "const e=w.mk;if(f%14===2){w.ckC=0;" + CHIP + "}if(f%14===8)w.ckC=2"),
  'bchip': ([90, .15, 320, 320], 18, 6, 2, '{laserm:3,markv:2,crack:1}', "const e=spawn('giant',250,.42);w.mk=e;w.mkN=5;w.ckC=1", "const e=w.mk;if(f===4)w.ckC=2;if(f===14){w.ckC=0;" + CHIP + "}"),
  'ckill': ([130, .32, 240, 200], 21, 7, 2, '{laserm:3,markv:2,crack:1}', "const e=spawn('heavy',250,.45);w.mk=e;w.mkN=5;w.ckC=2;e.maxHp=1e6;e.hp=C.stats(w).dmg*2.4;w.cd=0", ""),
  'wedge': ([160, .33, 180, 200], 32, 8, 3, '{wedgeb:3}', "spawn('heavy',250,.45);w.cd=0", "if(f===20||f===26){const q=e0.wdg[0].q;q.push({n:3,a:q[0].a+(f===20?.03:-.05)});}if(f===40||f===54||f===68)C.hit(e0,1,C.stats(S.slots[1]),true)"),
  'wedge6': ([40, .33, 410, 150], 15, 3, 4, '{wedgeb:3}', "for(const [t,x] of [['swarm',90],['basic',190],['heavy',300],['runner',400]]){const e=spawn(t,x,.44),q=[];for(let i=0;i<6;i++)q.push({n:3,a:-Math.PI/2-(250-x)*.0015+Math.sin(i*7)*.03});set(e,'wdg',[{w,T:-9,q,st:C.stats(w)}]);}", "if(f===14||f===28||f===42)for(const e of S.enemies.slice())C.hit(e,1,C.stats(S.slots[1]),true)"),
  'shard': ([90, .33, 320, 170], 4, 2, 8, '{wedgeb:3}', "const v=C.newWeapon('blaster');S.slots[1]=v;v.evo=true;v.form=1;v.lv=v.hi=95;v.sk={stick:3,uboom:3,deepst:3};v.cd=1e9;C.dirty(v);for(const [t,x] of [['basic',170],['heavy',310]]){const e=spawn(t,x,.44),q=[];for(let i=0;i<4;i++)q.push({n:3-(i<2),a:-1.57});set(e,'wdg',[{w,T:-9,q,st:C.stats(w)}]);e.pf=5;e.pfS=C.stats(v);e.pfT=99;}", ""),
  'sleep': ([10, .3, 480, 150], 8, 2, 14, '{overkill:3,sleepb:3}', "for(const [t,x] of [['swarm',60],['runner',150],['basic',240],['heavy',340],['heavy',435]])set(spawn(t,x,.42),'slp',x>400?[w,S.slots[0],S.slots[1]]:[w])", ""),
  'sleepb': ([120, .2, 260, 260], 3, 3, 20, '{overkill:3,sleepb:3}', "set(spawn('giant',250,.42),'slp',[w,S.slots[0]])", ""),
  'wake': ([40, .15, 420, 330], 30, 6, 1, '{overkill:3,relay:2,sleepb:3}', "const e=spawn('basic',330,.52),b=spawn('heavy',130,.27);e.maxHp=6e6;e.hp=1;b.hp=2e12;set(e,'slp',[w])", "if(f===4)C.hit(e0,9,C.stats(S.slots[1]),true,true)"),
  'hop': ([10, .15, 480, 420], 30, 6, 1, '{overkill:3,relay:2}', HOPS, ""),
  'hop0': ([10, .15, 480, 420], 18, 6, 1, '{overkill:3}', HOPS, ""),
  'twin': ([10, .15, 480, 420], 36, 6, 1, '{overkill:3,relay:2,twinsn:3}', "[['basic',370,.64,7900],['heavy',420,.4,3200],['heavy',250,.2,1250],['basic',130,.62,1240],['swarm',70,.4,1230],['heavy',150,.24,1220],['basic',460,.75,1180],['basic',30,.76,5]].forEach(([t,x,y,h])=>{const e=spawn(t,x,y);e.hp=e.maxHp=h;});S.enemies[2].hp=1200;w.cd=0", ""),
  'mark': ([10, .3, 480, 150], 6, 2, 30, '{laserm:3}', FIVE % 0, "S.slots.forEach(v=>{v.mkN=Math.min(5,Math.floor(f/30)+1)})"),
}
WAIT = ('crack', 'ckill', 'wedge', 'hop', 'hop0', 'twin')   # 첫 저격선이 나올 때까지 넘긴 뒤 찍기 시작하는 장면
RUN = """async ([sk, pre, each, wait, crop, n, per, step, z]) => {
  const C = Core; __tick(5); C.S.prep.rdy = 0; for (let i = 0; i < 400 && !C.S.wave; i++) __tick(1);
  const S = C.S, H = C.H, set = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, configurable: true });
  S.cheat.god = true; S.wave.bq = []; S.wave.sT = -1; S.spawnAcc = -1e9; S.crQ = 0; S.pendingBoss = null; S.enemies.length = 0; S.fx.length = 0;
  const spawn = (t, x, y) => { const e = C.spawn(t, Math.floor(x / 100)); e.x = x; e.y = H * y; e.speed = 0; e.born = -9; e.bt = 1e9; e.hp = e.maxHp = 1e12; return e; };
  for (let k = 0; k < 5; k++) if (S.slots[k]) S.slots[k].cd = 1e9;
  const w = C.newWeapon('rail'); w.evo = true; w.lv = w.hi = 95; w.skp = 10; w.sk = (0, eval)('(' + sk + ')'); w.form = w.sk.overkill ? 1 : 0; w.augs = []; w.cd = 1e9; S.slots[2] = w; S.slotDirty = true;
  for (let r = 0; r < 4; r++) { const o = S.m3.g[r * S.m3.C + 2]; if (o) { o.s = 'rail'; o.st = 0; } } C.dirty(w);
  new Function('C', 'S', 'H', 'w', 'spawn', 'set', pre)(C, S, H, w, spawn, set); const e0 = S.enemies[0], go = new Function('C', 'S', 'w', 'e0', 'f', 'set', each);
  const hold = () => { for (const v of S.slots) if (v && v !== w) v.cd = 1e9; for (const e of S.enemies) e.speed = 0; };
  if (wait) { for (let i = 0; i < 400 && !S.fx.some((f) => f.k === 'rail'); i++) { hold(); __tick(1); } w.cd = 1e9; }
  const cv = document.querySelector('#field'), k = cv.width / C.W, cw = crop[2] * k, ch = crop[3] * k, sh = document.createElement('canvas'), g = sh.getContext('2d'), gp = 4, W1 = Math.round(cw * z), H1 = Math.round(ch * z);
  hold(); __tick(1);
  sh.width = per * (W1 + gp) - gp; sh.height = Math.ceil(n / per) * (H1 + gp) - gp; g.fillStyle = '#fff'; g.fillRect(0, 0, sh.width, sh.height);
  for (let i = 0, f = 0; i < n; i++) {
    g.drawImage(cv, crop[0] * k, crop[1] * H * k, cw, ch, (i % per) * (W1 + gp), Math.floor(i / per) * (H1 + gp), W1, H1);
    for (let j = 0; j < step; j++, f++) { hold(); go(C, S, w, e0, f, set); __tick(1); if (w.cd > 1) w.cd = 1e9; }
    await new Promise((r) => setTimeout(r, 0));
  }
  return sh.toDataURL('image/png'); }"""
async def one(b, th, name, html):
    (x, y, cw, ch), n, per, step, sk, pre, each = Z[name]; step = int(os.environ.get('STEP', step)); vw, vh = map(int, os.environ.get('VP', '390x844').split('x')); z = float(os.environ.get('Z', 1))
    c = await b.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if os.environ.get('RM') else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{th}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');")
    await c.add_init_script(INIT); pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto((ROOT / html).as_uri()); await pg.wait_for_timeout(300); await pg.evaluate('__tick(3)')
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(200)
    await pg.locator('[data-act="pickRnd"]').first.tap(); await pg.wait_for_timeout(100); await pg.locator('[data-act="pickGo"]').first.tap(); await pg.wait_for_timeout(200)
    url = await pg.evaluate(RUN, [sk, pre, each, name in WAIT, [x, y, cw, ch], n, per, step, z])
    OUT.mkdir(parents=True, exist_ok=True); p = OUT / f"{os.environ.get('OUT', '')}{th}_{name}.png"; p.write_bytes(base64.b64decode(url.split(',')[1])); print('FAIL' if errs else 'ok  ', p, errs[:2]); await c.close(); return bool(errs)
async def main():
    ths = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(','); names = sys.argv[2].split(',') if len(sys.argv) > 2 else list(Z); html = sys.argv[3] if len(sys.argv) > 3 else 'next/index.html'; bad = 0
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in ths:
            for nm in names:
                try: bad += await one(b, th, nm, html)
                except Exception as ex: bad += 1; print('FAIL', th, nm, str(ex)[:600])
        await b.close()
    sys.exit(1 if bad else 0)
if __name__ == '__main__': asyncio.run(main())
