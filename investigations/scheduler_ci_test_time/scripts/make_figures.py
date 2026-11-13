# /// script
# requires-python = ">=3.12"
# dependencies = ["plotly>=6", "kaleido>=1"]
# ///
"""Figures and CSV summaries for the scheduler CI test-time investigation.

Usage, from the volley_notes repo root:
    uv run investigations/scheduler_ci_test_time/scripts/make_figures.py \
        investigations/scheduler_ci_test_time/raw investigations/scheduler_ci_test_time

The first argument holds jobs_main.json, jobs_pr.json, logs_main.json and logs_pr.json from collect_jobs.py and
fetch_logs.py. PNG export goes through kaleido, which drives an installed Chrome.
"""

import collections
import csv
import datetime as dt
import json
import statistics as st
import sys
from pathlib import Path

import plotly.graph_objects as go

RAW, OUT = Path(sys.argv[1]), Path(sys.argv[2])
FIG, DATA = OUT / "figures", OUT / "data"
FIG.mkdir(exist_ok=True)
DATA.mkdir(exist_ok=True)

# Tailwind indigo-600, amber-500, emerald-600 (validated: CVD dE >= 13, normal-vision dE >= 27)
INDIGO, AMBER, EMERALD = "#4f46e5", "#f59e0b", "#059669"
INK, INK2, MUTED, GRID, SURFACE = "#0f172a", "#475569", "#94a3b8", "#e2e8f0", "#ffffff"
FONT = "Inter, Segoe UI, Helvetica, Arial, sans-serif"
PR_1007 = dt.datetime(2026, 10, 29, 14, 57)
SLOW_MOVE_JOB_S = 26  # move_job_tests above this marks a slow-runner run (fast ~19-22 s, slow ~34-40 s)
COLD_TEST = "TrayAssignment.FillsBlankDestination"


def style(fig, title, subtitle, height, **layout):
    fig.update_layout(
        template="plotly_white", width=1200, height=height, font=dict(family=FONT, size=13, color=INK2),
        title=dict(text=f"<b>{title}</b><br><span style='font-size:13px;color:{INK2}'>{subtitle}</span>",
                   x=0.01, xanchor="left", font=dict(size=19, color=INK)),
        paper_bgcolor=SURFACE, plot_bgcolor=SURFACE, margin=dict(l=70, r=40, t=125, b=70),
        legend=dict(orientation="h", x=0.0, y=1.04, yanchor="bottom", bgcolor="rgba(0,0,0,0)"),
        hoverlabel=dict(font_family=FONT), **layout)
    fig.update_xaxes(showgrid=False, linecolor=MUTED, ticks="outside", tickcolor=MUTED, tickfont=dict(color=INK2))
    fig.update_yaxes(gridcolor=GRID, zeroline=False, linecolor=MUTED, tickfont=dict(color=INK2))


def save(fig, name):
    fig.write_image(FIG / f"{name}.png", scale=2)


def ts(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)


def load(name):
    return json.load(open(RAW / name))


SCHED = ("scheduler-core", "scheduler")
ADV = ("scheduler-advanced", "scheduler-advanced-tests")
jobs_main = [j for j in load("jobs_main.json") if "job" in j]
jobs_pr = [j for j in load("jobs_pr.json") if "job" in j]
logs_main = [x for x in load("logs_main.json") if x["log"] == "ok" and x["tests"] and x["job"] == "scheduler"]
logs_pr = [x for x in load("logs_pr.json") if x["log"] == "ok" and x["tests"]]


def ok(j):
    return j["job_conclusion"] == "success" and j["job_s"]


def weekly(rows, value):
    by = collections.defaultdict(list)
    for r in rows:
        d = ts(r["created"]).date()
        by[d - dt.timedelta(d.weekday())].append(value(r))
    return sorted((dt.datetime.combine(k, dt.time()), st.median(v), len(v)) for k, v in by.items())


