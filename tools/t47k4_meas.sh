#!/bin/bash
# T47k 4 수치 후보 (sp_arena.js). 결과 tools/sp_arena_t47k4_*.txt
cd "$(dirname "$0")/.."
node tools/sp_arena.js blaster roamA,coilA,quickB,slab,cryst,roamB,quickA --seeds 12 --tag t47k4_blaster
node tools/sp_arena.js mortar,rail,pulse,shotgun,tesla slab --seeds 12 --ev "Core.PARTS.slab.v=[2,2,2,2]" --tag t47k4_slab_n2
BENCH_CORE=$(cygpath -w /tmp/core_slab2.js) node tools/sp_arena.js mortar,rail,pulse,shotgun,tesla slab --seeds 12 --tag t47k4_slab_k2
node tools/sp_arena.js mortar,shotgun,pulse,tesla cryst --seeds 12 --ev "Core.CRYST.d=0.18" --tag t47k4_cryst18
node tools/sp_arena.js base rally,wall,heart --seeds 12 --ev "Core.PARTS.rally.v=[250,250,250,250];Core.PARTS.rally.w=[15,15,15,15];Core.PARTS.wall.v=[15,15,15,15];Core.PARTS.heart.w=[30,30,30,30]" --tag t47k4_base_c1
node tools/sp_arena.js base rally,wall --seeds 12 --ev "Core.PARTS.rally.v=[300,300,300,300];Core.PARTS.rally.w=[20,20,20,20];Core.PARTS.wall.w=[30,30,30,30]" --tag t47k4_base_c2
