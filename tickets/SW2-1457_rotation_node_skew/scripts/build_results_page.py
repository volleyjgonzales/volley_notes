#!/usr/bin/env python3
# /// script
# requires-python = ">=3.13"
# dependencies = ["pandas"]
# ///
"""SW2-1457: build the interactive rotation results page from rotation telemetry logs (rot_*.binpb).

Usage (from the volley_notes repo root):
  uv run tickets/SW2-1457_rotation_node_skew/scripts/build_results_page.py [RUN ...] [-o OUT.html]

  RUN       a .binpb file or a folder holding one. With no RUN, every run listed in results/runs.yaml.
  -o        output file, default results/rotation_results.html
  --decoder the firmware repo's decoder, default ~/repos/hito/fw-rotation-stop-fix-telemetry/tools/rotation_telemetry.py
  --cache   decode cache, default results/.cache (git-ignored by a .gitignore the script writes there)
  --runs    run descriptions, default results/runs.yaml
  --redecode  decode again even if the cache is fresh

Each .binpb is decoded by running the decoder with uv into <cache>/<run>/ (a link to the .binpb, so the decoder
writes its CSVs there). The decode is skipped when the cached CSVs are newer than both the .binpb and the decoder.
Set UV_OFFLINE=1 to keep uv from using the network (it is passed on to the decoder run).

The page is one self-contained HTML file: data, script and styles inline, no network requests. Its JavaScript,
CSS and HTML skeleton are in results_page/ beside this script; parameter names and meanings in
results_page/parameters.yaml. The Pecos map is read from the volley repo:
  git -C ~/volley show main:src/config/site_config/layouts/5675_pecos_all.yaml   (VOLLEY_WS overrides ~/volley)

Every number about a rotation's stop (overshoot, coast, phase durations, skew) is copied from the decoder's
<stem>_rotations.csv. The one quantity the page derives is the tape-corrected body heading; see results/README.md.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
TICKET = HERE.parent
ASSETS = HERE / "results_page"
DEFAULT_DECODER = Path.home() / "repos/hito/fw-rotation-stop-fix-telemetry/tools/rotation_telemetry.py"
DEFAULT_RUNS = TICKET / "results/runs.yaml"
DEFAULT_OUT = TICKET / "results/rotation_results.html"
DEFAULT_CACHE = TICKET / "results/.cache"
VOLLEY = Path(os.environ.get("VOLLEY_WS", Path.home() / "volley"))
LAYOUT_REF, LAYOUT_PATH = "main", "src/config/site_config/layouts/5675_pecos_all.yaml"

DECODED = ("ticks", "events", "rotations", "config", "columns")
PHASES = ["PHASE_NONE", "PHASE_ROTATING", "PHASE_CREEPING_ONTO_TAPE", "PHASE_SETTLING_ON_TAPE", "PHASE_SETTLING_PAST_TARGET"]
REGIMES = ["SPEED_REGIME_NONE", "SPEED_REGIME_RAMP_TO_MAX_SPEED", "SPEED_REGIME_RAMP_TO_MIN_SPEED", "SPEED_REGIME_CAP_AT_MIN_SPEED"]
SENSORS = ("front", "back", "left", "right")
STANDSTILL_SPEED = 1.0  # mm/s, as scripts/telemetry_stop_table.py
SECONDS_BEFORE, SECONDS_AFTER = 1.0, 2.0
TICK_COLUMNS = [
    "time", "tick_count", "shared_heading_angle", "yaw_increment_angle", "rotation_source", "phase", "speed_regime",
    "turn_speed_yaw_speed", "front_wheel_drive_wheel_speed", "back_wheel_drive_wheel_speed",
    "front_wheel_commanded_drive_speed", "back_wheel_commanded_drive_speed", "progress_latch_is_front_latched",
    "progress_latch_is_back_latched", "stop_is_requested", "shared_pose_x", "shared_pose_y",
    "progress_accumulated_turn_angle",
] + [f"{s}_tape_sensor_{f}" for s in SENSORS for f in ("tape_position", "is_on_tape")]


# ---------------------------------------------------------------------------------------------------------------
# YAML. PyYAML is used when it is installed; otherwise this reader, which covers the block style the runs file and
# the Volley layout use: mappings, sequences, flow lists and maps of scalars, quoted and plain scalars, comments.
# ---------------------------------------------------------------------------------------------------------------
def load_yaml(text: str):
    try:
        import yaml  # type: ignore

        return yaml.safe_load(text)
    except ImportError:
        return MiniYaml(text).parse()


class MiniYaml:
    def __init__(self, text: str):
        self.lines = []
        for raw in text.splitlines():
            line = strip_comment(raw).rstrip()
            if line.strip() and not line.strip().startswith(("---", "...")):
                self.lines.append([len(line) - len(line.lstrip(" ")), line.strip()])

    def parse(self):
        if not self.lines:
            return None
        value, _ = self.block(0, self.lines[0][0])
        return value

    def block(self, i, indent):
        if self.lines[i][1].startswith("- ") or self.lines[i][1] == "-":
            return self.sequence(i, indent)
        return self.mapping(i, indent)

    def sequence(self, i, indent):
        out = []
        while i < len(self.lines) and self.lines[i][0] == indent and (self.lines[i][1].startswith("- ") or self.lines[i][1] == "-"):
            item = self.lines[i][1][1:].strip()
            if not item:
                value, i = self.block(i + 1, self.lines[i + 1][0])
            elif split_key(item) is not None and not item.startswith(("[", "{", '"', "'")):
                self.lines[i] = [indent + 2, item]
                value, i = self.mapping(i, indent + 2)
            else:
                value, i = scalar(item), i + 1
            out.append(value)
        return out, i

    def mapping(self, i, indent):
        out = {}
        while i < len(self.lines) and self.lines[i][0] == indent and not self.lines[i][1].startswith("- "):
            key, rest = split_key(self.lines[i][1])
            key = scalar(key)
            if rest in ("|", ">", "|-", ">-"):
                j, parts = i + 1, []
                while j < len(self.lines) and self.lines[j][0] > indent:
                    parts.append(self.lines[j][1])
                    j += 1
                out[key] = ("\n" if rest[0] == "|" else " ").join(parts)
                i = j
            elif rest:
                out[key] = scalar(rest)
                i += 1
            elif i + 1 < len(self.lines) and (self.lines[i + 1][0] > indent or (
                    self.lines[i + 1][0] == indent and self.lines[i + 1][1].startswith("- "))):
                out[key], i = self.block(i + 1, self.lines[i + 1][0])
            else:
                out[key] = None
                i += 1
        return out, i


def strip_comment(line: str) -> str:
    quote = None
    for k, ch in enumerate(line):
        if quote:
            if ch == quote:
                quote = None
        elif ch in "\"'" and (k == 0 or line[k - 1] in " [{,:"):
            quote = ch
        elif ch == "#" and (k == 0 or line[k - 1] in " \t"):
            return line[:k]
    return line


def split_top(text: str, sep: str):
    parts, depth, quote, start = [], 0, None, 0
    for k, ch in enumerate(text):
        if quote:
            quote = None if ch == quote else quote
        elif ch in "\"'":
            quote = ch
        elif ch in "[{":
            depth += 1
        elif ch in "]}":
            depth -= 1
        elif ch == sep and depth == 0:
            parts.append(text[start:k])
            start = k + 1
    parts.append(text[start:])
    return parts


def split_key(text: str):
    quote = None
    for k, ch in enumerate(text):
        if quote:
            quote = None if ch == quote else quote
        elif ch in "\"'" and k == 0:
            quote = ch
        elif ch == ":" and (k + 1 == len(text) or text[k + 1] == " "):
            return text[:k].strip(), text[k + 1:].strip()
    return None


def scalar(text: str):
    text = text.strip()
    if text.startswith("[") and text.endswith("]"):
        inner = text[1:-1].strip()
        return [scalar(p) for p in split_top(inner, ",")] if inner else []
    if text.startswith("{") and text.endswith("}"):
        inner = text[1:-1].strip()
        out = {}
        for part in split_top(inner, ",") if inner else []:
            key, value = split_key(part.strip())
            out[scalar(key)] = scalar(value)
        return out
    if len(text) >= 2 and text[0] == text[-1] == '"':
        return json.loads(text)
    if len(text) >= 2 and text[0] == text[-1] == "'":
        return text[1:-1].replace("''", "'")
    if text in ("", "~", "null", "Null", "NULL"):
        return None
    if text in ("true", "True", "TRUE"):
        return True
    if text in ("false", "False", "FALSE"):
        return False
    if re.fullmatch(r"[-+]?\d+", text):
        return int(text)
    if re.fullmatch(r"[-+]?(\d+\.\d*|\.\d+|\d+)([eE][-+]?\d+)?", text):
        return float(text)
    return text


# ---------------------------------------------------------------------------------------------------------------
# Decode with the firmware repo's decoder, into the cache
# ---------------------------------------------------------------------------------------------------------------
def find_binpb(path: Path) -> Path:
    if path.is_file():
        return path
    found = sorted(path.glob("rot_*.binpb"))
    if len(found) != 1:
        sys.exit(f"{path}: expected exactly one rot_*.binpb, found {len(found)}")
    return found[0]


def decode(binpb: Path, run_id: str, cache: Path, decoder: Path, redecode: bool) -> Path:
    """Returns the stem (cache/run/rot_...) whose _ticks.csv etc. are fresh."""
    cache.mkdir(parents=True, exist_ok=True)
    ignore = cache / ".gitignore"
    if not ignore.exists():
        ignore.write_text("# decode cache of build_results_page.py\n*\n")
    folder = cache / run_id
    folder.mkdir(exist_ok=True)
    link = folder / binpb.name
    if link.is_symlink() and link.resolve() != binpb.resolve():
        link.unlink()
    if not link.exists():
        link.symlink_to(binpb.resolve())
    stem = link.with_suffix("")
    outputs = [Path(f"{stem}_{name}.csv") for name in DECODED] + [folder / "decode_output.txt"]
    newest_input = max(binpb.stat().st_mtime, decoder.stat().st_mtime)
    if not redecode and all(p.exists() and p.stat().st_mtime > newest_input for p in outputs):
        print(f"{run_id}: cache is fresh, decode skipped")
        return stem
    print(f"{run_id}: decoding {binpb.name} ({binpb.stat().st_size / 1e6:.0f} MB) with {decoder} ...", flush=True)
    started = dt.datetime.now()
    result = subprocess.run(["uv", "run", str(decoder), str(link)], cwd=decoder.parent.parent, capture_output=True,
                            text=True)
    if result.returncode != 0:
        sys.exit(f"decoder failed on {binpb}:\n{result.stdout[-3000:]}\n{result.stderr[-3000:]}")
    (folder / "decode_output.txt").write_text(result.stdout)
    # The page needs only the CSVs; the CAN table and the plots are the largest outputs.
    for extra in [Path(f"{stem}_can.csv"), *folder.glob(f"{stem.name}_rotation*.png")]:
        extra.unlink(missing_ok=True)
    print(f"{run_id}: decoded in {(dt.datetime.now() - started).total_seconds():.0f} s")
    return stem


# ---------------------------------------------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------------------------------------------
def wrap(angle: float) -> float:
    return (angle + 180.0) % 360.0 - 180.0


def volley(firmware_heading: float) -> float:
    """Volley's heading convention: firmware heading minus 90, wrapped to (-180, 180]."""
    value = wrap(firmware_heading - 90.0)
    return 180.0 if value == -180.0 else value


