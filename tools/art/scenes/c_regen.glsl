//! ex=1.0
#define RO vec3(0,.5,9.)
#define TA vec3(0,0,0)
#define FOV 3.3
float hrt(vec2 p){p.y+=.58;p.x=abs(p.x);p/=1.62;
  if(p.y+p.x>1.)return (sqrt(dot(p-vec2(.25,.75),p-vec2(.25,.75)))-sqrt(2.)/4.)*1.62;
  return sqrt(min(dot(p-vec2(0,1.),p-vec2(0,1.)),dot(p-.5*max(p.x+p.y,0.),p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y)*1.62;}
vec2 map(vec3 p){
  p.xy*=rot(-.1);p.xz*=rot(.32);p.y+=.62;
  float d=hrt(p.xy*1.-vec2(0,0));float h=.62*sqrt(clamp(-d*1.6,0.,1.))+.06;
  vec2 r=vec2((smax(d,abs(p.z)-h,.2))*.5,20.);
  vec2 q=p.xy-vec2(0,.5);float pl=min(box2(q,vec2(.4,.14)),box2(q,vec2(.14,.4)))-.03;
  r=U(r,vec2(ext(pl,p.z-.55,.22,.07),21.));
  return r;}
M mat(float id,vec3 p,vec3 n){if(id>20.5)return M(vec3(.95,1.,.95),.35,0.,vec3(.1,.14,.1),.6);return M(vec3(.01,.46,.09),.15,0.,vec3(0,.05,.01),1.);}
vec3 env(vec3 d){return envS(d);}
