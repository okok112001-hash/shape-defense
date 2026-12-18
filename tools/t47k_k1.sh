#!/bin/sh
# T47k 의논용: ① 제한 해제기 + 사거리 모양 해제(박격포·산성 전장 어디든, core_zn) 시험장 ② 사령 나팔 4번째 소환마다 강한 아군(b4), + 연쇄 소환(b4c)
cd "$(dirname "$0")/.."
T=$(cygpath -w /tmp/t47k)
for W in mortar acid; do BENCH_CORE="$T\core_zn.js" node tools/part_arena.js $W nolimit:3 --seeds 6 --tag t47k_${W}_zn > tools/t47k_${W}_zn.log 2>&1; done
for V in b4 b4c; do BENCH_CORE="$T\core_$V.js" node tools/item_eq.js --sp --nofake --team laser,shotgun,mortar,tesla,pulse --carry 2 --only team,bugle --grades 3 --runs 12 --tag t47k_bugle_${V}m > tools/t47k_bugle_${V}m.log 2>&1; done
echo done
