//! ex=1.0
#define RO vec3(0,.6,9.)
#define TA vec3(.02,.02,0)
#define FOV 3.3
vec2 map(vec3 p){
  vec3 a=p-vec3(-.78,-.72,.5);a.xy*=rot(.12);a.xz*=rot(.34);vec2 d=foe(a,0,.94,.4);
  vec3 b=p-vec3(.8,-.6,.8);b.xy*=rot(-.14);b.xz*=rot(-.34);d=U(d,foe(b,1,1.,.38));
  vec3 c=p-vec3(-.12,.82,-.5);c.xz*=rot(.12);c.xy*=rot(.1);d=U(d,foe(c,3,1.14,.34));
  vec3 e=p-vec3(1.28,.95,.0);e.xz*=rot(-.4);e.xy*=rot(-.12);d=U(d,foe(e,2,.56,.42));
  return d;}
M mat(float id,vec3 p,vec3 n){return foeMat(id);}
vec3 env(vec3 d){return envS(d);}
