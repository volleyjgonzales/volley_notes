# Hito AGV magnetic sensors

Background research (2026-11-17) for the debug note on Hito AGV 16 stopping about 50 mm short at tape nodes 13
and 15. It happens when the AGV drives backward with the VW lifted. Debug note:
<https://claude.ai/artifact/GNUSUG4fePAj2Z5hxybrSh> (shared with us, read-only). This folder records what Hito's
own documents say about the sensors, where they are, and what else the AGV senses. It does not settle the cause.

![Hito AGV magnetic sensors and tape, to scale](figures/agv_mag_sensor_layout.svg)

To regenerate the figures (this one and the node figure further down):

```bash
python3 investigations/hito_mag_sensors/scripts/draw_layout.py
```

```bash
python3 investigations/hito_mag_sensors/scripts/draw_intersection.py
```

Both scripts take their dimensions and drawing helpers from `scripts/figkit.py`. That module builds on
`specs/agv_requirements/generator/svgkit.py`, which supplies the colours and the AGV icon.

**Reading the figure:**
- Every number in it is in millimetres. Dimension lines show bare numbers; text labels say "mm".
- Positions use the AGV frame drawn at its centre: +x forward (red arrow), +y left (green arrow), z up, as in ROS
  REP 103.
- Panel B zooms in on the left sensor, circled "B" in panel A, at 16× the scale of panel A.

`sources/` holds the two images the figure is drawn from: `hito_wheel_locations.png` (from Drive) and
`cns-mgs-160n_manual_p7.png` (page 7 of the Hinson manual, rendered from the Drive PDF).
It also holds the manual itself, `cns-mgs-160n_manual_v1.6.6_google_translate.pdf` (75 pages, machine translated,
copied from Drive on 2026-12-02). The CAN frame layout from its section 7.2.4 is explained in
[../hito_firmware/08-navigation-control.html](../hito_firmware/08-navigation-control.html).

## The magnetic sensor

- **Model:** Hinson (Xingsong) CNS-MGS-160N. The BOM lists 4 of them, each on a TCC20-05-01 mounting board.
- **16 sensing points:** S1–S16 are inside each sensor bar, not on the tape. They are 10 mm apart and cover 150 mm.
- **Reading:** the tape centre's position along the bar, from −75 to +75 mm, to 1 mm. The bar can see up to 3 strips
  at once, and its status code changes from `02` (one strip) to `06` (two strips).
- **Body:** 193 mm long. The face toward the tape is 20 mm deep, and the side face is 44.5 mm tall. Two Ø4.5 mm
  mounting holes, 150 mm apart, are on a 3 mm flange.
- **Connection:** M12 connector. It talks RS232, RS485 (Modbus) or CANopen; on our AGV it uses CAN.
- **Mounting height above the tape:** 10–50 mm per Hito's sheet, 10–70 mm per the Hinson manual.
- **Tape:** CNS-MS-30N, a passive magnetic strip 30 mm wide and 1.2 mm thick. Hito uses North pole up; Volley's tape
  is South up.

## The magnetic tape

The tape is a passive, flexible magnet: a rubber-like strip with magnetic powder in it and double-sided adhesive on
the back. It has no power or electronics. Each sensor finds the tape's magnetic field and reports where along its
bar the field is centred.

**Hito's rules** (*Magnetic Strip Installation Requirements*, 2023):
- **Spec:** 30 mm wide, 1.2 mm thick, 25 m rolls.
- **Floor:** must be dry, clean and clear. Moisture, dust and oil weaken the adhesive.
- **Turns:** lay the tape in a gradual curve, not a sharp corner.
- **Protection:** cover the tape with wider protective tape so it doesn't wear, and so water and oil can't get into
  the adhesive. Avoid walking or driving on it where you can.
- **Interference:** keep other magnets away. Clean off iron filings, since they change the field. On large metal
  surfaces, turn the sensor's sensitivity down.
- **Joints:** leave less than 2 mm between pieces. A damaged patch shorter than 10 cm still works.

**Volley's procedure** (*Grid Tape Layout '24*):
1. Have the floor cleaned professionally.
2. Snap a laser line through two survey points, offset by half the tape width so the tape centre lands on the
   survey line.
