#!/bin/sh
# T47j 측정 (예산 다시 잡기 뒤 잰 범위 밖 칸과 둘째 옵션을 바꾼 개수형 파츠)
cd "$(dirname "$0")/.."
W=blaster,shotgun,laser,pulse,tesla,rail,acid
node tools/item_eq.js --allparts --nofake --only $W,core,ember,gamble,ramp,hunt,heat,crowd,lone,knock,stun,lanes,multi,pierce,spread --grades 3 --tag t47j_a > tools/t47j_a.log 2>&1
node tools/item_eq.js --allparts --nofake --only $W,frost --grades 0,1,2 --tag t47j_b > tools/t47j_b.log 2>&1
node tools/item_eq.js --allparts --nofake --only $W,stun,multi,spread,pierce --grades 1,2 --tag t47j_c > tools/t47j_c.log 2>&1
node tools/item_eq.js --nofake --team laser,shotgun,mortar,tesla,pulse --carry 2 --only team,ember,gamble,ramp,hunt,heat,crowd,lone,stun,spread,frost --grades 3 --tag t47j_m > tools/t47j_m.log 2>&1
node tools/item_eq.js --nofake --team laser,shotgun,mortar,tesla,pulse --carry 2 --only team,frost,stun,spread --grades 0,1,2 --tag t47j_m2 > tools/t47j_m2.log 2>&1
echo done