def clean(value):
    """JSON-safe: NaN and numpy types to plain Python."""
    if isinstance(value, (np.floating, float)):
        return None if math.isnan(value) else float(value)
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.bool_,)):
        return bool(value)
    return value


def as_bool(value) -> bool:
    if isinstance(value, str):
        return value.strip().lower() == "true"
    return bool(value) if value is not None and not (isinstance(value, float) and math.isnan(value)) else False


def skew_of(row, pair, spacing):
    """Body angle against the tape from a sensor pair, degrees, positive counter-clockwise (calibrated convention).
    None unless both sensors of the pair are on tape."""
    a, b = pair
    if not (as_bool(row[f"{a}_tape_sensor_is_on_tape"]) and as_bool(row[f"{b}_tape_sensor_is_on_tape"])):
        return None
    return math.degrees(math.atan2(row[f"{a}_tape_sensor_tape_position"] + row[f"{b}_tape_sensor_tape_position"], spacing))


def kind_of(source: str, turn: float) -> str:
    if source == "pre_turn":
        return "pre-turn"
    turn = abs(turn)
    if 60 <= turn <= 120:
        return "quarter-turn"
    if 150 <= turn <= 210:
        return "half-turn"
    return "turn"


def encode(values, scale, delta=False):
    """Scaled integers, optionally delta-encoded; None for missing values (never delta-encoded)."""
    ints = [None if v is None or (isinstance(v, float) and math.isnan(v)) else int(round(v * scale)) for v in values]
    if not delta:
        return {"s": scale, "v": ints}
    out, last = [], 0
    for v in ints:
        out.append(v - last)
        last = v
    return {"s": scale, "d": 1, "v": out}


