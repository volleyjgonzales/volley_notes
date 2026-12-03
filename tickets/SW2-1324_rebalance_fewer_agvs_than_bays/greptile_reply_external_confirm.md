Good catch: with `auto_confirm_insert=false` the confirming client sets its own payload ID, so the payload-only match
never fired. Fixed in the harness commit: after an accepted request, the arrival takes the insert job with the
requested payload, or else a new insert in a bay that was ready to insert at or after the request (polled until a
job matches). Inserts seen before the request, inserts in other bays, and rejected requests still don't count.

Tests in `test_patron_arrival_event.py` cover the externally confirmed case (different payload in a candidate bay),
a payload match winning over an unrelated insert in the same report, and the rejected request. The 34-tray one-AGV
sim fill completes all 34 inserts with the new matching.
