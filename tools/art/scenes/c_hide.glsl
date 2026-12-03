//! ex=1.0
#define RO vec3(0,.4,9.)
#define TA vec3(0,0,0)
#define FOV 3.3
vec2 map(vec3 p){   // 봉인된 조건: 쇠판에 달궈진 물음표
  p.xy*=rot(.06);p.xz*=rot(.3);
  float s=shp(3,p.yx/1.75)*1.75;
  vec2 d=vec2(ext(s,p.z,.42,.12)+.02*(fbm(p*4.)-.5),20.);
  d.x=smax(d.x,-ext(s+.3,p.z-.46,.12,.04),.06);
  vec2 q=p.xy-vec2(0,.36);float a=atan(q.x,q.y);   // 위에서 잰 각
  float h=abs(length(q)-.46);if(a<-1.45||a>2.55)h=min(length(q-.46*vec2(sin(-1.45),cos(-1.45))),length(q-.46*vec2(sin(2.55),cos(2.55))));
  h=min(h,seg(p.xy,vec2(.24,-.02),vec2(.0,-.36)));h=min(h,seg(p.xy,vec2(0,-.36),vec2(0,-.5)));
  h=min(h,length(p.xy-vec2(0,-.86))-.04)-.14;
  d=U(d,vec2(ext(h,p.z-.42,.16,.07),21.));
  for(int i=0;i<6;i++){float t=float(i)*PI/3.+PI/6.;d=U(d,vec2(sSph(p-vec3(cos(t)*1.5,sin(t)*1.5,.42),.12),22.));}
  return d;}
M mat(float id,vec3 p,vec3 n){if(id>21.5)return gold();if(id>20.5)return M(vec3(.9,.2,.02),.4,0.,vec3(1.,.24,.015)*1.1,0.);return M(vec3(.12,.05,.055),.42,.4,vec3(0),.4);}
vec3 env(vec3 d){return envS(d);}
