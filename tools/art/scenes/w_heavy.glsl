//! ex=1.0
#define RO vec3(0,-1.4,9.)
#define TA vec3(0,.05,0)
#define FOV 3.3
vec2 map(vec3 p){
  vec3 a=p-vec3(.0,.2,-.2);a.xz*=rot(.42);a.xy*=rot(.06);
  vec2 d=foe(a,3,1.78,.44);
  vec3 q=a/1.78;float s=ext(shp(3,q.xy)+.42,q.z-.36,.12,.05)*1.78;d=U(d,vec2(s,6.));   // 안쪽에 한 겹 더
  float bo=1e5;for(int i=0;i<6;i++){float t=float(i)*PI/3.;bo=min(bo,sSph(a-vec3(cos(t)*1.56,sin(t)*1.56,.78),.12));}d=U(d,vec2(bo,20.));
  vec3 b=p-vec3(-1.05,-1.5,1.2);b.xz*=rot(.5);b.xy*=rot(.1);d=U(d,foe(b,0,.42,.6));
  vec3 c=p-vec3(1.2,-1.5,1.1);c.xz*=rot(-.2);c.xy*=rot(-.12);d=U(d,foe(c,0,.42,.6));
  return d;}
M mat(float id,vec3 p,vec3 n){if(id>19.)return gold();return foeMat(id);}
vec3 env(vec3 d){return envS(d);}
