# Specs: TY60SV-04030BB and TY130SV-30030BA

Sources: the nameplates (Brandon's photos, `images/brandon_*`) and Tongyi's selection manual
(`sources/…motor_section_p15-21.pdf`; printed page numbers below). Values marked *derived* are my arithmetic, not
Tongyi's figures.

## Electrical and performance

| | TY60SV-04030BB | TY130SV-30030BA | Source |
|---|---|---|---|
| Rated power | 400 W | 3000 W | nameplate, manual p.14 |
| Rated voltage | 48 VDC | 48 VDC | nameplate |
| Drive input range for this frame/power | 24/48/60/72/96/110/310/560 VDC variants | 48/60/72/96/110/310/560 VDC variants | manual p.14 |
| Rated current | 10.5 A | 72 A | nameplate |
| Rated torque | 1.27 N·m (table p.14 says 1.28) | 9.55 N·m (tables say 9.5) | nameplate, manual |
| Peak torque | 2.54 N·m, flat to ≈2600 rpm | ≈19 N·m, flat to ≈2500 rpm | torque curve, manual p.16 / p.18 |
| Rated speed | 3000 rpm | 3000 rpm | nameplate |
| Max speed (end of curve) | ≈3150 rpm | ≈3100 rpm | torque curve (read off the plot) |
| Torque constant | ≈0.12 N·m/A | ≈0.13 N·m/A | *derived*: rated torque ÷ rated current |
| Current at peak torque | ≈21 A | ≈145 A | *derived*: 2× rated, assuming torque scales linearly with current |
| Electrical input at rating | ≈504 W (≈79 % eff.) | ≈3456 W (≈87 % eff.) | *derived*: 48 V × rated A, **if** the nameplate A is DC-bus current |
| Encoder | B: Tamagawa-protocol multi-turn absolute | A: incremental magnetic | model code, manual p.13 |
| Holding brake | none | none | no `-Z` suffix; body length matches the no-brake variant |
| Torque constant Kt | 0.11 N·m/A | 0.13 N·m/A | per-model drawing |
| Back-EMF constant Ke | 7.5 ±10 % V/krpm | 8.5 ±10 % V/krpm | drawing (RMS or peak not stated) |
| Rotor inertia | 0.34 × 10⁻⁴ kg·m² | 17.3 × 10⁻⁴ kg·m² | drawing |
| Poles | 10 (5 pole pairs) | 10 (5 pole pairs) | drawing |
| Line-line resistance | 0.24 Ω ±10 % | 15 mΩ ±10 % | drawing |
| Line-line inductance | 0.73 mH ±20 % | 0.07 mH ±20 % | drawing |
| Electrical time constant | 3.04 ms | 4.6 ms | drawing |
| Winding / insulation | Y / class F | Y / class F | drawing |
| Rated current on the drawing | 11 A ±10 % (the firmware config uses 11) | 72 A ±10 % | drawing |
| Encoder model | SRMA34-M16S17BIT-SY-C-5V: 17-bit single-turn, 16-bit multi-turn, **battery-backed** | MJ40E2500N5: 2500 PPR incremental with U/V/W halls | drawing |
| Protection | IP54 excluding shaft | IP54 excluding shaft | drawing (the manual says IP65) |

Torque-speed curves (red line: peak/intermittent region 瞬时工作区域; blue line: continuous region 连续工作区域):

| TY60SV-04030 | TY130SV-30030 |
|---|---|
| ![](images/torque_speed_TY60SV-04030.png) | ![](images/torque_speed_TY130SV-30030.png) |

Shared series features (manual p.13): operating range −40 to 50 °C and IP65 (low-temperature to −50 °C,
high-temperature to 75 °C and IP67 are custom options). Certified to UL 1004-1/-6, EN IEC 60034-1 and EN IEC 61000-6-2.

## Mechanical

| | TY60SV-04030 (no brake) | TY130SV-30030 (no brake) |
|---|---|---|
| Flange | 60 mm square | 130 mm square |
| Pilot (spigot) diameter | Ø50 | Ø110 |
| Bolt circle | Ø70 ±0.1 | Ø145 ±0.1 |
| Mounting holes | 4 × Ø5.5 | 4 × Ø9 |
| Body length L | 99 mm (126 with brake) | 147 mm (175 with brake) |
| Catalog shaft SD × SL | Ø14 × 30 mm | Ø22 × 35 mm |
| **Shaft per nameplate suffix** | **16 / 7: custom? (see README)** | 35 / 22: matches catalog |
| Shaft end tap | M5 × 12 | M6 × 15 |
| Key KL × KW × KH | 16 × 5 × 5 | 25 × 6 × 6 |
| Weight | 1.25 kg | 7.6 kg |

The shaft tolerance is printed as SD −0.005/−0.015 on both drawings, which is roughly a g6 fit.

## Connectors (from the catalog drawings)

Leads are ≥600 mm on both motors.

| | TY60SV-04030 | TY130SV-30030 |
|---|---|---|
| Power (U/V/W/PE) | HX62007-4P housing, HX62007-PT terminals | LCA60-M97016-M housing, 99029-M terminals; U/V/W leave the motor through three cable glands (red/blue/yellow in Brandon's photo) |
| Encoder feedback | Molex 43025-1600 (Micro-Fit 3.0, 16-pin) with 43030-0001 terminals | same Molex 43025-1600 / 43030-0001 |
| Brake (if fitted) | Molex 39012025 / 45750-1111 | Molex 39012025 / 45750-1111 |

Pinouts from the per-model drawings (`sources/drawings/`). The encoder plug on both is Molex 43025-1608 with 43030-0005
terminals. Power leads on both are **yellow = U, blue = V, red = W**. Power cable: 3 × 1.5 mm² on the 60, 8 AWG on the 130.

| Pin | TY60SV (Tamagawa-protocol serial) | TY130SV (incremental + halls) |
|---|---|---|
| 1 | red: +5 V | blue: A+ |
| 2 | white: VB− (backup battery) | blue/black: A− |
| 3 | brown: VB+ (backup battery) | green: B+ |
| 4 | blue: SD+ | green/black: B− |
| 5 | black: GND | yellow: Z+ |
| 6 | yellow: SD− | yellow/black: Z− |
| 7 | — | brown: U+ (hall) |
| 9 | — | grey: V+ (hall) |
| 11 | — | white: W+ (hall) |
| 13 | — | red: +5 V |
| 14 | — | black: GND |

On the 130, pins 8, 10, 12, 15 and 16 aren't connected. On the 60, pins 7–16 aren't connected.

## Nameplate details

| | TY60SV-04030BB | TY130SV-30030BA |
|---|---|---|
| Full model as printed | TY60SV-04030BB-S99.16.7-DN45(045) | TY130SV-30030BA-S147.35.22(… (cut off) |
| Code / serial | RY-C-045 2510300035 | SN-C-000? 20251119003 (blurry) |
| Date implied by serial | 2025-10-30 | 2025-11-19 |
| Marks | CE | CE |

## Open questions

1. ~~Which axis are these?~~ Answered from the firmware: the 130 is traction and the 60 is steering, two of each
   ([vehicle_usage.md](vehicle_usage.md)).
2. Which drive model runs them? The firmware only says "TongYi" (CANopen, nodes 3–6 on `can1`). If it's an IxL-II,
   its manual has the encoder pinout and tuning parameters. The BOM's FD124S/FD164S may be the lift drives instead.
3. The 60 is a customer variant. In Tongyi's drawing archive, the trailing `(nnn)` is the drawing variant number, and `(000)` is
   standard (`TY60SV-04030BB-S99.30.14(000)`, a 30 × Ø14 shaft). Our nameplate says `S99.16.7-DN45(045)`, and variant 045
   isn't in the public archive. Ask Tongyi for drawing 045 before ordering a spare. `DN45` is still unexplained.
4. The steering encoder needs a backup battery (VB±) to keep its multi-turn count, and the firmware never homes the
   steering. Where is the battery (motor, cable or drive), and what happens when it runs flat?
5. The encoders give 10,000 counts/rev (130: 2500 PPR × 4) and 131,072 counts/rev (60: 17-bit), but the firmware assumes 65,536.
   The drives must be rescaling position. Confirm it, because traction odometry depends on it.
6. Is the nameplate current the DC-bus current or the RMS phase current? That changes the derived efficiency.
7. Neither motor has a holding brake, and the firmware has no brake control. The traction servos' zero-speed loop is the
   only hold. What happens on an e-stop, STO or drive fault? Check the schematic.
8. The configured top speed of 1000 mm/s is 3056 motor rpm, 2 % over the rating. The firmware sets no current limit, so
   whatever the drives are configured for is the only protection.
9. ~~Inertia, R, L and Ke aren't published.~~ They're on Tongyi's per-model drawings (table above). What's still
   unknown is whether Ke is RMS or peak, line-line.
