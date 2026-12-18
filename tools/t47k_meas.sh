#!/bin/sh
# 최대 타격 수 파츠를 시험장 웨이브 종류마다 (다중 타격기 개수 후보 A = 1/3/6, B = 2/4/6, 둘째 옵션 없음)
cd "$(dirname "$0")/.."
A="Core.PARTS.spread.v=[0,1,3,6];Core.PARTS.spread.w=[0,0,0,0]"
B="Core.PARTS.spread.v=[0,2,4,6];Core.PARTS.spread.w=[0,0,0,0]"
for W in laser pulse mortar acid; do
  node tools/part_arena.js $W spread:1,spread:2,spread:3 --seeds 6 --ev "$A" --tag t47k_${W}_A > tools/t47k_${W}_A.log 2>&1
  node tools/part_arena.js $W spread:1,spread:2 --seeds 6 --ev "$B" --tag t47k_${W}_B > tools/t47k_${W}_B.log 2>&1
done
for W in pulse mortar acid; do node tools/part_arena.js $W nolimit:3 --seeds 6 --tag t47k_${W}_nl > tools/t47k_${W}_nl.log 2>&1; done
echo done