3. Wipe the line with 99% isopropyl alcohol.
4. Lay the tape along the laser line about 600 mm at a time, in one continuous piece from node to node.
5. Put a 520 mm-radius turn circle at each intersection, made of 150 mm pieces.
6. Place RFID tags at each intersection using a template.
7. Cover the tape with 4" yellow protective tape and roll it down.

Hito gives no straightness tolerance. What limits it is the sensor: the tape centre has to stay within ±75 mm of
each bar's centre. Every millimetre of wander also shows up directly as a sideways error the AGV has to steer out,
so straightness matters even well inside that limit.

**Conflicts to resolve:**
- *Grid Tape Layout '24* says the tape is 2" (about 51 mm) wide. Hito's spec, and this folder's figure, use 30 mm.
- It also says the RFID reader is "only on the side of the AGV". The figure puts it at the centre, following the
  2025 wheel-location drawing.

## At a node: turn circle, RFID tag, cover tape

![One tape node as Volley lays it, to scale](figures/node_intersection.svg)

This section covers the last three steps of *Grid Tape Layout '24*. The figure follows that procedure: 2" (50.8 mm)
tape and 4" cover tape. The Hito AGV is drawn parked on the node so the sensors can be compared with the tape.

### The 520 mm turn circle

**How it's laid:**
1. Draw an X at the crossing.
2. Mark 520 mm out at 45° between the tape lines.
3. Swing a 520 mm string from the centre to draw the circle.
4. Lay tape along that line in 150 mm pieces, each one overlapping the last, and trim the outside corner.

Short straight pieces are needed because the tape won't bend sideways in its own plane. A circle of radius 520 mm
is 3267 mm around, so it takes 22 pieces of 148 mm (panel B). Each straight piece strays at most 5.3 mm from the
true arc. That is about a tenth of the tape's width, so to a sensor the polygon looks like a smooth circle.

**What it's for is unclear on this AGV.** The procedure doesn't say. A sensor would only follow the circle if it
sat 520 mm from the AGV's centre, and none does:
- When the AGV rotates in place on the node, the left and right sensors sweep a 747 mm radius and the front and
  back sensors a 1227 mm radius. Both pass outside the circle (panel A).
- It may date from an earlier vehicle or layout, but nothing in Drive says so. Ask whoever wrote the procedure.

**What it does do** is put extra tape where the AGV drives through:
- **Front and back sensors:** they meet the circle 520 mm either side of the node. There, and at the cross tape,
  they pass over tape lying along their length (points "a"), so many sensing points see field at once. The sensor
  can report up to 3 strips, but neither document says what offset it reports in that case. That makes it worth
  checking whether Hito's software trusts those readings.
- **Left and right sensors:** at 747 mm out, they never touch the circle. They cross the node tape cleanly at right
  angles (points "b"). That crossing is the measurement that sets the stop position, so the circle doesn't disturb
  it, at least when the AGV is near the centreline.

### RFID tags

**How they're placed:**
- One tag goes at each intersection, positioned with a template.
- The procedure warns that the reader only reads tags in some AGV orientations, and that tags close together can
  interfere with each other.
- Each tag is checked with a phone app ("NFC Tools") and then by driving the AGV to each node.

**Why the tag matters:** the tag gives the AGV the node's identity. The tape crossing gives the precise position.

**What's missing:** the template isn't in Drive, so the tag's position relative to the crossing is unknown. It's
drawn as "?" in the figure. The reader's position is also in doubt: the procedure says "only on the side of the
AGV", while the 2025 drawing shows it at the centre (open question 4).

### Yellow cover tape

**How it's laid:** 4" (101.6 mm) yellow tape centred over the 2" magnetic tape, which leaves 25.4 mm of cover on each
side. It's rolled down firmly. On the circle it goes on in 150 mm pieces that may overlap.

**Why:** Hito's rules call for it. It protects the magnetic tape from wear and keeps water and oil out of the
adhesive. Its yellow colour also marks the AGV path for people.

**Effect on sensing:** none expected. The cover isn't magnetic and adds well under a millimetre (panel C). The
sensor's working gap is 10–50 mm from the tape, set by how the sensor is mounted, so the cover makes no practical
difference to it.

## Where the four sensors are

All distances are in mm from the AGV centre.

