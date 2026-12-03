//! ex=1.0
#define RO vec3(0,.4,9.)
#define TA vec3(0,0,0)
#define FOV 3.3
float wv(vec2 p){   // 말려 넘어가는 물결의 옆모습
  float a=length(p-vec2(-.25,-.15))-1.62,b=length(p-vec2(.42,.12))-1.02;
  float d=smax(a,-b,.08);
  float base=box2(p-vec2(.1,-1.42),vec2(1.75,.2));
  d=smin(d,base-.1,.45);
  d=smax(d,-(p.y+1.72),.1);
  float tip=length(p-vec2(1.02,.72))-.0;
  return d;}
vec2 map(vec3 p){
  p.xz*=rot(.35);vec2 q=p.xy;
  float d=wv(q);float g=sin(d*15.)*.03*smoothstep(0.,-.2,d);
  vec2 r=vec2((ext(d,p.z,.62,.2)+g)*.75,20.);
  for(int i=0;i<9;i++){float t=float(i)/8.,a=mix(2.35,.12,t);vec2 c=vec2(-.25,-.15)+1.58*vec2(cos(a),sin(a));float s=.17+.16*t+.08*h11(float(i)+.2);
    r=U(r,vec2(sSph(p-vec3(c,.3*(h11(float(i)*3.)-.5)+.15),s),21.));
    r=U(r,vec2(sSph(p-vec3(c*.97,-.35+.2*h11(float(i)*7.)),s*.9),21.));}
  r=U(r,vec2(sSph(p-vec3(1.72,.35,.3),.13),21.));r=U(r,vec2(sSph(p-vec3(1.5,.02,.2),.09),21.));
  return r;}
M mat(float id,vec3 p,vec3 n){if(id>20.5)return M(vec3(.86,.94,1.),.5,0.,vec3(.05,.07,.09),.4);return M(mix(vec3(.01,.1,.5),vec3(.02,.42,.85),smoothstep(-1.6,1.2,p.y)),.16,0.,vec3(0,.02,.06),1.);}
vec3 env(vec3 d){return envS(d);}