# ---------------------------------------------------------------------------------------------------------------
# One run
# ---------------------------------------------------------------------------------------------------------------
def load_run(run: dict, stem: Path, param_meta: dict) -> dict:
    folder = stem.parent
    ticks = pd.read_csv(f"{stem}_ticks.csv", usecols=lambda c: c in TICK_COLUMNS, low_memory=False)
    events = pd.read_csv(f"{stem}_events.csv", low_memory=False)
    summary = pd.read_csv(f"{stem}_rotations.csv") if Path(f"{stem}_rotations.csv").stat().st_size > 2 else pd.DataFrame()
    config = pd.read_csv(f"{stem}_config.csv")
    columns = pd.read_csv(f"{stem}_columns.csv")
    decode_text = (folder / "decode_output.txt").read_text()
    header = re.search(r"firmware (\S+), started (.+?) UTC", decode_text)
    firmware, started_utc = (header.group(1), header.group(2)) if header else ("", "")

    values = {}
    config_rows = []
    for _, row in config.iterrows():
        value = None if pd.isna(row["value"]) else float(row["value"])
        text = "" if pd.isna(row["text"]) else str(row["text"])
        values[(row["source"], row["key"])] = value
        config_rows.append({"source": row["source"], "key": row["key"], "value": value, "text": text})

    def cfg(key, default=float("nan")):
        value = values.get(("INavMagDS", key))
        return default if value is None else value

    spacing = {"fb": cfg("mgs_distance_fb"), "lr": cfg("mgs_distance_lr")}
    rho_f, rho_b = cfg("auto_f_rho"), cfg("auto_b_rho")

    ticks = ticks.sort_values("tick_count").reset_index(drop=True)
    tick_time = ticks["time"].to_numpy()
    tick_count = ticks["tick_count"].to_numpy()
    is_rotating = (ticks["rotation_source"] != "ROTATION_SOURCE_NONE").to_numpy()
    # Body turn rate from the wheel speed feedback, counter-clockwise positive, deg/s. The sign of the pair is
    # checked against every rotation's turn direction below.
    ccw_rate = np.degrees((ticks["front_wheel_drive_wheel_speed"] / rho_f - ticks["back_wheel_drive_wheel_speed"] / rho_b) / 2).to_numpy()
    paths = events[events["type"].isin(["PATH_START", "PATH_END"])][["time", "type", "edge_id", "tick_count"]]
    requests = events[events["type"] == "ROTATE_REQUEST"]

    rotations = []
    rows = [row for _, row in summary.iterrows()] if len(summary) else []
    for index, row in enumerate(rows):
        number = int(row["rotation_number"])
        source = row["rotation_source"]
        t0 = float(row["start_time"])
        start_tick, end_tick = int(row["start_tick_count"]), int(row["end_tick_count"])
        direction = int(row["turn_direction"]) if not pd.isna(row["turn_direction"]) else 0
        next_start = float(rows[index + 1]["start_time"]) if index + 1 < len(rows) else float("inf")
        previous_end_time = None
        if index > 0:
            previous_end_tick = int(rows[index - 1]["end_tick_count"])
            previous_end_time = float(ticks.loc[ticks["tick_count"] <= previous_end_tick, "time"].iloc[-1])
        summary_row = {k: clean(v) for k, v in row.items()}

        # The decoder's window: rotation plus up to 100 trailing ticks, cut at the next rotation.
        window_end_tick = end_tick + 100
        if index + 1 < len(rows):
            window_end_tick = min(window_end_tick, int(rows[index + 1]["start_tick_count"]) - 1)
        at_window_end = ticks[ticks["tick_count"] <= window_end_tick].iloc[-1]
        decoder_end_t = float(at_window_end["time"]) - t0
        end_t = float(ticks.loc[ticks["tick_count"] <= end_tick, "time"].iloc[-1]) - t0

        # ---- markers -------------------------------------------------------------------------------------------
        body = ticks[(ticks["tick_count"] >= start_tick) & (ticks["tick_count"] <= window_end_tick)]
        markers = []

        def mark(t, kind, label):
            markers.append({"t": round(float(t), 4), "kind": kind, "label": label})

        mark(0.0, "start", "pre-turn starts" if source == "pre_turn" else "rotate order accepted")
        commanded = body[(body["front_wheel_commanded_drive_speed"].abs() > 0) & (body["tick_count"] <= end_tick)]
        turning_t = float(commanded["time"].iloc[0]) - t0 if len(commanded) else None
        if turning_t is not None:
            mark(turning_t, "turning", "wheels start turning the body")
        regime = body[body["tick_count"] <= end_tick]["speed_regime"]
        slow = body[(body["tick_count"] <= end_tick) & body["speed_regime"].isin(REGIMES[2:])]
        whole_turn_at_min = bool(len(slow)) and not (regime == "SPEED_REGIME_RAMP_TO_MAX_SPEED").any()
        if len(slow):
            mark(float(slow["time"].iloc[0]) - t0, "slowdown",
                 "whole turn at the final rate (slow-down latch carried in)" if whole_turn_at_min else "slow-down to the final rate starts")
        creeping = body[body["phase"] == "PHASE_CREEPING_ONTO_TAPE"]
        search_t = float(creeping["time"].iloc[0]) - t0 if len(creeping) else None
        if search_t is not None:
            mark(search_t, "search", f"tape search starts ({cfg('pre_stop_angle'):g}° before the planned end)")
        latch_events = events[(events["type"] == "WHEEL_LATCHED") & (events["tick_count"] >= start_tick)
                              & (events["tick_count"] <= window_end_tick)]
        for _, event in latch_events.iterrows():
            wheel = "front" if int(event["idx_wheel"]) == 0 else "back"
            mark(float(event["time"]) - t0, f"latch_{wheel}", f"{wheel} wheel latched, tape reading {event['tape_position']:+.1f} mm")
        stop_t = stop_skew = None
        zero_tick = summary_row.get("front_first_zero_command_tick_count")
        if zero_tick is not None:
            stop_row = ticks[ticks["tick_count"] == int(zero_tick)].iloc[0]
            stop_t = float(stop_row["time"]) - t0
            stop_skew = skew_of(stop_row, ("front", "back"), spacing["fb"])
            if stop_skew is not None and direction:
                signed = direction * stop_skew
                where = f"{abs(signed):.2f}° {'before' if signed < 0 else 'past'} tape centre"
            elif stop_skew is not None:
                where = f"skew {stop_skew:+.2f}°"
            else:
                where = "front and back sensors not both on tape"
            mark(stop_t, "stop", f"stop command (first zero wheel command), {where}")
        standstill_t = None
        if stop_t is not None:
            after = ticks[(ticks["time"] >= t0 + stop_t) & (ticks["tick_count"] <= window_end_tick + 200)]
            still = after[(after["front_wheel_drive_wheel_speed"].abs() < STANDSTILL_SPEED)
                          & (after["back_wheel_drive_wheel_speed"].abs() < STANDSTILL_SPEED)]
            if len(still):
                standstill_t = float(still["time"].iloc[0]) - t0
                mark(standstill_t, "standstill", f"standstill (both wheels under {STANDSTILL_SPEED:g} mm/s)")
        end_event = events[events["type"].isin(["ROTATE_ACTION_END", "PRE_TURN_END"]) & (events["tick_count"] == end_tick)]
        mark(end_t, "end", "rotation code finished" + (f" ({end_event['reason'].iloc[0].replace('_', ' ').lower()})"
                                                        if len(end_event) and end_event["reason"].iloc[0] != "NONE" else ""))
        mark(decoder_end_t, "decoder", "decoder reads the final skew here")

        # ---- what came before, the order ------------------------------------------------------------------------
        since = previous_end_time if previous_end_time is not None else -1.0
        drove = paths[(paths["type"] == "PATH_END") & (paths["time"] > since) & (paths["time"] < t0)]
        if source == "pre_turn":
            before = "pre-turn before a drive"
        elif len(drove):
            before = "after a drive"
        elif previous_end_time is not None:
            before = "after a rotation"
        else:
            before = "first in the log"
        request = requests[(requests["time"] <= t0 + 0.5) & (requests["time"] >= t0 - 2.0)]
        order_theta = float(request["node_theta"].iloc[-1]) if len(request) else None
        order_node = int(request["node_id"].iloc[-1]) if len(request) else None
        path_start = paths[(paths["type"] == "PATH_START") & (paths["time"] <= t0 + 0.01) & (paths["time"] >= t0 - 1.0)]
        path_edge = str(path_start["edge_id"].iloc[-1]) if len(path_start) else None
        path_end_t = None
        if source == "pre_turn":
            later = paths[(paths["type"] == "PATH_END") & (paths["time"] > t0)]
            if len(later) and float(later["time"].iloc[0]) - t0 < 40:
                path_end_t = float(later["time"].iloc[0]) - t0
                mark(path_end_t, "path_end", f"drive {path_edge or ''} finished".replace("  ", " "))

        # ---- window of embedded ticks ---------------------------------------------------------------------------
        t_to = max((standstill_t if standstill_t is not None else end_t) + SECONDS_AFTER, decoder_end_t + 0.3)
        if path_end_t is not None:
            t_to = max(t_to, path_end_t + 1.0)
        t_to = min(t_to, next_start - t0 - 0.05)
        w = ticks[(ticks["time"] >= t0 - SECONDS_BEFORE) & (ticks["time"] <= t0 + t_to)].copy()
        rotating_w = (w["rotation_source"] != "ROTATION_SOURCE_NONE").to_numpy()
        increment = np.where(rotating_w, w["yaw_increment_angle"].fillna(0).to_numpy(), 0.0)
        counted = np.cumsum(increment)                     # turn the firmware counted since the window start, deg
        reported = np.degrees(np.unwrap(np.radians(w["shared_heading_angle"].to_numpy())))
        w_time = w["time"].to_numpy() - t0
        w_ticks = w["tick_count"].to_numpy()
        index_start = int(np.searchsorted(w_ticks, start_tick, side="right")) - 1
        index_start = max(index_start, 0)
        index_end = int(np.searchsorted(w_ticks, window_end_tick, side="right")) - 1

        # ---- tape-corrected body heading ------------------------------------------------------------------------
        flags = []
        start_skew, start_pair = None, None
        for k in range(index_start, -1, -1):
            for pair_name, pair in (("fb", ("front", "back")), ("lr", ("left", "right"))):
                value = skew_of(w.iloc[k], pair, spacing[pair_name])
                if value is not None:
                    start_skew, start_pair = value, pair_name
                    break
            if start_skew is not None:
                break
        reported_start = float(reported[index_start])
        counted_total = float(counted[index_end] - counted[index_start])
        start_axis = round(reported_start / 90.0) * 90.0
        if start_skew is not None:
            true_start = start_axis + start_skew
        else:
            true_start = reported_start
            flags.append({"level": "warn", "short": "no tape at start", "text": "No tape reading before the start: the corrected heading starts from the reported heading."})
        on_tape_end = as_bool(summary_row.get("are_both_on_tape_at_standstill"))
        end_skew = summary_row.get("skew_angle_at_standstill") if on_tape_end else None
        true_end = scale = None
        end_axis = round((true_start + counted_total) / 90.0) * 90.0
        if end_skew is not None and abs(counted_total) > 5:
            true_end = end_axis + end_skew
            scale = (true_end - true_start) / counted_total
        moved = math.hypot(float(at_window_end["shared_pose_x"]) - float(w.iloc[index_start]["shared_pose_x"]),
                           float(at_window_end["shared_pose_y"]) - float(w.iloc[index_start]["shared_pose_y"]))

        # ---- checks against the decoder -------------------------------------------------------------------------
        accumulated = summary_row.get("accumulated_turn_angle")
        if accumulated is not None and abs(abs(counted_total) - accumulated) > 0.05:
            flags.append({"level": "info", "short": "turn sum differs", "text": f"Heading increments sum to {abs(counted_total):.3f}°, the decoder's accumulated turn is {accumulated:.3f}°."})
        if direction and source == "rotate_action":
            mean_rate = float(np.mean(direction * ccw_rate[(tick_count >= start_tick) & (tick_count <= end_tick) & is_rotating]))
            if mean_rate <= 0:
                sys.exit(f"{run['id']} rotation {number}: wheel feedback turn rate has the wrong sign ({mean_rate:.2f} deg/s)")

        overshoot = summary_row.get("overshoot_angle_at_standstill")
        if source == "rotate_action" and not on_tape_end:
            flags.append({"level": "bad", "short": "stopped off the tape", "text": "Stopped off the tape: the front and back sensors were not both on tape at the end, so the decoder's skew and overshoot (0.00°) are not measurements. The corrected heading uses this run's median encoder scale."})
        coast_front = summary_row.get("front_turn_angle_after_zero_command")
        if coast_front is not None and stop_t is not None and search_t is not None and stop_t < search_t:
            flags.append({"level": "warn", "short": "coast measured from a stop request during the turn", "text": f"The first zero wheel command came {search_t - stop_t:.1f} s before the tape search, from a stop request during the turn; the decoder's coast is measured from there, not from the final stop."})
        coast_back = summary_row.get("back_turn_angle_after_zero_command")
        if source == "pre_turn" and any(v is not None and abs(v) > 5 for v in (coast_front, coast_back)):
            flags.append({"level": "warn", "short": "coast includes the drive", "text": "The decoder's coast for this pre-turn adds up the wheel travel of the drive that follows, so it is not a coast."})
        if source == "pre_turn" and moved > 10:
            flags.append({"level": "info", "short": "standstill read while driving", "text": f"The decoder's 'standstill' tick is {moved / 1000:.2f} m into the drive that follows, so its skew is read while driving."})
        if source == "pre_turn" and not direction:
            flags.append({"level": "info", "short": "no turn", "text": "No turn: the reported heading was within tolerance of the path heading and was set to it without turning."})

        command = (run.get("rotations") or {}).get(number, {}) or {}
        command_text = command.get("command") if isinstance(command, dict) else None
        if command_text and order_theta is not None:
            match = re.search(r"@(-?\d+)", command_text)
            if match and abs(wrap(float(match.group(1)) - volley(order_theta))) > 0.5:
                flags.append({"level": "bad", "short": "command does not match the log", "text": f"runs.yaml says {command_text}, but the order the firmware logged asks for Volley heading {volley(order_theta):.0f}°."})

        rotations.append({
            "number": number,
            "source": source,
            "kind": kind_of(source, summary_row.get("target_turn_angle") or 0.0),
            "direction": direction,
            "before": before,
            "command": command_text,
            "note": command.get("note") if isinstance(command, dict) else None,
            "order_node": order_node,
            "order_heading_firmware": order_theta,
            "order_heading": volley(order_theta) if order_theta is not None else None,
            "path_edge": path_edge,
            "start_time_s": t0,
            "carried_latch": as_bool(summary_row.get("carried_is_ramp_to_min_latched")),
            "whole_turn_at_min": whole_turn_at_min,
            "summary": summary_row,
            "markers": markers,
            "times": {"turning": turning_t, "search": search_t, "stop": stop_t, "standstill": standstill_t,
                      "end": end_t, "decoder_end": decoder_end_t, "window_to": t_to},
            "stop_skew": stop_skew,
            "correction": {"start_skew": start_skew, "start_pair": start_pair, "start_axis": start_axis,
                           "true_start": true_start, "end_axis": end_axis, "end_skew": end_skew, "true_end": true_end,
                           "counted_turn": counted_total, "scale": scale, "reported_start": reported_start,
                           "reported_end": float(reported[index_end]), "index_start": index_start,
                           "index_end": index_end},
            "flags": flags,
            "_w": w, "_counted": counted, "_reported": reported, "_time": w_time,
        })

    # Median encoder scale of the run, for rotations without a tape reading at both ends.
    scales = [r["correction"]["scale"] for r in rotations if r["correction"]["scale"] is not None and r["source"] == "rotate_action"]
    median_scale = float(np.median(scales)) if scales else 1.0
    for r in rotations:
        c = r["correction"]
        c["scale_from"] = "tape at both ends" if c["scale"] is not None else "median of this run"
        used = c["scale"] if c["scale"] is not None else median_scale
        c["scale_used"] = used
        c["over_read_percent"] = (1.0 / c["scale"] - 1.0) * 100.0 if c["scale"] is not None else None
        counted = r.pop("_counted")
        corrected = c["true_start"] + used * (counted - counted[c["index_start"]])
        reported = r.pop("_reported")
        c["corrected_end"] = float(corrected[c["index_end"]])
        c["lag_after"] = wrap(c["reported_end"] - c["corrected_end"])  # reported minus body, after the stop
        w = r.pop("_w")
        r["ticks"] = tick_payload(w, r.pop("_time"), reported, corrected, r["direction"], ccw_rate_of(w, rho_f, rho_b))

    return {
        "id": run["id"],
        "title": run.get("title") or run["id"],
        "description": run.get("description") or "",
        "build": run.get("build") or firmware,
        "date": run.get("date") or "",
        "folder": str(run.get("folder") or ""),
        "binpb": run["binpb_name"],
        "firmware": firmware,
        "started_utc": started_utc,
        "config": config_rows,
        "values": {"turn_min_rate": cfg("turn_min_rate"), "turn_max_rate": cfg("turn_max_rate"),
                   "turn_stop_region": cfg("turn_stop_region"), "pre_stop_angle": cfg("pre_stop_angle"),
                   "tape_centring_tolerance": cfg("tape_centring_tolerance"), "mgs_distance_fb": spacing["fb"],
                   "mgs_distance_lr": spacing["lr"], "auto_f_rho": rho_f, "auto_b_rho": rho_b,
                   "allow_turn_incream": cfg("allow_turn_incream")},
        "median_scale": median_scale,
        "columns": {f"{r['file']}:{r['column']}": [r["unit"] if not pd.isna(r["unit"]) else "",
                                                   r["meaning"] if not pd.isna(r["meaning"]) else ""]
                    for _, r in columns.iterrows() if r["file"] in ("rotations", "ticks")},
        "rotations": rotations,
    }


