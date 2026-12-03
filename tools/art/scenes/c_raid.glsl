//! ex=1.0
#define RO vec3(0,.7,9.)
#define TA vec3(0,0,0)
#define FOV 3.3
vec2 map(vec3 p){
  p.xy*=rot(-.2);p.xz*=rot(.4);
  float y=abs(p.y);
  vec2 d=vec2(sCyl(p-vec3(0,1.62*sign(p.y),0),1.08,.17,.07),20.);
  d=U(d,vec2(sCyl(p-vec3(0,1.38*sign(p.y),0),.9,.08,.04),21.));
  float pr=.13+.78*smoothstep(0.,.95,y)*sqrt(max(0.,1.-pow(max(0.,y-.75)/.75,3.)*.35));
  d=U(d,vec2(max((length(p.xz)-pr)*.6,y-1.36),22.));
  for(int i=0;i<3;i++){float a=float(i)*2.*PI/3.+.5;vec3 c=vec3(cos(a)*.95,0,sin(a)*.95);d=U(d,vec2(sCap(p,c-vec3(0,1.4,0),c+vec3(0,1.4,0),.085),21.));}
  return d;}
M mat(float id,vec3 p,vec3 n){
  if(id<20.5)return M(vec3(.5,.03,.05),.35,0.,vec3(0),1.);if(id<21.5)return gold();
  p.xy*=rot(-.2);p.xz*=rot(.4);float r=length(p.xz);bool s=p.y>0.?p.y<.42+.1*r:p.y<-.62-.42*r+.25;s=s||r<.14;
  if(s)return M(vec3(1.,.33,.04),.8,0.,vec3(.9,.16,.01)*.5,1.);return M(vec3(.5,.62,.75),.1,0.,vec3(.06,.08,.11),1.);}
vec3 env(vec3 d){return envS(d);}
