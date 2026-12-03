import sys, glob, re, collections
d = sys.argv[1]
cats = collections.Counter(); stage = collections.Counter(); n = 0; inplan = 0
callers = collections.Counter()
for f in glob.glob(d + "/s_*.txt"):
    t = open(f).read()
    frames = [l for l in t.splitlines() if l.startswith("#")]
    if not frames: continue
    n += 1
    txt = "\n".join(frames)
    if "Scheduler::Plan" in txt or "Scheduler::" in txt: inplan += 1
    q = "CollisionTable::Query" in txt
    load = "CollisionTable::LoadTable" in txt or "CollisionTable::CollisionTable" in txt
    if load: cats["table load (ctor)"] += 1
    elif q: cats["inside CollisionTable::Query"] += 1
    else: cats["other"] += 1
    for key in ["BuildTraversabilityMask", "AvoidMotionIn", "AddOccupant", "GetBlockers", "AreMotionsColliding", "FindCollisions", "GetCollisionFreeStart", "TrayPathEnvironment", "IsOverlappingIllegalPose", "BestFirstSearch", "SafeIntervalEnvironment", "BlockInterval", "LoadTable", "ConvertToActionGraph", "AssignTrays", "AssignAgvs", "PlanMotions", "EventTrajectoryPlanner", "Scheduler::Scheduler", "LoadScenario", "YAML"]:
        if key in txt: stage[key] += 1
    if q:
        for key in ["BuildTraversabilityMask", "AvoidMotionIn", "AddOccupant", "AreMotionsColliding", "TrayPathEnvironment", "IsOverlappingIllegalPose", "tray_assignment", "agv_assignment"]:
            if key in txt: callers[key] += 1; break
        else: callers["other"] += 1
print("samples", n, "with Scheduler:: frame", inplan)
for k, v in cats.most_common(): print(f"  {k}: {v} ({100*v/n:.0f}%)")
print("frames present (not exclusive):", dict(stage.most_common()))
print("Query samples by caller:", dict(callers.most_common()))
