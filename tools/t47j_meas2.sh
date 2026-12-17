#!/bin/sh
# T47j 측정 둘째 (첫째 뒤 고친 칸) + 액티브 노드 셋
cd "$(dirname "$0")/.."
W=blaster,shotgun,laser,pulse,tesla,rail,acid
node tools/item_eq.js --allparts --nofake --only $W,core,ember,ramp,knock,stun,pierce,frost --grades 3 --tag t47j_d > tools/t47j_d.log 2>&1
node tools/item_eq.js --allparts --nofake --only $W,frost --grades 2 --tag t47j_e > tools/t47j_e.log 2>&1
node tools/item_eq.js --nofake --team laser,shotgun,mortar,tesla,pulse --carry 2 --only team,ember,ramp,frost,stun --grades 3 --tag t47j_dm > tools/t47j_dm.log 2>&1
node tools/mortar_eff.js --alone --hp 3 --runs 32 --only 0 --tag t47j_nk > tools/t47j_nk.log 2>&1
node tools/skill_eq.js --only antigrav --tag t47j_ag > tools/t47j_ag.log 2>&1
node tools/skill_eq.js --only antigrav --from 5 --tag t47j_ag5 > tools/t47j_ag5.log 2>&1
node tools/skill_eq.js --only wangsu --team blaster,shotgun,laser,rail --raw --tag t47j_ws > tools/t47j_ws.log 2>&1
echo done
