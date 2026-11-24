Draft — not created in Jira. For Jon to review.

Summary: DiscreteGarageState: enforce node occupancy and carrier invariants on add and manual-set events

Objective
DiscreteGarageState accepts some events that leave the garage in a state its other handlers assume cannot happen.
Found while working on SW2-1211 (PR #1079); each item changes which events are accepted, so each needs a decision.

Scope
- A second tray on an occupied node: TrayExistenceChanged (add) and TrayPoseSetManually do not reject a tray on a node
  that already holds one. Raising an AGV there then links every tray on the node, and the AGV keeps only the last one.
  Fix at the source (reject the second tray) rather than in AgvLiftChanged.
- Two AGVs on one node: AgvExistenceChanged (add) does not check that the node is free of other AGVs, although
  AgvPoseChanged enforces "two AGVs never share a node".
- TrayPoseSetManually onto a lifted AGV at the destination node that is perpendicular to the tray: the tray is accepted
  and left unlinked on a lifted AGV. Decide whether to reject it or accept it unlinked; the event is the operator's tool
  for correcting the state, so rejecting it may block a correction.
- Unwrapped headings in TrayPoseSetManually: the handler stores `heading_next` as given, while the tray and AGV add
  handlers wrap it (`volley::Wrap`). A manual set to 270 instead of -90 is accepted by the state, and
  GarageSafetyChecker then places the tray at a pose that is not in the garage graph: `ApplyIfSafeOrSelf` ignores the
  lookup error, adds nothing and reports success, so the tray has no footprint. Check whether central's move-tray
  service or the REST layer can send an unwrapped heading. Fix both sides: wrap in the state handler, and make
  `ApplyIfSafeOrSelf` fail on a location outside the graph.
- GarageSafetyChecker's TrayPoseSetManually handler restores the body of any AGV aligned with the tray at the start
  node, lifted or not, carrier or not. Decide whether it should match only the tray's former carrier.

Definition of Done
- A decision is recorded for each item, and each rejected case has a test that checks the error and that the state is
  unchanged.
- common_ros and central tests pass; recorded scheduler scenarios unchanged (SCHEDULER_CHECK_RECORDINGS=1).

Related: SW2-1211, SW2-1213.

---
Line to add to SW2-1213 (draft, not added):
The tray and AGV removal handlers now check each field separately and report the event's and the state's value
(SW2-1211, PR #1079). The VRC and payload removal messages should follow the same form.