| Sensor | CAN ID | MQTT field | x (forward) | y (left) | Bar lies | Reads |
|---|---|---|---|---|---|---|
| front | 0x021 | `frontMagDias` | +1227 | 0 | across the AGV | sideways offset from the path tape |
| back | 0x022 | `BackMagDias` | −1227 | 0 | across the AGV | sideways offset from the path tape |
| left | 0x023 | `LeftMagDias` | 0 | +747 | along the AGV | position of a crossing tape along the AGV |
| right | 0x024 | `RightMagDias` | 0 | −747 | along the AGV | position of a crossing tape along the AGV |

- **CAN IDs:** these are the IDs of the sensors' messages on the AGV's internal CAN bus. The debug note's log
  (`hito16_can_mag_20261116T224517Z.log`) prints them as `021`–`024` and never states the base. Hex is inferred
  from the zero-padded three-digit form, which is how candump prints 11-bit CAN IDs.
- **MQTT fields:** our code reads these values from Hito's MQTT metadata (`agvhito/topics/common_msg.hpp`). The
  touchscreen shows the same values as Nav-Front/Back/Left/Right.
- **Not confirmed:** which end of a bar is S1, and whether a positive reading means +x (or +y for the front and
  back bars).
- The debug note says the left sensor decides the stop when driving backward and the right sensor when driving
  forward.

**Other parts in the figure:**
- The AGV body is 3003 × 1805 mm.
- The support casters are at (±1005, ±590).
- The drive wheels are at (+905, +76.5) and (−905, −76.5). The drawing only dimensions the first; the second is
  assumed to mirror it through the centre.
- The RFID reader sits at the centre.

**Caveats:**
- The positions come from *Hito Wheel Locations.png*, titled "Simplified drawing request". It looks like a Volley
  sketch with Hito's numbers filled in, not a Hito engineering drawing.
- That drawing was last edited Sep 2025. Hito's V2 changes (Aug 2025 deck) moved the card reader 200 mm, so
  confirm the numbers for AGVs 16 and 17.
- No source says which end is the front. The figure shows the sketch's top end as the front.
- The node tape under the left and right sensors is drawn from how those sensors work. It is not a surveyed layout
  of nodes 13 and 15.
- Wheel, caster and RFID reader sizes are approximate. Only their centres are dimensioned.
- Hito has no CAD of the AGV in Drive. Hito declined to share it (per the *Open questions about our HITO AGV*
  doc). Volley's own `HITO Wheel Paths.SLDASM` (~200 MB) was not opened. The "AGV Bottom Layout Diagram" that Hito
  emailed is not in Drive.

## All feedback sensors on the AGV

These come from the manual and the v2 BOM.

### Navigation and positioning

| Sensor | Qty | Part / source | What it reports |
|---|---|---|---|
| Magnetic tape sensor | 4 | CNS-MGS-160N, BOM item 20 | Tape offset (±75 mm) and strip count |
| RFID card reader | 1, at the centre | Xingsong RFID-1S, BOM item 169 | Card number of the floor tag, which identifies the node |
| Drive and steering motor encoders | 2 steering-wheel units, each with a drive and a steering motor | Built into the steering-wheel units (manual §4.2.2) | Wheel speed and steering angle; the "speed following fault" alarm comes from these |
| Steering limit switches | Left and right on each steering-wheel unit | Built into the steering-wheel units | End stops for the steering angle |

### Safety

| Sensor | Qty | Part / source | What it reports |
|---|---|---|---|
| Laser scanner | 2 (front and rear) | KrJet KRG10, BOM item 16 | Protection, slow-stop and slow-down zone inputs plus a fault flag; 16 zone sets |
| Bumper strips | 2 long and 4 short | A452 strip, BOM items 46 and 52 | One "Edge Contact" input (alarm 2) |
| Emergency stop buttons | 4 | BOM item 213 | Emergency-stop input |

### Drive and power health

These are reported by the components themselves, not by separate sensors.

- **Servo drives** (FD124S ×2, FD164S ×2): motor current (F/B-Dev-R-C and T-C) and fault codes.
- **Battery BMS** (48 V 96 Ah pack): voltage, state of charge, temperature and communication status.
- **Wireless charging receiver** (DaoChong, 30–50 A): charge current and over-temperature.

### Lift: unclear

