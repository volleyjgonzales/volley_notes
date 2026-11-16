### 4d6b53e94 feat(motion_planner): report why motion planning failed

Chugg::SolveSequential returns stdx::Expected<ContinuousState>, and the per-node and per-event
planning return stdx::Result carrying the texts they logged. A per-event failure names the event.
Scheduler::PlanMotions returns the reason, and Plan() reports "Motion planning failed: <reason>"
in place of "CHUGG failed to find a solution, event dag may be infeasible".

ScheduleEvent::ApplyTo is [[nodiscard]]. The motion planner's event replays that read the replayed
state throw on failure, as the constructor's replay of the same events does; the replays in
SolveInitialization and GetVexenMovingAfter, whose state nothing read, are removed.

### 6ddc355e1 fix(motion_planner): plan VRC transitions and fail unhandled events

PlanNodeSequential dispatched AGV, tray, bay and VECS events but not VRC transitions, though a VRC
overload exists, and an event it did not dispatch planned as a success. It now dispatches VRC
transitions, and any other event type fails with "No planner for event type <n>". The scheduler
creates no VRC transitions or other event types today, so its plans are unchanged.

### 0a8b80369 refactor(motion_planner): remove conflict-based search and dead code

Nothing called Chugg::SolveCbs, tests included. It is removed with chugg_cbs.cpp, the CBS-only node
bookkeeping (node ids, makespan and flowtime, the comparators) and the unused
GetStaticConstraintsCopy and AddStaticPoseConstraints. Commented-out code and section banners are
removed, and the header describes sequential planning, the only mode used. No behaviour change.

### 35fac0aa6 refactor(motion_planner): rename Chugg to EventTrajectoryPlanner

The class and its files are named for what they do: plan trajectories for the events of an event
DAG. SolveSequential becomes Plan, PlanNodeSequential and PlanEventSequential become PlanEvents
and PlanEvent, and the helpers and members take clearer names, matching the scheduler's
(collision_table_, initial_state_, EV charger for VECS). Node's fields read apart as planned
trajectories and AGV planner search state. GetTrajectoryEntity documents that a tray move's
motions are the AGV's. Comments the new names make redundant are removed, and log and failure
texts no longer name CHUGG. No behaviour change.

### 88c938187 refactor(motion_planner): make the event planning helpers free functions

The helpers that only read their inputs (event ordering and validation, which entities move,
the planning start, trajectory end and dependency completion times, deconfliction of the AGV
planners, appending the plan to the initial state) are free functions in event_planning.hpp.
EventTrajectoryPlanner is implemented in one file. GetEvChargersChangingAfter is removed: its
result was never read. No behaviour change.

motion_planner gets the scheduler's .clang-tidy, which turns off
bugprone-unchecked-optional-access: value() throws on an empty optional, the failure mode the
planner relies on. The borrowed reference members share one NOLINT block.

### 6efce7951 refactor(motion_planner): restore planning state with stdx::ScopeExit

Plan clears the audit sink and the AGV and tray-move planning restores the AGV planner's safe
intervals with stdx::ScopeExit instead of a local guard struct and a hand-written reset. The
two copies of set, plan and restore become PlanAgvSegment. No behaviour change.

### 303e3481c refactor(motion_planner): split the static obstacle filter builder

BuildStaticObstacleFilter collects the blocked poses and edges in steps: CollectDisabledNodeIds,
CollectObstacleExclusions, CollectDisabledNodeExclusions and CollectOversizeExclusions, into a
BlockedGraphLocations. The nodes of disabled entities are still collected whether or not the
entity is ignored. BuildStaticObstacleFilters adds each footprint's filter through a local
add_filter_if_missing.

The three ignore sets become an IgnoredObstacles struct, so callers name the set they fill
({.agvs = {agv_id}}) instead of passing three positional sets. No behaviour change.

### a631cdd01 fix(motion_planner): check a bare AGV against a parked AGV as an AGV

The static obstacle filter checked every footprint from AGV up against a parked AGV as a TRAY.
The reason, that an AGV meets the tray's legs before the payload, holds for payload footprints
only. A bare AGV is now checked as an AGV, as SippAgv already does for moving AGVs. In the
production layouts' collision tables the two queries give the same poses, so their plans are
unchanged; in the common_ros test layout an AGV parked at 7@0 no longer blocks 6@0 and 6@180.

### bf4685ee0 fix(motion_planner): name each planning failure once

An AGV or tray move that found no trajectory reported "Failed to plan event <event>: Failed to plan
event for a1". The inner reason is now "No collision-free trajectory found"; the outer text names
the event. Tests cover a blocked AGV move, a blocked tray move, and the reason reaching
Scheduler::PlanMotions. SippAgv::SetSafeIntervalTable moves the table it receives instead of
copying it, so restoring it from stdx::ScopeExit cannot throw.

