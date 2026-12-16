# AGV servo motors (Tongyi TY60SV / TY130SV)

Two 48 V DC servo motors on the AGV, from the nameplate photos Brandon sent on 2026-12-08. Both are made by
**Tongyi** (苏州/上海同毅自动化技术有限公司, Suzhou/Shanghai Tongyi Automation, www.tyzdh.com.cn). Tongyi was spun
out of Tongji University's robotics lab in 2014 and makes AGV steering and differential drive wheels, low-voltage
servo drives and servo motors.

| | Small motor | Large motor |
|---|---|---|
| Nameplate model | `TY60SV-04030BB-S99.16.7-DN45(045)` | `TY130SV-30030BA-S147.35.22(…` (cut off in photo) |
| Catalog model | TY60SV-04030 B B (no brake) | TY130SV-30030 B A (no brake) |
| Rated power | 0.4 kW | 3.0 kW |
| Supply | 48 V DC | 48 V DC |
| Rated current (nameplate) | 10.5 A | 72 A |
| Rated torque | 1.27 N·m | 9.55 N·m |
| Peak torque (catalog curve) | 2.54 N·m (2×) | ≈19 N·m (2×) |
| Rated speed | 3000 rpm | 3000 rpm |
| Encoder | B: Tamagawa-protocol multi-turn absolute | A: incremental magnetic |
| Frame / weight | 60 mm square, 1.25 kg | 130 mm square, 7.6 kg |
| Role on the Hito (firmware) | **steering**, 2× (front and back wheel), 315:1 | **traction**, 2× (front and back wheel), 32:1, 200 mm wheel |

The full spec sheet, mounting dimensions, connectors and derived numbers are in [specs.md](specs.md). How the
firmware drives them (CAN nodes, control modes, gear ratios, limits, holding without brakes) is in
[vehicle_usage.md](vehicle_usage.md).

**Key points from the firmware:**
- The rated 3000 rpm traction speed is 0.982 m/s at the wheel, and the configured top speed (1000 mm/s) is 2 % over it.
- The firmware sets no current or speed clamp in the drives.
- With no motor brakes, a parked vehicle is held only by the traction servos' zero-speed loop.

## Reading the model number

From the manual's naming key (manual p.13, [image](images/manual_p13_naming_key.jpg)):

```
TY 130 SV - 300 30 - B A [-Z48]  -S147.35.22 ...
   │   │    │   │    │ │   │      └ custom suffix, not in the catalog key (see below)
   │   │    │   │    │ │   └ brake voltage: absent = no brake; Z24/Z48/Z60/Z72/Z96
   │   │    │   │    │ └ encoder: A incr. magnetic, B Tamagawa multi-turn abs., C Posital multi-turn abs.,
   │   │    │   │    │            D Hengstler mechanical multi-turn abs., E incr. optical, F resolver
   │   │    │   │    └ rated voltage: A 24, B 48, C 72, D 310 (220 VAC), E 560 (380 VAC), F 96, G 110, H 60 VDC
   │   │    │   └ rated speed ×100 rpm (30 = 3000 rpm)
   │   │    └ rated power ×10 W (300 = 3000 W, 040 = 400 W)
   │   └ SV servo motor (EX = explosion-proof)
   └ frame size, mm (40/60/65/80/90/110/130/180/220)
```

**The `-S…` suffix** isn't in the key, but the 130 motor's suffix matches its catalog dimensions exactly:
`S147.35.22` = body length L 147 mm, shaft length SL 35 mm, shaft diameter SD 22 mm. On the 60 motor, `S99` also
matches the catalog body length (99 mm). But `.16.7` doesn't match the catalog shaft (SL 30, SD 14), so the
small motor probably has a **custom short shaft** (16 × 7 mm?).

Tongyi's drawing archive confirms the scheme: files are named `TY60SV-04030BB-S99.30.14(000)`,
`TY130SV-30030BA-S147.35.22(000)` and so on, where the trailing `(nnn)` is the drawing variant number and `(000)` is standard.
Our 60 is **variant 045**, which isn't in the public archive. Ask Tongyi for drawing 045 before ordering a spare. `DN45`
is still unexplained.

## Folder contents

