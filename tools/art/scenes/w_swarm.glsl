//! ex=1.0
#define RO vec3(0,.6,9.)
#define TA vec3(0,-.05,0)
#define FOV 3.3
vec2 map(vec3 p){
  vec2 d=vec2(1e5,0);
  for(int i=0;i<12;i++){
    float k=float(i),a=k*2.39996,r=.44*sqrt(k+.3);
    vec3 c=vec3(cos(a)*r*1.02,sin(a)*r*.98,.75-r*.42+.2*h11(k+3.));
    vec3 q=p-c;float s=.56-.14*h11(k*3.1+.5)-.03*r;
    if(length(q)>s*1.9+.4){d=U(d,vec2(length(q)-s*1.6,4.));continue;}
    q.xz*=rot((h11(k+.3)-.5)*.8);q.yz*=rot((h11(k+9.3)-.5)*.4);q.xy*=rot((h11(k+5.1)-.5)*.18);
    d=U(d,foe(q,2,s,.44));}
  return d;}
M mat(float id,vec3 p,vec3 n){return foeMat(id);}
vec3 env(vec3 d){return envS(d);}
