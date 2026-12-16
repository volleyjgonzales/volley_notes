# /// script
# dependencies = ["numpy", "pandas"]
# ///
import importlib.util, sys, numpy as np
spec = importlib.util.spec_from_file_location("sim", "/home/jon-gonzales/repos/hito/fw-rotation-stop-fix-telemetry/tools/rotation_stop_sim.py")
sim = importlib.util.module_from_spec(spec); spec.loader.exec_module(sim)
program = sim.build_simulator()
model = {"dead_time": 10.0, "deceleration": 412.0, "lag": 27.5, "tape_lag": 10.0}
lag_only = {"dead_time": 75.0, "deceleration": 1e9, "lag": 75.0, "tape_lag": 10.0}
print("| candidate | tick ms | quarter/half mean overshoot ° (range) | quarter time fresh / latched s | lag-only range ° |")
for label, extra in sim.candidate_variants():
    if label.startswith("(e)") or label.startswith("(b) stop lead 180"):
        continue
    for tick in (21.33, 20.0):
        out = []
        sc = sim.build_turn_scenarios(model, extra, {"tick_period": tick})
        s = sim.summarize_turns(sc, sim.run_simulator(program, [x for _, x in sc]))
        lo = sim.build_turn_scenarios(lag_only, extra, {"tick_period": tick})
        l = sim.summarize_turns(lo, sim.run_simulator(program, [x for _, x in lo]))
        la = sim.build_turn_scenarios(model, extra, {"tick_period": tick, "is_ramp_to_min_latched": 1})
        a = sim.summarize_turns(la, sim.run_simulator(program, [x for _, x in la]))
        mean = np.mean([v["overshoot_mean"] for v in s.values()])
        rng = (min(v["overshoot_min"] for v in s.values()), max(v["overshoot_max"] for v in s.values()))
        ft = np.mean([s[c]["duration"] for c in ("quarter ccw", "quarter cw")])
        lt = np.mean([a[c]["duration"] for c in ("quarter ccw", "quarter cw")])
        lr = (min(v["overshoot_min"] for v in l.values()), max(v["overshoot_max"] for v in l.values()))
        print(f"| {label} | {tick} | {mean:+.3f} ({rng[0]:+.2f}..{rng[1]:+.2f}) | {ft:.1f} / {lt:.1f} | {lr[0]:+.2f}..{lr[1]:+.2f} |", flush=True)
