#!/bin/sh
# T17n: 평소 웨이브(wave) 시나리오로 파츠·증강 등가 화력 다시 재기 (팀마다 영웅(기본 등급), 그다음 전설)
cd "$(dirname "$0")/.."
for t in blaster shotgun laser pulse mortar tesla rail acid P5; do
  node tools/item_eq.js --only $t --runs 8 --tag w_$t > /dev/null 2>&1 || echo "실패 $t"
  echo "끝 $t $(date +%T)"
  node tools/item_eq.js --only $t --runs 8 --grades 3 --nofake --tag w3_$t > /dev/null 2>&1 || echo "실패 3 $t"
  echo "끝 3 $t $(date +%T)"
done
