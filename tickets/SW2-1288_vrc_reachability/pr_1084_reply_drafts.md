# PR #1084 reply drafts

Status 2026-11-20: two open threads, drafts revised after Codex's review; no code changed, nothing posted.
Drafts are in proposed tense; switch to "done in <sha>" wording once the edits are pushed.

## Jon L: thread on `CollectTraysHeldInBays` (tray_assignment.cpp:123)

Proposed code: rename instead of a comment, so the name states the rule:
`CollectTraysHeldInBays` -> `CollectTraysInBaysNotReadyToRetrieve`,
`CollectTraysHeldInBaysExcept` -> `CollectTraysInBaysNotReadyToRetrieveExcept`.
Locals (`trays_held_in_bays`), `ListTraysHeldInBays` and the error text "trays held in bays" stay.
Fallback if Jon prefers the comment: `// Treat trays in bays as held until the bay is ready to retrieve.`

Checked: `ExpandJob` (scheduler.cpp) sends TYPE_MOVE_TRAY and TYPE_REPARK_TRAY to `ExpandReparkTrayJob` with the
job's tray as root, so a job can still name a tray in such a bay; the earlier claim "no job moves a tray out of a
bay in error, booting or door validation" was too broad and is dropped.

Draft reply:

> Yes, intended: a tray stays where it is in every bay state except `STATE_READY_TO_RETRIEVE`, including error,
> booting and door validation. Bay rebalancing already treats those states as not usable, and insert and retrieve
> make the bay they clear ready to retrieve before they move its tray. The one exception is the tray a job itself
> moves: the search does not hold its own root tray, so an explicit move or repark job can still name a tray in
> such a bay.
>
> Agreed that "waiting for a patron" reads as the full list. Rather than a comment I'll rename the helper to
> `CollectTraysInBaysNotReadyToRetrieve`, so the name states the rule.

## Greptile: thread on the explicit-route filter (tray_assignment.cpp:224)

Finding checked on `069bb52fa`: the mechanism is real. `AssignTrays` builds `path_filter` with the bare TRAY id,
`BlockingTraySearchEnvironment` finds blockers with `root_tray_collision_id`, and a held tray found as a blocker
becomes the root of `ResolveBlockingTrays`, which exempts it.

Proposed code: compute `root_tray_collision_id` before the filter and build the filter with it (as
`FindDestinationForRootTray` does). For loaded trays this also changes the explicit path's checks against bay
volumes and disabled nodes and excludes poses and edges too small for the payload (`BlockOversizePoses`), so run
`SCHEDULER_CHECK_RECORDINGS=1` on the patched commit and stop if a recorded plan changes.

Reach: no example found. Cached collision tables (pose and edge maps) scanned for 5675_pecos_all,
5675_pecos_combined, 5675_pecos_showcase, 5675_pecos_sandbox_qa, 5675_pecos_sandbox_eng, 38_gramercy, 550_w21st,
576_eccles, 275_sunrise_b, tiny_lot, triple_pick_lot, corridors_3_10: every pose and edge where a payload
collides with a tray in a Bay/BLift node and a bare tray does not is already masked by the bay volume
(`BlockBays`). 203_arkona_court scanned later the same day, both cached tables, bay nodes from the staged
`install/site_config/share/site_config/layouts/203_arkona_court.yaml` (BLifts 1 and 2): 0 gap cases. Not scanned:
175_e82nd and layouts without a cached table. Cache freshness not verified.

Applied 2026-11-20 (uncommitted, awaiting Jon's diff review): filter built with `root_tray_collision_id`; comment
`// Treat trays in bays as held until the bay is ready to retrieve.` on `CollectTraysHeldInBays` (Jon chose the
comment over a rename or predicate). `tray_collision_id` is still used by the two `OrderAfterPriorOccupants`
calls. `path_filter` also feeds `ResolveDestinationHeading`, so a loaded tray's explicit destination is now
checked at payload size too; explain any recording change from that. SW2-1290 has the same bare-TRAY versus
payload question open on its ordering checks: keep the choice consistent.

Verified 2026-11-20 on the uncommitted diff over `069bb52fa` (main `932080264`, with #1080's costs): scheduler
build 0 warnings; `SCHEDULER_CHECK_RECORDINGS=1` scheduler tests 152/0, no recording changed; prek passes on the
file. CI on the pushed `069bb52fa`: 40 checks pass. Not yet: commit, tidy (runs on the committed tip), push.

Test: no existing layout can exercise the gap (also none of the scheduler test layouts), so a failing-without-fix
test needs a new small layout where the bay volume leaves open a pose a payload overhangs. Open decision for Jon.

Draft reply:

> Valid: the filter is built at bare-tray size and the search finds blockers at the root tray's size, so a held
> tray found as a blocker would become the root of `ResolveBlockingTrays` and lose the protection. I'll build the
> filter with `root_tray_collision_id`, as `FindDestinationForRootTray` does, and re-run the recordings check,
> because for a loaded tray this also applies the payload's clearance to the explicit route.
>
> I found no layout that triggers it: on the cached collision tables of the Pecos layouts, Gramercy, W21st,
> Eccles, Sunrise and the small test layouts, each pose where only the loaded size collides with a tray in a bay
> is already masked by the bay's own volume. Arkona was not part of that scan, and I did not check that the
> cached tables match the current layouts. For the same reason none of the existing layouts can serve as a
> fixture for the test; [it needs a purpose-built layout, which I'll add / which I'll leave out of this PR].

Committed 2026-11-20: amended into the SW2-1284 commit, local `9074c255f` (was `069bb52fa`, which is still what
origin has). clang-tidy: 0 findings. Not pushed: Jon force-pushes; the parent session restacks SW2-1288, SW2-1290,
SW2-1287 and the `test/arkona-*` branches onto `9074c255f`. Replies not posted (Jon posts them).

Posted 2026-11-20 at Jon's request, after `9074c255f` was pushed, in past-tense wording (comment added, not a
rename): Jon L thread https://github.com/VolleyAutomation/volley/pull/1084#discussion_r4646038360, Greptile thread
https://github.com/VolleyAutomation/volley/pull/1084#discussion_r4646038707. Threads left unresolved.
