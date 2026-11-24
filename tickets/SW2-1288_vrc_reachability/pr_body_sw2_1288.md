Title: [SW2-1288] Count AGVs held in bays as obstacles in AGV assignment

# What

An AGV standing in a bay that is not ready to retrieve is held for that bay: assignment does not give it
another tray to move. However, when estimating routes to pickups, assignment ignored that AGV as an
obstacle along with the AGVs available for work. Pre-motion validation counts those AGVs, so assignment
could pick an AGV whose route passes a held one, and the plan failed only in validation with "Cannot find
path".

With this PR, AGV assignment keeps AGVs held in bays in the obstacle mask used to estimate pickup routes.
A mask describes the poses and edges an AGV may use while the included obstacles stay in place. An AGV
held in a bay blocks routes in assignment as it does in validation, so such a request fails in
assignment, or the work goes to an AGV that can reach it. When assignment fails while AGVs are held in
bays, the reason lists the held AGVs and their bay states. This supplies context; it does not identify
which held AGV blocked a particular route.

### Scope

Other masks were checked: pre-motion validation and the AGV move in job expansion ignore only the moving
AGV. Tray assignment's route mask (`BuildImmobileTrayFilter`) still ignores every AGV; since #1084 a tray
in a bay that is not ready to retrieve already blocks there with its larger footprint, so the remaining
gap is an AGV held in a bay without a tray, which none of the replays reaches.

This is the first step of SW2-1288, which stays open for the shared traversability mask rule on VRC
availability. Related work is ticketed separately:
[SW2-1313](https://volleyautomation.atlassian.net/browse/SW2-1313) costs routes around AGVs that are free
to move but have not moved yet (it edits the same function, so whichever merges second needs a small
merge), and [SW2-1317](https://volleyautomation.atlassian.net/browse/SW2-1317) /
[SW2-1318](https://volleyautomation.atlassian.net/browse/SW2-1318) cover the safe interval search
reaching its expansion limit.

Stacked on #1084; to be retargeted to main once #1084 merges.

# Why

On the draft 203_arkona_court layout, both vertical reciprocating conveyors (VRCs) are bay lifts: the
same platform serves the patron bay and carries trays between floors. Their stops share a position in the
collision model, so an AGV held in a bay lift blocks routes through that VRC. Assignment ignored this
obstacle and chose cross-floor moves that pre-motion validation rejected. This PR makes assignment
account for the held AGV earlier; it does not change motion search or make an occupied VRC available.

# Testing

- [x] scheduler builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] `SCHEDULER_CHECK_RECORDINGS=1`: 153 scheduler tests pass, no recorded plan changes
- [x] `AgvAssignment.FailsWhenAgvHeldInBayBlocksTheOnlyRoute` (new fixture
  `5675_pecos_all/agv_under_empty_tray_in_bl148_node_184_disabled`: a1 under an empty tray in BL148, VRC
  1's floor-1 stop disabled): assignment fails and names a1. It fails without the change, where a2 is
  assigned through VRC 2.
- [x] `AgvAssignment.AssignsMoveThroughBayReadyToRetrieve`: the same state with BL148 ready to retrieve
  plans the move.
- [x] Arkona plan requests replayed on the scheduler alone (local replay; the layout is not in the
  repository):

| Request | On #1084 | With this PR |
|---|---|---|
| #25, #76 | plan | identical plans |
| #30 (insert at BL2) | fails in pre-motion validation | plans: the AGV already in BL2 does the floor-2 moves |
| #28 (insert at BL1) | fails in pre-motion validation | still fails; making the lifts available is outside this branch |
| #78 (retrieve) | fails in pre-motion validation | unchanged: a missing ordering in tray assignment ([SW2-1290](https://volleyautomation.atlassian.net/browse/SW2-1290)) |
- [x] Arkona simulations (local; the layout is not in the repository): two local runs include this change, on different stacks. The fill at bay readiness ratio 0.5 (m12) completed 123/123 inserts on a seven-commit stack: #1084, SW2-1288, SW2-1290, SW2-1309, SW2-1310 and two test-only commits (a dispatch retry of failed rebalances, and a malloc setting since removed). The fill at ratio 1.0 (m16) completed 123/123 on the full stack, which adds SW2-1311, SW2-1312 and [SW2-1313](https://volleyautomation.atlassian.net/browse/SW2-1313). The 0.5 fill has not been rerun on the full stack. These runs do not isolate this change.

Refs: SW2-1288
