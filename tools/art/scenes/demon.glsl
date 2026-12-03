//! w=2 h=2 ex=1.1 crop=0
#define RO vec3(0,-.5,12.)
#define TA vec3(0,.42,0)
#define FOV 4.35
#define PN 11
vec3 hornP(float t){   // 뿔: 관자놀이에서 옆으로 나가 위로 휘고 끝이 안으로
  vec3 a=vec3(.62,.72,.12),b=vec3(1.95,.62,-.15),c=vec3(2.35,1.75,.1),d=vec3(1.35,2.72,.55);float s=1.-t;
  return a*s*s*s+3.*b*s*s*t+3.*c*s*t*t+d*t*t*t;}
float horn(vec3 p){
  float d=1e5,tt=0.,w=0.;vec3 a=hornP(0.);
  for(int i=1;i<=PN;i++){float t=float(i)/float(PN);vec3 b=hornP(t),pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.),u=(float(i-1)+h)/float(PN),r=.43*pow(1.-u,.8)+.015;
    float e=length(pa-ba*h)-r;if(e<d){d=e;tt=u;w=r;}a=b;}
  d+=.045*w*2.2*(pow(.5+.5*cos(tt*88.),3.))*smoothstep(.97,.7,tt);   // 마디
  return d*.8;}
vec2 map(vec3 p0){
  vec3 p=p0;float sx=sign(p.x);p.x=abs(p.x);
  float hd=sEll(p-vec3(0,.2,0),vec3(1.,.95,.95));
  hd=smin(hd,sEll(p-vec3(0,-.62,.22),vec3(.64,.72,.66)),.45);
  hd=smin(hd,sCone(p,vec3(.02,-1.1,.5),vec3(0,-1.62,.62),.26,.03),.22);                 // 턱 끝
  hd=smin(hd,sCone(p,vec3(.5,-.12,.72),vec3(.98,.12,.3),.2,.12),.2);                     // 광대
  hd=smin(hd,sCone(p,vec3(.06,.2,1.04),vec3(.94,.72,.56),.15,.15),.1);                   // 눈썹뼈 (성난 기울기)
  hd=smin(hd,sCone(p,vec3(0,.3,1.),vec3(0,-.3,1.16),.1,.17),.14);                        // 콧등
  hd=smin(hd,sCone(p,vec3(0,.5,.96),vec3(0,1.12,.42),.12,.08),.1);                        // 이마 마루
  hd=smin(hd,sCone(p,vec3(.3,.62,.86),vec3(.26,1.04,.4),.1,.06),.12);                     // 이마 주름
  hd=smin(hd,sCone(p,vec3(.66,.72,.6),vec3(.5,1.02,.2),.12,.06),.12);
  vec3 e=p-vec3(.46,.12,.98);e.xy*=rot(-.5);
  hd=smax(hd,-sEll(e,vec3(.35,.12,.42)),.06);                                            // 눈구멍
  hd=smax(hd,-sEll(p-vec3(.13,-.34,1.24),vec3(.065,.085,.2)),.03);                        // 콧구멍
  hd=smax(hd,-sEll(p-vec3(.72,-.48,.78),vec3(.2,.34,.3)),.14);                            // 볼 파임
  // 입: 귀 쪽으로 올라간 웃음
  float my=-.8+.34*p.x*p.x*1.5;vec3 m=vec3(p.x,p.y-my,p.z-.7);
  float mo=max(abs(m.y)-.17*sqrt(max(0.,1.-pow(p.x/.66,2.))),max(p.x-.66,-m.z-.15))*.7;
  hd=smax(hd,-mo,.05);
  float cr=abs(noise(p0*2.3+vec3(3.1,0,1.))-.5)+.5*abs(noise(p0*5.1)-.5);                 // 갈라진 금
  float ck=smoothstep(.085,.02,cr)*smoothstep(-.5,.6,p.y*.2+.45);
  hd+=.03*ck+.012*(fbm(p0*6.)-.5);
  vec2 d=vec2(hd*.8,20.);
  float tr=sCone(p,vec3(0,.98,.5),vec3(0,1.86,.62),.17,.008);tr=min(tr,sCone(p,vec3(.36,.92,.42),vec3(.5,1.5,.5),.14,.008));d=U(d,vec2(tr*.95,21.));   // 이마 뿔
  float hn=horn(p);d=U(d,vec2(hn,21.));
  float sp=sCone(p,vec3(.92,-.1,.0),vec3(1.62,.12,-.25),.2,.01);sp=min(sp,sCone(p,vec3(.82,-.55,.05),vec3(1.28,-.72,-.1),.15,.01));d=U(d,vec2(sp,20.));   // 옆 가시
  vec3 ey=p-vec3(.46,.12,.8);ey.xy*=rot(-.5);d=U(d,vec2(sEll(ey,vec3(.3,.12,.2)),22.));
  d=U(d,vec2(sEll(p-vec3(0,-.72,.42),vec3(.6,.3,.3)),23.));                                // 입속 불
  // 이빨: 위 송곳니 크게, 사이는 작게. 아래도
  for(int i=0;i<4;i++){float x=.08+.155*float(i),y=-.8+.51*x*x,h=.17*sqrt(max(0.,1.-pow(x/.66,2.))),L=i==2?.4:i==0?.2:.15;
    float z=.94-.95*x*x;d=U(d,vec2(sCone(p,vec3(x,y+h+.06,z-.14),vec3(x-.01,y+h-L,z-.03),.085,.008),24.));
    if(i!=2)d=U(d,vec2(sCone(p,vec3(x+.07,y-h-.05,z-.18),vec3(x+.07,y-h+.16,z-.09),.07,.008),24.));}
  return d;}
M mat(float id,vec3 p,vec3 n){
  if(id>23.5)return M(vec3(.78,.62,.42),.35,0.,vec3(0),.4);
  if(id>22.5)return M(vec3(0),1.,0.,vec3(1.,.2,.012)*mix(1.5,.35,smoothstep(.1,.6,abs(p.x))),0.);
  if(id>21.5)return M(vec3(0),1.,0.,mix(vec3(1.,.2,.01)*1.6,vec3(1.,.72,.2)*6.,smoothstep(.17,.0,length(vec2(abs(p.x)-.42,(p.y-.1)*1.6)))),0.);
  if(id>20.5){float t=smoothstep(.9,2.9,p.y);return M(mix(vec3(.05,.035,.035),vec3(.3,.2,.13),t*t),.42,0.,vec3(0),.5);}
  float cr=abs(noise(p*2.3+vec3(3.1,0,1.))-.5)+.5*abs(noise(p*5.1)-.5);float ck=smoothstep(.06,.012,cr)*smoothstep(-.5,.6,abs(p.y)*0.+p.y*.2+.45);
  return M(vec3(.085,.018,.02),.38,.1,vec3(1.,.19,.01)*2.2*ck,.6);}
vec3 env(vec3 d){
  vec3 c=vec3(.035,.02,.03);
  c+=vec3(1.,.9,.85)*4.2*soft(d,vec3(-.45,.9,.65),.82,.96);      // 위에서 흰 빛
  c+=vec3(1.,.26,.04)*8.*soft(d,vec3(-1.,.05,-.45),.8,.97);     // 양옆 뒤 불빛
  c+=vec3(1.,.26,.04)*8.*soft(d,vec3(1.,.15,-.45),.8,.97);
  c+=vec3(1.,.22,.03)*1.6*soft(d,vec3(0,-1.,.35),.5,.95);        // 아래 불빛
  return c;}
