#!/bin/sh
# 사령 나팔 '4' 안 둘 (사용자 2026-12-18): ① 강한 아군 44% (/tmp/bg/core_b1.js) ② 연쇄 소환 (core_b2.js). 박격포 팀 + 블래스터 X2, 시드 1~12
cd "$(dirname "$0")/.."
for V in b1 b2; do
  BENCH_CORE=/tmp/bg/core_$V.js node tools/item_eq.js --sp --nofake --team laser,shotgun,mortar,tesla,pulse --carry 2 --only team,bugle --grades 3 --runs 12 --tag t47k_bugle_${V}m > tools/t47k_bugle_${V}m.log 2>&1
  BENCH_CORE=/tmp/bg/core_$V.js node tools/item_eq.js --sp --nofake --only blaster,bugle --grades 3 --runs 12 --tag t47k_bugle_$V > tools/t47k_bugle_$V.log 2>&1
done
echo done
