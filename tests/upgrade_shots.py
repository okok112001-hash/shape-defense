"""배포된 판에서 하던 게임이 새 빌드에서 이어지는지: 이전 커밋의 next/ 로 저장을 만들고, 같은 주소(https)에서 지금 next/ 로 바꿔 다시 연다.
   무기 8종을 예전 방식(100강 진화, 0강부터 다시)으로 진화시키고 스킬을 찍은 저장, 진화 전 100강·73강, 정비·웨이브 중. 오프라인 캐시(sw.js)가 새 판을 받아 오는지도 본다.
   실행: python build.py && python tests/upgrade_shots.py [이전 커밋=e23c041]   (openssl 필요)  -> dist/upgrade/"""
import asyncio, http.server, os, pathlib, ssl, subprocess, sys, tarfile, io, tempfile, threading
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT/'dist/upgrade'; OUT.mkdir(parents=True, exist_ok=True)
OLD = sys.argv[1] if len(sys.argv) > 1 else 'e23c041'
TMP = pathlib.Path(tempfile.mkdtemp()); (TMP/'old').mkdir()
tarfile.open(fileobj=io.BytesIO(subprocess.check_output(['git', 'archive', OLD, 'next'], cwd=ROOT))).extractall(TMP/'old', filter='data')
subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '//CN=localhost' if os.name == 'nt' else '/CN=localhost', '-keyout', str(TMP/'k.pem'), '-out', str(TMP/'c.pem')], check=True, capture_output=True)
cur = {'dir': str(TMP/'old'), 'down': False}
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, p): self.directory = cur['dir']; return super().translate_path(p)
    def do_GET(self):
        if cur['down']: self.close_connection = True; self.connection.close(); return
        super().do_GET()
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); cx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); cx.load_cert_chain(TMP/'c.pem', TMP/'k.pem')
srv.socket = cx.wrap_socket(srv.socket, server_side=True); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'https://localhost:{srv.server_address[1]}/next/'
bad = []
def check(ok, m): print(('OK  ' if ok else 'FAIL'), m); (None if ok else bad.append(m))
# 예전 판에서: 무기 다섯을 [종류, 진화, 단계, 가지마다 다 찍음] 으로. 진화한 것은 예전처럼 20점짜리 나무
MAKE = """(a)=>{const C=Core,S=C.S;a.w.forEach(([t,evo,lv,brs],k)=>{const w=C.newWeapon(t);w.lv=w.hi=lv;if(evo){w.evo=true;w.skp=Math.floor(lv/5);w.sk={};let left=w.skp;
   for(const b of brs)for(const id of C.SKILLS[t].br[b].ids){const n=C.SKILLS[t].by[id];while((w.sk[id]||0)<n.max&&left>=n.cost){w.sk[id]=(w.sk[id]||0)+1;left-=n.cost;}}}
   S.slots[k]=w;C.dirty(w);});S.slotDirty=true;S.gold=1500;S.wn=a.wn;S.hp=S.maxHp;return S.slots.map(w=>[w.type,w.lv,!!w.evo,w.skp||0,Object.keys(w.sk||{}).join('+'),C.stats(w).dmg])}"""
