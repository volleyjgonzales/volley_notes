## Candidates at 21.33 ms against 20 ms control ticks

Estimate for the timer fix on main 43a3818 (tick 20 ms, drive setpoints every 50 ms). Same drive model (fitted on v2.3.0), nominal and lag-only, same grid as candidates.md. Produced by tick_20ms_check.py (run with uv run --offline from the ticket folder; it imports tools/rotation_stop_sim.py from ~/repos/hito/fw-rotation-stop-fix-telemetry).

| candidate | tick ms | quarter/half mean overshoot ° (range) | quarter time fresh / latched s | lag-only range ° |
| today (turn_min_rate 6) | 21.33 | +0.933 (+0.79..+1.12) | 11.2 / 15.9 | +0.89..+1.12 |
| today (turn_min_rate 6) | 20.0 | +0.974 (+0.84..+1.12) | 11.2 / 15.8 | +0.89..+1.12 |
| (a) turn_min_rate 4 | 21.33 | +0.420 (+0.28..+0.51) | 12.7 / 23.3 | +0.47..+0.70 |
| (a) turn_min_rate 4 | 20.0 | +0.418 (+0.33..+0.51) | 12.7 / 23.3 | +0.47..+0.65 |
| (a) turn_min_rate 3 | 21.33 | +0.216 (+0.09..+0.28) | 14.2 / 30.8 | +0.28..+0.47 |
| (a) turn_min_rate 3 | 20.0 | +0.209 (+0.09..+0.28) | 14.2 / 30.8 | +0.28..+0.42 |
| (a) turn_min_rate 3, turn_stop_region 8 | 21.33 | +0.217 (+0.09..+0.33) | 11.5 / 30.8 | +0.33..+0.47 |
| (a) turn_min_rate 3, turn_stop_region 8 | 20.0 | +0.209 (+0.09..+0.28) | 11.4 / 30.8 | +0.28..+0.42 |
| (b) stop lead 200 ms | 21.33 | +0.022 (-0.16..+0.19) | 11.1 / 15.7 | -0.19..+0.14 |
| (b) stop lead 200 ms | 20.0 | -0.011 (-0.14..+0.14) | 11.0 / 15.7 | -0.14..+0.14 |
| (c) creep ramp 40 mm, floor 1.5 deg/s | 21.33 | -0.019 (-0.09..+0.00) | 11.2 / 15.9 | +0.28..+0.37 |
| (c) creep ramp 40 mm, floor 1.5 deg/s | 20.0 | -0.029 (-0.09..-0.00) | 11.2 / 15.9 | +0.23..+0.33 |
| (c) creep ramp 40 mm, floor 2 deg/s | 21.33 | +0.052 (+0.00..+0.09) | 11.2 / 15.9 | +0.28..+0.42 |
| (c) creep ramp 40 mm, floor 2 deg/s | 20.0 | +0.035 (+0.00..+0.09) | 11.2 / 15.8 | +0.28..+0.42 |
| (c) creep ramp 60 mm, floor 1 deg/s | 21.33 | -0.096 (-0.14..-0.07) | 11.6 / 16.3 | +0.00..+0.09 |
| (c) creep ramp 60 mm, floor 1 deg/s | 20.0 | -0.094 (-0.14..-0.05) | 11.6 / 16.2 | +0.00..+0.09 |
| (d) tape search window 10 deg | 21.33 | +0.933 (+0.79..+1.12) | 11.2 / 15.9 | +0.89..+1.12 |
| (d) tape search window 10 deg | 20.0 | +0.974 (+0.84..+1.12) | 11.2 / 15.8 | +0.89..+1.12 |
| (c)+(d) ramp 40 mm, floor 2 deg/s, window 10 deg | 21.33 | +0.052 (+0.00..+0.09) | 11.2 / 15.9 | +0.28..+0.42 |
| (c)+(d) ramp 40 mm, floor 2 deg/s, window 10 deg | 20.0 | +0.035 (+0.00..+0.09) | 11.2 / 15.8 | +0.28..+0.42 |
| (f) clear ramp latch at rotate start | 21.33 | +0.933 (+0.79..+1.12) | 11.2 / 11.2 | +0.89..+1.12 |
| (f) clear ramp latch at rotate start | 20.0 | +0.974 (+0.84..+1.12) | 11.2 / 11.2 | +0.89..+1.12 |
| (a)+(f) turn_min_rate 3, clear ramp latch | 21.33 | +0.216 (+0.09..+0.28) | 14.2 / 14.2 | +0.28..+0.47 |
| (a)+(f) turn_min_rate 3, clear ramp latch | 20.0 | +0.209 (+0.09..+0.28) | 14.2 / 14.2 | +0.28..+0.42 |
| (c)+(d)+(f) ramp 40 mm, floor 2 deg/s, window 10 deg, clear ramp latch | 21.33 | +0.052 (+0.00..+0.09) | 11.2 / 11.2 | +0.28..+0.42 |
| (c)+(d)+(f) ramp 40 mm, floor 2 deg/s, window 10 deg, clear ramp latch | 20.0 | +0.035 (+0.00..+0.09) | 11.2 / 11.2 | +0.28..+0.42 |
| (a)+(c)+(d)+(f) turn_min_rate 3, ramp 40 mm, floor 2 deg/s, window 10 deg, clear ramp latch | 21.33 | +0.043 (-0.05..+0.09) | 14.4 / 14.4 | +0.14..+0.23 |
| (a)+(c)+(d)+(f) turn_min_rate 3, ramp 40 mm, floor 2 deg/s, window 10 deg, clear ramp latch | 20.0 | +0.037 (-0.05..+0.09) | 14.4 / 14.4 | +0.14..+0.23 |
