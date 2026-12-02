# 06. On the vehicle

What runs on a Hito AGV, where it lives, and how to check it. Everything here was observed read-only on AGV 16
(`hito16`, `10.0.0.120`) on 2026-11-12 and 13, when it was running firmware **v2.1.2**, not the v2.2.5 source
studied in the other documents. Values may have changed since.

## Hardware and OS

| | |
|---|---|
| Board | Rockchip RK3568, 4 × ARM64, 2 GB RAM, no swap, 15 GB eMMC. Hostname `Ex5510`. |
| OS | Debian 10 (buster), kernel `4.19.232-rt104` (real-time patch), vendor-customized |
| Root filesystem | One ext4 partition, mounted `sync`. `/tmp` is tmpfs. |
| Access | SSH as `root` with a password only. The password is in Hito's firmware update guide in Drive. |

## Processes

| Process | Started by | Role |
|---|---|---|
| `./main` → `GalaxyBattleShip_Qr` | `/etc/rc.local` | The control program (this study) |
| `./Ex5510Audio` | `/etc/rc.local` | Plays the numbered `.wav` files in `/bin/main/audio` |
| `./Process_Check.sh` | `/etc/rc.local` | Watchdog loop: restarts `main` and `Ex5510Audio` if they are not running |
| `ConfigManager-Server` | `/etc/init.d/htagv_start_service` | Lets Hito's GUI tool edit config files |
| `vdaAgent_arm64` | `vdaAgent.service` (systemd, `Restart=always`, 120 s) | VDA5050 MQTT ↔ gRPC bridge |
| `adbd` | `usbdevice.service` | Android debug bridge, also on TCP 5555 |

`rc.local` runs `main` from `/bin/main` with output sent to `/dev/null`; the watchdog's output goes to
`/var/log/process_check.log`.

## Files

```
/bin/main/                      (also reachable as /root/main)
├── main -> GalaxyBattleShip_Qr           the running binary
├── GalaxyBattleShip_Qr-v*                older versions kept alongside
├── Ex5510Audio, ConfigManager-Server, PGV_Diagnosis, Process_Check.sh
├── config/                                the live configuration
│   ├── iconfig.yaml                       hardware, wiring, tuning (the file the program reads)
│   ├── map.json                           route maps, replaced by map download
│   ├── api_config.json                    agv_id and the enabled map id
│   └── *.xml                              legacy per-device files, not read by the program
├── config_yaml/, config_russia/, config_USParking/    other config sets, not loaded
├── audio/                                 1.wav … 25.wav
├── logs/, logs_0/, logs_1/, logs_2/       current and three previous starts
├── warn_notes.txt                         warning code table, written by the program
└── core                                   a core dump from ./main, when one exists
/root/vdaAgent/
├── vdaAgent_arm64
├── config.yaml                            MQTT broker, serial number, gRPC addresses, map URL
└── logs/                                  daily, gzipped
```

## Network ports

| Port | Bound to | Owner | Purpose | Code |
|---|---|---|---|---|
| TCP 50051 | localhost | `main` | gRPC `Auth` and `Dispatcher` | `iPlat/src/iplat.cpp:204` |
| TCP 50052 | localhost | `vdaAgent` | gRPC `RCS` | not in this repo |
| TCP 8000 | all | `main` | Touchscreen Modbus-TCP server | `GalaxyBattleShip/hmi_kinco.cpp:308` |
| TCP 8003 | all | `main` | Joystick app | `iElement/src/app_joystick.cpp:37` |
| UDP 8009 | all | `main` | `OneKeyCtrl` power commands | `GalaxyBattleShip/OneKeyCtrl.cpp:52` |
| UDP 8013 | all | `main` | Audio requests to `Ex5510Audio` | `GalaxyBattleShip/local_audio_player.cpp:59` |
| UDP 8014 | all | `Ex5510Audio` | Audio requests in | not in this repo |
| TCP 8002 | all | `ConfigManager-Server` | Config editing | not in this repo |
| TCP 5555 | all | `adbd` | Android debug bridge | |
| TCP 22 | all | `sshd` | | |