### ec84a1d56 fix(motion_planner): fail VRC transitions as unsupported

The VRC handler recorded one IDLE-to-IDLE floor change, which DiscreteGarageState rejects when the
end state is replayed, and left the carried AGV and tray on the old floor. Plan() reported success
with an end state that could not be rebuilt. VRC transitions now fail with "VRC transitions are not
supported by the motion planner" until they are planned properly; the handler is removed. The
scheduler creates no VRC transitions.

### dbf22aff2 refactor(motion_planner): name the safe interval path planning layer

The Safe Interval Path Planning (SIPP) search and the per-AGV planner that runs it move into
volley::motion_planner::safe_interval_path_planning, where they take plain names: Search (was
SippEnvironment), State, Goal, Solution, ToString, AgvPlanner (was SippAgv) and SafeIntervalTable.
sipp_agv.{hpp,cpp} becomes safe_interval_agv_planner.{hpp,cpp}, and the SIPP tests are named
after their files.

AgvPlanner has one planning call, PlanTrajectory(event_ids, start_state, start_time, filters);
the whole-plan PlanTrajectory only tests used, and the start state and time the constructor kept
for it, are gone, so it is built from the AGV id. Its inputs and members are named for what they
hold: motion_graph, collision_table (was geometry), edge_durations (was edge_costs),
shortest_durations (was heuristics, HeuristicMap), wheel_turn_duration, motion_cost_params.
AddDeconflictConstraints is AvoidMotion, AddAvoidConstraint is BlockMotionLocation, goals are
EventGoal{goal, event_id}, and comments that restated the code are removed. Search takes the same
names, and the per-footprint filter map is StaticObstacleFilters, defined once in
static_graph_filtering.hpp.

Removed, as nothing calls them: AddLandmarkGoal, GetInitialTime, GetInitialPose,
SafeIntervalTableString and std::to_string for the table. No behaviour change.

### b51deff04 refactor(motion_planner): name the event trajectory planner's internals

Node becomes PlanState and MakeRootNode MakeInitialPlanState; SolveInitialization becomes
InitializePlanning, SetEventSafeIntervals ReserveRestingEntities, dynamic_entities_
moving_entities_. The trajectories the planner starts from are initial_trajectories (was
initial_state), the name the scheduler builds them under. The inputs take AgvPlanner's names
(motion_graph, edge_durations, shortest_durations), and the per-event functions name the state
they read state_before_event. Comments that restated the code are removed and the rest cut to a
line each. No behaviour change.

### fd27858e1 refactor(planner): name Motion's event and state change, and the traversability mask

Motion::GetActionId returns the event DAG vertex the motion serves, so it becomes GetEventId;
GetDelta, the discrete state change the motion applies, becomes GetStateChange. Motion's
constructor parameters and members follow, and its string form prints event_id.
GraphFilterProperties, which holds the vertices and edges a footprint may use, becomes
TraversabilityMask. No behaviour change.

### 4343dc8dc refactor(motion_planner): simplify the safe interval search

Nothing creates landmark goals or edge targets since conflict-based search went, so a Goal is a
target vertex or a wait duration. GoalIsCompletable, which only checked landmarks, is removed, and
CompletesGoal (was StateCompletesGoal), the heuristic and the wait-for-goal neighbour lose their
landmark and edge branches. AddWaitForTraversalNeighbors no longer computes a wait cost from the
shortest traversal that every path overwrote before use.

The parent's transition type is a std::optional instead of the magic value 99 for "waiting", the
per-predecessor cost is kStepCost, GetTraversableEdges is GetTraversals, and goal indices read
goal_index. Special members the compiler generates and redundant aliases are removed, and
comments are cut to the reasons. No behaviour change.

### 0e909fb30 refactor(motion_planner): clean up the A* search

SearchEnvironment loses OnDiscovery, OnUpdate and OnTermination: every override was empty apart
from a test's logging, and OnUpdate was passed the step cost where its contract named the new
cost. SearchMetaData becomes SearchStats with plain field names (open, closed, discovered,
updated), formatted by a std::formatter, so path_search.cpp and its std::to_string go.

SearchSolution's predecessor tuple becomes a Predecessor struct, its constructor moves the map
it receives instead of copying it, and GetPath takes the goal by reference. SingleSourceSearch
reads as cost_so_far and expected_cost instead of g and f values, the inner variable that shadowed
an outer iterator is renamed, and comments are cut to the reasons. No behaviour change.

