//! ex=1.0
#define RO vec3(0,1.5,9.)
#define TA vec3(0,-.02,0)
#define FOV 3.3
float rock(vec3 p,vec3 s,float k){
  float d=length(p/s)-1.;d*=min(s.x,min(s.y,s.z));
  for(int i=0;i<11;i++){float a=float(i)*2.39996+k*7.,z=1.-2.*(float(i)+.5)/11.;vec3 n=vec3(sqrt(1.-z*z)*cos(a),z,sqrt(1.-z*z)*sin(a));n=normalize(n+.35*(vec3(h11(k+float(i)),h11(k*2.+float(i)),h11(k*3.+float(i)))-.5));
    d=smax(d,dot(p,n)-length(n*s)*(.7+.1*h11(k*5.+float(i)*1.7)),.035);}
  return d;}
vec2 map(vec3 p){
  float d=rock(p-vec3(-.82,-.62,.3),vec3(1.05,.86,.95),1.);
  d=min(d,rock(p-vec3(.92,-.72,.2),vec3(.98,.8,.95),2.3));
  d=min(d,rock(p-vec3(.08,.55,-.15),vec3(1.02,.9,.9),4.1));
  d=min(d,rock(p-vec3(.1,-1.02,1.2),vec3(.56,.46,.5),5.7));
  d=min(d,rock(p-vec3(-1.5,-1.1,.9),vec3(.4,.34,.4),7.2));
  return vec2(d*.85,20.);}
M mat(float id,vec3 p,vec3 n){float f=fbm(p*5.);return M(mix(vec3(.24,.2,.17),vec3(.5,.45,.4),f),.8,0.,vec3(0),0.);}
vec3 env(vec3 d){return envS(d);}
