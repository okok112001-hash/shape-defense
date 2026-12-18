#!/bin/sh
# 사령 나팔 새 안 (사용자 2026-12-18: 4 컨셉 안 묶임): c1 확률 60% 강한 아군 없음, c2 44% + 아군 체력 x1.44 + 강한 아군 4%, c3 44% + 아군 체력 x2 강한 아군 없음
cd "$(dirname "$0")/.."
for V in c1 c2 c3; do
  BENCH_CORE=/tmp/bg/core_$V.js node tools/item_eq.js --sp --nofake --team laser,shotgun,mortar,tesla,pulse --carry 2 --only team,bugle --grades 3 --runs 12 --tag t47k_bugle_${V}m > tools/t47k_bugle_${V}m.log 2>&1
done
echo done
