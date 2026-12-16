## Drive model

Wheel travel after the final zero setpoint, from the drive position frames, against the model (setpoint applied a dead time after its CAN send, a deceleration limit, then a first-order lag). 30 wheel stops from 15 rotations; the 3 with a speed surge before the stop are left out of the fits and shown apart.

| fitted on | dead time ms | deceleration mm/s² | lag ms | fit RMS mm | tested on | final travel error mean / sd / max, mm | surge stops, mm |
|---|---|---|---|---|---|---|---|
| set1 | 15.0 | 475 | 37.5 | 0.52 | set2 | +0.12 / 0.25 / 0.66 | +0.1 |
| set2 | 10.0 | 425 | 30.0 | 0.27 | set1 | -0.08 / 0.50 / 1.25 | +0.1, +0.2 |
| all | 10.0 | 412 | 27.5 | 0.41 | all | +0.04 / 0.39 / 1.18 | +0.2, +0.3, +0.1 |
| all, lag only | 75.0 | none | 75.0 | 0.48 | all | +0.21 / 0.37 / 0.93 | +0.2, +0.2, +0.0 |

Tick to CAN send: 0, 11, 21, 22, 32, 43 ms (sends every 2.5 ticks). Wheel travel after the zero send: 13.45 mm, sd 0.31 mm (0.879 deg of body turn).

## Tape reading against wheel travel

Raw front + back tape frames against the encoder yaw (2454 mm × sin), on the final approach (from -60 mm of sum) and across the stop.

| rotation | approach scale | approach residual RMS, mm | gain while stopping, mm of sum |
|---|---|---|---|
| set1-1 | 0.925 | 1.58 | -2.0 |
| set1-2 | 1.009 | 1.19 | +2.0 |
| set1-3 | 0.952 | 1.18 | +0.4 |
| set1-4 | 1.036 | 1.17 | +3.1 |
| set1-5 | 0.994 | 1.39 | +2.2 |
| set1-6 | 1.005 | 1.12 | +1.9 |
| set1-7 | 1.016 | 0.95 | +0.3 |
| set2-1 | 0.998 | 1.33 | +1.3 |
| set2-2 | 1.012 | 0.89 | +1.4 |
| set2-4 | 1.074 | 1.86 | -0.6 |
| set2-5 | 0.982 | 1.05 | +1.5 |
| set2-7 | 1.105 | 2.15 | +0.8 |
| set2-9 | 1.012 | 1.36 | +1.2 |
| set2-10 | 1.050 | 1.37 | +4.1 |
| set2-12 | 0.997 | 1.07 | +0.9 |

Mean gain while stopping +1.2 mm of sum (+0.029 deg): the body turns slightly more than the wheels while braking. The simulator leaves this out.

## Closed loop against the recorded stops

Each recorded rotation restarted in the simulator from its raw tape reading at -50 mm of sum (about 1.1 deg before the tape), with its recorded send slot and frame phases, through the real pure functions. The drive model and the tape-sensor lag are fitted on the other set (the lag by grid search on the final overshoot).

| rotation | measured overshoot ° | predicted ° | error ° | tape lag ms | end |
|---|---|---|---|---|---|
| set2-1 | +0.981 | +1.027 | +0.047 | 10 | on_tape |
| set2-2 | +0.981 | +0.981 | -0.000 | 10 | on_tape |
| set2-4 | +1.027 | +1.004 | -0.023 | 10 | on_tape |
| set2-5 | +1.074 | +1.097 | +0.023 | 10 | on_tape |
| set2-7 | +1.004 | +0.957 | -0.047 | 10 | on_tape |
| set2-9 | +0.981 | +1.004 | +0.023 | 10 | on_tape |
| set2-10 | +0.934 | +0.934 | -0.000 | 10 | on_tape |
| set2-12 | +0.981 | +0.981 | -0.000 | 10 | on_tape |
| set1-1 | +1.074 | +1.004 | -0.070 | 5 | on_tape |
| set1-2 | +0.957 | +0.981 | +0.023 | 5 | on_tape |
| set1-3 | +1.004 | +0.887 | -0.117 | 5 | on_tape |
| set1-4 | +0.957 | +0.910 | -0.047 | 5 | on_tape |
| set1-5 | +1.051 | +0.887 | -0.163 | 5 | on_tape |
| set1-6 | +0.957 | +0.887 | -0.070 | 5 | on_tape |
| set1-7 | +0.910 | +0.887 | -0.023 | 5 | on_tape |

Final overshoot error on the held-out set: mean -0.030°, sd 0.056°, RMS 0.063°, worst 0.163°. Tape lag chosen: {'set1': 10.0, 'set2': 5.0}.

Tape lag against the overshoot error, drive model fitted on both sets:

| tape lag ms | mean error ° | RMS error ° |
|---|---|---|
| 0 | -0.072 | 0.104 |
| 5 | -0.040 | 0.066 |
| 10 | -0.008 | 0.068 |
| 15 | +0.025 | 0.070 |
| 20 | +0.025 | 0.070 |
| 25 | +0.068 | 0.107 |
| 30 | +0.112 | 0.147 |
| 40 | +0.202 | 0.221 |

The candidates below use the drive model fitted on both sets and a tape lag of 10 ms.

