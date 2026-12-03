//! ex=1.0
#define RO vec3(0,7.,7.5)
#define TA vec3(0,.1,0)
#define FOV 3.3
vec2 board(vec3 q,int on){vec2 d=vec2(1e5,0);
  for(int i=0;i<5;i++){float x=(float(i)-2.)*.8;d=U(d,vec2(sBox(q-vec3(x,0,0),vec3(.36,.13,1.9),.07),i==on?21.:20.));}return d;}
vec2 map(vec3 p){
  vec3 q=p-vec3(0,-.7,0);vec2 d=board(q,-1);
  for(int i=0;i<5;i++){vec3 a=q-vec3((float(i)-2.)*.8,.5,.35);a.yz*=rot(.72);d=U(d,foe(a,0,.45,.55));}
  return d;}
M mat(float id,vec3 p,vec3 n){if(id>20.5)return M(vec3(.95,.2,.03),.4,0.,vec3(1.,.2,.02)*.5,.5);if(id>19.)return M(vec3(.07,.11,.3),.4,0.,vec3(0),.5);return foeMat(id);}
vec3 env(vec3 d){return envS(d);}
