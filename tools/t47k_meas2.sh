#!/bin/sh
# 다중 타격기 개수 1/3/6 + 사거리 안 적 수 옵션(x) 후보, 제한 해제기 공격력 +14% 후보 (레이저, 시험장)
cd "$(dirname "$0")/.."
S="Core.PARTS.spread.v=[0,1,3,6];Core.PARTS.spread.w=[0,0,0,0];"
node tools/part_arena.js laser spread:1,spread:3 --seeds 6 --ev "${S}Core.PARTS.spread.x=[0,0.5,0,3]" --tag t47k_sx1 > tools/t47k_sx1.log 2>&1
node tools/part_arena.js laser spread:1,spread:3 --seeds 6 --ev "${S}Core.PARTS.spread.x=[0,1,0,5]" --tag t47k_sx2 > tools/t47k_sx2.log 2>&1
node tools/part_arena.js laser nolimit:3 --seeds 6 --ev "Core.PARTS.nolimit.ap=(s,v)=>{s.nolimit=1;s.dmgPct+=0.14}" --tag t47k_nl14 > tools/t47k_nl14.log 2>&1
echo done
