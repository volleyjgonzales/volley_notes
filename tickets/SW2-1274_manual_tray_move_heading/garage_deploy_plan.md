# SW2-1274: deploying PR #1077 to central-comb (proposal for Jon; nothing done yet)

Written 2026-11-17 from read-only checks. Test cases: `garage_test_plan.md` next to this file. Background:
`garage/deploy_and_test.md` (3.4, 3.6, 3.7, 4.0) and `garage/troubleshooting_reference.md`.

## What is there now (read 2026-11-17 afternoon)

| Check | Result | Command |
|---|---|---|
| comb's overrides | `VOLLEY_REGISTRY="${LOCAL_REGISTRY}/volley"` active, `VOLLEY_VERSION=restricted-speeds`, `BAY_IDS_OVERRIDE="7,21"` | `ssh ops@central-comb-5675-pecos 'grep -v "^\s*$" /data/swarm/.env.local'` |
| Images | bay7, bay21, central, control, noc all `central-comb:4000/volley:*-restricted-speeds`; guidance `volley-bay-guidance:0.2.0` from ECR | `ssh ops@central-comb-5675-pecos 'docker service ls --format "{{.Name}} {{.Image}}" \| grep app-comb'` |
| Build | central `GITSHA` `df526cc`, not in the GitHub repo (an unpushed local build); image created 2026-11-17 13:30 MST; central restarted about an hour before the read | `ssh ops@central-comb-5675-pecos 'docker exec "$(docker ps -qf name=_central.)" printenv GITSHA'`, `git cat-file -t df526cc` (fails) |
| Rollback images | all five `*-restricted-speeds` tags in comb's registry | `curl -s http://central-comb:4000/v2/volley/tags/list \| tr ',' '\n' \| grep restricted` |
| PR #1077 | open, head `45bf988ec` on main `48b1856b5`; CI running (`runtime-images` pending) | `gh pr checks 1077 \| grep runtime-images` |
| Shared checkout | `~/volley` on `jmg/SW2-1274/keep-manual-move-heading` at `45bf988ec`, clean | `git -C ~/volley status --short` (empty) |

Owner of `restricted-speeds`: not confirmed. Paula's speed work (SW2-613, SW2-1219) and her SW2-1274 report in
#software at 12:11 MST, a test with t5 and t1 on site today, point to her (inferred). Ask before replacing it.

## Route A (recommended): the PR's CI images, once `runtime-images` passes

No laptop build; the images are exactly `45bf988ec` on main as CI built and tested them. All volley images change
(bay, central, control, noc), so the site runs main plus the fix, without whatever `restricted-speeds` adds.

On comb:
```bash
cp /data/swarm/.env.local ~/env.local.before-pr-1077
```
```bash
sed -e 's/^VOLLEY_REGISTRY=/#VOLLEY_REGISTRY=/' -e 's/^VOLLEY_VERSION=.*/VOLLEY_VERSION=pr-1077/' /data/swarm/.env.local > /tmp/env.local.new && cat /tmp/env.local.new > /data/swarm/.env.local && grep -E '^#?VOLLEY_' /data/swarm/.env.local
```
```bash
swarmctl deploy app
```
Check: every service `1/1` with an ECR `*-pr-1077` image, and `GITSHA` `45bf988`:
```bash
docker service ls --format "{{.Name}} {{.Replicas}} {{.Image}}" | grep app-comb; docker exec "$(docker ps -qf name=_central.)" printenv GITSHA
```

## Route B: a local build (if CI is slow or fails on infrastructure)

From the laptop host, in `~/volley` as it is (clean, at `45bf988ec`; no branch switch). The tag names the commit:
```bash
cd ~/volley && git status --short && tools/local-runtime-deploy pr1077-$(git rev-parse --short=7 HEAD) central-comb:4000
```
On comb, `VOLLEY_REGISTRY` already points at the local registry, so only the version changes:
```bash
cp /data/swarm/.env.local ~/env.local.before-pr-1077
```
```bash
sed -e 's/^VOLLEY_VERSION=.*/VOLLEY_VERSION=pr1077-45bf988/' /data/swarm/.env.local > /tmp/env.local.new && cat /tmp/env.local.new > /data/swarm/.env.local && grep -E '^#?VOLLEY_' /data/swarm/.env.local
```
```bash
swarmctl deploy app
```
Re-read `.env.local` right before editing it: on 2026-11-10 someone changed `VOLLEY_REGISTRY` between a read and a
deploy, and every task failed with "No such image".

## Rollback (either route)

```bash
cat ~/env.local.before-pr-1077 > /data/swarm/.env.local && swarmctl deploy app
```
Then `GITSHA` should print `df526cc` again and every service run `*-restricted-speeds`. Don't delete the
`restricted-speeds` tags from the registry until its owner is done with them.

## Before and around the test

1. Agree a slot with the owner of `restricted-speeds` (probably Paula), and tell #software that comb goes to
   PR #1077 for the test. Nothing else on the site depends on it as far as the read shows (no jobs were checked).
2. Dispatcher: deploys restart central, which comes up Stopped; take control in the NOC, set the mode while
   stopped, then start. Manual for cases 1-6, Auto for 7-9 (Status off, change Mode, Status on).
3. Node 14 is disabled on site (from the test plan); leave it.
4. Who runs the NOC moves: the test plan needs someone at the NOC with control and, for case 8, a car to insert.
   Paula asked for the test, so she or Jon; Jon decides.
5. Logs: `garage_test_plan.md`'s greps read `/data/logs/stack/<hour>-app-comb_central.log`; `docker logs` on the
   central container works too (`troubleshooting_reference.md` section 4).
