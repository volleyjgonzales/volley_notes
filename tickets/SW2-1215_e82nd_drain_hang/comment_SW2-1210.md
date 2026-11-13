# Comment for SW2-1210 (draft for review)

**Relation to SW2-1199**

Both tickets end with an idle AGV parked in a bay and no plan to move it, but the scheduler fails at a different
point in each. This ticket's failure is "no AGV has a cost for any tray move": the only AGV is inside a bay with the
ODP closed, and the scheduler never opens it to release the AGV. SW2-1199's Showcase failure is "aN cannot arrive at
node 148: aM is idle there with no scheduled departure" (from `Scheduler::OrderArrivalAfterPriorOccupant`): an idle
AGV sits in a bay and nothing moves it.

A fix for either ticket has to make the scheduler plan a move for the idle AGV in the bay, so the two fixes share
that part, but they aren't the same change: this ticket also needs the ODP opened before the AGV can leave. I
haven't analysed this ticket's logs yet. Both tickets would also gain from spacing out requeue retries: in the logs
above, the retained RETRIEVE fails its 10 retries within about 9 s, and in SW2-1199 within about 0.6 s.
