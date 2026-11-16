# Jira ticket draft (not created)

- **Project / type:** SW2 / Task
- **Parent:** SW2-866 ([NRI] CI Test Framework Reliability)
- **Assignee:** unassigned
- **Label:** none proposed
- **Links (to confirm):** relates to SW2-1223 ([SOW] AWS Infrastructure Refinements and Cleanup)
- **Summary:** CI jobs are cancelled when their runner's spot instance is interrupted

## Description

**Summary**

CI jobs on the self-hosted runners are intermittently cancelled with "The runner has received a shutdown signal". The cause is AWS spot interruptions: the runners run on spot instances, and when AWS issues an interruption notice the node is drained and the job is stopped.

- Every cancellation examined (five jobs between 2026-11-06 and 2026-11-13) coincides with a spot interruption logged by Karpenter 1 to 5 seconds earlier.
- Karpenter logged 78 spot interruptions between 2026-11-06 and 2026-11-13: 56 in the `test` pool, 18 in the `build` pool and 4 in the `system-test` pool.
- Two of the seven failed CI runs on `main` in the weekly report of 2026-11-13 were caused by this.

**Impact**

- The affected job fails although its build or tests succeeded, and the run must be rerun manually.
- A cancelled `build / workspace` job fails the whole pipeline: the test jobs are skipped and `coverage / report` fails for lack of data.
- A cancelled unit-test job leaves incomplete coverage data, which can fail `coverage / report` on the coverage threshold.

**Analysis**

- The runners are pods on the EKS cluster `github-arc-cluster-A` (us-west-2). Karpenter launches an EC2 instance for them on demand, in the node pools `build`, `test` and `system-test`.
- The `build` and `system-test` pools are restricted to spot capacity. The `test` pool allows on-demand or spot, and in practice receives spot.
- On an interruption notice, Karpenter logs "initiating delete from interruption message" with `messageKind: spot_interrupted`, taints the node, and the kubelet stops the runner pod. The runner then reports "The runner has received a shutdown signal" and GitHub marks the step as cancelled.
- Karpenter is not removing busy nodes on its own initiative: the pools use `consolidationPolicy: WhenEmpty`.

Cancellations examined, with the time the job was stopped and the time of Karpenter's interruption log line (UTC):

- 2026-11-13 13:53:40, unit tests on PR#1066: interruption at 13:53:36, `test` pool
- 2026-11-13 17:36:34, `build / workspace` on PR#1066: interruption at 17:36:31, `build` pool
- 2026-11-13 17:52:39, scheduler unit tests on PR#1066: interruption at 17:52:34, `test` pool
- 2026-11-10 00:02:08, two unit-test jobs on `main` (run 42723305108): interruption at 00:02:08, `test` pool
- 2026-11-06 22:00:27, `build / workspace` on `main` (run 42301067179): interruption at 22:00:26, `build` pool

**Proposed work**

Options, to be weighed against cost by the cluster owners:

- Run the `build` pool on on-demand capacity. A lost build fails the entire pipeline, and the pool uses one instance for a few minutes per run.
- Run the `test` and `system-test` pools on on-demand capacity, or only for pushes to `main` and the nightly.
- Keep spot capacity and rerun a job automatically when its runner is lost.

The node pools are defined in the `github-arc-eks-configuration` repository, in `cloud_runners/karpenter-build-nodes.tf`, `karpenter-test-nodes.tf` and `karpenter-system-test-nodes.tf` (the `karpenter.sh/capacity-type` requirement). The live cluster configuration has not been compared with the repository.

**Methodology**

- The shutdown message was read from the GitHub job logs of the cancelled jobs.
- Spot interruptions were read from the Karpenter controller's log in CloudWatch, log group `/aws/containerinsights/github-arc-cluster-A/application` (90-day retention).
- For the 17:52:39 case the full sequence was followed in the same log group: Karpenter's interruption message, the node taint, the kubelet stopping the runner container, and the runner's shutdown message, all within one second.
- Not determined: how many of the 78 interruptions hit a node with a running job, and the cost difference between spot and on-demand capacity for each pool.

The commands below reproduce the checks. They require `gh` authenticated against the VolleyAutomation organisation and AWS CLI read access to CloudWatch Logs in us-west-2.

Confirm the shutdown message in a cancelled job's log (replace JOB_ID):

```
gh api repos/VolleyAutomation/volley/actions/jobs/JOB_ID/logs \
  | grep -i "shutdown signal"
```

List the Karpenter controller's log streams; use the one with the most recent event:

```
aws logs describe-log-streams --region us-west-2 \
  --log-group-name /aws/containerinsights/github-arc-cluster-A/application \
  --log-stream-name-prefix \
    "ip-10-0-21-148.us-west-2.compute.internal-application.var.log.containers.karpenter" \
  --query 'logStreams[].[lastEventTimestamp,logStreamName]' --output text
```

List the spot interruptions Karpenter handled in a time window (replace STREAM and the two times):

```
aws logs filter-log-events --region us-west-2 \
  --log-group-name /aws/containerinsights/github-arc-cluster-A/application \
  --log-stream-names "STREAM" \
  --start-time "$(date -u -d 2026-11-13T17:45:00Z +%s)000" \
  --end-time "$(date -u -d 2026-11-13T17:55:00Z +%s)000" \
  --filter-pattern '"initiating delete from interruption message"' \
  --query 'events[].message' --output text
```
