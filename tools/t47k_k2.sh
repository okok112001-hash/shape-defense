#!/bin/sh
# T47k 다중 타격기 새 기구 (한 번에 맞힌 적 하나마다 피해 +x%): 개수 1/3/6, x 후보 g1 = 영웅 2·전설 5, g2 = 영웅 4·전설 10 (레이저 I5·펄스·산성 X2)
cd "$(dirname "$0")/.."
for G in "g1:[0,0,2,5]" "g2:[0,0,4,10]"; do
  T=${G%%:*}; X=${G#*:}
  for W in laser pulse acid; do
    node tools/part_arena.js $W spread:1,spread:2,spread:3 --seeds 6 --ev "Core.PARTS.spread.v=[0,1,3,6];Core.PARTS.spread.x=$X" --tag t47k_${W}_$T > tools/t47k_${W}_$T.log 2>&1
  done
done
echo done
