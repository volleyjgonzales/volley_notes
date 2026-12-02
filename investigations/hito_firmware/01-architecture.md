# 01. Architecture

How the repository is organized and how the program starts and runs. Markers (`[v]`, `[i]`, unmarked) are explained
in [README.md](README.md).

## Layers

| Folder | Role | Own code |
|---|---|---|
| `iPlat/` | Platform: event bus, timers, state-machine base, warnings, config, logging, CAN / serial / epoll I/O, and the whole gRPC and VDA order logic (`api/`, `src/api_*.cpp`). Holds `main.cpp`. | ~10k lines |
| `iElement/` | Drivers for specific device models. Headers grouped by kind; every `.cpp` is flat in `iElement/src`. | ~11k lines |
| `iNavMagDSII/` | Tape-following navigation for two steered wheels (`INavMagDS`). Two files. | ~3.5k lines |
| `GalaxyBattleShip/` | This vehicle: `Project` (state machine), `HardwarePtr` (every device instance), HMI, lift, RFID, audio. | ~12k lines |
| `protoc/api.proto` | The gRPC interface to `vdaAgent`. | |
| `config/` | Sample `iconfig.yaml`, `map.json` (a test map from another site), `api_config.json` (0 bytes). | |
| `libs/` | Prebuilt `libSDL2.a`, `libyaml-cpp.a`, `libudev_static.a`, no source. Build output also lands here. | |

Intended dependency direction: `GalaxyBattleShip` → `iNavMagDSII` / `iElement` → `iPlat`.

**Where the layering is broken:**

- `iPlat` calls functions that only the vehicle layer defines: `loadProject` (`iPlat/plat/iproject.h:66`, defined at
  `GalaxyBattleShip/project.cpp:3608`), `GetAgvObj`, `GetBusinessObj`, `GetSteerModule`, `GetMagSensorModule`,
  `GetRfidModule`, `GetNavObj`. `iPlat` therefore only links inside the final executable.
- The platform header `iplat_event.h` (lines 157-223) declares project-level signals and events.
- The VDA order logic, `iPlat/src/api_dispatcher.cpp` (1,357 lines), sits in the platform layer.
- `GalaxyBattleShip/project.h:27` includes `inav_mag_ds.h` directly and bypasses the `iNavFrame` interface.

### Subfolders of `iPlat`

| Subfolder | Contents |
|---|---|
| `plat/` | Core framework: `iplat`, events, timers, state machine, warnings, task types |
| `io_service/` | CAN, serial, TCP / UDP, digital I/O, epoll pools |
| `device/` | Abstract device interfaces: motor, magnetic sensor, RFID, battery, encoder, gyro |
| `file_service/` | `iYaml`, `iXml`, text and binary recorders, the spdlog wrapper |
| `itools/` | Maths, Modbus, `Global_<T>` |
| `support/` | `MessageBus` |
| `api/`, `src/api_*` | gRPC server and client, and the `ApiData` singleton |
| `authority/` | MAC-address licence check (result ignored, see [04-issues.md](04-issues.md)) |
| `gamepad/` | SDL2 gamepad |

### Code to skip when reading

Vendored: `iPlat/sdl2` (2.30.7), `iPlat/spdlog` (1.15.2), `iPlat/rapidjson` (1.1.0), `iPlat/yaml-cpp`, `iPlat/udev`
(systemd 249), `iPlat/src/tinyxml2.cpp` (6.2). Generated from `protoc/api.proto`: `iPlat/api/api.pb.h`,
`api.grpc.pb.h`, `iPlat/src/api.pb.cc`, `api.grpc.pb.cc` (about 54k lines). Whether Hito modified the vendored
libraries was not checked.

## Core abstractions

| Name | What it is |
|---|---|
| `iplat` (namespace) | `Init` and `Start`, plus globals such as `agv_id` and `init_position_info_over` |
| `IEvent`, `event_deque` | One global queue of heap-allocated events: mutex and condition variable, capacity 100, front or back insert (`iPlat/src/ievent.cpp:23-155`) |
| `IHsm` | A QEP-style hierarchical state machine; `Project` derives from it |
| `iTimer` | Software timers counted by a 1 ms tick; on expiry an event goes to the **front** of the queue (`iPlat/src/itimer.cpp:36-78`) |
| `RefreshInterface` | A `refresh()` hook run on RefreshThread when a semaphore is posted (`iPlat/src/irefresh.cpp:37-63`) |
| `MessageBus` | Publish / subscribe keyed by id, copy-on-write handler lists |
| `Global_<T>` | Mutex-protected global snapshot of a value, used for pose and speed |
| `ApiData` | Singleton holding everything the VDA layer knows: order, maps, errors, action states |
| `IPrj`, `iAgvFrame`, `iBusinessFrame` | Base classes for the vehicle project; hold the current task |
| `iNavFrame` | Navigation interface: `initNav`, `run_path`, `start`, `stop` |
| `ITask`, `IMainPath`, `IMainNode` | The internal form of an order: a deque of edges, each with two nodes |
| `IWarn` | Warning-code registry and the run-state word |
| `CanBus`, `CanDev` | Raw SocketCAN on `can0` and `can1`; handlers subscribe by CAN id |
| `SerialPort`, `imodbus` | Serial wrapper and a Modbus slave base (the HMI derives from it) |
| `digital_io` | I/O board access; the `INSTALL_IO_DEV` macro is `new` followed by `assert(loadIoParam)` |
| `multiplexing_io` | Two epoll pools, "low frequency" and "high frequency" |