def ccw_rate_of(w, rho_f, rho_b):
    return np.degrees((w["front_wheel_drive_wheel_speed"] / rho_f - w["back_wheel_drive_wheel_speed"] / rho_b) / 2).to_numpy()


def tick_payload(w, time, reported, corrected, direction, ccw_rate):
    sign = direction if direction else 1
    dt_s = np.diff(w["time"].to_numpy(), prepend=np.nan)
    rotating = (w["rotation_source"] != "ROTATION_SOURCE_NONE").to_numpy()
    with np.errstate(invalid="ignore", divide="ignore"):
        encoder_rate = np.where(rotating & (dt_s > 0), sign * w["yaw_increment_angle"].fillna(0).to_numpy() / dt_s, np.nan)
    bits = np.zeros(len(w), dtype=int)
    for bit, column in enumerate([f"{s}_tape_sensor_is_on_tape" for s in SENSORS]
                                 + ["progress_latch_is_front_latched", "progress_latch_is_back_latched", "stop_is_requested"]):
        bits |= w[column].map(as_bool).to_numpy().astype(int) << bit
    bits |= rotating.astype(int) << 7
    payload = {
        "n": len(w),
        "t": encode(time, 1000, delta=True),
        "k": encode(w["tick_count"].to_numpy(), 1, delta=True),
        "hr": encode(reported, 1000, delta=True),
        "hc": encode(corrected, 1000, delta=True),
        "cmd": encode(w["turn_speed_yaw_speed"].to_numpy(), 100),
        "wr": encode(sign * ccw_rate, 100),
        "er": encode(encoder_rate, 100),
        "fv": encode(w["front_wheel_drive_wheel_speed"].to_numpy(), 10),
        "bv": encode(w["back_wheel_drive_wheel_speed"].to_numpy(), 10),
        "x": encode(w["shared_pose_x"].to_numpy(), 1, delta=True),
        "y": encode(w["shared_pose_y"].to_numpy(), 1, delta=True),
        "acc": encode(w["progress_accumulated_turn_angle"].to_numpy(), 1000),
        "bits": {"s": 1, "v": bits.tolist()},
        "ph": {"s": 1, "v": [PHASES.index(p) if p in PHASES else 0 for p in w["phase"]]},
        "rg": {"s": 1, "v": [REGIMES.index(p) if p in REGIMES else 0 for p in w["speed_regime"]]},
    }
    for sensor in SENSORS:
        payload[sensor[0] + "t"] = encode(w[f"{sensor}_tape_sensor_tape_position"].to_numpy(), 100)
    return payload


