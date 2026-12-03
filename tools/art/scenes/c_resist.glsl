//! ex=1.0
#define RO vec3(0,.4,9.)
#define TA vec3(0,.0,0)
#define FOV 3.3
vec2 map(vec3 p){
  p.xy*=rot(.2);p.xz*=rot(.4);
  float d=sTor(p-vec3(0,1.5,0),.33,.115);
  d=min(d,sCone(p,vec3(0,1.15,0),vec3(0,-1.45,0),.15,.24));
  d=min(d,sCap(p,vec3(-.72,.78,0),vec3(.72,.78,0),.125));d=min(d,sSph(p-vec3(.78,.78,0),.2));d=min(d,sSph(p-vec3(-.78,.78,0),.2));
  vec2 q=p.xy-vec2(0,-.05);float an=atan(q.x,-q.y),aa=clamp(an,-1.12,1.12);float th=mix(.26,.15,abs(aa)/1.12);
  vec2 c=1.5*vec2(sin(aa),-cos(aa));d=smin(d,length(vec3(q-c,p.z))-th,.12);
  vec3 m=p;m.x=abs(m.x);vec2 e=m.xy-vec2(0,-.05)-1.5*vec2(sin(1.17),-cos(1.17));e*=1.;e=mat2(cos(.42),-sin(.42),sin(.42),cos(.42))*e;
  float fk=tri2(e,vec2(0,.62),vec2(-.42,-.16),vec2(.36,-.16));d=min(d,ext(fk-.03,m.z,.17,.08));
  return vec2(d*.9,20.);}
M mat(float id,vec3 p,vec3 n){return M(vec3(.2,.27,.4),.3,.75,vec3(0),1.);}
vec3 env(vec3 d){return envS(d);}