Present but unused in this vehicle: `PosRecoder` (pointer stays `nullptr`), `entry_params` (`decode_params` is never
called), encoder and gyro classes, `RemoteRelease`, `TimeAuthTool`.

## Startup sequence

1. Static initializers create the two epoll descriptors (`iPlat/src/multiplexing_io.cpp:34-35`).
2. `main` calls `nice(-5)` and returns 1 if it fails, so the program must run as root (`iPlat/src/main.cpp:60-65`).
3. Log folders rotate, then `Logger::Init` (`main.cpp:27-68`).
4. `iplat::Init` (`iPlat/src/iplat.cpp:181-201`): registers signal handlers, sets up the event bus and the refresh
   semaphore, creates `IWARN`, then `CanBus`. `CanBus` opens and binds `can0` and `can1` and calls `exit(1)` if
   either fails.
5. `assert(loadProject())` (`main.cpp:71`, `GalaxyBattleShip/project.cpp:3608-3616`) `[v]`:
   - `new HMI`: opens the touchscreen's Modbus-TCP server on port 8000.
   - `GetAgvObj()` constructs `Project`; its constructor builds `HardwarePtr`, which instantiates every device.
   - `initAgv()`, `initBusiness()`, `initNav()`.
   - `new OneKeyCtrl`: opens UDP 8009.
6. `iplat::Start` (`iplat.cpp:234-261`): starts the gRPC thread, loads `map.json`, sets the CAN filters, starts the
   refresh, tick, I/O and gamepad threads. The main thread then becomes EventThread and never returns.

If a device's config fails to load, the loader writes defaults, returns false, and the surrounding `assert` aborts
the process. The next start then finds the defaults and proceeds.

## Runtime model

| Thread | Rate | Work |
|---|---|---|
| tick | `sleep_for(1ms)` loop | Advances software timers (`iplat.cpp:140-145`). Drifts slow under load. `[i]` |
| **EventThread** (main) | event-driven | Every state-machine handler. Timers: project 20 ms, navigation 20 ms, AGV 50 ms, motor remote frame 500 ms |
| RefreshThread | 50 ms | `Project::refresh`: I/O refresh, lamps, HMI data, **CAN flush to the wheel drives** (`project.cpp:551-600`) |
| HF_IO_Thread | `epoll_wait` | CAN, MCU serial, RFID |
| LF_IO_Thread | `epoll_wait` | HMI TCP, joystick TCP, battery, OneKey UDP |
| GamepadThread | 40 ms | SDL polling |
| gRPC pool | on demand | `Auth` and `Dispatcher` handlers |

No thread sets a priority or a real-time scheduling class. The only scheduling tweak is the process-wide `nice(-5)`.

**How components talk to each other:**

- Events through the global queue. Timer events jump the queue.
- `MessageBus` callbacks for CAN frames and event subscriptions.
- `Global_<T>` snapshots for pose (`IPose`) and speed (`ISpeed`).
- Direct reads and writes of `ApiData` and `HardwarePtr` fields from several threads, mostly without locks. See
  [04-issues.md](04-issues.md), item 12.

## Signals and shutdown

`SIGPIPE` and `SIGHUP` are ignored. `SIGINT`, `SIGILL`, `SIGABRT`, `SIGBUS`, `SIGFPE`, `SIGSEGV` and `SIGTERM` all go
to `exit_sig` (`iplat.cpp:79-102`), which logs the thread name and a backtrace and calls `exit(signo)`. `[v]`

There is no orderly shutdown: no stop is sent to the drives and no thread is joined. See
[04-issues.md](04-issues.md), item 7.

## Configuration

- **One file is live:** `./config/iconfig.yaml`, relative to the working directory. Every component opens and parses
  it separately.
- **Loading rewrites the file.** On a missing key the loader inserts the default and calls `conf.save()`, which
  rewrites the whole YAML.
- **`type:` and `class:` values are not read.** Which driver class handles a device is fixed at compile time in
  `GalaxyBattleShip/hardware_ptr.cpp:16-86` and by `#if LASER_TYPE == HINSON`. `[v]` Changing those strings in the
  YAML has no effect.
- **XML is legacy.** About 40 `*.xml` paths are still defined and some classes still have XML loaders, but none of
  those classes is instantiated. `[i]`
- **`config/api_config.json`** (`agv_id`, `map_id`) is read when the agent calls `Connect`, and rewritten when a map
  is enabled.
- **`config/map.json`** is an array of maps; it is read at start and replaced when the agent downloads a map.

## Logging

- spdlog writes to the console at info level and to `logs/log_<timestamp>.txt` at debug level, rotating at 50 MB
  with 4 files (`iPlat/file_service/logger.h:25-64`).
- At each start: `logs_2` is deleted, `logs_1` → `logs_2`, `logs_0` → `logs_1`, `logs` → `logs_0`, and a new `logs/`
  is created (`main.cpp:27-56`). That keeps four starts of history.
- `event_bus.log` records event-queue overflows.

## Adding a driver or a vehicle variant

- **New driver:** a class in `iElement` implementing a `iPlat/device/` interface, with a YAML `loadParam`. Construct
  it in `hardware_ptr.cpp`, then add it to `Project::refresh` and `Project::diagnosis`. `[i]`
- **New variant:** copy `GalaxyBattleShip/` and implement `loadProject` and the `GetXxxModule` hooks. `[i]`

The tree shows this copy-and-modify history: `GalaxyBattleShip/Readme.md` says the project was copied from one for
Geely, `protoc_compile.sh` points at `Russia_GalaxyBattleShip_roller_v3.0`, and unused Kinco, Phoenix, KJ-laser,
roller and "MiniMouse" code remains.

## Tests

None. There are no test files and no CTest setup.
