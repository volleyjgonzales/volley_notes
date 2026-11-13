# Reply on SW2-1210 to Paula's question about retry spacing (draft)

For this ticket, the additional delay would not have helped because the AGV is stuck behind a closed ODP and nothing
reopens it, so retries fail however far apart they are (here they already spanned about 9 s).

It would have helped [SW2-1199](https://volleyautomation.atlassian.net/browse/SW2-1199). There, all 10 retries fired
about 0.05 s apart, within half a second, while AGV-2 sat idle in bay 148. AGV-2 drove out 4.2 s after the retrieve was
dropped, once the scheduler gave it another job
([Nov 10 nightly, Pecos Showcase job log](https://github.com/VolleyAutomation/volley/actions/runs/42769824788/job/129674806415)).
Retries spread over 5–10 s would most likely have caught that.

So spacing helps when the blocker clears on its own soon after.