# ---- Figure 1: long view, whole-job minutes per run (main pushes, PR runs filling the October gap)
fig = go.Figure()
rows_csv = []
for names, color, label in ((SCHED, INDIGO, "scheduler (was scheduler-core)"),
                            (ADV, AMBER, "scheduler-advanced-tests (was scheduler-advanced)")):
    m = [j for j in jobs_main if j["job"] in names and ok(j)]
    p = [j for j in jobs_pr if j["job"] in names and ok(j)]
    for rows, opacity, kind in ((p, 0.18, "PR run"), (m, 0.45, "push to main")):
        fig.add_trace(go.Scatter(
            x=[ts(j["created"]) for j in rows], y=[j["job_s"] / 60 for j in rows], mode="markers",
            marker=dict(size=5, color=color, opacity=opacity), showlegend=False,
            customdata=[(j["sha"][:8],) for j in rows],
            hovertemplate=f"{label}<br>{kind} %{{customdata[0]}}<br>%{{x|%Y-%m-%d}}: %{{y:.1f}} min<extra></extra>"))
    w = weekly(m + p, lambda j: j["job_s"] / 60)
    fig.add_trace(go.Scatter(x=[a for a, _, _ in w], y=[b for _, b, _ in w], mode="lines", name=label,
                             line=dict(color=color, width=3, shape="spline", smoothing=0.4),
                             hovertemplate="week of %{x|%Y-%m-%d}: median %{y:.1f} min<extra></extra>"))
    fig.add_annotation(x=w[-1][0], y=w[-1][1], text=f"<b>{label.split(' (')[0]}</b>", showarrow=False,
                       xanchor="left", xshift=10, font=dict(color=color, size=13))
    rows_csv += [(label, a.date().isoformat(), round(b, 2), n) for a, b, n in w]
fig.add_vline(x=PR_1007, line=dict(color=MUTED, width=1.5, dash="dash"))
fig.add_annotation(x=PR_1007, y=1, yref="paper", text="PR #1007 merged<br>(scenario-file tests)", showarrow=False,
                   xanchor="right", yanchor="top", xshift=-6, align="right", font=dict(color=INK2, size=12))
style(fig, "Scheduler unit-test jobs, April to November 2026",
      "Whole-job duration per CI run; line = weekly median. Faint dots: PR runs, darker dots: pushes to main.",
      520, showlegend=False)
fig.update_xaxes(tickformat="%b %Y", dtick="M1", range=[dt.datetime(2026, 3, 25), dt.datetime(2026, 12, 20)])
fig.update_yaxes(title_text="job duration (min)", rangemode="tozero")
fig.add_annotation(x=0, y=-0.13, xref="paper", yref="paper", xanchor="left", showarrow=False,
                   text="Whole-job time includes ~2 min of container start and coverage gathering. "
                        "Main has no CI runs on record for 2026-10-02 to 10-21.",
                   font=dict(color=MUTED, size=11))
save(fig, "01_job_duration_history")
with open(DATA / "weekly_job_minutes.csv", "w", newline="") as f:
    csv.writer(f).writerows([("job", "week_start", "median_min", "runs")] + rows_csv)


# ---- Decompose each logged run: table loads, the cold table build, everything else
def decompose(x):
    loads = cold = rest = 0.0
    for t in x["tests"]:
        s = t["ms"] / 1000
        if t["test"] == COLD_TEST:
            # its first ~10 s is the same table load every binary pays; the excess is the cold build on main
            base = 10.0 if s > 25 else s
            loads += min(s, base)
            cold += max(0.0, s - base)
        elif s >= 5:
            loads += s
        else:
            rest += s
    slow = x["bins"].get("move_job_tests", {}).get("sec", 0) > SLOW_MOVE_JOB_S
    return loads, cold, rest, slow


# ---- Figure 2: stacked decomposition per main run since PR #1007
runs = sorted(logs_main, key=lambda x: x["created"])
parts = [decompose(x) for x in runs]
labels = [f"{ts(x['created']):%b %d} · {x['sha'][:7]}" for x in runs]
fig = go.Figure()
for i, (name, color) in enumerate((("collision-table JSON loads", INDIGO),
                                   ("cold table build (275_sunrise_b)", AMBER),
                                   ("all other test work", EMERALD))):
    fig.add_trace(go.Bar(x=labels, y=[p[i] / 60 for p in parts], name=name, marker=dict(color=color, line_width=0),
                         hovertemplate=f"{name}: %{{y:.1f}} min<extra>%{{x}}</extra>"))
tops = [sum(p[:3]) / 60 for p in parts]
fig.add_trace(go.Scatter(x=[l for l, p in zip(labels, parts) if p[3]], y=[t + 0.35 for t, p in zip(tops, parts) if p[3]],
                         mode="text", text=["slow"] * sum(p[3] for p in parts), showlegend=False, hoverinfo="skip",
                         textfont=dict(color=INK2, size=10)))
style(fig, "Where the scheduler test step goes, every push to main since PR #1007",
      "Sum of test times per run, 2026-10-29 to 2026-11-11. \"slow\" marks a slow-runner run, where every binary "
      "is ~1.75x slower.", 580, barmode="stack", bargap=0.25)
fig.update_layout(legend=dict(traceorder="normal", y=1.04), margin=dict(t=125))
fig.update_xaxes(tickangle=-60, tickfont=dict(size=10))
fig.update_yaxes(title_text="minutes", range=[0, max(tops) * 1.12], layer="below traces")
fig.add_annotation(x=0, y=-0.36, xref="paper", yref="paper", xanchor="left", showarrow=False,
                   text="Tests of 5 s or more, other than the cold build, are the first test in a binary or a new "
                        "SchedulerParams key, i.e. a collision-table load.", font=dict(color=MUTED, size=11))
