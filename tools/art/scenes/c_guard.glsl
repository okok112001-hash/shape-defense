//! ex=1.0
#define RO vec3(0,.4,9.)
#define TA vec3(0,0,0)
#define FOV 3.3
float shd(vec2 p){p.x=abs(p.x);float a=length(p-vec2(-.95,.35))-2.4;float t=p.y-1.42+.18*p.x*p.x*.0-.16*cos(p.x*2.2);return max(max(a,t),p.x-1.4);}
vec2 map(vec3 p){
  p.xy*=rot(.08);p.xz*=rot(.38);p.y+=.0;
  float s=shd(p.xy);float cv=.16*dot(p.xy,p.xy)*.45;vec3 q=vec3(p.xy,p.z+cv);
  vec2 d=vec2(ext(s+.16,q.z,.13,.05)*.8,20.);
  d=U(d,vec2(ext(abs(s+.1)-.12,q.z,.24,.08)*.8,21.));
  vec3 h=q-vec3(0,.14,.16);vec2 f=foe(h,3,.82,.24);f.x*=.85;d=U(d,f);
  return d;}
M mat(float id,vec3 p,vec3 n){if(id>20.5)return gold();if(id>19.)return M(vec3(.07,.1,.24),.35,.2,vec3(0),.6);return foeMat(id);}
vec3 env(vec3 d){return envS(d);}
