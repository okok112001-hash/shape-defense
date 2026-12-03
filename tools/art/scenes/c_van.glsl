//! ex=1.0
#define RO vec3(0,.3,9.)
#define TA vec3(.1,.0,0)
#define FOV 3.3
vec2 map(vec3 p){
  p.xy*=rot(.12);p.xz*=rot(.25);vec3 o=p-vec3(-1.05,0,0);
  vec2 d=vec2(sCyl(o-vec3(0,-.1,0),.1,1.85,.04),20.);
  vec3 f=o-vec3(0,1.95,0);d=U(d,vec2(ext((abs(f.x)*1.9+abs(f.y-.02)*.95-.36)*.5,f.z,.1,.05),20.));
  d=U(d,vec2(sSph(o-vec3(0,1.66,0),.17),20.));
  vec3 q=o-vec3(1.22,.72,0);float u=(q.x+1.2)/2.4;
  q.z-=.26*sin(u*6.2+.4)*u*1.2;q.y-=.1*sin(u*5.)*u;
  float fl=box2(q.xy,vec2(1.16,.8));float cut=(.62-abs(q.y)*.78)-(1.2-q.x);   // 제비 꼬리
  fl=max(fl,cut*.75);
  d=U(d,vec2(ext(fl,q.z,.075,.04)*.6,21.));
  float em=abs(length(q.xy-vec2(-.22,0))-.36)-.065;em=min(em,tri2((q.xy-vec2(-.22,.0))*1.,vec2(0,-.2),vec2(.18,.14),vec2(-.18,.14)));
  d=U(d,vec2(ext(em,q.z,.11,.02)*.6,20.));
  return d;}
M mat(float id,vec3 p,vec3 n){if(id>20.5)return M(vec3(.72,.015,.03),.55,0.,vec3(.02,0,0),.25);return gold();}
vec3 env(vec3 d){return envS(d);}
