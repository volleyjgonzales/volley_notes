"""Draw one tape intersection (node) as laid by Volley's "Grid Tape Layout '24", to scale.

Panel A: plan view of the crossing tapes, the 520 mm turn circle, the yellow cover tape,
         and the Hito AGV parked on the node with its four sensors.
Panel B: close-up of the turn circle, laid as straight 150 mm pieces.
Panel C: cross-section of the tape stack under a sensor.

Run from anywhere:
    python3 investigations/hito_mag_sensors/scripts/draw_intersection.py

Writes investigations/hito_mag_sensors/figures/node_intersection.svg.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import figkit as fk  # noqa: E402
from figkit import (  # noqa: E402
    SVG, C, f, FIGURES,
    AGV_L, AGV_W, SENS_LEN, SENS_DEPTH, SENS_FB_X, SENS_LR_Y, SENSORS,
    TAPE_W_HITO, TAPE_W_VOLLEY, TAPE_T, COVER_W, TURN_R, TURN_PIECE, RFID,
)

OUT = FIGURES / "node_intersection.svg"
YELLOW = "#FACC15"
YELLOW_INK = "#A16207"

# turn circle as equal straight pieces of (at most) TURN_PIECE mm
N_PIECES = math.ceil(2 * math.pi * TURN_R / TURN_PIECE)          # 22
CHORD = 2 * TURN_R * math.sin(math.pi / N_PIECES)                 # 147.6 mm
SAGITTA = TURN_R * (1 - math.cos(math.pi / N_PIECES))             # 5.3 mm
# each piece runs past its chord end so the outside corners of neighbours meet
OVERLAP = TAPE_W_VOLLEY / 2 * math.tan(math.pi / N_PIECES)        # 3.7 mm


def extended(x1, y1, x2, y2, e=OVERLAP):
    L = math.hypot(x2 - x1, y2 - y1)
    ux, uy = (x2 - x1) / L, (y2 - y1) / L
    return x1 - ux * e, y1 - uy * e, x2 + ux * e, y2 + uy * e

W, H = 1400, 1220
s = SVG(W, H, "One tape node as Volley lays it, to scale",
        "Grid Tape Layout '24: crossing tapes, a 520 mm turn circle, RFID tag, yellow cover tape. "
        "Hito AGV parked on the node for reference.")

# ================= panel A: plan view =================
S = 1 / 4.0                  # px per mm
CX, CY = 480.0, 480.0


def X(x):
    return CX + x * S


def Y(y):
    return CY - y * S


s.text(28, 98, "A  Plan view, 1 px = 4 mm", size=14, weight=600, color=C["fg"])
fk.units_badge(s, 230, 98)

mag_px = TAPE_W_VOLLEY * S
cov_px = COVER_W * S


def tape_segment(x1, y1, x2, y2):
    s.line(X(x1), Y(y1), X(x2), Y(y2), C["tape"], sw=mag_px, cap="butt")


def cover_segment(x1, y1, x2, y2):
    s.raw(f'<line x1="{f(X(x1))}" y1="{f(Y(y1))}" x2="{f(X(x2))}" y2="{f(Y(y2))}" stroke="{YELLOW}" '
          f'stroke-width="{f(cov_px)}" stroke-linecap="butt" opacity="0.45"/>')


# crossing tapes (one continuous piece node to node), then the circle pieces
L_PATH, L_CROSS = 1650.0, 1300.0
tape_segment(-L_PATH, 0, L_PATH, 0)
tape_segment(0, -L_CROSS, 0, L_CROSS)
pts = [(TURN_R * math.cos(2 * math.pi * k / N_PIECES + math.pi / N_PIECES),
        TURN_R * math.sin(2 * math.pi * k / N_PIECES + math.pi / N_PIECES)) for k in range(N_PIECES)]
for k in range(N_PIECES):
    (x1, y1), (x2, y2) = pts[k], pts[(k + 1) % N_PIECES]
    tape_segment(*extended(x1, y1, x2, y2))
# yellow cover over everything
cover_segment(-L_PATH, 0, L_PATH, 0)
cover_segment(0, -L_CROSS, 0, L_CROSS)
for k in range(N_PIECES):
    (x1, y1), (x2, y2) = pts[k], pts[(k + 1) % N_PIECES]
    cover_segment(*extended(x1, y1, x2, y2, COVER_W / 2 * math.tan(math.pi / N_PIECES)))

# sharpie X at the centre and the four 45-degree radius marks
for a in (45, 135, 225, 315):
    r = math.radians(a)
    mx, my = TURN_R * math.cos(r), TURN_R * math.sin(r)
    s.line(X(mx) - 4, Y(my) - 4, X(mx) + 4, Y(my) + 4, C["ink"], 1.6)
    s.line(X(mx) - 4, Y(my) + 4, X(mx) + 4, Y(my) - 4, C["ink"], 1.6)
s.line(X(0) - 7, Y(0) - 7, X(0) + 7, Y(0) + 7, C["ink"], 2)
s.line(X(0) - 7, Y(0) + 7, X(0) + 7, Y(0) - 7, C["ink"], 2)

# AGV parked on the node: dashed outline, sensors, rotation sweep of each sensor pair
bx, by = X(-AGV_L / 2), Y(AGV_W / 2)
s.rect(bx, by, AGV_L * S, AGV_W * S, fill="none", stroke=C["fg"], sw=1.6, rx=6, dash="7 5")
s.rect(bx + AGV_L * S - 6, by + 4, 6, AGV_W * S - 8, fill=C["accent"], rx=2, opacity=0.8)
for r_, lab in ((SENS_LR_Y, "left/right sweep, r 747"), (SENS_FB_X, "front/back sweep, r 1227")):
    s.circle(X(0), Y(0), r_ * S, fill="none", stroke=C["primary"], sw=1.1, dash="2 5")
    ang = -38 if r_ < 1000 else -62
    s.text(X(0) + r_ * S * math.cos(math.radians(ang)) + 6, Y(0) - r_ * S * math.sin(math.radians(ang)) + 4,
           lab, size=11, color=C["primary"], mono=True)
for name, x, y, orient in SENSORS:
    w_, h_ = (SENS_DEPTH * S, SENS_LEN * S) if orient == "across" else (SENS_LEN * S, SENS_DEPTH * S)
    s.rect(X(x) - w_ / 2, Y(y) - h_ / 2, w_, h_, fill=C["primary"], rx=1)
    short = name.split()[0]
    if orient == "across":
        s.text(X(x) + (-10 if x > 0 else 10), Y(y) - 38, short, size=12, weight=600, color=C["primary"],
               anchor="end" if x > 0 else "start", mono=True)
    else:
        s.text(X(x) + 36, Y(y) + (-10 if y > 0 else 18), short, size=12, weight=600, color=C["primary"], mono=True)

# where the front/back bars run over tape lying along them while driving through
for xx in (-TURN_R, 0.0, TURN_R):
    s.circle(X(xx), Y(0), 6.5, fill="none", stroke=C["accent"], sw=2.2)
s.text(X(TURN_R) + 10, Y(0) + 26, "a", size=13, weight=700, color=C["accent"])
s.text(X(0) + 12, Y(0) + 26, "a", size=13, weight=700, color=C["accent"])
s.text(X(-TURN_R) - 18, Y(0) + 26, "a", size=13, weight=700, color=C["accent"])
# where the left/right bars cross the node tape at right angles
for yy in (SENS_LR_Y, -SENS_LR_Y):
    s.circle(X(0), Y(yy), 14, fill="none", stroke=C["green"], sw=2)
s.text(X(0) - 20, Y(SENS_LR_Y) - 10, "b", size=13, weight=700, color=C["green"], anchor="end")
s.text(X(0) - 20, Y(-SENS_LR_Y) + 18, "b", size=13, weight=700, color=C["green"], anchor="end")

# RFID tag: placed from a template that is not in Drive, so its position is unknown
tx, ty = X(260), Y(260)
s.rect(tx - RFID * S / 2, ty - RFID * S / 2, RFID * S, RFID * S, fill=C["card"], stroke=C["accent"], sw=1.6,
       dash="3 2")
s.text(tx, ty + 4, "?", size=12, weight=700, color=C["accent"], anchor="middle")

fk.frame_axes(s, X, Y, length=330, labels=False)
s.text(X(165), Y(0) - 12, "+x", size=12, weight=600, color=C["red"], anchor="middle", mono=True)
s.text(X(0) - 10, Y(330) + 4, "+y", size=12, weight=600, color=C["green"], anchor="end", mono=True)

# dimensions
fk.hdim(s, X(0), X(TURN_R), Y(-1180), "520", ext_from=Y(0) + 12)
fk.hdim(s, X(0), X(SENS_FB_X), Y(-1300), "1227", ext_from=Y(0) + 12)
fk.vdim(s, Y(SENS_LR_Y), Y(0), X(-1700), "747", ext_from=X(-60))
s.scale_bar(X(-1700), Y(-1300), metres=0.5, px_per_m=500 * S)

# ================= right column: key and notes =================
kx = 1000
s.text(kx, 98, "Key", size=14, weight=600, color=C["fg"])
ky = 124


def key_row(draw, text):
    global ky
    draw(kx, ky)
    s.text(kx + 46, ky + 4, text, size=12.5, color=C["ink"])
    ky += 24


key_row(lambda x, y: s.line(x, y, x + 34, y, C["tape"], sw=mag_px, cap="butt"), "magnetic tape, 2 in (50.8 mm) wide")
key_row(lambda x, y: s.raw(f'<line x1="{x}" y1="{y}" x2="{x + 34}" y2="{y}" stroke="{YELLOW}" '
                           f'stroke-width="{f(cov_px * 0.7)}" opacity="0.6"/>'),
        "yellow cover tape, 4 in (101.6 mm) wide")
key_row(lambda x, y: (s.line(x + 11, y - 6, x + 23, y + 6, C["ink"], 2), s.line(x + 11, y + 6, x + 23, y - 6, C["ink"], 2)),
        "sharpie marks: centre X, 45° radius marks")
key_row(lambda x, y: s.rect(x + 11, y - 6, 12, 12, fill=C["card"], stroke=C["accent"], sw=1.5, dash="3 2"),
        "RFID tag (template position unknown)")
key_row(lambda x, y: s.rect(x + 1, y - 7, 32, 14, fill="none", stroke=C["fg"], sw=1.4, dash="5 4"),
        "Hito AGV parked on the node")
key_row(lambda x, y: s.line(x, y, x + 34, y, C["primary"], 1.2, dash="2 5"),
        "path each sensor pair sweeps when rotating")

ky += 6
h = s.note(kx, ky, 380, [
    "Front/back bars pass over tape lying",
    "along their length (cross tape, circle",
    "sides). Most points see field at once;",
    "the reading's behaviour isn't documented.",
], title="a  Driving through along x", size=12, color=C["accent"])
ky += h + 12
h = s.note(kx, ky, 380, [
    "Left/right bars cross the node tape at",
    "right angles. This crossing is what",
    "gives the stop position.",
], title="b  The stop measurement", size=12, color=C["green"])
ky += h + 12
s.note(kx, ky, 380, [
    "No sensor passes over it: rotating in",
    "place, the bars sweep r 747 and r 1227.",
    "The procedure doesn't say what it's for.",
], title="The 520 mm circle and this AGV", size=12, color=C["primary"])

# ================= panel B: turn-circle pieces =================
PBY = 850
s.rect(20, PBY, 830, 330, fill="none", stroke=C["border"], sw=1.4, rx=8)
s.text(40, PBY + 30, "B  Turn circle laid as straight pieces, 1 px = 0.67 mm", size=14, weight=600, color=C["fg"])
fk.units_badge(s, 520, PBY + 30)
Z = 1.5
ccx, ccy = 435.0, PBY + 125 + TURN_R * Z      # circle centre sits below the panel; top of the circle shown


def P(ang_deg, r=TURN_R):
    a_ = math.radians(ang_deg)
    return ccx + r * Z * math.cos(a_), ccy - r * Z * math.sin(a_)


step = 360 / N_PIECES
angs = [90 + 1.5 * step - k * step for k in range(4)]     # left to right; middle piece is level
for k in range(3):
    (ax, ay), (bx2, by2) = P(angs[k]), P(angs[k + 1])
    ex = extended(ax, ay, bx2, by2, OVERLAP * Z)
    s.line(*ex, C["tape"], sw=TAPE_W_VOLLEY * Z, cap="butt")
    s.line(ax, ay, bx2, by2, "#E2E8F0", 1.2, cap="butt")
# the sharpie arc the pieces are centred on
x0, y0 = P(angs[0] + 3)
x1, y1 = P(angs[-1] - 3)
s.path(f"M {f(x0)} {f(y0)} A {f(TURN_R * Z)} {f(TURN_R * Z)} 0 0 1 {f(x1)} {f(y1)}", color=C["ink"], sw=1.3, dash="5 4")
for k in range(4):
    s.circle(*P(angs[k]), 4, fill=C["accent"])
# chord length and sagitta on the middle (level) piece
(m1x, m1y), (m2x, m2y) = P(angs[1]), P(angs[2])
fk.hdim(s, m1x, m2x, m1y - 62, f"{CHORD:.1f} piece")
tx_, ty_ = P(90)
s.line(tx_, ty_, tx_, m1y, C["accent"], 2.5)
s.line(tx_ + 4, (ty_ + m1y) / 2, tx_ + 150, PBY + 250, C["accent"], 1)
s.text(tx_ + 154, PBY + 254, f"{SAGITTA:.1f}: largest gap to the arc",
       size=11.5, color=C["accent"], mono=True)
s.lines(40, PBY + 284, [
    f"2π × 520 = {2 * math.pi * TURN_R:.0f} around, so {N_PIECES} pieces of {CHORD:.1f} (the procedure says 150). Each piece is centred",
    "on the sharpie arc (dashed); the next one overlaps it and the excess is trimmed so the outside corners meet.",
], size=11.5, color=C["mutedfg"])

# ================= panel C: cross-section =================
QX = 870
s.rect(QX, PBY, W - QX - 20, 330, fill="none", stroke=C["border"], sw=1.4, rx=8)
s.text(QX + 20, PBY + 30, "C  Cross-section, 1 px = 0.25 mm", size=14, weight=600, color=C["fg"])
fk.units_badge(s, QX + 290, PBY + 30)
V = 4.0
fx0, fx1 = QX + 30, W - 50
cxs = (fx0 + fx1) / 2
floor_y = PBY + 284
s.rect(fx0, floor_y, fx1 - fx0, 14, fill=C["muted"])
s.line(fx0, floor_y, fx1, floor_y, C["ink"], 1.4)
s.text(fx0 + 4, floor_y + 11, "floor", size=10.5, color=C["mutedfg"])
mt = TAPE_T * V
s.rect(cxs - TAPE_W_VOLLEY * V / 2, floor_y - mt, TAPE_W_VOLLEY * V, mt, fill=C["slate"])
s.rect(cxs - TAPE_W_HITO * V / 2, floor_y - mt - 3, TAPE_W_HITO * V, mt + 3, fill="none", stroke=C["red"], sw=1,
       dash="3 2")
ct = 0.2 * V
s.rect(cxs - COVER_W * V / 2, floor_y - mt - ct, COVER_W * V, ct, fill=YELLOW_INK)
band_lo, band_hi = floor_y - mt - 10 * V, floor_y - mt - 50 * V
s.rect(fx0 + 40, band_hi, fx1 - fx0 - 80, band_lo - band_hi, fill=C["primary"], opacity=0.08)
s.line(fx0 + 40, band_lo, fx1 - 40, band_lo, C["primary"], 1, dash="4 3")
s.line(fx0 + 40, band_hi, fx1 - 40, band_hi, C["primary"], 1, dash="4 3")
s.text(cxs, band_hi + 22, "the sensor face goes in this band:", size=11.5, color=C["primary"], anchor="middle")
s.text(cxs, band_hi + 38, "10–50 above the tape (Hito sheet)", size=11.5, color=C["primary"], anchor="middle")
fk.vdim(s, band_hi, floor_y - mt, fx1 - 10, "50")
fk.vdim(s, band_lo, floor_y - mt, cxs - 160, "10")
s.text(cxs, floor_y - mt - 12, "tape 50.8 × 1.2", size=11, color=C["slate"], anchor="middle", mono=True)
s.text(cxs + COVER_W * V / 2 - 2, floor_y - mt - 12, "cover 101.6", size=11, color=YELLOW_INK, anchor="end", mono=True)
s.lines(QX + 20, PBY + 312, [
    "Tape 1.2 thick; cover thickness not given (drawn 0.2). Red dashed: Hito's 30 tape.",
], size=11, color=C["mutedfg"])

# ================= footer =================
s.lines(28, H - 14, [
    "Sources: Grid Tape Layout '24 (Volley); Magnetic Strip Installation Requirements (Hito, 2023); Hito Wheel Locations.png; Hito Magnetic Sensor Data Sheet.",
], size=11.5, color=C["mutedfg"], italic=True)

FIGURES.mkdir(parents=True, exist_ok=True)
s.save(OUT)
print(OUT)