Ports 8000, 8003 and 8009 accept commands without authentication. See [04-issues.md](04-issues.md), items 2, 3
and 5.

## Network interfaces

| Interface | Address | Use |
|---|---|---|
| `enp1s0` | `10.0.0.120/24` | Plant network |
| `eth0` | `192.168.127.11/24` | On-board devices |
| `can0` | | Four tape sensors (nodes 0x33 to 0x36), I/O expansion board (node 1) |
| `can1` | | Front wheel drive (nodes 3, 4), back wheel drive (nodes 5, 6) |

## Serial ports

| Port | Device |
|---|---|
| `/dev/ttyS0` @ 115200 | Ex5510 I/O microcontroller ("board 0") |
| `/dev/ttyS3` @ 115200 | Hinson RFID reader |
| `/dev/ttyS4` @ 115200 | Lamp strip |
| `/dev/ttyS5` @ 9600 | Battery (JuYun A5) |

## Digital I/O (board 0)

| Input | Function | Output | Function |
|---|---|---|---|
| 1 | Super-start button | 1 | Reset button light |
| 2 | Start / stop button | 4 | E-stop disable (`Estop_Disable_Out`) |
| 3 | E-stop (inverted) | 5–8 | Rear laser zone select |
| 4 | Safety bumper | 9, 10 | Lift up / down |
| 5 | Reset button | 13–16 | Front laser zone select |
| 7 | Manual / auto switch | | |
| 9, 10 | Lift up / down limit | | |
| 11, 12, 13 | Rear laser slow / stop / protective (inverted) | | |
| 14, 15, 16 | Front laser slow / stop / protective (inverted) | | |

The joystick's six inputs are on board 1 (the CAN expansion board), inputs 1 to 6.

## Identity

The vehicle is known by four different identifiers. Keep them straight when reading logs:

| Where | Value |
|---|---|
| `iconfig.yaml` `IAGV.AgvID`, `api_config.json` `agv_id` | 16 |
| Legacy `iAgv.xml`, `vda5050_mqtt.json` | 135 |
| `vdaAgent` `core.serialNumber` (what the fleet manager sees) | `AGV-1` |
| SSH alias | `hito16` |

## Is the firmware running?

A healthy vehicle has all of these:

1. Processes `./main`, `./Ex5510Audio` and `/bin/bash ./Process_Check.sh`.
2. `main` listening on TCP 8000, 8003 and localhost 50051.
3. The newest file in `/bin/main/logs/` growing; `main` logs `Push state` about every 2 s.
4. No `connection refused` to `[::1]:50051` in `journalctl -u vdaAgent`.

One read-only check:

```bash
ssh hito16 'pgrep -ax "main|Ex5510Audio" ; pgrep -af Process_Check ; ss -tln | grep -E ":(8000|8003|50051) " ; tail -n 1 "$(ls -t /bin/main/logs/*.txt | head -1)"'
```

`ConfigManager-Server` and `vdaAgent` run independently, so their presence does not show that `main` is up.

## Observed incident, 2026-11-13 00:21 (vehicle time)

`main` received SIGTERM, logged a backtrace from `exit_sig`, and two worker threads then raised SIGSEGV during
shutdown. `Ex5510Audio` and `Process_Check.sh` were gone as well, so nothing restarted it, and `vdaAgent` logged a
connection error every second. A second root SSH session had opened 54 seconds earlier. That is consistent with a
manual firmware swap following Hito's update guide, which kills the watchdog and `main` before copying a new binary.
Who stopped it was not confirmed.

## Reaching the vehicles

- `ssh hito16` and `ssh hito17` resolve to `10.0.0.120` and `10.0.0.121` through `~/.ssh/config`.
- They are reachable only from the plant network. The vehicles are not on the tailnet, and the laptop does not
  accept subnet routes, so Tailscale alone does not reach them.
- To avoid retyping the password, add `ControlMaster auto`, `ControlPath ~/.ssh/cm-%r@%h:%p` and
  `ControlPersist 8h` to the host entry. This stores nothing on the vehicle.
