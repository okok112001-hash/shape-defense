"""곁가지 새 노드 18개(T53c1b)와 칼(T53c3, k_…)·드론(T53c4, d_…)·구름(T53c5, c_…)·스파크(T82b, t_…)·스나이퍼(T82h, r_…)의 연출 캡처. 먼저 python build.py
   전장에 움직이지 않는 적을 놓고 무기 하나(가운데 칸)만 쏘게 한 뒤, 시간을 늦춰 차례로 찍어 노드마다 한 줄로 모은다.
   python tests/side_fx_shots.py [테마,…=paper,navy] [노드,…=모두]  -> dist/sidefx/<테마>_<노드>.png (한 줄 8장), 페이지 오류가 있으면 FAIL
   환경변수 SIDE_CROP=왼,위,오른,아래 (원래 크기 780x1520 화면의 자리): 그 부분을 줄이지 않고 _big.png 로도 남긴다. RM=1: 움직임 줄이기"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'sidefx'); os.makedirs(OUT, exist_ok=True)
THS = (sys.argv[1] if len(sys.argv) > 1 else 'paper,navy').split(',')
SLOW = """(()=>{const o=performance.now.bind(performance);let rb=o(),sb=rb,k=1;const S=t=>sb+(t-rb)*k;performance.now=()=>S(o());
  const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>raf(t=>cb(S(t)));window.__slow=nk=>{const t=o();sb=S(t);rb=t;k=nk;};})()"""
# 적 자리: [x, 위에서의 비율, 종류]
COL = [[250, .82], [262, .68], [240, .55], [255, .42]]
SIDE = [[150, .5], [165, .36], [350, .46], [342, .33], [140, .3], [360, .22]]
KN = [[250, .84], [200, .86], [305, .85], [160, .93], [345, .92], [235, .77]]   # 칼 둘레
NF = [[250, .7], [185, .62], [318, .6], [250, .5], [150, .5], [360, .46, 'heavy']]   # 난무: 가운데 적 하나가 잘 보이게
TB = [[238, .6], [272, .62], [255, .53], [222, .5], [290, .5, 'heavy'], [262, .44], [120, .45], [400, .36]]   # 드론: 가까운 무리
DF = [[250, .62], [160, .52], [345, .5], [270, .4], [70, .36], [430, .34, 'heavy'], [225, .28]]   # 드론
PF = [[250, .84], [205, .86], [300, .8], [180, .92], [330, .9], [250, .36], [205, .3], [300, .28], [170, .4], [340, .38], [255, .2], [120, .33], [430, .2]]   # 펄스: 무기 둘레와 위쪽 무리
CW = 'w.cp=[250,C.H*.36,0,0];'   # 구름을 가운데 위에
TF = [[250, .72], [170, .6], [330, .62], [215, .5], [300, .49], [255, .6], [250, .4], [130, .45], [380, .4, 'heavy']]   # 스파크: 도형이 보이게 벌려 놓음
CL = [[250, .62], [215, .58], [285, .57], [230, .5], [272, .49], [250, .42]]
NB = "for(const [j,t] of [[1,'blaster'],[3,'tesla']]){const v=C.newWeapon(t);v.lv=v.hi=95;S.slots[j]=v;for(let r=0;r<4;r++){const o=S.m3.g[r*S.m3.C+j];if(o){o.s=t;o.st=0;}}}S.slotDirty=true;w.cd=0"   # 양옆 무기 (넘치는 빛)
# 노드: (무기, 찍은 스킬, 적, 쏘기 직전 JS, 기다릴 조건 JS, 한 장 사이 게임 시간(초), 무기가 계속 쏘나)
Z = {
  'tracer': ('blaster', '{tracer:3}', COL, 'w.n=11;w.cd=0', 'S.bullets.some(b=>b.trc)', .035, 0),
  # 블래스터 (T82)
  'hang': ('blaster', '{hang:3}', [[250, .3]], "S.enemies[0].y=C.H*.5;S.enemies[0].speed=.12;w.cd=99;for(let i=0;i<15;i++)w.hg=(w.hg||[]).concat({l:2,i,x:250+[0,-30,30,-15,15][i%5],d:62+19*(Math.floor(i/5)*2+(i%5<3?0:1)),t:S.t,f:2,s:0})", 'S.enemies[0].y>C.H*.55', .16, 0),
  'rain': ('blaster', '{hang:3,spray:3,bltrain:1}', COL + SIDE, "for(let i=0;i<9;i++)w.hg=(w.hg||[]).concat({l:2,i,x:250+[0,-30,30,-15,15][i%5],d:62+19*(Math.floor(i/5)*2+(i%5<3?0:1)),t:S.t-1,f:2,s:0});w.bl=.01;w.cd=0", 'S.bullets.some(b=>b.rn)', .06, 0),
  'lastbelt': ('blaster', '{hang:3,spray:3,lastbelt:2}', COL + SIDE, 'w.bl=.01;w.cd=0', 'w.lb>0', .05, 1),
  'trcwake': ('blaster', '{hang:3,tracer:3}', COL, "for(let i=0;i<10;i++)w.hg=(w.hg||[]).concat({l:2,i,x:250+[0,-30,30,-15,15][i%5],d:62+19*(Math.floor(i/5)*2+(i%5<3?0:1)),t:S.t-1,f:2,s:0});w.n=C.BL.trN[2]-1;w.cd=0", 'S.bullets.some(b=>b.trc)', .025, 0),
  'shards': ('blaster', '{stick:3}', [[60, .3], [150, .3], [250, .3], [350, .3], [440, .3, 'heavy'], [80, .5, 'runner'], [170, .5, 'swarm'], [300, .5, 'giant']], "w.cd=99;S.enemies.forEach((e,i)=>{e.pf=[1,2,3,4,4,3,4,4][i];e.pfS=C.stats(w)})", 'S.t>0', .12, 0),
  'oldshard': ('blaster', '{stick:3,uboom:3,oldshard:1}', [[60, .3], [150, .3], [250, .3], [350, .3], [440, .3, 'heavy'], [150, .52], [200, .5], [260, .52], [205, .57]], "w.cd=99;S.enemies.forEach((e,i)=>{e.pf=[3,6,10,14,12,2,9,1,3][i];e.pfS=C.stats(w)});setTimeout(()=>{S.enemies[6].hp=1;C.hit(S.enemies[6],9,C.stats(w),true,true)},350)", "S.fx.some(f=>f.k==='pfb')", .05, 0),
  'backbl': ('blaster', '{stick:3,backbl:2}', COL, "w.cd=99;const e=S.enemies[0];e.pf=4;e.pfS=C.stats(w);C.test.pfAdd(e,C.stats(w),1)", "S.fx.some(f=>f.k==='pfbk')", .04, 0),
  'deepst': ('blaster', '{stick:3,deepst:3}', COL, 'w.parts=[];w.cd=0', 'S.enemies.some(e=>e.pf>=2)', .1, 1),
  'clash': ('shotgun', '{slugb:3,clash:3}', [[250, .74], [250, .66], [250, .58], [250, .5]], 'w.n=8;w.cd=0', "S.fx.some(f=>f.k==='clsh')", .045, 0),
  'shove': ('shotgun', '{slugb:3,shove:2,clash:3}', [[240, .88], [268, .8], [232, .72], [262, .64], [150, .7], [350, .62]], 'w.n=8;w.cd=0', "S.bullets.some(b=>b.car)", .06, 0),
  'kickup': ('shotgun', '{kickup:3,slugb:3,clash:3}', [[250, .93], [262, .72], [240, .6], [300, .5], [150, .7]], 'w.kkT=0;w.cd=1e9', "S.fx.some(f=>f.k==='kick')", .06, 0),
  'wreckm': ('shotgun', '{mineb:3,wreckm:2}', [[250, .7], [165, .66], [340, .6], [430, .5]], 'S.enemies.forEach((e,i)=>{if(i<3)e.hp=1});w.wrK=1;w.mt=1e9;w.cd=0', "S.mines.some(m=>m.wr)", .1, 1),
  'bait': ('shotgun', '{mineb:3,bait:3}', [[250, .6], [180, .55], [320, .57], [240, .5], [300, .66]], 'w.mt=1e9;S.mines.push({x:250,y:C.H*.6+14,t:11,tr:16,R:60,dmg:1,st:C.stats(w),wk:w,mini:0,ph:0,cl:0})', "S.fx.some(f=>f.k==='bait')", .07, 0),
  'thickb': ('laser', '{holdb:3,thickb:3}', COL, 'w.cd=0', "S.beams.length>0", .06, 0),
  # 레이저 끈질긴 빛 (T82i): 넘치는 빛이 안 맞을 때·둘·여섯 넘게 맞을 때 (T82i3), 기우는 빔, 집광의 구멍, 열점
  'l_none': ('laser', '{holdb:3,always:1,overload:1}', [[150, .5], [165, .36], [350, .46], [342, .33]], NB, "w.lx&&w.lx.us>0", .06, 1),
  'l_few': ('laser', '{holdb:3,always:1,overload:1}', [[250, .62], [262, .42], [150, .5], [350, .46]], NB, "w.lx&&w.lx.us>0", .06, 1),
  'l_many': ('laser', '{holdb:3,always:1,overload:1}', [[240 + i % 3 * 10, .84 - i * .08] for i in range(9)] + [[150, .5], [350, .46]], NB, "w.lx&&w.lx.n>=6", .06, 1),
  'l_tilt': ('laser', '{holdb:3,always:1,tilt:1,thickb:3}', [[350, .3], [340, .45], [365, .6], [450, .3], [60, .4]], 'w.cd=.6', "w.tl>.3", .3, 1),
  'l_tilt2': ('laser', '{holdb:3,always:1,tilt:1}', [[250, .3], [350, .55], [375, .44], [395, .34]], 'w.cd=.6', "w.tl>.25", .25, 1),   # 자기 레인에 적이 있어도 옆이 더 많으면
  'l_hole': ('laser', '{holdb:3,always:1,lens:2}', [[250, .84], [240, .74], [262, .64], [246, .54], [256, .44, 'heavy'], [250, .34], [244, .24], [258, .14]], 'S.enemies.forEach((e,i)=>{e.hlN=C.LS.hlN-(i%2?1:9)});w.cd=1e9', "S.enemies.some(e=>e.hol)", .16, 1),
  'l_hot': ('laser', '{holdb:3,thickb:3,hotend:2}', [[250, .86], [240, .78], [262, .7], [246, .62], [256, .54], [250, .46], [244, .36], [262, .3], [180, .42], [330, .38]], 'w.cd=0', "S.fx.some(f=>f.k==='hotp')", .08, 0),
  'scatter': ('laser', '{prismb:3,scatter:3}', COL[:2] + SIDE + [[60, .4], [440, .36], [110, .42]], 'w.n=0;w.cd=0', "S.fx.some(f=>f.k==='scat')", .04, 0),
  'gather': ('laser', '{prismb:3,gather:3}', COL[:3] + SIDE + [[400, .28, 'heavy']], 'w.n=3;w.cd=0;S.enemies[S.enemies.length-1].hp*=9', "S.fx.some(f=>f.k==='gath')", .04, 0),
  'tacnuke': ('mortar', '{nukeb:3,tacnuke:3}', CL, 'w.nkT=1e9;w.tnL=1;w.cd=0', "S.shells.some(s=>s.tn)", .24, 0),
  'critm': ('mortar', '{nukeb:3,shockw:2,critm:1}', CL, "w.nkT=0;w.nkM=C.MT.cmT;setTimeout(()=>C.act(2),1500)", "S.shells.some(s=>s.nuke)", .15, 0),
  'critm0': ('mortar', '{nukeb:3,shockw:2,critm:1}', CL, "w.nkT=0;w.nkM=0", "w.nkM>0", 1.4, 0),   # 쌓이는 표식
  'dud': ('mortar', '{nukeb:3,dud:3}', CL, "w.nkT=1e9;const P=[[170,.55],[300,.66],[340,.5],[210,.7]];P.forEach(([x,y],i)=>S.pools.push({kind:'dud',wk:w,x,y:C.H*y,x0:250,y0:C.H*.6,t:30,d:30,fz:0,st:C.stats(w),c:'#ff9f5a',sd:i/4}));setTimeout(()=>{w.nkT=0;C.act(2)},900)", "S.shells.some(s=>s.nuke)", .15, 0),
  'linkck': ('mortar', '{crackb:3,linkck:3}', CL + [[330, .5], [170, .52]], "w.cd=.01;setInterval(()=>{if(S.shells.length===0&&(window.__k=(window.__k||0)+1)%60===0)w.cd=0},5)", "S.pools.some(p=>p.le>0)", .09, 1),
  'delayf': ('mortar', '{crackb:3,aftersh:2,delayf:1}', CL + [[250, .3], [225, .74]], 'w.cd=0', "S.pools.some(p=>p.bore)", .13, 0),
  'delayl': ('mortar', '{crackb:3,aftersh:2,delayf:1,linkck:2}', CL + [[250, .3], [225, .74]], 'w.cd=0', "S.pools.some(p=>p.bore)", .2, 0),
  'pillar': ('mortar', '{crackb:3,pillar:3}', CL + [[250, .3], [170, .4], [330, .4]], 'w.cd=0', "S.fx.some(f=>f.k==='pil')", .09, 0),
  # 스파크 (T82b): 갈래 번개 / 떠돌이 번개
  't_loop': ('tesla', '{loop:3}', TF, 'w.cd=0', "S.fx.some(f=>f.k==='loop')", .06, 0),
  't_widen': ('tesla', '{loop:3,widen:2}', TF, 'w.lpN=3;w.lpT=S.t+9;w.cd=0', "S.fx.some(f=>f.k==='loop')", .06, 0),
  't_cage': ('tesla', '{loop:3,widen:2,cage:1}', TF, 'w.lpN=3;w.lpT=S.t+9;w.cd=0', "S.pools.some(p=>p.kind==='cir')", .35, 0),
  't_short': ('tesla', '{loop:3,widen:2,shortc:1}', TF, 'w.lpN=3;w.lpT=S.t+9;w.cd=0', "S.fx.some(f=>f.k==='ballboom')", .06, 0),
  't_snap': ('tesla', '{loop:3,snapc:3}', TF, "w.cd=0;const D=setInterval(()=>{const p=S.pools.find(p=>p.kind==='cir');if(p&&p.d-p.t>.15){clearInterval(D);p.es[0].hp=-1;p.es[0].dead=true}},5)", "S.fx.some(f=>f.k==='snapc')", .05, 0),
  't_arc': ('tesla', '{loop:3,arcb:3}', TF, 'w.cd=0', "S.pools.some(p=>p.kind==='arc')", .12, 0),
  't_eat': ('tesla', '{ballb:3,eat:3}', TF, "S.pools.push({kind:'ball',wk:w,x:250,y:C.H*.6,vx:0,vy:-20,r:46,r0:46,t:4,d:4.5,dps:0,st:C.stats(w),c:'#b9a2ff',sd:.3,zt:.2,eN:0});w.n=0;w.cd=0", "S.pools.some(p=>p.eN>0)", .7, 1),
  't_dive': ('tesla', '{ballb:3,eat:3,dive:1}', TF, "S.enemies[S.enemies.length-1].hp*=9;S.pools.push({kind:'ball',wk:w,x:250,y:C.H*.62,vx:0,vy:-20,r:73,r0:46,t:4,d:4.5,dps:0,st:C.stats(w),c:'#b9a2ff',sd:.3,zt:.2,eN:6});setTimeout(()=>{const p=S.pools.find(p=>p.kind==='ball');p.dv=1},500)", "S.pools.some(p=>p.dv)", .09, 0),
  't_twin': ('tesla', '{ballb:3,eat:3,twinball:1}', TF, 'w.n=3;w.cd=0', "S.pools.some(p=>p.kind==='ball')", .5, 1),
  't_link': ('tesla', '{ballb:3,linkb:3}', TF, "S.pools.push({kind:'ball',wk:w,x:130,y:C.H*.6,vx:0,vy:-20,r:46,r0:46,t:4,d:4.5,dps:0,st:C.stats(w),c:'#b9a2ff',sd:.3,zt:.2,eN:0},{kind:'ball',wk:w,x:370,y:C.H*.45,vx:0,vy:-20,r:46,r0:46,t:4,d:4.5,dps:0,st:C.stats(w),c:'#b9a2ff',sd:.3,zt:.2,eN:0})", "S.pools.some(p=>p.ln)", .2, 0),
  # 스나이퍼 (T82h): 균열(세 번째 모서리), 쐐기탄(옆 무기가 때리는 척), 잠든 탄(남았다가 옆 무기가 쓰러뜨림)
  'r_crack': ('rail', '{laserm:3,markv:2,crack:1}', [[250, .45, 'heavy'], [140, .6], [360, .55]], "const e=S.enemies[0];e.hp=2e12;w.mk=e;w.mkN=5;w.ckC=C.RL.ckN-1;e.ckB=2;w.cd=0", "S.fx.some(f=>f.k==='chip')", .05, 0),
  'r_wedge': ('rail', '{wedgeb:3}', [[250, .45, 'heavy'], [140, .6], [360, .55]], "const e=S.enemies[0];e.hp=2e12;w.cd=0;let k=0;setInterval(()=>{if(!e.wdg||!e.wdg.length)return;if(!k){k=S.t;const q=e.wdg[0].q;for(let i=0;i<3;i++)q.push({n:3,a:q[0].a});}if(S.t>k+.15)C.hit(e,1,C.stats(S.slots[1]),true,true,true)},5)", "S.enemies[0].wdg", .1, 0),
  'r_sleep': ('rail', '{overkill:3,relay:2,sleepb:3}', [[250, .6, 'heavy'], [120, .35, 'heavy'], [360, .5]], "const e=S.enemies[0];e.hp=2e12;w.cd=0;let t0=0;setInterval(()=>{if(e.slp&&!t0)t0=S.t;if(t0&&S.t>t0+.2&&!e.dead){e.hp=1;C.hit(e,9,C.stats(S.slots[1]),true,true)}},5)", "S.enemies[0].slp", .06, 0),
  # 칼 (T77): 기본 선 하나와 두 형태
  'k_base': ('blade', '{}', KN + COL, 'w.cd=0', "S.fx.some(f=>f.k==='cutln')", .035, 0),
  'k_iai': ('blade', '{iai:3}', KN + COL, 'w.cd=.35', "S.fx.some(f=>f.k==='cutln')||w.cd<.3", .1, 1),
  'k_halve': ('blade', '{iai:3,halve:2}', KN + [[250, .8, 'heavy'], [330, .8, 'runner'], [170, .84, 'swarm']], 'S.enemies.forEach(e=>{e.maxHp=1e12;e.hp=1.2e11});w.cd=0', "S.fx.some(f=>f.k==='halve')", .06, 0),
  'k_recut': ('blade', '{iai:3,recut:3}', KN + COL + SIDE, 'w.cd=0', "S.fx.some(f=>f.k==='cutln')", .07, 0),
  'k_after': ('blade', '{iai:3,afterim:3}', KN + COL, "w.cd=0;setTimeout(()=>S.enemies.forEach(e=>{e.speed=.03}),900)", "S.pools.some(p=>p.kind==='aft')", .16, 0),
  'k_shift': ('blade', '{iai:3,halve:2,shift:1}', KN + COL + SIDE, 'w.sfC=C.BLD.sfN-1;w.cd=0', "S.fx.some(f=>f.k==='cutln')", .08, 0),
  'k_flurry': ('blade', '{flurry:3}', NF, 'w.cd=0', "S.fx.some(f=>f.k==='nick')", .05, 0),
  'k_shade': ('blade', '{flurry:3,shade:2}', NF, 'w.cd=0', "S.fx.some(f=>f.k==='nick')", .05, 0),
  'k_tip': ('blade', '{flurry:3,longtip:3}', NF, 'w.cd=0', "S.fx.some(f=>f.k==='nick')", .05, 0),
  'k_wound': ('blade', '{flurry:3,shade:2,wound:1}', NF, 'S.enemies.forEach(e=>{e.speed=.03});w.cd=0', "S.enemies.some(e=>e.wd)", .17, 0),
  'k_dice': ('blade', '{flurry:3}', NF, 'S.enemies[0].hp=1;w.cd=0', "S.fx.some(f=>f.k==='cutk')", .07, 0),   # 난무에 쓰러짐: 잘게 조각남
  'k_hkwait': ('blade', '{flurry:3,shade:2,hack:1}', COL + SIDE, "S.enemies[2].hp*=2;S.br=null;C.act(2,'hk')", 'S.br', .02, 0),   # 난도질을 기다리는 화면
  'k_hack': ('blade', '{flurry:3,shade:2,hack:1}', COL + SIDE, "C.hackAt(250,C.H*.5,2)", "S.fx.some(f=>f.k==='nick')", .13, 0),
  'k_brush': ('blade', '{iai:3,halve:2,onestroke:1}', COL + SIDE, "S.enemies.forEach((e,i)=>{if(i%2)e.hp=1});const P=[];for(let i=0;i<=30;i++){const u=i/30;P.push([90+320*u,C.H*(.66-.4*u+.12*Math.sin(u*7))]);}C.brushCut(P,2)", "S.fx.some(f=>f.k==='brush')", .1, 0),
  # 드론 (T53c4): 기본과 두 형태
  'd_base': ('drone', '{}', DF, 'w.cd=.2', "S.bullets.some(b=>b.dn)", .06, 1),
  'd_squad': ('drone', '{addfl:3}', DF, 'w.cd=.5', "S.bullets.filter(b=>b.dn).length>1", .06, 1),
  'd_encirc': ('drone', '{addfl:3,encirc:2}', DF, 'w.cd=.9', "w.dr&&w.dr.every(d=>d.tg&&Math.hypot(d.x-d.tg.x,d.y-d.tg.y)<115)", .08, 1),
  'd_volley': ('drone', '{addfl:3,encirc:2,volley:1}', DF, 'w.vt=.1;w.cd=1e9', "w.vs&&w.vs.ph===1&&w.vs.t>.5", .14, 0),
  'd_kami': ('drone', '{addfl:3,kamikaze:3}', DF, '(w.dr||[]).forEach(d=>d.n=7);w.cd=.6', "w.dr&&w.dr.some(d=>d.km)", .05, 1),
  'd_swoop': ('drone', '{addfl:3,swoop:3}', DF, 'w.dvT=0;w.cd=1e9', "w.dvS&&w.dvS.D[0].y>C.H*.6", .13, 1),   # 급강하 (T82l): 내리꽂아 나란히 섰다가 훑고 올라감
  'd_big': ('drone', '{bigbody:3}', DF, 'w.cd=.4', "S.bullets.some(b=>b.dn)", .06, 1),
  'd_tract': ('drone', '{bigbody:3,tractor:2}', TB, 'w.trT=0;w.cd=1e9', "w.trS&&w.trS.ph", .23, 1),   # 견인 광선 (T82l)
  'd_abd': ('drone', '{bigbody:3,tractor:2,hangar:1}', TB, 'w.trT=0;w.mnT=0;w.cd=1e9', "w.trS&&w.trS.t>.9", .11, 1),   # 납치
  'd_more': ('drone', '{bigbody:3,tractor:2,hangar:1}', DF, 'w.mnX=2;w.trT=9;w.mnT=C.DRN.hgC-.1;w.cd=1e9', "w.mn&&!w.mn[0].in", .16, 1),   # 납치한 만큼 더 나온 작은 드론
  'd_hangar': ('drone', '{bigbody:3,tractor:2,hangar:1}', DF, 'w.mnT=C.DRN.hgC-.2;w.cd=.8', "w.mn&&!w.mn[0].in", .13, 1),
  'd_bomb': ('drone', '{bigbody:3,bombrun:3}', DF, 'w.bmT=0;w.cd=1e9', "S.pools.some(p=>p.kind==='dbm')", .075, 0),
  'd_supply': ('drone', '{bigbody:3,supply:3}', DF, 'for(const k of [1,3])for(let r=0;r<3;r++)S.m3.g[r*S.m3.C+k].s=S.slots[k].type;w.spT=0;w.cd=1e9', "S.pools.some(p=>p.kind==='dsp')", .1, 0),
  'a_drop': ('acid', '{}', [[250, .52, 'heavy'], [205, .55], [300, .49], [270, .6], [120, .4], [400, .62]], 'w.cd=0', "S.shells.some(q=>q.acid)", .09, 0),   # 산성 방울 (T82j)
  'a_corr': ('acid', '{}', [[70, .4], [160, .4], [250, .4], [340, .4], [430, .4, 'heavy'], [150, .6, 'giant'], [330, .6, 'runner']], "w.cd=1e9;S.enemies.forEach((e,i)=>{e.cor=i%5+1;e.corV=.13;e.corH=99})", 'true', .3, 0),   # 부식 겹 1~5
  'a_dsv': ('acid', '{strongac:3,dsvb:2}', CL, "w.cd=0;S.enemies.forEach((e,i)=>{e.hp=e.maxHp*.2})", "S.shells.some(q=>q.acid)", .12, 0),
  # 애시드 진화 (T82k): 5겹을 넘은 부식, 왕수의 구덩이, 뚫린 갑옷, 화학 반응, 점액 실, 대왕이 갈라짐
  'a_deep': ('acid', '{strongac:3}', [[60, .35], [155, .35], [250, .35], [345, .35], [440, .35, 'heavy'], [150, .58, 'giant'], [330, .58, 'runner']], "w.cd=1e9;S.enemies.forEach((e,i)=>{e.cor=[4,5,6,7,8,8,8][i];e.corV=.12;e.corH=99})", 'true', .3, 0),
  'a_pit': ('acid', '{strongac:3,dsvb:2,wangsu:1}', [[250, .5], [215, .42], [290, .38], [235, .32], [265, .26, 'heavy'], [120, .4], [400, .4]], "w.cd=1e9;S.enemies.forEach(e=>{e.speed=.09});C.wsAt(250,C.H*.56,2)", "S.shells.some(q=>q.ws&&q.p>.3)", .28, 0),
  'a_aim': ('acid', '{strongac:3,dsvb:2,wangsu:1}', [[250, .5], [215, .42], [290, .38], [235, .32]], "w.cd=1e9;w.wsT=0;setTimeout(()=>C.act(2),200)", "S.br&&S.br.ws", .02, 0),   # 던질 곳을 기다림
  'a_hole': ('acid', '{holearm:3}', [[250, .7], [262, .56], [245, .44], [350, .6], [345, .48]], "S.slots[1]=C.newWeapon('laser');w.cd=1e9;S.enemies.forEach(e=>C.corrAdd(e,5,.12,C.stats(w)));setInterval(()=>{const b=S.slots[1];C.hit(S.enemies[0],9e4,C.stats(b),true)},300)", "S.fx.some(f=>f.k==='holea')", .03, 0),
  'a_react': ('acid', '{react:3}', [[250, .6, 'heavy'], [205, .56], [300, .55], [120, .4]], "S.slots[1]=C.newWeapon('rail');w.cd=1e9;S.enemies.forEach(e=>C.corrAdd(e,5,.12,C.stats(w)));C.stunE(S.enemies[0],2,true,69)", "S.fx.some(f=>f.k==='react')", .05, 0),
  'a_thread': ('acid', '{blob:3,slimeth:3}', [[90, .45], [250, .62], [410, .45, 'heavy'], [250, .3], [170, .75]], "S.slots[1]=C.newWeapon('laser');w.cd=1e9;S.enemies.slice(0,4).forEach((e,i)=>S.blobs.push({wk:w,x:e.x+20,y:e.y,t:8,k:0,sd:i/4,ht:0,hx:0,hy:0}));setInterval(()=>{if(S.blobs.every(b=>b.on))C.hit(S.enemies[1],9e4,C.stats(S.slots[1]),true)},900)", "S.fx.some(f=>f.k==='thp')", .05, 0),
  'a_split': ('acid', '{blob:3,breed:2,kingb:1}', [[250, .5, 'heavy'], [140, .55], [360, .5], [250, .3]], "w.cd=1e9;S.blobs.push({wk:w,x:250,y:C.H*.48,t:.7,k:1,sd:.4,ht:0,hx:0,hy:0,kt:9})", "S.blobs.some(b=>b.k&&b.t<.15)", .12, 0),
  'blobpop': ('acid', '{blob:3,blobpop:3}', CL, "S.blobs.push({wk:w,x:240,y:C.H*.6,t:.12,k:0,sd:.4,ht:0,hx:240,hy:C.H*.6})", "S.fx.some(f=>f.k==='bpop')", .12, 0),
  # 펄스 (T82c): 받아치기(충격이 쌓임, 고리), 앞선 막, 되울림, 검은 구멍
  'p_charge': ('pulse', '{buffer:3,parry:3}', PF, 'w.pyN=4;w.cd=1e9', "w.pyN>=4", .1, 0),
  'p_parry': ('pulse', '{buffer:3,parry:3}', PF, 'w.pyN=C.PL.pyN-1;w.cd=1e9;const e=S.enemies[0];e.y=C.H-120;w.pyS&&w.pyS.clear();e.bfM=null', "S.pools.some(p=>p.kind==='rip')", .1, 0),
  'p_fwall': ('pulse', '{buffer:3,parry:3,fwall:2}', PF, "w.pyN=C.PL.pyN-1;w.cd=1e9;const e=S.enemies[0];e.y=C.H-120;w.pyS&&w.pyS.clear();e.bfM=null;S.enemies.slice(5).forEach(o=>o.speed=.1)", "S.pools.some(p=>p.hd>0)", .35, 0),
  'p_back': ('pulse', '{fieldb:3,rback:2}', PF, 'w.cd=0', "S.pools.some(p=>p.kind==='bck'&&p.dl<=0)", .05, 0),
  'p_bhole': ('pulse', '{fieldb:3,bhole:3}', PF, 'w.bhC=C.PL.bhN-1;w.cd=0', "S.pools.some(p=>p.kind==='bhl')", .2, 0),
  'c_rain': ('cloud', '{}', CL + SIDE, CW + 'w.cd=0', "S.fx.some(f=>f.k==='crn')", .05, 1),
  'c_bolt': ('cloud', '{thunderb:3}', CL + SIDE, CW + 'w.n=2;w.cd=0', "S.fx.some(f=>f.k==='thunder')", .05, 0),
  'c_dark': ('cloud', '{thunderb:3,efield:2,darkcl:1}', CL + SIDE, CW + 'w.dkc=C.CLD.dkN-2;w.cd=0', "w.dkc>=C.CLD.dkN-1", .14, 1),   # 다 자란 먹구름이 쏟음 (T82f)
  'c_rod': ('cloud', '{thunderb:3,lrod:3}', [(90, .74), (260, .8), (410, .68), (250, .3), (225, .26), (280, .27)], CW + 'w.n=1;w.cd=0', "w.rods&&w.rods.length>2&&w.n>1", .12, 1),
  'c_clap': ('cloud', '{thunderb:1,clap:3}', CL + SIDE, CW + 'w.n=2;w.cd=0', "S.fx.some(f=>f.k==='clap')", .055, 0),
  'c_scud': ('cloud', '{scud:3}', CL + SIDE, CW + 'w.dpc=99;w.cd=0', "w.sc&&w.sc.length>2", .35, 1),
  'c_pour': ('cloud', '{scud:3,downpour:3}', CL + SIDE, CW + 'w.dpc=1.2;w.cd=0', "w.gaT>0", .16, 1),
  'c_dump': ('cloud', '{scud:3,dump:3}', CL + SIDE, CW + 'w.dpc=1.2;w.cd=0', "S.fx.some(f=>f.k==='dump')", .06, 1),
  'c_flood': ('cloud', '{scud:3,downpour:3,flood:1}', CL + SIDE, CW + 'w.dpT=.02;w.cd=0', "S.pools.some(p=>p.kind==='flood')", .14, 0),
  'c_murk': ('cloud', '{scud:3,downpour:3,murk:1}', CL + SIDE, CW + 'S.enemies.forEach(e=>e.speed=.08);w.dpT=.3;w.cd=0', "S.pools.some(p=>p.kind==='fog')", .3, 1),
  'c_evap': ('cloud', '{scud:3,downpour:3,evap:2}', CL + SIDE, CW + 'w.dpc=5;S.enemies.slice(0,3).forEach(e=>{e.hp=1});w.cd=0', "S.fx.some(f=>f.k==='steam')", .09, 0),
}
ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else list(Z)
fails = 0
async def one(b, TH, name):
    global fails
    ty, sk, foes, pre, cond, gap, keep = Z[name]
    c = await b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True, reduced_motion='reduce' if os.environ.get('RM') else 'no-preference')
    await c.add_init_script(f"localStorage.setItem('shape-defense-theme','{TH}');localStorage.setItem('shape-defense-mute','1');localStorage.setItem('shape-defense-tut','1');")
    await c.add_init_script(SLOW)
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(pathlib.Path(ROOT, 'next/index.html').as_uri()); await pg.wait_for_timeout(400)
    await pg.click('[data-act=opts]'); await pg.click('text=테스트 모드'); await pg.wait_for_timeout(300)
    await pg.click('[data-act=pickRnd]'); await pg.wait_for_timeout(150); await pg.click('[data-act=pickGo]'); await pg.wait_for_timeout(400)
    await pg.evaluate("__slow(0.35)")
    await pg.evaluate(f"""(()=>{{const C=Core,S=C.S,H=C.H;S.cheat.god=true;S.prep.rdy=0;S.wave.bq=[];S.wave.sT=-1;S.spawnAcc=0;S.crQ=0;S.pendingBoss=null;S.enemies=[];S.fx=[];
      for(const [x,y,t] of {str([list(f) for f in foes]).replace("'", '"')}){{const e=C.spawn(t||'basic',Math.floor(x/100));e.x=x;e.y=H*y;e.speed=0;e.hp=e.maxHp=1e12;}}
      S.enemies.forEach(e=>{{e.speed=0;e.hp=e.maxHp=1e12;}});
      for(let k=0;k<5;k++)if(S.slots[k])S.slots[k].cd=1e9;
      const w=C.newWeapon('{ty}');w.evo=true;w.lv=w.hi=95;w.skp=10;w.sk={sk};w.augs=[];w.cd=1e9;S.slots[2]=w;C.dirty(w);S.slotDirty=true;
      for(let r=0;r<4;r++){{const o=S.m3.g[r*S.m3.C+2];if(o){{o.s='{ty}';o.st=0;}}}}
      window.__w=w;setTimeout(()=>{{{pre}}},300);setInterval(()=>{{if(!{keep}&&w.n>(window.__n||w.n))w.cd=1e9;}},5);}})()""")
    ok = False
    for _ in range(400):
        if await pg.evaluate(f"(()=>{{const C=Core,S=C.S,w=__w;return !!({cond})}})()"): ok = True; break
        await pg.wait_for_timeout(8)
    if not keep: await pg.evaluate("__w.cd=1e9")
    ims = []; big = []; crop = os.environ.get('SIDE_CROP')
    for i in range(8):   # 멈춘 채 찍고, 정한 게임 시간만큼 흘린다
        await pg.evaluate("__slow(0.0001)"); f = os.path.join(OUT, '_t.png'); await pg.screenshot(path=f)
        if crop: big.append(Image.open(f).convert('RGB').crop(tuple(map(int, crop.split(',')))))
        ims.append(Image.open(f).convert('RGB').crop((40, 110, 740, 980)).resize((280, 348)))
        t = await pg.evaluate("Core.S.t"); await pg.evaluate("__slow(0.2)")
        for _ in range(300):
            if await pg.evaluate("Core.S.t") >= t + gap: break
            await pg.wait_for_timeout(4)
    sh = Image.new('RGB', (280 * 8 + 7 * 4, 348), 'white')
    for i, im in enumerate(ims): sh.paste(im, (i * 284, 0))
    p = os.path.join(OUT, f'{TH}_{name}.png'); sh.save(p)
    if big:
        bw, bh = big[0].size; sb = Image.new('RGB', (bw * 4 + 12, bh * 2 + 4), 'white')
        for i, im in enumerate(big): sb.paste(im, (i % 4 * (bw + 4), i // 4 * (bh + 4)))
        sb.save(p[:-4] + '_big.png')
    bad = errs or not ok; fails += bool(bad); print('FAIL' if bad else 'ok  ', p, errs[:2], '' if ok else '장면이 안 나옴'); await c.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in THS:
            for n in ONLY: await one(b, th, n)
        await b.close()
    if os.path.exists(os.path.join(OUT, '_t.png')): os.remove(os.path.join(OUT, '_t.png'))
    sys.exit(1 if fails else 0)
asyncio.run(main())