END = "(()=>{const S=Core.S,w=S.wave;S.prep.rdy=0;w.bq=[];w.sT=-1;S.spawnAcc=0;S.pendingBoss=null;S.crQ=0;S.enemies=[]})()"
READ = "Core.S.slots.map(w=>[w.type,w.lv,!!w.evo,w.form,Core.skillPoints?Core.skillPoints(w):null,Object.keys(w.sk||{}).join('+'),Core.stats(w).dmg,w.skp||0])"
A = [['blaster', 1, 37, [0, 1]], ['shotgun', 1, 100, [1, 0, 2]], ['laser', 1, 0, []], ['rail', 0, 100, []], ['acid', 0, 73, []]]
B = [['mortar', 1, 100, [2, 1, 0]], ['tesla', 1, 60, [0, 3]], ['pulse', 1, 100, [1, 4, 0]], ['acid', 1, 85, [1, 0]], ['rail', 1, 100, [3, 2]]]
D = [['laser', 1, 100, [3, 2]], ['blaster', 1, 100, [1, 2]], ['tesla', 1, 100, [2, 1]], ['shotgun', 1, 45, [2]], ['pulse', 1, 5, [3]]]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--ignore-certificate-errors'])
        for name, team, rest in [('A_rest', A, 1), ('A_wave', A, 0), ('B_rest', B, 1), ('B_wave', B, 0), ('D_wave', D, 0)]:
            cur.update(dir=str(TMP/'old'), down=False)
            c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True, ignore_https_errors=True)
            await c.add_init_script("localStorage.getItem('shape-defense-next-tut')||localStorage.setItem('shape-defense-next-tut','1');localStorage.setItem('shape-defense-next-mute','1')")
            pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate
            await pg.goto(URL); await pg.wait_for_timeout(600); await ev("navigator.serviceWorker.ready.then(()=>1)")
            k0 = await ev("caches.keys()"); h0 = await ev("document.documentElement.outerHTML.length")
            await ev("__game.start(false)"); await pg.wait_for_timeout(300)
            if rest: await ev(END); await pg.wait_for_timeout(2600); await ev("Core.S.chOff=null")
            else: await ev("Core.S.prep.rdy=0.01")
            old = await ev(MAKE, {'w': team, 'wn': 14})
            await pg.wait_for_timeout(500 if rest else 9000)
            await ev("window.dispatchEvent(new Event('pagehide'))")
            a = await ev("({wn:Core.S.wn,gold:Math.round(Core.S.gold),ph:Core.S.prep.phase})"); n0 = len(errs)
            # 새 판으로 바꿔 다시 연다
            cur['dir'] = str(ROOT); await pg.reload(); await pg.wait_for_timeout(1500)
            h1 = await ev("document.documentElement.outerHTML.length"); check(h1 != h0 and await ev("!!Core.WEAPONS.blade"), f'{name}: 다시 열자마자 새 판')
            await ev("(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()})()"); await pg.wait_for_timeout(1200)
            k1 = await ev("caches.keys()"); check(len(k1) == 1 and k1 != k0, f'{name}: 캐시 {k0} -> {k1}')
            r = await ev("({wn:Core.S.wn,gold:Math.round(Core.S.gold),ph:Core.S.prep.phase})"); check(await ev("__game.mode") == 'pause' and r == a, f'{name}: 이어하기 {r}')
            now = await ev(READ)
            for o, w in zip(old, now):
                print('    ', o[:5], round(o[5], 2), '->', w)
                if o[2]: check(w[1] == o[1] + 100 and w[2] and w[3] in (0, 1) and w[7] == 10 and w[5] == '', f'{name} {o[0]}: 진화 {o[1]}강 -> {w[1]}강, 형태 {w[3]}, 10점 다시 찍기')
                else: check(w[1] == o[1] and not w[2], f'{name} {o[0]}: 진화 전 {o[1]}강 그대로')
            await pg.screenshot(path=str(OUT/f'{name}_1pause.png'))
            await pg.tap('[data-act=resume]'); await pg.wait_for_timeout(400)
            await pg.screenshot(path=str(OUT/f'{name}_2play.png'))
            if rest:
                k = 0
                await ev(f"__game.openW({k})") if await ev("typeof __game.openW==='function'") else await pg.evaluate("document.querySelector('[data-act=forge]').click()")
                await pg.wait_for_timeout(500); await pg.screenshot(path=str(OUT/f'{name}_3forge.png'))
                if await ev("!!document.querySelector('[data-act=skOpen]')"):
                    await pg.tap('[data-act=skOpen]'); await pg.wait_for_timeout(600); await pg.screenshot(path=str(OUT/f'{name}_4skill.png'))
            # 스킬을 실제로 다 찍고, 진화 전 무기는 진화시킨다
            res = await ev("""(()=>{const C=Core,S=C.S,out=[];S.gold=9999;S.slots.forEach((w,k)=>{let r='';if(!w.evo){const e=C.evolve(k,1);r='evolve '+(e.ok?'ok '+C.skillPoints(w):e.reason);}
               let n=0;for(let g=0;g<60;g++){let hit=0;for(const nd of C.SKILLS[w.type].br[w.form].nodes){const q=C.skillUp(k,nd.id);if(q&&q.ok){n++;hit=1;break;}}if(!hit)break;}out.push([w.type,w.lv,r,n,C.skillPoints(w)]);});return out})()""")
            print('     찍기', res)
            for x in res: check(x[3] > 0 and (not x[2] or 'ok' in x[2]), f'{name} {x[0]}: 스킬 {x[3]}번 찍음')
            if rest: await ev("(()=>{const S=Core.S;S.pendingAug=null;S.augQ=null;})()")
            await pg.wait_for_timeout(300)
            if not rest: await pg.wait_for_timeout(8000); await pg.screenshot(path=str(OUT/f'{name}_5fight.png'))
            check(await ev("__game.mode") in ('play', 'pause') and not errs, f'{name}: 페이지 오류 {errs[:3]}')
            # 한 번 더 저장하고 열어도 그대로 (두 번 옮기지 않음). 이번에는 인터넷 없이 = 캐시의 새 판
            await ev("window.dispatchEvent(new Event('pagehide'))"); z = await ev(READ); cur['down'] = True
            await pg.reload(); await pg.wait_for_timeout(1200)
            check(await ev("!!Core.WEAPONS.blade") and [x[:6] for x in await ev(READ)] == [x[:6] for x in z], f'{name}: 인터넷 없이 다시 열어도 새 판, 무기 그대로')
            check(not errs, f'{name}: 오류 없음 {errs[:3]}'); await c.close()
        await b.close()
    print('실패', len(bad), bad); sys.exit(1 if bad else 0)
asyncio.run(main())
