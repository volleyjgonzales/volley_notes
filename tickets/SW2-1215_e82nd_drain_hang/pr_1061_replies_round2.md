# Replies to Dan's three earlier comments on PR #1061 (drafts; not posted)

## 1. scheduler.hpp:361 (doxygen), comment 4565831098

Added.

## 2. job_expansion.cpp:41 (overload), comment 4565860863

Yes. It is only there for the check's second pass on the unreserved state, and goes away with the check once the follow-up in SW2-1215 lands.

## 3. job_expansion.cpp:75 (value_or(0)), comment 4565898439

Yes, it defaults to 0. That is existing behaviour: main has the same `value_or(0)` at both call sites, and I only moved it into the helper. I'd rather change it separately than in this fix; tracked in [SW2-1233: Handle a missing bay retrieve floor instead of defaulting to floor 0](https://volleyautomation.atlassian.net/browse/SW2-1233).
