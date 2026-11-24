# Draft reply to Jon Lessner (Jon sends it himself; Slack or a SW2-1284 comment)

Thanks for the repro package, it made this quick to pin down: the bags carry every plan request, so I could replay the
exact failing requests on the scheduler alone, on 48b1856b and on main, and get your results back identically.

**What happens.** On your Arkona layout every VRC stop above a BLift sits at the BLift's position, so a tray standing in
a BLift blocks any route through that BLift's VRC, on every floor. When an insert or retrieve at one BLift had to move an
ordinary tray out of the way on a storage floor, the scheduler looked for routes for it through the other BLift's VRC,
and planned to clear them by moving the tray out of the other BLift, a bay that was waiting for a patron. The AGV under
that tray is never given work while its bay waits for a patron, so another AGV was sent, couldn't get in, and the plan
failed with "a3 cannot arrive at node 2: a2 is idle there". The fill and the drain hit the same thing. (Small correction
to the ticket text: the logs show "Failed to assign AGVs: a3 cannot arrive at node 2: ...", the pickup check, not the
"tray-move destination arrival" one; and in the drain 23:02:05 is a3 arriving in b2, the first failure is 23:27:35.)

**What's fixed.** PR #1084 (SW2-1284, draft) keeps trays in bays that are waiting for a patron: no plan moves them, routes through
them or takes them for another bay. Two figures explain it: [attach 01_blift_deadlock.png and 02_blift_mechanism.png].

**What's still open.** That alone doesn't get your fill and drain through. With both BLifts holding a tray, both VRC
platforms stay at floor 0, so no AGV can change floors except the one riding up with the job's own tray, and the plans
still need an AGV on the storage floor first. That's SW2-1287 (and SW2-1288 for the scheduler noticing it earlier).
Until then, two things you could try, neither verified yet: run with the bay readiness ratio at 0.5 instead of 1.0, so
one BLift is usually free of a readiness tray and its VRC stays usable; or, if the layout can have it, a lift that isn't
a bay. Happy to run the 0.5 case in the sim if that helps.

**Out of memory on the full drain.** That run isn't in the package, so I couldn't look at it. What I did measure: on
Arkona the scheduler alone holds about 7.5 GB once its collision table is loaded (14 GB if it had to build it, e.g.
after a layout change), and the dispatcher holds a second copy, so a sim starts near 15 GB before any planning. Could you
share that run's log from shortly before the crash to the end, its scenario file, the kernel log lines around the kill
(`journalctl -k`), and how much RAM your machine has? That tells us whether it's the table or a search on top of it.
