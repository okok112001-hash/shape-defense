//! ex=1.0
#define RO vec3(0,.9,9.)
#define TA vec3(0,.12,0)
#define FOV 3.3
vec2 map(vec3 p){
  vec3 a=p-vec3(0,-.55,0);a.xz*=rot(.38);
  vec2 d=foe(a,0,1.2,.36);
  float f=ext(abs(box2(a.xy,vec2(1.16)))-.1,a.z,.5,.06);d=U(d,vec2(f,20.));
  vec3 c=p-vec3(0,1.12,0);c.xz*=rot(.38);c.xy*=rot(-.1);
  float R=length(c.xz),an=atan(c.x,c.z),k=abs(fract(an/(2.*PI)*5.)-.5)*2.;   // 0 골 1 끝
  float top=.1+.62*k*k+0.,rr=.78+.16*smoothstep(-.3,.7,c.y);
  float w=max(abs(R-rr)-.07,max(c.y-top,-.34-c.y));w=w*.6;
  d=U(d,vec2(w-.02,20.));
  d=U(d,vec2(length(vec2(R-.8,c.y+.3))-.12,20.));
  for(int i=0;i<5;i++){float t=(float(i)+.0)*2.*PI/5.+PI;t=(float(i))*2.*PI/5.;vec3 b=vec3(sin(t)*.96,.78,cos(t)*.96);d=U(d,vec2(sSph(c-b,.13),21.));}
  return d;}
M mat(float id,vec3 p,vec3 n){if(id>20.5)return M(vec3(.95,.06,.1),.12,0.,vec3(.25,0,.01),1.);if(id>19.)return gold();return foeMat(id);}
vec3 env(vec3 d){return envS(d);}
