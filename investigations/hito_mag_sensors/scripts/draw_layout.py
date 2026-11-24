"""Draw the Hito AGV, its four magnetic sensors and the tape, to scale, as one SVG.

Reuses the AGV-requirements figure toolkit (specs/agv_requirements/generator/svgkit.py)
for the design tokens and the AGV icon cues: white body, blue outline, orange front
bumper, blue chevron pointing forward, two slots at the rear.

Run from anywhere:
    python3 investigations/hito_mag_sensors/scripts/draw_layout.py

Writes investigations/hito_mag_sensors/figures/agv_mag_sensor_layout.svg.
Every dimension below is in millimetres and comes from a source named in the
README; the few that are approximations say so.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from figkit import (  # noqa: E402
    SVG, C, f, FIGURES,
    AGV_L, AGV_W, SENS_FB_X, SENS_LR_Y, CASTER_X, CASTER_Y, DRIVE_X, DRIVE_Y,
    SENS_LEN, SENS_DEPTH, PITCH, N_POINTS, HOLE_PITCH, HOLE_D, CASTER_D, DRIVE_WHEEL, RFID,
    TAPE_W_HITO as TAPE_W, SENSORS as SENS,
)
import figkit as fk

OUT = FIGURES / "agv_mag_sensor_layout.svg"

# ---------------- canvas ----------------
W, H = 1400, 1150
s = SVG(W, H, "Hito AGV magnetic sensors and tape, to scale",
        "Plan view from above. Coordinates are the AGV frame drawn at its centre: x forward, y left, z up (ROS REP 103).")



def units_badge(x, y, text="all dimensions in mm"):
    fk.units_badge(s, x, y, text)


# ================= panel A: plan view =================
S = 0.25                    # px per mm
CX, CY = 470.0, 395.0       # AGV centre on the canvas


def X(x):
    return CX + x * S


def Y(y):
    return CY - y * S



def label_bg(*a, **k):
    fk.label_bg(s, *a, **k)


def hdim(*a, **k):
    fk.hdim(s, *a, **k)


def vdim(*a, **k):
    fk.vdim(s, *a, **k)

s.text(28, 98, "A  Plan view, 1 px = 4 mm", size=14, weight=600, color=C["fg"])
units_badge(230, 98)

# tape: main path along x through the centreline, node tape along y through x = 0
tape_px = TAPE_W * S
s.line(X(-1700), Y(0), X(1720), Y(0), C["tape"], sw=tape_px, cap="butt")
s.line(X(0), Y(1080), X(0), Y(-1000), C["tape"], sw=tape_px, cap="butt")
s.text(X(1720), Y(0) - 8, "path tape", size=11.5, anchor="end", color=C["mutedfg"])
s.text(X(0) + 8, Y(1080) + 10, "node tape (layout assumed)", size=11.5, color=C["mutedfg"])

# body (drawn translucent so the tape and sensors underneath stay visible)
bx, by = X(-AGV_L / 2), Y(AGV_W / 2)
bw, bh = AGV_L * S, AGV_W * S
s.rect(bx, by, bw, bh, fill=C["card"], stroke=C["fg"], sw=2, rx=8, opacity=None, extra='fill-opacity="0.55"')
# icon cues: front bumper, rear slots, chevron
s.rect(bx + bw - 7, by + 4, 7, bh - 8, fill=C["accent"], rx=2)
for dy in (-0.35, 0.35):
    yy = CY + dy * bh / 2
    s.line(bx + 8, yy, bx + 22, yy, C["slate"], 2.5)
chx = X(560)
s.path(f"M {f(chx - 18)} {f(CY - 22)} L {f(chx + 22)} {f(CY)} L {f(chx - 18)} {f(CY + 22)} Z",
       color=C["fg"], fill=C["fg"], sw=1)
s.text(bx + bw - 14, by - 8, "front (assumed: no source marks it)", size=11.5, anchor="end", color=C["accent"])

# casters and drive wheels (approximate sizes, dimensioned centres)
for sx in (1, -1):
    for sy in (1, -1):
        cx, cy = X(sx * CASTER_X), Y(sy * CASTER_Y)
        s.circle(cx, cy, CASTER_D * S / 2, fill=C["muted"], stroke=C["slate"], sw=1.2)
        s.line(cx - 4, cy, cx + 4, cy, C["slate"], 1)
        s.line(cx, cy - 4, cx, cy + 4, C["slate"], 1)
for sx, sy in ((1, 1), (-1, -1)):
    wx, wy = X(sx * DRIVE_X), Y(sy * DRIVE_Y)
    wl, ww = DRIVE_WHEEL[0] * S, DRIVE_WHEEL[1] * S
    s.rect(wx - wl / 2, wy - ww / 2, wl, ww, fill=C["ink"], rx=3)
s.text(X(DRIVE_X), Y(DRIVE_Y) - 14, "drive (x +905, y +76.5)", size=10.5, anchor="middle", color=C["ink"], mono=True)
s.text(X(-DRIVE_X), Y(-DRIVE_Y) + 22, "drive (x -905, y -76.5)", size=10.5, anchor="middle", color=C["ink"], mono=True)
s.text(X(CASTER_X), Y(CASTER_Y) + 42, "caster (x ±1005, y ±590)", size=10.5, anchor="middle", color=C["slate"], mono=True)

# RFID reader at the centre
s.rect(X(0) - RFID * S / 2, Y(0) - RFID * S / 2, RFID * S, RFID * S, fill=C["card"], stroke=C["accent"], sw=1.6, rx=1)

# AGV coordinate frame at the centre: 300 mm arrows, x forward, y left
fk.frame_axes(s, X, Y)

# sensors: front/rear lie across the AGV, left/right lie along it
for name, x, y, orient in SENS:
    if orient == "across":
        w_, h_ = SENS_DEPTH * S, SENS_LEN * S
    else:
        w_, h_ = SENS_LEN * S, SENS_DEPTH * S
    s.rect(X(x) - w_ / 2, Y(y) - h_ / 2, w_, h_, fill=C["primary"], rx=1)
    if orient == "across":
        lx = X(x) + (-12 if x > 0 else 12)
        s.text(lx, Y(y) - 62, name, size=12, weight=600, color=C["primary"],
               anchor="end" if x > 0 else "start", mono=True)
    else:
        s.text(X(x) + 42, Y(y) + 4, name, size=12, weight=600, color=C["primary"], mono=True)

# magnifier on the left sensor, leading to panel B
s.circle(X(0), Y(SENS_LR_Y), 34, fill="none", stroke=C["accent"], sw=1.6)
s.text(X(0) - 40, Y(SENS_LR_Y) - 22, "B", size=15, weight=700, color=C["accent"], anchor="end")

# dimensions: bottom tiers (x) and left tiers (y)
bot = by + bh
hdim(X(-SENS_FB_X), X(0), bot + 26, "1227", ext_from=Y(0) + 26)
hdim(X(0), X(SENS_FB_X), bot + 26, "1227", ext_from=Y(0) + 26)
hdim(X(-CASTER_X), X(CASTER_X), bot + 52, "2010 (casters)", ext_from=bot + 2)
hdim(X(-AGV_L / 2), X(AGV_L / 2), bot + 78, "3003 overall", ext_from=bot + 2)
vdim(Y(SENS_LR_Y), Y(0), bx - 22, "747", ext_from=X(-60))
vdim(Y(0), Y(-SENS_LR_Y), bx - 22, "747", ext_from=X(-60))
vdim(Y(CASTER_Y), Y(-CASTER_Y), bx - 46, "1180 (casters)", ext_from=bx + 2)
vdim(Y(AGV_W / 2), Y(-AGV_W / 2), bx - 70, "1805 overall", ext_from=bx + 2)
s.scale_bar(X(-AGV_L / 2), bot + 112, metres=0.5, px_per_m=500 * S)

# ================= right column: key and coordinates =================
kx = 905
s.text(kx, 98, "Key", size=14, weight=600, color=C["fg"])
ky = 124


def key_row(draw, text):
    global ky
    draw(kx, ky)
    s.text(kx + 46, ky + 4, text, size=12.5, color=C["ink"])
    ky += 24


key_row(lambda x, y: s.rect(x, y - 1.5, 34, 4, fill=C["primary"], rx=1),
        "magnetic sensor, CNS-MGS-160N (193 × 20 mm face)")
key_row(lambda x, y: s.line(x, y, x + 34, y, C["tape"], sw=tape_px, cap="butt"),
        "magnetic tape, CNS-MS-30N (30 mm wide)")
key_row(lambda x, y: s.rect(x + 13, y - 4, 8, 8, fill=C["card"], stroke=C["accent"], sw=1.5),
        "RFID reader, RFID-1S (size approximate)")
key_row(lambda x, y: s.rect(x + 7, y - 5, 20, 10, fill=C["ink"], rx=2),
        "drive / steering wheel (size approximate)")
key_row(lambda x, y: s.circle(x + 17, y, 9, fill=C["muted"], stroke=C["slate"], sw=1.2),
        "support caster (size approximate)")
key_row(lambda x, y: s.rect(x + 27, y - 8, 7, 16, fill=C["accent"], rx=2),
        "front bumper (orientation assumed)")
key_row(lambda x, y: (s.line(x + 2, y, x + 32, y, C["red"], 2.4, arrow="red")),
        "AGV frame: +x forward, +y left, origin at centre")

ky += 14
s.text(kx, ky, "Sensor centres in the AGV frame (mm)", size=14, weight=600, color=C["fg"])
ky += 24
rows = [
    ("sensor", "CAN ID*", "MQTT field", "x", "y"),
    ("front", "0x021", "frontMagDias", "+1227", "0"),
    ("back", "0x022", "BackMagDias", "-1227", "0"),
    ("left", "0x023", "LeftMagDias", "0", "+747"),
    ("right", "0x024", "RightMagDias", "0", "-747"),
]
cols = [0, 62, 136, 262, 330]
for i, r in enumerate(rows):
    for c, v in zip(cols, r):
        s.text(kx + c, ky, v, size=12.5, mono=True,
               color=C["mutedfg"] if i == 0 else C["ink"], weight=600 if i == 0 else 400)
    if i == 0:
        s.line(kx, ky + 7, kx + 380, ky + 7, C["border"], 1)
    ky += 22

ky += 10
s.note(kx, ky, 460, [
    "Front/back bars read the path tape's sideways offset.",
    "Left/right bars read the node tape's position along",
    "the AGV, which is what sets the stop point at a node.",
    "Each bar reads ±75 mm; beyond that it loses the tape.",
], title="What each bar measures", size=12.5)

# ================= panel B: left sensor zoom =================
Z = 4.0                      # px per mm
PBY = 740                    # panel top
s.rect(20, PBY, W - 40, 320, fill="none", stroke=C["accent"], sw=1.6, rx=8)
s.text(40, PBY + 30, "B  Left sensor (circled B in panel A) over the node tape, 1 px = 0.25 mm",
       size=14, weight=600, color=C["accent"])
units_badge(640, PBY + 30)
# AGV frame direction in this panel (same orientation as panel A)
s.line(48, PBY + 290, 98, PBY + 290, C["red"], 2.4, arrow="red")
s.text(104, PBY + 294, "+x (mm)", size=12, weight=600, color=C["red"], mono=True)
s.text(48, PBY + 272, "AGV frame, as panel A", size=11, color=C["mutedfg"])

ZX, ZY = 600.0, PBY + 150      # sensor centre in panel B
s.raw(f'<line x1="{f(ZX)}" y1="{PBY + 48}" x2="{f(ZX)}" y2="{PBY + 300}" stroke="{C["tape"]}" '
      f'stroke-width="{f(TAPE_W * Z)}" opacity="0.4"/>')
s.text(ZX + TAPE_W * Z / 2 + 8, PBY + 296, "node tape, 30 mm wide", size=12, color=C["mutedfg"])

sl, sd = SENS_LEN * Z, SENS_DEPTH * Z
s.rect(ZX - sl / 2, ZY - sd / 2, sl, sd, fill=C["primary"], rx=4, opacity=0.18)
s.rect(ZX - sl / 2, ZY - sd / 2, sl, sd, fill="none", stroke=C["primary"], sw=2, rx=4)
for hx in (-HOLE_PITCH / 2, HOLE_PITCH / 2):
    s.circle(ZX + hx * Z, ZY - sd / 2 - 14, HOLE_D * Z / 2, fill=C["card"], stroke=C["slate"], sw=1.2)
s.text(ZX + HOLE_PITCH / 2 * Z + 14, ZY - sd / 2 - 9, "2 × Ø4.5 mm mounting holes, 150 mm apart",
       size=11, color=C["slate"])
for i in range(N_POINTS):
    px_mm = -PITCH * (N_POINTS - 1) / 2 + i * PITCH
    over = abs(px_mm) < TAPE_W / 2
    s.circle(ZX + px_mm * Z, ZY, 6, fill=C["accent"] if over else C["card"],
             stroke=C["accent"] if over else C["primary"], sw=1.5)
    s.text(ZX + px_mm * Z, ZY + sd / 2 + 16, f"S{i + 1}", size=10, anchor="middle",
           color=C["mutedfg"], mono=True)

# readout scale below the bar
ry = ZY + sd / 2 + 52
s.line(ZX - 75 * Z, ry, ZX + 75 * Z, ry, C["mutedfg"], 1.2)
for v in range(-75, 76, 25):
    s.line(ZX + v * Z, ry - 5, ZX + v * Z, ry + 5, C["mutedfg"], 1.2)
    s.text(ZX + v * Z, ry + 20, f"{v:+d}" if v else "0", size=11, anchor="middle", color=C["mutedfg"], mono=True)
s.text(ZX - 75 * Z - 12, ry + 4, "reading (mm)", size=11.5, anchor="end", color=C["mutedfg"])

hdim(ZX - sl / 2, ZX + sl / 2, ZY - sd / 2 - 46, "193 body")
hdim(ZX - 75 * Z, ZX + 75 * Z, ZY - sd / 2 - 30, "150 sensing span, 16 points, 10 pitch")
s.raw(f'<line x1="{f(ZX - sl / 2 - 16)}" y1="{f(ZY - sd / 2)}" x2="{f(ZX - sl / 2 - 16)}" y2="{f(ZY + sd / 2)}" '
      f'stroke="{C["mutedfg"]}" stroke-width="1" marker-start="url(#ah-mutedfg)" marker-end="url(#ah-mutedfg)"/>')
s.text(ZX - sl / 2 - 24, ZY + 4, "20", size=11.5, anchor="end", color=C["mutedfg"], mono=True)

s.note(1010, PBY + 130, 340, [
    "Orange points sit over the tape.",
    "Tape centred under the bar: reads 0 mm.",
    "Not confirmed: which end is S1, and",
    "whether a positive reading means +x.",
    "Height above floor: 10–50 mm (Hito",
    "sheet), 10–70 mm (Hinson manual).",
], size=11.5)
s.scale_bar(W - 330, PBY + 290, metres=0.05, px_per_m=1000 * Z, label="50 mm")

# ================= footer =================
s.lines(28, H - 58, [
    "Sources: Hito Wheel Locations.png (sensor, wheel and caster centres); Galaxy Battleship drawing-A4-20220813 (3003 × 1805);",
    "CNS-MGS-160N manual V1.6.6 p.7 (sensor body); TCC20-00-3M5T-IP54(v2) BOM (4 sensors, RFID-1S). Second drive wheel assumed point-symmetric.",
    "* CAN IDs: the debug note's CAN log prints them as 021–024 without a base; hex (0x021–0x024) is inferred from the candump-style 3-digit format.",
], size=11.5, color=C["mutedfg"], italic=True)

OUT.parent.mkdir(parents=True, exist_ok=True)
s.save(OUT)
print(OUT)
