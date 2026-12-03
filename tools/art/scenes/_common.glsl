#ifndef BOUNCE
#define BOUNCE 5
#endif
#ifndef STEPS
#define STEPS 110
#endif
#define SAFE .9
#define TMAX 30.
// 적 모양 판: 테두리 턱이 있는 두툼한 입체. k 0 사각(기본) 1 역삼각(질주) 2 마름모(무리) 3 육각(대형)
float shp(int k,vec2 p){
  if(k==0)return box2(p,vec2(.85));
  if(k==1)return tri2(p,vec2(0,-1),vec2(.9,.8),vec2(-.9,.8));
  if(k==2)return (abs(p.x)+abs(p.y)-1.)*.7071;
  p=abs(p);return max(p.y-.866,p.x*.866+p.y*.5-.866);
}
vec2 foe(vec3 p,int k,float r,float th){   // 겉(id k*2) 안쪽 패인 면(id k*2+1)
  vec3 q=p/r;float d=shp(k,q.xy);
  float b=ext(d,q.z,th,.09);
  float in_=max(d+.24,abs(abs(q.z)-th)-.1);
  b=smax(b,-in_,.05);
  float core=ext(d+.2,q.z,th-.1,.02);
  return U(vec2(b*r,float(k*2)),vec2(core*r,float(k*2+1)));
}
M foeMat(float id){
  vec3 c=id<2.?vec3(.9,.045,.05):id<4.?vec3(.95,.2,.015):id<6.?vec3(.95,.1,.3):vec3(.62,.012,.13);
  bool inr=mod(id,2.)>.5;
  return M(inr?c*.5:c,inr?.45:.3,0.,inr?c*.22:vec3(0),inr?0.:1.);
}
vec3 envS(vec3 d){   // 스튜디오: 왼쪽 위 큰 부드러운 조명, 오른쪽 뒤 테두리 빛, 아래 옅은 반사
  vec3 c=mix(vec3(.1,.1,.15),vec3(.36,.4,.52),smoothstep(-.7,.9,d.y));
  c+=vec3(1.,.95,.88)*7.5*soft(d,vec3(-.6,.85,.75),.8,.92);
  c+=vec3(.7,.82,1.)*4.*soft(d,vec3(.95,.35,-.15),.84,.95);
  c+=vec3(1.,.7,.5)*.8*soft(d,vec3(.3,-.8,.6),.7,.95);
  return c;
}
M gold(){return M(vec3(1.,.62,.16),.22,1.,vec3(0),0.);}
M iron(){return M(vec3(.19,.2,.26),.36,.8,vec3(0),.6);}
M steel(){return M(vec3(.62,.68,.78),.28,1.,vec3(0),0.);}
