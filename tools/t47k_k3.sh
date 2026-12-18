#!/bin/sh
# T47k 다중 타격기 정한 수치 확인 (1 / 3+1% / 6+6%, core 그대로)
cd "$(dirname "$0")/.."
for W in laser pulse acid; do node tools/part_arena.js $W spread:2,spread:3 --seeds 6 --tag t47k_${W}_fin2 > tools/t47k_${W}_fin2.log 2>&1; done
echo done
