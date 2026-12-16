## Set 1 sequence and rotation 8

| candidate | heading error after rotations 1-7, ° | rotation 8 planned ° | rotation 8 end | rotation 8 skew ° |
|---|---|---|---|---|
| today (turn_min_rate 6) | +1.3 -0.0 +1.3 +2.5 +1.2 -1.5 -4.1 | 96.10 | past_target | +29.66 |
| (a) turn_min_rate 4 | +1.3 -0.0 +1.3 +2.5 +1.3 -2.1 -4.6 | 95.91 | past_target | +29.55 |
| (a) turn_min_rate 3 | +1.3 -0.0 +1.3 +2.5 +1.3 -2.3 -4.8 | 96.09 | past_target | +29.47 |
| (a) turn_min_rate 3, turn_stop_region 8 | +1.3 -0.0 +1.3 +2.5 +1.3 -2.3 -4.9 | 96.09 | past_target | +29.52 |
| (b) stop lead 180 ms | +1.3 -0.0 +1.3 +2.5 +1.3 -2.5 -5.0 | 96.10 | past_target | +30.61 |
| (b) stop lead 200 ms | +1.3 +0.0 +1.3 +2.5 +1.3 -2.5 -5.0 | 96.10 | past_target | +30.61 |
| (c) creep ramp 40 mm, floor 1.5 deg/s | +1.3 +0.0 +1.3 +2.5 +1.3 -2.6 -5.1 | 96.07 | past_target | +30.54 |
| (c) creep ramp 40 mm, floor 2 deg/s | +1.3 +0.0 +1.3 +2.5 +1.3 -2.5 -5.0 | 96.02 | past_target | +30.63 |
| (c) creep ramp 60 mm, floor 1 deg/s | +1.3 +0.0 +1.3 +2.5 +1.3 -2.6 -5.1 | 96.02 | past_target | +30.62 |
| (d) tape search window 10 deg | +1.3 -0.0 +1.3 +2.5 +1.2 -1.5 -4.1 | 96.10 | on_tape | +0.95 |
| (e) heading from tape | -0.0 +0.0 -0.0 +0.0 +0.0 -0.0 +0.0 | 92.03 | on_tape | +0.95 |
| (c)+(d) ramp 40 mm, floor 2 deg/s, window 10 deg | +1.3 +0.0 +1.3 +2.5 +1.3 -2.5 -5.0 | 96.02 | on_tape | +0.03 |
| (f) clear ramp latch at rotate start | +1.3 -0.0 +1.3 +2.5 +1.2 -1.5 -4.1 | 96.03 | past_target | +29.60 |
| (a)+(f) turn_min_rate 3, clear ramp latch | +1.3 -0.0 +1.3 +2.5 +1.3 -2.2 -4.7 | 95.93 | past_target | +29.39 |
| (c)+(d)+(f) ramp 40 mm, floor 2 deg/s, window 10 deg, clear ramp latch | +1.3 -0.0 +1.3 +2.5 +1.3 -2.4 -5.0 | 95.98 | on_tape | +0.07 |
| (a)+(c)+(d)+(f) turn_min_rate 3, ramp 40 mm, floor 2 deg/s, window 10 deg, clear ramp latch | +1.3 +0.0 +1.3 +2.5 +1.3 -2.5 -5.0 | 96.07 | on_tape | +0.09 |

## Back-to-back quarter turns

Three quarter turns with no drive between (90 -> 181 -> 91 -> 181), nominal timing. A rotation that follows a drive starts like rotation 1. Time above the final speed is the time the commanded yaw rate is above turn_min_rate.

| candidate | rotation 1: time s / above final speed s / overshoot ° | rotation 2: time s / above final speed s / overshoot ° | rotation 3: time s / above final speed s / overshoot ° |
|---|---|---|---|
| today (turn_min_rate 6) | 11.2 / 7.1 / +0.91 | 16.0 / 0.0 / +1.09 | 16.0 / 0.0 / +0.91 |
| (a) turn_min_rate 3 | 14.0 / 7.3 / +0.23 | 30.8 / 0.0 / +0.18 | 30.8 / 0.0 / +0.23 |
| (c)+(d) ramp 40 mm, floor 2 deg/s, window 10 deg | 11.2 / 7.1 / +0.08 | 15.8 / 0.0 / +0.00 | 15.8 / 0.0 / +0.03 |
| (f) clear ramp latch at rotate start | 11.2 / 7.1 / +0.91 | 11.3 / 7.1 / +0.95 | 11.2 / 7.2 / +1.02 |
| (a)+(f) turn_min_rate 3, clear ramp latch | 14.0 / 7.3 / +0.23 | 14.1 / 7.3 / +0.26 | 14.0 / 7.3 / +0.12 |
| (c)+(d)+(f) ramp 40 mm, floor 2 deg/s, window 10 deg, clear ramp latch | 11.2 / 7.1 / +0.08 | 11.2 / 7.1 / -0.01 | 11.2 / 7.1 / +0.09 |
| (a)+(c)+(d)+(f) turn_min_rate 3, ramp 40 mm, floor 2 deg/s, window 10 deg, clear ramp latch | 14.1 / 7.3 / +0.01 | 14.4 / 7.2 / +0.04 | 14.1 / 7.3 / -0.01 |
