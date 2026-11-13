# Slack draft for #software (not sent; Slack connector was down on 2026-11-13)

Hi team, I have three scheduler PRs ready for review. They fix nightly failures on 175 E 82nd and Pecos Showcase, and should be reviewed and merged in this order:

1. [PR#1066: [SW2-1220] Stop the blocking-tray search when tray arrangements repeat](https://github.com/VolleyAutomation/volley/pull/1066)
2. [PR#1061: [SW2-1215] Reject a retrieve whose tray could not leave the bay afterwards](https://github.com/VolleyAutomation/volley/pull/1061)
3. [PR#1065: [SW2-1199] Give a ready tray move to the AGV standing under that tray](https://github.com/VolleyAutomation/volley/pull/1065)

All three together pass the nightly site tests locally.

@Dan @Paula @Jon L could you take a look? Each PR is small and can be reviewed on its own.
