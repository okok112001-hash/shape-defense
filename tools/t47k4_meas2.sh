#!/bin/bash
# T47k 4 후보 둘째 묶음: 유격 동력기 공속, 충전 코일
cd "$(dirname "$0")/.."
node tools/sp_arena.js mortar,rail,tesla,shotgun roamA --seeds 12 --ev "Core.PARTS.roam.v=[150,150,150,150]" --tag t47k4_roam150
node tools/sp_arena.js mortar,rail,tesla,shotgun roamA --seeds 12 --ev "Core.PARTS.roam.v=[200,200,200,200]" --tag t47k4_roam200
node tools/sp_arena.js mortar,rail,tesla,shotgun coilA --seeds 12 --ev "Core.PARTS.coil.v=[150,150,150,150]" --tag t47k4_coil150
node tools/sp_arena.js mortar,rail,tesla,shotgun coilA --seeds 12 --ev "Core.COIL.k=3;Core.COIL.cap=18" --tag t47k4_coilk3