# ---------------------------------------------------------------------------------------------------------------
# Map
# ---------------------------------------------------------------------------------------------------------------
def load_layout() -> dict:
    raw = subprocess.run(["git", "-C", str(VOLLEY), "show", f"{LAYOUT_REF}:{LAYOUT_PATH}"], check=True,
                         capture_output=True, text=True).stdout
    data = load_yaml(raw)
    windows = {w["name"]: w for w in data["parking_windows"]}
    nodes = [n for n in data["nodes"] if n.get("floor", 0) == 0]
    ids = {n["id"] for n in nodes}
    prefix = {"Parking": "P", "Waypoint": "W", "Bay": "B", "AgvCharge": "C", "Lift": "L", "BLift": "BL"}
    out_nodes = []
    for n in nodes:
        window = windows.get(n.get("max_resource_size"), windows["XL"])
        out_nodes.append({"id": n["id"], "x": float(n["x"]), "y": float(n["y"]), "type": n["type"],
                          "label": f"{prefix.get(n['type'], '')}{n['id']}", "rotation": bool(n.get("rotation_allowed")),
                          "headings": n.get("headings", []), "stall_l": window["length_m"], "stall_w": window["width_m"]})
    edges = [[e["src"], e["dst"]] for e in data["edges"] if e["src"] in ids and e["dst"] in ids]
    node8 = next(n for n in out_nodes if n["id"] == 8)
    node31 = next(n for n in out_nodes if n["id"] == 31)
    assert (round(node8["x"], 4), round(node8["y"], 4)) == (30.8823, 12.7753) and node8["rotation"], node8
    assert abs(node8["x"] - node31["x"] - 2.857) < 0.001 and node8["y"] == node31["y"], node31
    return {"name": data["name"], "ref": LAYOUT_REF, "path": LAYOUT_PATH, "nodes": out_nodes, "edges": edges,
            "stall_w": windows["XL"]["width_m"]}