AgvPlanner logs a failed search as one LOG_ERROR built with std::format (start pose, goal count,
search stats, one line per goal) instead of a stream per line. The safe interval search tests drop
their debug printing and the timing that only fed it; their assertions are unchanged.

### 00e674d17 refactor(motion_planner): build messages with std::format

Every log line, exception, audit label and string helper in motion_planner's sources is built by a
single std::format call (or rclcppx's LOG_INFO, which formats) instead of streams, += or + with
std::to_string. The texts are unchanged, except that an entity's updated trajectory segment is
logged as one message with a line per motion. DateString uses localtime_r instead of localtime.

The interval string helpers DurationToSecondsString, TimepointToSecondsString,
IntervalToSecondsString and IntervalToNanosecondsString are removed: nothing calls them.

### 61d0d2780 refactor(motion_planner): simplify Motion and Trajectory

Motion's seven constructors delegate to one private constructor, so each states only what differs
(its state change, location and whether it is idle). Equality is defaulted, the comments say what
GetSourcePose and GetTargetPose return, and stale TODOs go.

Trajectory loses the reverse iterators, RemoveMotion by iterator and FindInInterval: callers that
wanted the last motion use GetLastMotion(), and RemoveInInterval removes as it finds. AddMotion
checks the neighbours on either side in one pass. MotionHasher hashes poses and edges inline
instead of through PoseHasher, EdgeHasher and CreateHasher; the hash values are unchanged. No
behaviour change.

### 1c85c648b test(motion_planner): assert instead of printing

The motion planner tests printed trajectories, paths and fixture progress to stdout, and several
noted that their results had only been checked by eye. The prints go, and where a TODO named the
check it stood in for, the test now makes it: the move-lift-move-lift plan covers all four events,
avoiding a motion removes it from the replanned trajectory, and deconflicting takes a different
path of the same duration. Collision-count expectations print the colliding motions when they fail,
and the remaining failure message is built with std::format. The grid search environment loses its
unused verbose mode and commented-out prints are removed.

### fa0e98cac fix(motion_planner): keep simultaneous changes and report rejected motions

Trajectory::AddMotion returned true for a motion the set did not insert: a motion starting at the
same instant as another is equivalent in its ordering. It now returns whether the insert happened.
ContinuousState::GetEndState collected changes into a set ordered by end time, so of two motions
ending at the same instant one was dropped; it now stable-sorts a vector. Both are tested. No
caller checks AddMotion's result and GetEndState only replays initial trajectories today, so
plans are unchanged.

### 2d190f6b3 refactor(planner): remove CoalesceTrajectory and MotionCostModel::WheelTurnDuration

Neither has a production caller. CoalesceTrajectory goes with its tests and Motion::WithInterval,
which only it used. WheelTurnDuration's rule also disagreed with the one the safe interval search
applies.

### 31b2c4e80 refactor(motion_planner): simplify Interval and IntervalSet

Interval::ToString was declared but never defined, and Contains had no callers; IntervalSet's
MergeInterval, RemoveInterval and RemoveOverlappingIntervals and its two-timepoint constructor
were used only by tests. They are removed, and the CarveInterval test checks the set's contents
directly. Equality is defaulted, GetDuration no longer casts a duration to its own type,
AddInterval checks its neighbours in one pass, and IntervalSet's iterators are those of the set
they iterate. No behaviour change.

### b1dd1d6b4 refactor(motion_planner): use interfaces::msg types directly

motion_planner_msgs.hpp, which aliased six interfaces messages, is removed. motion_planner
writes every message type out as interfaces::msg::X, instead of the *Msg aliases that
common_ros, planner_core, central and sim headers define, and each file includes the message
headers it uses.

### 6af10142a refactor(planner): remove unused includes from motion_planner

misc-include-cleaner finds no unused include left in motion_planner's sources, headers and tests.
Where a header was only reached through one that went, the file now includes it directly:
rclcpp/logger.hpp instead of rclcpp/rclcpp.hpp, and discrete_garage_state_utils.hpp in four
scheduler sources that called CollisionEntityIdFrom*State through motion_planner's headers.

### 4606a026a refactor(motion_planner): simplify ContinuousState

The constructor rests every entity through one helper instead of five copies of the same steps.
Resting motions and the planner's reservations use kNoEventId instead of 999999 and 99999; the
reservations are never stored, so plans are unchanged. GetEndState returns stdx::Expected with
the reason instead of printing it, and the mutable accessor is a non-const GetTrajectories().
CheckMotionCollision handles a bay on either side with one branch and applies the tray-legs
footprint before one shared query; the queries are the same as before. Comments that restated
the code or carried old TODOs are removed. No behaviour change.

### a9b4ae89d refactor(motion_planner): clean up the blocking tray searches

BlockingTrayState::vert is vertex, the filters are named traversability, collision ids are
CollisionEntityId_t, and the cost of each tray in the way is the named kBlockingTrayCost. The
unused GetChargePayload and GetCostModel go, as do the subclasses' copies of the base class's
zero heuristic. The open space search logs a missing tray or payload with one LOG_ERROR, and
comments are cut to the reasons. No behaviour change.

### b2e69e8ae refactor(planner): format Interval and Motion with std::formatter

std::to_string for Interval, Interval::Timepoint and Motion is replaced by std::formatter
specialisations, so a message passes the value itself to std::format. The standard library
already formats system-clock time points, so their "inf"/clock-time rendering is
volley::ToClockString. SearchStats' formatter takes the same form.

Three message texts damaged by an earlier rename are restored: "node" had become "plan_state"
in two lift exceptions ("on the same node as AGV") and in the collision failure, which now
reads "Proposed solution contains collision".

### 44def845d style(planner): use && and || instead of and and or

Three expressions in motion_planner and the scheduler used the alternative tokens; everything
else in both packages uses the symbols.

### 6b85a7d63 refactor(motion_planner): name the AGV id and state when collecting enabled AGVs


### 7e3221299 refactor(motion_planner): switch on the event type

GetTrajectoryEntity and the loop that collects the entities moving in a plan compared one event
against three or more types in if-else chains; they switch on the type, and GetTrajectoryEntity
builds the id with AgvId, BayId, VecsId and VrcId.

### f4b8755a4 refactor(motion_planner): default the search heuristic and remove unused pathing code

SearchEnvironment::GetHeuristic returns zero unless overridden, so the three environments that
overrode it only to return zero no longer do. ComputeEdgeMarginalDurations had no caller, and
ConvertPosePathToTrajectory's audit argument was always null; both go with RunLabel.
AgvSearchEnvironment and GarageGraphEnvironment name their mask traversability, drop a
member-wise copy constructor and TODOs, and their comments say what they compute.

### c265f7226 refactor(planner): rename static_graph_filtering to traversability_mask

The header's type is TraversabilityMask, so the files are traversability_mask.{hpp,cpp} and the
builders are named for what they return: BuildTraversabilityMask, BuildTraversabilityMasks,
BuildKeepOutMasks and TraversabilityMasks (were BuildStaticObstacleFilter(s), BuildKeepOutFilters
and StaticObstacleFilters).

### c5db2886d refactor(planner): move motion_planner into volley::motion_planner

motion_planner's code is in volley::motion_planner and its tests in volley::motion_planner::test,
as the scheduler's are in volley::scheduler. The scheduler names what it uses from
motion_planner explicitly, as motion_planner::Interval, motion_planner::Motion and so on.

### 5534f9c3f refactor(motion_planner): hold borrowed inputs as pointers to const

Reference members make a class unassignable, which is what the
avoid-const-or-ref-data-members NOLINT blocks were hiding. Search views its goals and
shortest durations as spans.

### 608f5ec48 refactor(motion_planner): format a goal with a free function and drop the unused state one

A goal holds a graph vertex, so showing its pose needs the graph: a std::formatter
cannot. Drops the trailing comma and prints the wait in seconds.

### 0615ed950 refactor(motion_planner): split ContinuousState's setup and collision check into helpers

Unchanged() builds each resting state change. CheckMotionCollision and
BayIsReadyToRetrieve become free functions built from single-motion predicates,
NeverCollide, CheckBayCollision and QueriedCollisionId.

### 644f2c52f refactor(motion_planner): validate events with a switch over per-type checks

Drops the bare NOLINT and the unticketed TODOs; messages name the event.

### 7d354fb76 refactor(motion_planner): restructure the event planner and tidy the safe interval search

EventTrajectoryPlanner computes its planning inputs once in the constructor and plans through
const helpers: one dependency wait, one AGV segment append and one dispatch over the event type
replace the copies in the four per-event planners. No tray is an empty optional instead of tray
id 0.

SafeIntervalTable is header-only with four public operations, and an empty interval set now
reads as never safe instead of being dereferenced. The search describes an edge with a Move
struct and checks run extension in ExtendsRun.

Entity type checks go through IsAgv, IsTray, IsBay and IsEvCharger, bay poses through GetBayPose
and resting state changes through Unchanged. The package's own headers are included in quotes,
traversability masks no longer use the filter names, and the file-local helpers leave the
headers.

### f9e96c7ad refactor(planner): tidy the event planner's lift handling and finish the mask renames

EventTrajectoryPlanner initialises every member in its constructor's initialiser list, tracks a
lift with the lifted tray alone, and sets a lowered tray down in BeginTrayRest.

The scheduler and the tests name traversability masks as masks, Unchanged becomes IdleChange,
the stand-in footprint for entities that take no space is one kNoFootprintCollisionId, and
motion_planner drops the volley:: qualifiers inside its own namespace.

### 15be082b3 refactor(planner): throw on rejected motions, plan one event per call and trim test-only api

Trajectory::Insert throws when a motion overlaps one already in the trajectory, and the planner
uses it wherever it ignored the result of AddMotion, which is now nodiscard.

AgvPlanner::PlanTrajectory takes one event id, so the planner keeps one goal per event instead
of filtering a list. BlockMotionLocation, RemoveInInterval and SetTrajectory had no production
callers and are removed with the tests that only exercised them.

OpenSpaceSearchEnvironment takes its optional settings as OpenSpaceSearchOptions, and Interval
names its comparisons BeginsBefore and Precedes. The tests drop redundant volley:: qualifiers,
narrating comments, empty teardown overrides and the Test prefixes in test names.

### 251adefb4 refactor(planner): rename ContinuousState to GarageTimeline and share the planning inputs

ContinuousState becomes GarageTimeline: the garage over time, every entity's trajectory from an
initial discrete state. Trajectory names its span GetSpan, pairs TryInsert with Insert and has
IsEmpty; TrajectoryMap and the two-argument FindCollisions move to namespace level.

EventTrajectoryPlanner, AgvPlanner and Search take one PlanningInputs instead of the same five
arguments each, and PlanState::Commit inserts a motion and reserves it for the other AGVs.

Collision ids, the duration conversion and open-ended intervals have one definition each
(collision_ids.hpp, ToIntervalDuration, Interval::From). Predicates read IsBayReadyToRetrieve,
AreMotionsColliding and IsIntervalSafe, DeconflictAgvs is ReserveMotionForOtherAgvs, and the
scheduler keeps its keep-out masks as keep_out_masks.

### 7450890ca refactor(planner): split the long search functions and shorten the planner's parameter lists

SingleSourceSearch keeps its heap and handles in an OpenSet. Search::GetTraversals asks
IsTraversable and FindEarliestTraversal, OpenSpaceSearchEnvironment::OnExpansion asks four named
checks, and CollectObstacleExclusions collects trays, AGVs and bays in a function each.

PlanState holds the running garage state, so the per-event planners no longer pass it along,
and it commits AGV segments and placed trays itself. ConvertPosePathToTrajectory takes the
entity, collision id and event id of its motions as PathMotionTags.

Trajectory orders its motions with an explicit comparator instead of Motion::operator<, and
time points are passed by value.

### c6a2a1c9a refactor(motion_planner): give bool predicates an is/has/are prefix

Rename Interval::Overlaps/Precedes to IsOverlapping/IsBefore and drop BeginsBefore, which only
the two begin comparators used. Rename the other predicates the same way and call the
bool-returning IntervalSet::AddInterval TryAddInterval.

### f43dae998 refactor(planner): call an agv move's change a state change

Rename AgvMove::GetDiscreteChange to GetStateChange, as VecsTransition and VrcTransition
already name theirs, and AgvPlanner::GoalFromDiscreteChange to GoalFromStateChange. The text
AgvMove::ToString prints is unchanged because the plan viewer parses it.

### 1d4f53e4a refactor(planner): type a motion's state change and name its constructors

Motion stored its state change as a serialised event, so readers compared type strings and
deserialised it again, and seven constructor overloads set the location and idle flag
independently. Store the change as a variant of the five messages and build motions with
Motion::Wait, Traverse, Lift and Transition, which derive the location and idle flag. MotionTags
carries the entity, collision id and event id and replaces PathMotionTags.

The serialised event is still kept, built once from the typed change, because the action graph
orders motions by its bytes. A change that fails to serialise now throws instead of turning the
motion into a wait.

### a342df4c7 docs(motion_planner): trim comments to one line and drop those restating names


### 5a80b91cd refactor(planner): serialize a motion's state change in the action graph

Motion kept a serialized copy of its typed state change only so the action graph could order
motions by its hash and bytes. The action graph now serializes each motion once on insert and
keeps the event and hash beside it, with the same hash formula, so the order is unchanged.
MotionHasher had no other caller and is removed with its test. A change that fails to serialize
now fails the action graph build instead of throwing from Motion's constructor.

### 9f1442b4f refactor(motion_planner): keep a trajectory's motions in an append-only vector

Every insert into a trajectory adds after its last motion, so the std::set ordered by start time
and its custom iterators are not needed. Trajectory now holds a vector: Insert throws unless the
motion starts at or after the end of the last one, GetMotions returns the motions, and
RemoveLastMotion replaces RemoveMotion, whose only caller removed the last motion. TryInsert had
no caller outside Insert and the tests and is removed.

### e581749d7 refactor(motion_planner): derive whether a motion is idle from its state change

Motion stored an idle flag that each named constructor set by hand, though it follows from the
state change: no change, or one that keeps the state. IsIdle now computes it. Callers that
checked for a state change before IsIdle drop that check, and the action graph's order drops its
idle term, which was always a tie because idle motions never reach the ordered set.

### 763a5781f refactor(motion_planner): build a resting bay's motion from its state

A resting bay, EV charger or VRC needed a state change that kept its state, built with
IdleChange and passed to Wait. Only a bay's is read, by the collision check for a bay ready to
retrieve. Wait now takes the bay's state and builds that change itself, EV chargers and VRCs
rest at their node's pose, and IdleChange is removed.

### f5b17e4f3 refactor(motion_planner): store a motion's source and target poses

A motion stored a pose or an edge as its location. It now stores where it starts and ends, and
GetOccupiedCell gives the collision table's cell: the pose it stays at, or the edge it crosses.
Traverse takes the two poses, Motion::Edge and GetLocation are removed, and the action graph
hashes and orders motions by the poses with the same values as before.

### 00621f2e6 refactor(motion_planner): name each kind of motion and trim what nothing uses

Transition becomes OperateBay and OperateEvCharger, which place the motion at the entity's own
node, so the TransitionChange alias and the per-message node lookup go. Lift takes the pose and
whether the lift is raised and builds its change from the entity id, as Traverse does. Nothing
builds a motion with a VRC state change, since the motion planner rejects VRC transitions, so it
is removed with its action-graph branch. Trajectory::Insert becomes Append, Motion's test-only
equality is removed, and Traverse throws std::logic_error like Append.

### a6e5485ec refactor(motion_planner): keep safe intervals in a sorted vector

IntervalSet held a safe interval table's intervals in a std::set ordered by begin, and the table
only ever carved constraints out of them. The table now keeps a sorted vector, and CarveInterval
removes a constraint from it by replacing the affected range, with the same results. IntervalSet,
its test-only TryAddInterval and Interval::GetTimes are removed, and Interval's constructor throws
std::logic_error like Motion and Trajectory.

### 93b74204b refactor(motion_planner): rename the motion graph path finding to static path planning

garage_graph_pathing plans on the motion graph with time left out, unlike safe interval path
planning, so it is renamed static_path_planning. The scheduler only read a travel duration from
the trajectory ConvertPosePathToTrajectory built, so ComputePathDuration sums the run durations
instead and ComputeTravelDuration drops its AGV entity. The all-pairs template, only ever used
for durations, becomes ComputeShortestDurations, the search environment moves into the source,
and path finding takes its traversability mask by pointer instead of copying it.

### 0611bbebd refactor(motion_planner): rename the AGV hiding search to arranging AGVs under trays

"Hiding" did not say what the clean-garage search does: it moves every enabled AGV under a tray
it can reach. The file becomes agv_arrangement_under_trays and FindAgvUnderTrayAssignment becomes
FindAgvArrangementUnderTrays, returning an AgvArrangement, since "assignment" means matching AGVs
to moves in the scheduler. The search environment moves into the source behind
FindReachablePosesUnderTrays, which stays public so its nearest-first order, which decides the
arrangement, keeps a direct test. Its default excluded_agvs argument, only used by tests, is
removed.

### 34c0fa667 refactor(motion_planner): replace the blocking tray search classes with tray path functions

The scheduler built a search environment, a start state and a search by hand at each of four call
sites. FindTrayPath, FindPathToOpenSpace and FindNearestEmptyTray now do that and return the path
or the tray, reading the garage through a TraySearchContext of const pointers, like PlanningInputs.
One private environment with a goal check replaces the three classes. The file is renamed
tray_path_search. max_blocking_trays, the optional target and mask, and the graph parameter,
unused in production, are removed. The search keeps comparing states by vertex only, so a path
step's blocking trays are unchanged.

### 7850f72b9 refactor(motion_planner): plan event trajectories through one function

Every caller built an EventTrajectoryPlanner and called Plan once, and event_planning's helpers
had no other user. PlanEventTrajectories is now the only public API: the planner class and the
event_planning helpers move unchanged into the source, and event_planning.{hpp,cpp} are deleted.
The logger and audit arguments lose their defaults, which only the tests used.

### 1cda71dd7 refactor(motion_planner): remove duplicated event planning steps

Three passes re-applied every event to a copy of the start state, each with its own apply-or-throw;
ForEachEvent now walks the events with the state before each one. The lifted-tray lookup shared
by AddEventGoals and PlanAgvMove becomes GetLiftedTray, and GetEntityEndTime gives way to
GetLastMotion. A bay without events is reserved with Motion::Wait instead of a hand-built change
the other AGVs read the same way. Comments mark the waits that are appended but not reserved.

### 9ce46fafb refactor(motion_planner): fold the event planner's plan state into the planner

PlanState existed so a const planner could plan more than once. The planner is now private and
used once, so the garage state, trajectories, AGV planners and audit become members, and the
planning methods lose their PlanState parameter. Commit, CommitAgvSegment and BeginTrayRest become
planner methods beside EndTrayRest.

### aa0695ab1 refactor(motion_planner): pass an AGV planner's per-event reservations to PlanTrajectory

The event planner copied an AGV planner's safe interval table, reserved the other entities in it,
planned, and restored the copy. PlanTrajectory now takes those motions as also_avoid and applies
them to its own copy, so it is const and the table accessors and the scope guard go. AddEventGoal
takes the event by reference and keeps only whether a lift raises, instead of the event pointer
and a pose change built for a tray move's destination. GetEntityId, used only inside, is removed.

### b6c79a6fe refactor(motion_planner): search for one goal in safe interval path planning

Every search planned toward exactly one goal; several goals in one search were used only by two
tests. Search now takes one Goal, so State drops its goal index, and the completed-goal count and
the heuristic's walk over the remaining goals go. With one goal the index was always zero, so the
search visits the same states. UnconstrainedMultiGoal is removed, since the AGV planner test chains
single-goal plans, and UnconstrainedMoveWaitMoveWait becomes a single wait goal.

### 23b7d449f refactor(motion_planner): name the kinds of safe interval goal and the start state

A Goal took two optionals and threw when both were set. Goal::Arrive, Goal::Wait and
Goal::RestAnywhere now name the three kinds; RestAnywhere is what a destination missing from the
graph gives, done wherever the AGV can stay. State::Start builds the zero-length start state and
IsStart recognises it by its shape, as the wait check did. One Vertex alias serves the file.

### c1ff1d13c refactor(motion_planner): find safe interval paths through one function

Callers built a Search, ran SingleSourceSearch from a start state they built, and read the target
and path, as the other searches' callers did before they became functions. FindSafeIntervalPath now
does that and returns the path, logging the failure itself. Search, its hash and the goal
description move into the source; the header keeps State, Goal and the function.

### 6fcaabd8b refactor(motion_planner): share the run check and cruise speed with the cost model

The search decided whether an edge continues its parent's run with its own copy of the rule that
CoalesceMotionRuns applies, and looked up cruise speeds with its own switch. cost::ContinuesRun now
holds the rule for both, and cost::VelocityLimitsFor takes the parameters, so the search uses them
and its Move, DescribeMove, IsSameRun and GetCruiseSpeed go. The two copies agreed for every layout
node the search can reach; the scheduler tests take the same time.

### 4cf4781aa refactor(motion_planner): pass a safe interval table's collision id and location separately

Three of the table's four methods took a pair of collision id and location that every caller built
with std::make_pair, while GetAllSafeIntervals took them separately. All four now take them
separately, constrained to a vertex or an edge; the pair becomes the private map key and the
search's FindSafeInterval wrapper goes. One IntervalMapOf picks the vertex or edge map for both
lookups and inserts.

### 6e4fae7a2 refactor(motion_planner): call a single traversability mask traversability_mask

A TraversabilityMask was called traversability, and two search environments held one as
traversability_, beside TraySearchContext's traversability_mask and the traversability_masks map.
Every single mask in the package is now traversability_mask. The under-tray search holds its mask
by pointer, as the other searches do, instead of copying it.

### 358206d3f refactor(scheduler): call a single traversability mask traversability_mask

The scheduler called its masks traversability and passed them on as
.traversability_mask = &traversability. They are now traversability_mask, matching the motion
planner.

### 730069b25 refactor(motion_planner): name the parts of dense expressions

Statements that nested three or more calls, or mixed a lookup, an unwrap and a condition, now
name their parts first: the vertex an AGV leaves from, a target pose, a cruise duration, whether
a step is enabled, a rest interval, a collision id, the motions to avoid. The event planner's
masks come from a small BuildMasksAroundMovingEntities instead of an initialiser nested three
calls deep. The cruise duration stays computed only for an edge that continues a run.

### 744d6a08b refactor(motion_planner): build traversability masks on the collision table's graph

Every caller passed the motion graph next to the collision table built from it, and each mask
build compared the two layouts' MD5 sums. The builders now read the graph from the collision
table, so the parameter and the comparison go. The table already holds a reference to its graph,
which must outlive it; the scheduler owns both in that order.

### 83045464f refactor(motion_planner): build traversability masks with one builder and no setter

TraversabilityMask had a default constructor that reads every vertex as disabled, a property-map
constructor and SetEnabled used only by tests and itself. AllEnabled replaces the test-only
constructors, and SetEnabled is private: copies share one table, so a public setter on any copy
would change them all. A file-local MaskBuilder holds the footprint, state and collision table, so
BlockTrays, BlockAgvs, BlockBays, BlockDisabledNodes and BlockOversizePoses replace the Collect
helpers and their repeated arguments. BuildTraversabilityMasks gathers the footprints first, and
BuildKeepOutMasks loses four casts that did nothing.

### b4f7c21df refactor(motion_planner): rename the path search to best-first search

path_search.hpp becomes best_first_search.hpp and SingleSourceSearch becomes BestFirstSearch: the
search expands states in order of cost plus estimate, and one caller has no goal. The safe-interval
environment is renamed from Search to SafeIntervalEnvironment, like the other environments.

### c26757a5a refactor(motion_planner): split the search hook into IsGoal and OnExpansion and return the path

BestFirstSearch(source, environment) deduces the state, cost and hash from the environment and
returns SearchResult: the path to the goal it reached, if any, and the stats. Environments override
IsGoal for a goal test and OnExpansion to visit states. SearchSolution, its predecessor step costs,
GetSource, GetTarget and the initial cost are removed. The stats fields, the open node cost and the
heap order (IsExpandedLater) are renamed; the heap internals move into detail.

### ad979e918 refactor(motion_planner): put the tray path search in a namespace and derive the start from the tray

The tray path search moves into motion_planner::tray_path_search (Inputs, PathStep, Path, FindPath).
FindPath and FindPathToOpenSpace take the tray id and look up its pose and collision id, which every
caller passed by hand; FindPath takes a destination pose. FindNearestEmptyTray passes no moved tray
instead of id 0. blocking_trays becomes blocking_trays_so_far, and the payload checks are named for
what they return. EvChargeFlag now starts from its tray, with a payload that fits the layout.

### f22b7ab96 refactor(common_ros): return ranges from GarageGraph and add edge source and target

GetVertices, GetEdges, GetInEdges and GetOutEdges return std::ranges::subrange instead of a pair of
iterators, and GetSource and GetTarget give an edge's ends. motion_planner's graph walks drop
boost::make_iterator_range, boost::target, boost::source and boost::put, which a subrange cannot be
passed to. Callers that unpack the pair still compile; collision_geometry uses begin().

### 0f67d830e refactor(motion_planner): name the parts of dense conditions

Conditions that join independent checks, or compare long call chains, name each check as an is_
bool. A check that guards the next one keeps the guard inside its bool, and checks that query the
collision table or safe intervals stay lazy: the open space goal test returns early instead.

### a8743ec8e refactor(motion_planner): inline one-use helpers and remove test-only API

TraversabilityMask::SetEnabled, AgvPlanner::LiftGoal and the trajectory tests' TraverseAlong are
inlined at their only callers. GarageTimeline::FindCollisions() had no production caller: tests call
the free FindCollisions, and the timeline no longer takes or keeps a collision table. Unused test
fixture accessors are removed.

### e80f5be8d refactor(motion_planner): remove the initial trajectory reservations that reserved nothing

ReserveInitialTrajectories ran before AddEventGoals, and an AGV planner only blocks the collision
ids its goals have registered, so every reservation it made carved nothing. Entities without
events are obstacles in the traversability masks, and entities with events are avoided before
each search. RestAfter had no other caller.

### a2f108736 refactor(scheduler): call the planner side of the clean garage job clear waypoints

ExpandCleanGarageJob becomes ExpandClearWaypointsJob, and its AGV step moves into
MoveAgvsUnderTrays beside ReparkWaypointStashedTrays; the job still fails when the planned
events cannot be applied. The service members, tests, scenario files and plan viewer use the
same words, and "hiding" is replaced by "under a tray". The CLEAN_GARAGE job type and the
/central/clean_garage service, which are API, keep their names.

### c52422a83 refactor(cost_functions): remove the unused TimeAtDistance

Nothing outside its own tests calls cost::TimeAtDistance since the per-edge trajectory slicing
was removed. Its tests and the comments that point to it go with it.