| Path | What |
|---|---|
| [index.html](index.html) | **Interactive page**: model-number decoder, spec comparison, torque/power curves with readout, to-scale flange drawing with overlay, photo lightbox, and a drop-in CAD viewer (STEP/IGES/BREP/STL, read locally, nothing embedded). Open it directly, or serve it (`agv-motors` in `.claude/launch.json`, port 8013) to use `?cad=cad/<file>` |
| [vehicle_usage.md](vehicle_usage.md) | How the Hito firmware uses each motor: roles, CANopen frames, kinematics, limits, braking, faults |
| [specs.md](specs.md) | Full specs, mechanical and connector data, torque curves, derived numbers, open questions |
| [cad/TY130SV-30030BA.step](cad/TY130SV-30030BA.step), [cad/TY60SV-04030BB.step](cad/TY60SV-04030BB.step) | Tongyi's 3D models (standard no-brake variants, SolidWorks 2023 STEP AP214), from the drawing archive. View them in `index.html` |
| [sources/drawings/](sources/drawings/) | Tongyi's per-model drawings: `TY130SV-30030BA-S147.35.22_000.pdf` (exact match to the nameplate up to the cut-off), `TY60SV-04030BB-S99.30.14_000.pdf` (standard variant) and `TY60SV-04030BB_1.27NM-C-005.pdf` (variant 005). These give Ke, Kt, inertia, R, L, poles, encoder model and full pinouts |
| [sources/tongyi_selection_manual_2025-10_motor_section_p15-21.pdf](sources/tongyi_selection_manual_2025-10_motor_section_p15-21.pdf) | Servo motor section of Tongyi's selection manual (PDF pages 15–21, printed pages 13–19), in Chinese |
| [images/brandon_TY60SV-04030BB_label.jpg](images/brandon_TY60SV-04030BB_label.jpg) | Brandon's nameplate photo, small motor |
| [images/brandon_TY130SV-30030BA_label.jpg](images/brandon_TY130SV-30030BA_label.jpg) | Brandon's nameplate photo, large motor |
| [images/manual_p13_naming_key.jpg](images/manual_p13_naming_key.jpg) | Model-number key and motor features |
| [images/manual_p14_sv_ratings_table.jpg](images/manual_p14_sv_ratings_table.jpg) | SV series ratings table (all frames) |
| [images/manual_p16_60_frame_drawing.jpg](images/manual_p16_60_frame_drawing.jpg) | 60 frame: dimension table, drawings, torque curves |
| [images/manual_p18_130_frame_drawing.jpg](images/manual_p18_130_frame_drawing.jpg) | 130 frame: dimension table, drawings, torque curves |
| [images/torque_speed_*.png](images/) | The two relevant torque-speed curves, cropped |

## Sources

- Tongyi download center: http://www.tyzdh.com.cn/download.html
- Full selection manual covering servo drives, servo motors and explosion-proof motors (28 pages, 29.7 MB, dated 2025-10, Chinese). Not
  committed, only its motor section is:
  http://www.tyzdh.com.cn/uploads/20251104/%E5%90%8C%E6%AF%85-%E4%BC%BA%E6%9C%8D%E9%A9%B1%E5%8A%A8%E5%99%A8_%E4%BC%BA%E6%9C%8D%E7%94%B5%E6%9C%BA_%E9%98%B2%E7%88%86%E4%BC%BA%E6%9C%8D%E7%94%B5%E6%9C%BA1959abf70717e6d0f7dcff8598030d7b.pdf
- Motor CAD drawings, partial set, 2023 (RAR, 167 MB, not downloaded):
  http://www.tyzdh.com.cn/uploads/20250206/%E5%90%8C%E6%AF%85%E7%94%B5%E6%9C%BA39abca147bd9e9f6b26856b168d446b9.rar
- IxL-II servo drive user manual (Tongyi's matching low-voltage drives, not downloaded):
  http://www.tyzdh.com.cn/uploads/20251104/1_IXL-II%E7%B3%BB%E5%88%97%E4%BC%BA%E6%9C%8D%E9%A9%B1%E5%8A%A8%E5%99%A8%E7%94%A8%E6%88%B7%E6%89%8B%E5%86%8C7.9-2025072518882e6b7c04a2dcbbc3e75a2e9da2e4.pdf
- Brandon's Slack DM, 2026-12-08 10:57 (two photos, no text)

No third-party datasheets for these part numbers turned up in web searches (2026-12-08). Tongyi's site is the
only source found.
