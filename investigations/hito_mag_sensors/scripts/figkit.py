"""Shared dimensions and drawing helpers for the hito_mag_sensors figures.

Builds on the AGV-requirements toolkit (specs/agv_requirements/generator/svgkit.py)
for the design tokens and primitives. Every dimension is in millimetres and comes
from a source named in the folder README; approximations say so.
"""
import sys
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
FIGURES = HERE.parent / "figures"
sys.path.insert(0, str(REPO / "specs" / "agv_requirements" / "generator"))
from svgkit import SVG, C, SANS, MONO, f  # noqa: E402,F401  (re-exported)

# ---------------- AGV and sensor (mm) ----------------
AGV_L, AGV_W = 3003.0, 1805.0          # Galaxy Battleship drawing-A4-20220813
SENS_FB_X = 1227.0                     # Hito Wheel Locations.png, item 3
SENS_LR_Y = 747.0                      # Hito Wheel Locations.png, item 4
CASTER_X, CASTER_Y = 1005.0, 590.0     # item 1
DRIVE_X, DRIVE_Y = 905.0, 76.5         # item 2 (second wheel assumed point-symmetric)
SENS_LEN, SENS_DEPTH = 193.0, 20.0     # CNS-MGS-160N: 193 long, 20 deep sensing face
PITCH, N_POINTS = 10.0, 16             # 16 sensing points, 10 mm apart -> 150 mm span
SENS_SPAN = PITCH * (N_POINTS - 1)     # 150
HOLE_PITCH, HOLE_D = 150.0, 4.5

# ---------------- tape (mm) ----------------
TAPE_W_HITO = 30.0                     # CNS-MS-30N, Hito's spec: 30 wide, 1.2 thick
TAPE_T = 1.2
INCH = 25.4
TAPE_W_VOLLEY = 2 * INCH               # Grid Tape Layout '24: mag tape "currently 2 in wide"
COVER_W = 4 * INCH                     # Grid Tape Layout '24: yellow protective tape, 4 in
TURN_R = 520.0                         # Grid Tape Layout '24: turn circle radius 20.5 in / 520 mm
TURN_PIECE = 150.0                     # Grid Tape Layout '24: turn circle laid in 6 in / 150 mm pieces

# ---------------- approximations (not dimensioned in any source) ----------------
CASTER_D = 200.0
DRIVE_WHEEL = (200.0, 80.0)            # length x width of the tyre footprint
RFID = 60.0

SENSORS = [  # (label, x, y, bar orientation)
    ("front 0x021", SENS_FB_X, 0.0, "across"),
    ("back 0x022", -SENS_FB_X, 0.0, "across"),
    ("left 0x023", 0.0, SENS_LR_Y, "along"),
    ("right 0x024", 0.0, -SENS_LR_Y, "along"),
]


# ---------------- helpers (all take the SVG first) ----------------
def units_badge(s, x, y, text="all dimensions in mm"):
    w = len(text) * 6.9 + 20
    s.rect(x, y - 15, w, 22, fill=C["accent"], rx=11, opacity=0.12)
    s.rect(x, y - 15, w, 22, fill="none", stroke=C["accent"], rx=11, sw=1)
    s.text(x + w / 2, y + 0.5, text, size=11.5, color=C["accent"], weight=600, anchor="middle", mono=True)


def rtext(s, x, y, t, size=11.5, color=None, anchor="middle", weight=400, mono=True):
    """Text rotated -90 degrees (reads bottom to top)."""
    fam = MONO if mono else SANS
    s.raw(f'<text transform="rotate(-90 {f(x)} {f(y)})" x="{f(x)}" y="{f(y)}" font-family="{fam}" '
          f'font-size="{size}" font-weight="{weight}" fill="{color or C["mutedfg"]}" '
          f'text-anchor="{anchor}">{escape(t)}</text>')


def label_bg(s, x, y, t, size=11.5, color=None, anchor="middle", w=None):
    w = w or len(t) * size * 0.62 + 8
    x0 = x - w / 2 if anchor == "middle" else (x - 4 if anchor == "start" else x - w + 4)
    s.rect(x0, y - size, w, size + 5, fill=C["card"])
    s.text(x, y, t, size=size, color=color or C["mutedfg"], anchor=anchor, mono=True)


def hdim(s, x1, x2, y, t, ext_from=None, color=None):
    """Horizontal dimension between canvas x1 and x2 at canvas y."""
    color = color or C["mutedfg"]
    for xe in (x1, x2):
        if ext_from is not None:
            s.line(xe, ext_from, xe, y + 4, color, 0.8, dash="2 3")
    s.raw(f'<line x1="{f(x1)}" y1="{f(y)}" x2="{f(x2)}" y2="{f(y)}" stroke="{color}" stroke-width="1" '
          f'marker-start="url(#ah-mutedfg)" marker-end="url(#ah-mutedfg)"/>')
    label_bg(s, (x1 + x2) / 2, y + 4, t, color=color)


def vdim(s, y1, y2, x, t, ext_from=None, color=None):
    """Vertical dimension between canvas y1 and y2 at canvas x."""
    color = color or C["mutedfg"]
    for ye in (y1, y2):
        if ext_from is not None:
            s.line(ext_from, ye, x - 4, ye, color, 0.8, dash="2 3")
    s.raw(f'<line x1="{f(x)}" y1="{f(y1)}" x2="{f(x)}" y2="{f(y2)}" stroke="{color}" stroke-width="1" '
          f'marker-start="url(#ah-mutedfg)" marker-end="url(#ah-mutedfg)"/>')
    w = len(t) * 11.5 * 0.62 + 8
    s.rect(x - 8, (y1 + y2) / 2 - w / 2, 16, w, fill=C["card"])
    rtext(s, x + 4, (y1 + y2) / 2, t)


def frame_axes(s, X, Y, length=300.0, labels=True):
    """AGV frame at (0, 0): red +x forward, green +y left."""
    s.line(X(0), Y(0), X(length), Y(0), C["red"], 2.4, arrow="red")
    s.line(X(0), Y(0), X(0), Y(length), C["green"], 2.4, arrow="green")
    s.circle(X(0), Y(0), 3.5, fill=C["ink"])
    if labels:
        s.text(X(length / 2), Y(0) + 22, "+x (mm)", size=12, weight=600, color=C["red"], anchor="middle", mono=True)
        s.text(X(0) - 8, Y(length) - 4, "+y (mm)", size=12, weight=600, color=C["green"], anchor="end", mono=True)
        s.text(X(0) - 8, Y(0) + 20, "(0, 0)", size=11.5, color=C["ink"], anchor="end", mono=True)