- The lift is hydraulic: a DC motor drives a pump, a solenoid valve and a flow divider into the cylinders.
- The touchscreen has a "Find Origin" button, and the maintenance checklist says to check the lift's "photoelectric
  sensors". So there is at least a home or limit sensor.
- Neither the BOM nor the manual names that part. The BOM lists only parts that have CAD models.

### Notes on the manual

The manual's QR-code text (camera, current angle, "position deviation" alarm) looks copied from Hito's
QR-navigation model. On our AGVs, the RFID reader and the magnetic sensors do that job.

## Sources (Google Drive)

| Document | Used for |
|---|---|
| [AGV Manual and Maintenance Guide V3.3.pdf](https://drive.google.com/file/d/1HiCbWFaDwyGk0XITAlormzaIr7-LPZef/view) | Nav values: printed p. 61 (PDF p. 66), §6.4.1 "Page3". Alarms: §6.4.6. Inputs: §6.4.4 |
| [AGV Manual and Maintenance Guide V3.4.docx](https://drive.google.com/file/d/1CNMOWxIpAE6TKLzAlh1p2PLdbp1Zib1y/view) | Same text as V3.3, §6.4.1; too large for the Drive connector, so not paginated |
| [Hito Wheel Locations.png](https://drive.google.com/file/d/1-5AnBLfI5nFP4wx5wHGp3OJ0uMxLpKEH/view) (Technical Documents › Drawings for Communication Purposes) | Sensor, caster and drive-wheel centres; copy in `sources/hito_wheel_locations.png` |
| [CNS-MGS-160N使用手册V1.6.6 (Magnetic Sensor) - Google Translate.pdf](https://drive.google.com/file/d/1cIlDd0ZhLgWJJZ3BQiLSRmMQ_vprqn3o/view) | Sensor dimensions (p. 7, copy in `sources/cns-mgs-160n_manual_p7.png`) and specs |
| [Magnetic Sensor Data Sheet.pdf](https://drive.google.com/file/d/1fGpKfW_GkdMNPiZoXRHxHTaN-TqRiI25/view) | Hito's one-page sensor sheet (16 points, 10–50 mm height) |
| [TCC20-00-3M5T-IP54(v2) BOM](https://docs.google.com/spreadsheets/d/1A36hTs6WaWtDOmp7UECsbbDZdTzXYTty69Yj92B3OBY/edit) | Part list and quantities |
| [Galaxy Battleship drawing-A4-20220813.pdf](https://drive.google.com/file/d/1PcIjwBvU55PvHUj8aiyMgbbXbP75Sa4N/view) | Outer dimensions 3003 × 1805 × 340 mm |
| [Magnetic Strip Installation Requirements.pdf](https://drive.google.com/file/d/1AiJ4MiWO5IlyyAbac6hc5ZedGK0GYvtG/view) (Hito, 2023) | Tape spec and Hito's installation rules |
| [Grid Tape Layout '24](https://docs.google.com/document/d/1sW4LwkGhCzGyy3z-IjhpkehFwO-chK1KRxYLTGzAB3o/edit) (Volley) | Volley's tape-laying procedure |
| [Open questions about our HITO AGV](https://docs.google.com/document/d/1-f9QazJdBslTbI2aDO92unMzsyN0E-SxV7ARornUhxY/edit) | Hito's refusal to share CAD; the sensors were moved onto the centreline |
| [Hito Dst Node Accuracy Investigation](https://docs.google.com/document/d/1AYT7-MjBx6Gnh8tBlbthG0vc3N93MiuDbKxVKfqYFs0/edit) (Aug 2026) | Earlier use of the four MagDias values |

## Open questions

1. Ask Hito for the electrical schematic or the controller's input/output list. It would show the lift sensors and
   any sensors missing from the mechanical BOM.
2. Confirm the V2 sensor positions on AGVs 16 and 17, and which end is the front. Either measure them or check
   `HITO Wheel Paths.SLDASM`.
3. Get the actual tape layout at nodes 13 and 15: where the crossing and marker strips are relative to the node
   centre.
4. Find out which tape is down at the garage: 30 mm (Hito spec) or 2" (*Grid Tape Layout '24*). Also find out
   where the RFID reader is on the V2 AGVs: at the centre or on the side.
