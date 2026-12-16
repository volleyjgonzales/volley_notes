# Hito AGV firmware (v2.2.5): code study

A study (2026-12-01) of the onboard control program for the Hito AGV, `GalaxyBattleShip_Qr`, from the source Hito
delivered under the source code agreement. It covers how the code is organized, how a VDA5050 order travels through
it, what it reports back, and the defects and risks found. It also records what was observed on AGV 16 and how to
build the source.

This is a reading of the code. Nothing here was run on a vehicle except the observations in
[06-on-robot-runtime.md](06-on-robot-runtime.md), which were read-only.

## Source studied

| | |
|---|---|
| Repository | `volley-automation/hito-galaxybattleship-firmware` on Gitee (private), local clone at `~/repos/hito/hito-galaxybattleship-firmware` |
| Remote | `git@gitee.com:volley-automation/hito-galaxybattleship-firmware.git`. `main` is protected: changes arrive by pull request with one approval (see [07-build.md](07-build.md)). |
| Commit studied | Hito's `b2ad081` "Volley V2.2.5 Init 2026.11.11". On our `main` the same files are commit `9875076`, with only the commit message reworded. |
| `main` since then | `f880353`, Hito's update of 2026-12-02 with the version set to V2.2.6, merged as `6bba6ff` (pull request !1) |
| Hito's own repository | `git@gitee.com:fendou-wang-leilei/volley_galaxybattle_frameware.git`, branch `master`. Readable by us since 2026-12-01. |
| Delivered as | A Docker image, `volley-frame.tar` → `volley-frame:v1.0.0`, in Hito's shared Drive folder |
| Language | C++17, about 40k lines of Hito's own code plus about 170k vendored or generated |
| Not included | `vdaAgent` (the VDA5050 MQTT bridge), the I/O microcontroller firmware, the config server, the audio program |

File references such as `iPlat/src/api_dispatcher.cpp:733` are relative to that repository root at `b2ad081`
(`9875076` on our `main`). Documents 01 to 07 were written against that commit.
[08-navigation-control.html](08-navigation-control.html) was read at `6bba6ff`. The merge changed `project.cpp`,
`project.h`, `api_data.h`, `api_client.cpp` and `api_dispatcher.cpp`, so line numbers in those files have moved on
`main`.

## Reading order

1. [01-architecture.md](01-architecture.md): layers, core abstractions, startup, threads and timers, configuration.
2. [02-order-flow.md](02-order-flow.md): an order from the gRPC call to CAN frames on the wheel drives.
3. [03-state-reporting.md](03-state-reporting.md): where each reported value comes from.
4. [04-issues.md](04-issues.md): defects and risks, ranked. Read the safety section before changing anything.
5. [05-exhibit-a-mapping.md](05-exhibit-a-mapping.md): the Exhibit A requirements mapped to the code.
6. [06-on-robot-runtime.md](06-on-robot-runtime.md): what runs on the vehicle, where, and how to check it.
7. [07-build.md](07-build.md): building from the vendor image, and the CMake defect that breaks a first build.
8. [08-navigation-control.html](08-navigation-control.html): an HTML page with two tabs, interactive figures and a
   symbol lookup; open it in a browser.
   - **Motion control:** the tape-following control law, the speed plan, rotation in place, stopping, and the likely
     reasons for the design. Read at `6bba6ff` (V2.2.6), except the sections on rotation and stopping, read at
     `63f9c37` (v2.3.0) on 2026-12-14.
   - **State estimation:** what pose the firmware stores, what it measures, what it assumes from the map, and what
     it reports. Read at `63f9c37` on 2026-12-14.

Document 08 is generated. Each tab has its own source file in `scripts/nav_page/`: `content.md` for Motion control
(with `rotation_stopping.md` pulled in by an include line) and `state_estimation.md` for State estimation. Edit
those files, then rebuild the page:

```bash
python3 investigations/hito_firmware/scripts/build_nav_html.py
```

The script needs `markdown-it-py`. The page's style, behaviour and figures are also in `scripts/nav_page/`. A line
`<!-- widget: name -->` in the text marks where a figure goes. The tabs are listed in `TABS` at the top of the
script.

## How this was produced, and how far to trust it

Five agents each read one slice of the code and reported with line references. Their main claims were then re-read
by hand. Each statement in these documents carries one of three levels of confidence:

- **`[v]` verified:** the cited lines were re-read by hand after the agent reported them.
- **`[i]` inferred:** a conclusion drawn from the code, such as "this input would crash the process". It needs a
  test.
- **Unmarked:** reported by an agent with line references, not independently re-read.

One agent claim was found to be wrong on re-reading and is corrected here: `OneKeyCtrl` is instantiated and live
(see [04-issues.md](04-issues.md), item 5).

## Main findings

- **The program is a single-threaded state machine with helpers.** One "EventThread" runs the vehicle state machine
  and the navigation on 20 ms timers. gRPC handlers, I/O and the CAN flush run on other threads and share state with
  little locking.
- **The VDA5050 behaviour we tested as missing is missing in the code.** Final-node heading is switched off, braking
  looks at one edge only, position is interpolated along the map line, and instant actions report FINISHED on
  receipt. See [05-exhibit-a-mapping.md](05-exhibit-a-mapping.md).
- **V2.2.6 changes two of those.** Node heading is switched back on, at every node and not only the last, and
  `driving` now follows measured wheel speed. Braking, position and instant actions are unchanged. V2.2.6 has not
  run on a vehicle. See [What V2.2.6 changes](05-exhibit-a-mapping.md#what-v226-changes).
- **Several safety-relevant behaviours are decided in software and can be switched off in software.** The I/O
  board's liveness check is stubbed to always pass, lasers can be masked three ways, and two unauthenticated network
  ports can change modes or drive the vehicle. Whether each is a hazard depends on wiring and firmware outside this
  repository.
- **The build works but is fragile.** The first `cmake` in a clean folder fails; a one-line fix is in
  [07-build.md](07-build.md).
- **There are no tests**, and Hito's git history is two commits.

## Open questions

- Do the wheel drives stop by themselves when commands stop arriving? The code sets no guard time.
- What does digital output 4 (`Estop_Disable_Out`) bypass in the safety circuit?
- What does the I/O microcontroller do to its outputs when the serial link to this program drops?
- Do commands on TCP 8003 act outside manual mode?
- Which firmware version is each vehicle running? AGV 16 ran v2.1.2 on 2026-11-12 and V2.2.4 on 2026-12-01. AGV 17
  was not checked.
- Why was Hito's own build of the V2.2.6 change taken off AGV 16? A file named `GalaxyBattleShip_Qr-v2.2.6-theta`
  was uploaded on 2026-12-01 and appears to have run for about three hours before V2.2.4 was put back. The logs do
  not say why.

## Handling

Hito's source is confidential under the agreement (section 3.2). These notes describe it and quote a few lines.
Keep that in mind before pushing this folder anywhere others can read it.
