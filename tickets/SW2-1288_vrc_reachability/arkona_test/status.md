# Arkona test matrix status (updated 16:35:16 UTC)

Code: test/arkona-lift-chain @ 4ab565b98 (m1–m7: test/arkona-base ff60ac50f = #1084 + SW2-1288 a + SW2-1290; m8–m9: test/arkona-fixes 7a70ae6d7 = that + MALLOC_ARENA_MAX=2 + rebalance requeue; m10–m11: test/arkona-fixes 6edc9f45e = that + flat SIPP step cost; m12: 95ef13118 = that + open-space destination fallback; m13-m14: 1262a34b4 = that - arena limit + start-node fix + looping-pair skip; m15: test/arkona-stash-stopgap 1d4fbcbac = that + SW2-1287 stash stopgap; m16: test/arkona-fixes d659ebcae = 1262a34b4 + costing around standing AGVs; m17: test/arkona-fixes 56231f0dc = m16 stack rebased on main 68e537071; m18-m20: test/arkona-lift-chain 4ab565b98 = m17 + per-lift chain probe).
Live logs: ~/volley/artifacts/sw2_arkona_test/<run>/ (sim.log, watch.log every 10 s, run.log, code.txt, events.csv, plans_bag/).
Copies here: arkona_test/<run>/ (watch.log, run.log, code.txt, events.csv, failures.txt).

| run | state | count | b1 / b2 | elapsed min | rate/min | failed plans | dropped jobs | rebalance requeues | SIPP limit | bay errors | RSS GB | free GB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| m1_fill05 | done (time limit 45 min) done_count=67 leftover=[]; GRADE FAIL shortfall 56 (67/123 by bay transitions (no events.csv)) | 67 | 3 / 64 | 44 | 1.5 | 0 | 0 | 0 | 0 | 0 | 14 | 26 |
| m2_drain05 | done (memory: less than 8 GB available twice in a row) done_; GRADE FAIL shortfall 87 (28/115 by bay transitions (no events.csv)) | 28 | 27 / 1 | 33 | 0.8 | 11 | 0 | 0 | 9 | 0 | 35 | 7 |
| m3_fill00 | done (events finished) done_count=0 leftover=[]; GRADE FAIL shortfall 123 (0/123 by bay transitions (no events.csv)) | 0 | 0 / 0 | 9 | 0.0 | 0 | 0 | 0 | 0 | 0 | 13 | 28 |
| m4_drain00 | done (memory: less than 8 GB available twice in a row) done_; GRADE FAIL shortfall 76 (39/115 by bay transitions (no events.csv)) | 39 | 39 / 0 | 48 | 0.8 | 23 | 0 | 0 | 16 | 0 | 35 | 6 |
| m5_drain10 | done (events finished) done_count=31 leftover=[]; GRADE FAIL shortfall 84 (31/115 by events.csv) | 31 | 30 / 1 | 36 | 0.9 | 924 | 0 | 0 | 0 | 0 | 14 | 27 |
| m6_fill05_full | done (events finished) done_count=76 leftover=[]; GRADE FAIL shortfall 47 (76/123 by bay transitions (no events.csv)) | 76 | 3 / 73 | 71 | 1.1 | 19 | 3 | 0 | 9 | 0 | 28 | 14 |
| m7_drain05_arena2 | done (time limit 90 min) done_count=50 leftover=[]; GRADE FAIL shortfall 65 (50/115 by bay transitions (no events.csv)) | 50 | 49 / 1 | 89 | 0.6 | 106 | 1 | 0 | 65 | 1 | 12 | 29 |
| m8_fill05_fixes | done (stall: no progress for 20 min at 66) done_count=66 lef; GRADE FAIL shortfall 57 (66/123 by bay transitions (no events.csv)) | 66 | 5 / 61 | 64 | 1.0 | 24 | 1 | 10 | 13 | 0 | 12 | 28 |
| m9_drain05_fixes | done (events finished) done_count=1 leftover=[]; GRADE FAIL shortfall 114 (1/115 by bay transitions (no events.csv)) | 1 | 1 / 0 | 1 | 1.0 | 0 | 0 | 0 | 0 | 0 | 13 | 27 |
| m10_fill05_flat | done (events finished) done_count=89 leftover=[]; GRADE FAIL shortfall 34 (89/123 by bay transitions (no events.csv)) | 89 | 7 / 82 | 81 | 1.1 | 10 | 2 | 0 | 0 | 0 | 13 | 29 |
| m11_drain05_flat | pending | | | | | | | | | | | |
| m12_fill05_fallback | done (events finished) done_count=123 leftover=[]; GRADE PASS | 123 | 4 / 119 | 100 | 1.2 | 5 | 0 | 1 | 0 | 0 | 13 | 28 |
| m13_fill10 | done (events finished) done_count=23 leftover=[]; GRADE FAIL shortfall 100 (23/123 by bay transitions (no events.csv)) | 23 | 11 / 12 | 17 | 1.4 | 6 | 2 | 0 | 0 | 0 | 13 | 29 |
| m14_drain10 | pending | | | | | | | | | | | |
| m15_fill10_stash | done (events finished) done_count=24 leftover=[]; GRADE FAIL shortfall 99 (24/123 by bay transitions (no events.csv)) | 24 | 10 / 14 | 15 | 1.6 | 10 | 2 | 0 | 0 | 0 | 13 | 30 |
| m16_fill10_costing | done (events finished) done_count=123 leftover=[]; GRADE PASS | 123 | 61 / 62 | 96 | 1.3 | 4 | 0 | 0 | 0 | 0 | 15 | 27 |
| m17_drain10_final | done (memory: less than 8 GB available twice in a row) done_; GRADE FAIL shortfall 60 (55/115 by bay transitions (no events.csv)) | 55 | 54 / 1 | 60 | 0.9 | 8 | 0 | 0 | 8 | 0 | 32 | 7 |
| m18_drain10_chain | done (events finished) done_count=115 leftover=[]; GRADE PASS | 114 | 114 / 1 | 105 | 1.1 | 0 | 0 | 0 | 0 | 0 | 13 | 27 |
| m19_drain05_chain | done (events finished) done_count=115 leftover=[]; GRADE FAIL (115/115 by events.csv, inventory_ok=False, failed=0) | 114 | 114 / 1 | 96 | 1.2 | 8 | 0 | 0 | 0 | 0 | 13 | 27 |
| m20_fill05_chain | done (events finished) done_count=123 leftover=[]; GRADE PASS | 123 | 1 / 122 | 101 | 1.2 | 4 | 0 | 0 | 0 | 0 | 13 | 26 |