fig.update_layout(margin=dict(b=150, t=125))
save(fig, "02_main_runs_decomposed")
with open(DATA / "main_runs_decomposed.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(("created", "sha", "test_step_s", "table_loads_s", "cold_build_s", "other_s", "slow_runner"))
    for x, p in zip(runs, parts):
        w.writerow((x["created"], x["sha"][:8], x["test_s"], round(p[0]), round(p[1]), round(p[2]), p[3]))

# ---- Figure 3: PR runs, test-step distribution split by runner speed
pr = [(x["test_s"], decompose(x)[3]) for x in logs_pr if x["test_s"]]
fast_vals = [a for a, s in pr if not s]
slow_vals = [a for a, s in pr if s]
fig = go.Figure()
for vals, color, name in ((fast_vals, INDIGO, "fast runner"), (slow_vals, AMBER, "slow runner")):
    fig.add_trace(go.Histogram(x=vals, xbins=dict(start=0, end=480, size=15), name=f"{name} (n={len(vals)})",
                               marker=dict(color=color, line_width=0), opacity=0.9,
                               hovertemplate="%{x} s: %{y} runs<extra></extra>"))
    med = st.median(vals)
    fig.add_vline(x=med, line=dict(color=INK2, width=1.5, dash="dot"))
    fig.add_annotation(x=med, y=1, yref="paper", text=f"median {med:.0f} s", showarrow=False, xanchor="left",
                       xshift=6, yanchor="bottom", font=dict(color=INK2, size=12))
style(fig, "Scheduler test step on PR runs since PR #1007",
      "colcon test step per run, collision-table cache downloaded. Two modes: the same code on two speeds of runner.",
      460, barmode="overlay", bargap=0.08)
fig.update_xaxes(title_text="colcon test step (s)", range=[0, 480])
fig.update_yaxes(title_text="PR runs")
save(fig, "03_pr_runs_runner_speed")


# ---- Figure 4: per-test medians, main vs PR, top 18
def per_test(S):
    d = collections.defaultdict(list)
    for x in S:
        for t in x["tests"]:
            d[t["test"]].append(t["ms"] / 1000)
    return d


dm, dp = per_test(logs_main), per_test(logs_pr)
top = sorted(dm, key=lambda k: -st.median(dm[k]))[:18][::-1]
fig = go.Figure()
for d, color, name in ((dp, INDIGO, "PR runs (cache downloaded)"), (dm, AMBER, "pushes to main (no cache download)")):
    vals = [st.median(d.get(k, [0])) for k in top]
    fig.add_trace(go.Bar(y=top, x=vals, orientation="h", name=name, marker=dict(color=color, line_width=0),
                         text=[f"{v:.1f}" for v in vals], textposition="outside", cliponaxis=False,
                         textfont=dict(color=INK2, size=11), hovertemplate="%{y}: %{x:.1f} s<extra></extra>"))
style(fig, "Slowest scheduler tests", "Median duration per test since PR #1007 (2026-10-29).", 760,
      barmode="group", bargap=0.3, bargroupgap=0.05)
fig.update_layout(legend=dict(traceorder="reversed"), margin=dict(l=330))
fig.update_xaxes(title_text="median duration (s)", showgrid=True, gridcolor=GRID)
fig.update_yaxes(showgrid=False, tickfont=dict(size=12, color=INK2))
save(fig, "04_slowest_tests")
with open(DATA / "per_test_medians.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(("test", "main_median_s", "main_max_s", "main_n", "pr_median_s", "pr_max_s", "pr_n"))
    for k in sorted(dm, key=lambda k: -st.median(dm[k])):
        p = dp.get(k, [float("nan")])
        w.writerow((k, round(st.median(dm[k]), 2), round(max(dm[k]), 2), len(dm[k]), round(st.median(p), 2),
                    round(max(p), 2), len(p)))

# ---- console summary for the write-up
for name, S in (("main", logs_main), ("PR", logs_pr)):
    d = [decompose(x) for x in S]
    tot = [sum(p[:3]) for p in d]
    print(name, "runs", len(S), "slow", sum(p[3] for p in d), "median sum", round(st.median(tot)),
          "median loads", round(st.median(p[0] for p in d)), "median cold", round(st.median(p[1] for p in d)),
          "median other", round(st.median(p[2] for p in d)),
          "load share", round(st.median(p[0] / t for p, t in zip(d, tot)), 2))
print("PR fast median", st.median(fast_vals), "slow median", st.median(slow_vals))
