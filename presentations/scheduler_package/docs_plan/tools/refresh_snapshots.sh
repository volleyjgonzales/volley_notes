#!/usr/bin/env bash
# Regenerate sources/repomix-*.xml from a read-only export of volley `main`.
#
# Usage:  docs_plan/tools/refresh_snapshots.sh <export> [out_dir]
#   <export>   the export root (the folder that holds src/ and MAIN_SHA) or its src/ folder
#   [out_dir]  where to write the snapshots (default: sources/ next to this script's docs_plan/)
#
# Each snapshot is packed from inside its package folder, so file paths stay relative to the package
# (include/scheduler/plan_context.hpp, interfaces/msg/GaragePose.msg, ...). site/src/lib/render.ts
# (definitions.yaml) and scripts/diagrams/snapshot.py look files up by exactly these paths.
# The include / ignore policy of every file is the one the 2026-10/11 snapshots used; see
# docs_plan/handoff/00-foundation.md ("Snapshot policy").
# Never point this at a git working tree you care about: repomix only reads, but keep to the export.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
pkg_root="$(cd "$here/../.." && pwd)"
export_root="${1:?usage: refresh_snapshots.sh <export root or its src/> [out_dir]}"
out="${2:-$pkg_root/sources}"
[ -d "$export_root/src" ] && src="$export_root/src" || src="$export_root"
[ -d "$src/planner/scheduler" ] || { echo "no planner/scheduler under $src" >&2; exit 1; }
mkdir -p "$out"
out="$(cd "$out" && pwd)"

pack() { # pack <name> <package dir relative to src> [repomix options...]
  local name="$1" dir="$2"
  shift 2
  (cd "$src/$dir" && repomix --quiet --style xml -o "$out/repomix-$name.xml" "$@" .)
  printf '%-16s %8d bytes %4d files  (%s)\n' "$name" "$(wc -c <"$out/repomix-$name.xml")" \
    "$(grep -c '^<file path=' "$out/repomix-$name.xml")" "$dir"
}

pack scheduler planner/scheduler --no-security-check \
  --include 'include/**,src/**,test/src/**,test/include/**,test/CMakeLists.txt,test/scenarios/initial_states/**,test/scenarios/plan/retrieve_job/FromStall.yaml,CMakeLists.txt,package.xml,.clang-tidy'
pack planner-core planner/planner_core --no-security-check --include 'include/**,src/**,CMakeLists.txt,package.xml'
pack motion-planner planner/motion_planner --no-security-check --include 'include/**,src/**,CMakeLists.txt,package.xml'
pack cost-functions planner/cost_functions --ignore 'test/**'
pack common-ros common_ros --ignore '**test/**'
pack central central --ignore 'test/**'
pack interfaces interfaces
pack launcher launcher
pack sim sim --ignore 'test/**,3d/**,python/**'
pack vis vis
pack scenario scenario --remove-empty-lines \
  --include 'package.xml,setup.py,setup.cfg,scenario/**/*.py,batch_configs/**/*.yaml,scenarios/5675_pecos_sandbox_*.yaml,scenarios/5675_pecos_combined_*.yaml,scenarios/tiny_lot*.yaml,scenarios/clean_garage_unstashes_waypoint_tray.yaml,scenarios/multisize_inserts_and_retrieves.yaml,scenarios/events_insert_retrieve.yaml,scenarios/repark_tray.yaml,scenarios/charge_then_repark.yaml,scenarios/payload_starts_in_bay.yaml,scenarios/single_triple_pick_retrieve.yaml,scenarios/try_odp_agv_collide_bay_outbound_node.yaml,scenarios/exercise_576_eccles.yaml' \
  --ignore '**/readme_*.md,scenarios/275_*'

if [ -f "$(dirname "$src")/MAIN_SHA" ]; then
  echo "export commit: $(cat "$(dirname "$src")/MAIN_SHA")"
fi