# ---------------------------------------------------------------------------------------------------------------
# Page
# ---------------------------------------------------------------------------------------------------------------
def resolve_runs(args, runs_file: dict) -> list[dict]:
    listed = {r["id"]: r for r in runs_file.get("runs", [])}
    if args.paths:
        out = []
        for raw in args.paths:
            path = Path(raw).expanduser()
            binpb = find_binpb(path)
            run_id = binpb.parent.name
            entry = dict(listed.get(run_id, {"id": run_id}))
            entry["binpb"] = binpb
            out.append(entry)
        return out
    out = []
    for entry in runs_file.get("runs", []):
        entry = dict(entry)
        entry["binpb"] = find_binpb(TICKET / entry["folder"])
        out.append(entry)
    return out


def mark_duplicates(runs: list[dict]) -> None:
    """A run copied again later (hito17_after_set1 holds hito17_set1) shares rotations with an earlier one: same
    firmware start and same start tick. Its tick data is embedded once and the Overview lists it once."""
    seen = {}
    for run in runs:
        for r in run["rotations"]:
            key = (run["firmware"], run["started_utc"], r["summary"]["start_tick_count"])
            if key in seen:
                r["same_as"] = seen[key]
            else:
                seen[key] = {"run": run["id"], "number": r["number"]}


