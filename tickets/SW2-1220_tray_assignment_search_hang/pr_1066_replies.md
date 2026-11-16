# Replies on PR #1066 (drafts; Jon posts them)

## To Dan (inline thread, tray_assignment.cpp:680)

Good call, fixed

## To Paula (PR comment on scheduler test time)

Thanks Paula. Agreed, and I looked into this earlier in the week. The scheduler job stepped up on Oct 29 when the scenario-file tests merged (#1007); the test added here takes about 0.2 s. About 94% of the job's test time is loading the 294 MB `275_sunrise_b` collision table, roughly 15 times per run, once per test binary. Loading it once per process should bring the test step from about 170 s down to 30–50 s. Tracked in [SW2-1222: Cut the scheduler unit-test job time in CI: load each collision table once](https://volleyautomation.atlassian.net/browse/SW2-1222).
