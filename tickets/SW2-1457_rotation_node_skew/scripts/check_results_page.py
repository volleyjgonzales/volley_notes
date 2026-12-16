#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.13"
# dependencies = ["pandas"]
# ///
"""Check the rotation results page against the decoder's output.

1. The data embedded in the page: every rotation's overshoot, front and back coast and phase durations must equal
   the decoder's <stem>_rotations.csv value exactly.
2. The numbers the page shows: the Overview table is rendered in headless Chrome and every turning time,
   overshoot and coast cell is compared with the CSV value formatted the same way.
3. The per-run ranges over rotate actions, printed beside telemetry_runbook.md section 10.

    uv run scripts/check_results_page.py [results/rotation_results.html] [--cache results/.cache]

Exits non-zero on any mismatch.
"""
import argparse
import json
import math
import re
import shutil
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

import pandas as pd

TICKET = Path(__file__).resolve().parent.parent
DURATIONS = ["rotating_duration", "creeping_onto_tape_duration", "settling_on_tape_duration",
             "settling_past_target_duration"]
EXACT = ["overshoot_angle_at_standstill", "front_turn_angle_after_zero_command",
         "back_turn_angle_after_zero_command", *DURATIONS]
RUNBOOK = {  # telemetry_runbook.md section 10
    "hito17_set1": ("7", "0.91° to 1.07°", "1.05° to 1.21°"),
    "hito17_set2": ("8", "0.93° to 1.07°", "0.89° to 1.25°"),
    "hito17_min_rate_3": ("10", "0.14° to 0.33° (mean 0.23°)", "0.22° to 0.40°"),
}


def page_data(html: str) -> dict:
    match = re.search(r'<script id="data" type="application/json">(.*?)</script>', html, re.S)
    return json.loads(match.group(1).replace("<\\/", "</"))


def same(a, b) -> bool:
    if a is None or (isinstance(a, float) and math.isnan(a)):
        return b is None or (isinstance(b, float) and math.isnan(b))
    return b is not None and not (isinstance(b, float) and math.isnan(b)) and float(a) == float(b)


def signed(v: float, digits: int, unit: str) -> str:
    s = f"{v:.{digits}f}"
    return ("+" + s if v > 0 and float(s) != 0 else s) + unit


class Table(HTMLParser):
    """Rows of <table id="overview-table"> as lists of cell text."""

    def __init__(self):
        super().__init__()
        self.inside = False
        self.rows, self.row, self.cell = [], None, None

    def handle_starttag(self, tag, attrs):
        if tag == "table" and dict(attrs).get("id") == "overview-table":
            self.inside = True
        elif self.inside and tag == "tr":
            self.row = []
        elif self.inside and tag in ("td", "th") and self.row is not None:
            self.cell = ""

    def handle_endtag(self, tag):
        if tag == "table" and self.inside:
            self.inside = False
        elif self.inside and tag in ("td", "th") and self.cell is not None:
            self.row.append(self.cell.strip())
            self.cell = None
        elif self.inside and tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell += data


def rendered_overview(page: Path) -> list[list[str]]:
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    if not chrome:
        sys.exit("headless Chrome not found; part 2 needs it")
    dom = subprocess.run([chrome, "--headless=new", "--disable-gpu", "--no-first-run", "--virtual-time-budget=8000",
                          "--dump-dom", page.resolve().as_uri() + "#tab=overview"],
                         capture_output=True, text=True, check=True).stdout
    table = Table()
    table.feed(dom)
    return [r for r in table.rows if r and r[0] != "Run"]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("page", nargs="?", type=Path, default=TICKET / "results" / "rotation_results.html")
    parser.add_argument("--cache", type=Path, default=TICKET / "results" / ".cache")
    args = parser.parse_args()
    data = page_data(args.page.read_text())
    failures = 0

    csv = {}
    print("1. Embedded data against the decoder's _rotations.csv (exact float equality)")
    for run in data["runs"]:
        found = list((args.cache / run["id"]).glob("*_rotations.csv"))
        table = pd.read_csv(found[0]).set_index("rotation_number")
        csv[run["id"]] = table
        compared = 0
        for r in run["rotations"]:
            row = table.loc[r["number"]]
            for column in EXACT:
                compared += 1
                if not same(row[column], r["summary"].get(column)):
                    failures += 1
                    print(f"   MISMATCH {run['id']} {r['number']} {column}: csv {row[column]} page {r['summary'].get(column)}")
        if len(table) != len(run["rotations"]):
            failures += 1
            print(f"   MISMATCH {run['id']}: csv has {len(table)} rotations, page {len(run['rotations'])}")
        print(f"   {run['id']}: {len(run['rotations'])} rotations, {compared} values, "
              f"{'all equal' if not failures else 'see above'}")

    print("\n2. Overview table as rendered in headless Chrome against the CSV, formatted the same way")
    rows = rendered_overview(args.page)
    cells = 0
    for cell in rows:
        run_id, number = cell[0], int(cell[1])
        row = csv[run_id].loc[number]
        turning = sum(row[c] for c in DURATIONS) / 1000.0
        expect = {
            6: f"{turning:.3f} s" if not math.isnan(turning) else "–",
            8: signed(row["front_turn_angle_after_zero_command"], 2, "°"),
            9: signed(row["back_turn_angle_after_zero_command"], 2, "°"),
        }
        ov = signed(row["overshoot_angle_at_standstill"], 2, "°")
        if row["rotation_source"] == "pre_turn" and row["turn_direction"] == 0:
            expect = {i: "–" for i in expect}  # a pre-turn that does not turn: the page shows no values
            ov = "–"
        for i, text in expect.items():
            cells += 1
            if cell[i] != text:
                failures += 1
                print(f"   MISMATCH {run_id} {number} column {i}: page '{cell[i]}' csv '{text}'")
        cells += 1
        if ov not in cell[7]:
            failures += 1
            print(f"   MISMATCH {run_id} {number} overshoot: page '{cell[7]}' csv '{ov}'")
    print(f"   {len(rows)} rows (shared rotations listed once), {cells} cells compared")

    print("\n3. Per-run ranges over rotate actions, beside telemetry_runbook.md section 10")
    print(f"   {'run':<20}{'rotate actions':>15}  {'overshoot (page data)':<30}{'runbook':<30}"
          f"{'coast, either wheel':<22}{'runbook':<18}")
    for run in data["runs"]:
        acts = [r for r in run["rotations"] if r["source"] == "rotate_action"]
        on_tape = [r for r in acts if str(r["summary"].get("are_both_on_tape_at_standstill")) == "True"]
        ov = [r["summary"]["overshoot_angle_at_standstill"] for r in on_tape]
        coast = [abs(r["summary"][c]) for r in on_tape
                 for c in ("front_turn_angle_after_zero_command", "back_turn_angle_after_zero_command")
                 if not any("stop request" in f["short"] for f in r["flags"])]
        book = RUNBOOK.get(run["id"], ("–", "–", "–"))
        missed = len(acts) - len(on_tape)
        count = f"{len(acts)}" + (f" ({missed} off tape)" if missed else "")
        print(f"   {run['id']:<20}{count:>15}  "
              f"{min(ov):.2f}° to {max(ov):.2f}° (mean {sum(ov) / len(ov):.2f}°)   {book[1]:<30}"
              f"{min(coast):.2f}° to {max(coast):.2f}°     {book[2]:<18}")
    print("   Coast leaves out hito17_min_rate_3 rotation 11, whose first zero command came from a stop request.")

    print(f"\n{'FAILED: ' + str(failures) + ' mismatches' if failures else 'OK: no mismatches'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
