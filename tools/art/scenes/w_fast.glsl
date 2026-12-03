//! ex=1.0
#define RO vec3(0,.4,9.)
#define TA vec3(0,0,0)
#define FOV 3.3
vec2 dart(vec3 p,float r,float L){
  vec2 d=foe(p,1,r,.36);
  float t=sCone(p,vec3(0,r*.95,0),vec3(0,r*.95+L,0),.13*r,.01);
  t=min(t,sCone(p,vec3(-r*.62,r*.95,0),vec3(-r*.62,r*.95+L*.62,0),.1*r,.01));
  t=min(t,sCone(p,vec3(r*.62,r*.95,0),vec3(r*.62,r*.95+L*.72,0),.1*r,.01));
  return U(d,vec2(t,20.));}
vec2 map(vec3 p){
  p.xy*=rot(-.62);
  vec3 a=p-vec3(0.,-1.,.6);a.xz*=rot(.35);vec2 d=dart(a,1.02,1.9);
  vec3 b=p-vec3(-1.22,.1,-.2);b.xz*=rot(.35);d=U(d,dart(b,.6,1.15));
  vec3 c=p-vec3(1.25,.05,-.2);c.xz*=rot(.35);d=U(d,dart(c,.6,1.25));
  return d;}
M mat(float id,vec3 p,vec3 n){if(id>19.)return M(vec3(1.,.62,.2),.5,0.,vec3(1.,.42,.06)*.75,0.);return foeMat(id);}
vec3 env(vec3 d){return envS(d);}