def build_page(data: dict) -> str:
    template = (ASSETS / "template.html").read_text()
    css = (ASSETS / "page.css").read_text()
    js = (ASSETS / "page.js").read_text()
    payload = json.dumps(data, separators=(",", ":"), allow_nan=False).replace("</", "<\\/")
    return (template.replace("/*__CSS__*/", css).replace("/*__DATA__*/", payload).replace("/*__JS__*/", js)
            .replace("__GENERATED__", data["generated"]))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("paths", nargs="*", help=".binpb files or folders holding one")
    parser.add_argument("-o", "--output", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--decoder", type=Path, default=DEFAULT_DECODER)
    parser.add_argument("--cache", type=Path, default=DEFAULT_CACHE)
    parser.add_argument("--runs", type=Path, default=DEFAULT_RUNS)
    parser.add_argument("--redecode", action="store_true")
    args = parser.parse_args()

    runs_file = load_yaml(args.runs.read_text()) if args.runs.exists() else {}
    param_meta = load_yaml((ASSETS / "parameters.yaml").read_text())
    runs = []
    for entry in resolve_runs(args, runs_file):
        stem = decode(entry["binpb"], entry["id"], args.cache, args.decoder.expanduser(), args.redecode)
        entry["binpb_name"] = entry["binpb"].name
        try:
            entry["folder"] = str(entry["binpb"].resolve().parent.relative_to(TICKET))
        except ValueError:
            entry["folder"] = str(entry["binpb"].resolve().parent)
        print(f"{entry['id']}: reading the decoded CSVs", flush=True)
        runs.append(load_run(entry, stem, param_meta))
    mark_duplicates(runs)
    for run in runs:
        for r in run["rotations"]:
            if "same_as" in r:
                r["ticks"] = None
    baseline = runs_file.get("baseline") if runs_file.get("baseline") in {r["id"] for r in runs} else runs[0]["id"]
    data = {
        "generated": dt.datetime.now().strftime("%Y-%m-%d %H:%M"),
        "decoder": str(args.decoder),
        "baseline": baseline,
        "map": load_layout(),
        "agv": {"length_m": 157.5 * 0.0254, "width_m": 73.5 * 0.0254},
        "param_meta": param_meta,
        "phases": PHASES,
        "regimes": REGIMES,
        "runs": runs,
    }
    html = build_page(data)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(html)
    count = sum(len(r["rotations"]) for r in runs)
    print(f"wrote {args.output} ({len(html) / 1e6:.2f} MB): {len(runs)} runs, {count} rotations")


if __name__ == "__main__":
    main()
