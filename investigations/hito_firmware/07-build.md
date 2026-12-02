# 07. Building the firmware

How to build `GalaxyBattleShip_Qr` from what Hito delivered, the defect that breaks a first build, and where the
source and its remote stand. Verified on 2026-12-01 on an x86-64 Linux laptop.

## What was delivered

Hito's shared Drive folder ("Volley Automation") holds:

| Folder | Contents |
|---|---|
| `Source Code/volley-frame.tar` | A Docker image (3.9 GiB), **not** a source archive |
| `Source Code/Build/` | Copies of the build scripts, the toolchain tarball, gRPC porting notes, a Dockerfile, an Ubuntu ISO and VMware installer, deploy and debug notes (mostly Chinese) |
| `Firmware Folder/` | Every released binary, v0.6 to V2.2.5, and the firmware update guide |
| `vdaAgent/` | `vdaAgent_v1.9.2.zip`, `v1.9.3.zip`: built programs, no source |
| `Laser Adjustment/` | Hinson laser driver and instructions, KruiseeView tool |

The folder is readable without signing in to Google.

## The image

`volley-frame:v1.0.0` is Ubuntu 22.04 (amd64) with:

| Path in the image | What |
|---|---|
| `/wll/volley_galaxybattle_frameware` | The source, a git clone at `b2ad081` |
| `/opt/aarch64-linux-gnu` | ARM GNU toolchain 8.3-2019.03 (GCC 8.3.0), on `PATH` |
| `/home/michaelyuan998/libs/grpc_aarch64_linux` | Prebuilt gRPC 1.34.0 and protobuf 3.13.0 for aarch64 |
| `/wll/dockerfile` | The Dockerfile the image was built from |

CMake is 3.22.1. The image has no SSH client, no credentials and no git identity.

## Build steps

```bash
docker image load < volley-frame.tar
```

Start a container you can return to. With `--rm`, edits and build output are lost on exit.

```bash
docker run -it --name hito-build volley-frame:v1.0.0
```

Inside the container:

```bash
cd /wll/volley_galaxybattle_frameware && mkdir -p build && cd build
```

```bash
cmake .. ; cmake .. && make -j"$(nproc)"
```

`cmake` is run twice on purpose; see the next section. Output is `libs/GalaxyBattleShip_Qr`, a 22.6 MB AArch64
executable with debug info, built in about 25 seconds on 24 cores. To re-enter the container later:

```bash
docker start -ai hito-build
```

The built binary has not been run on a vehicle.

## The first-run CMake failure

In a clean build folder, the first `cmake ..` fails:

```
CMake Error at GalaxyBattleShip/CMakeLists.txt:20 (add_executable):
  Target "GalaxyBattleShip_Qr" links to target "Threads::Threads" but the target was not found.
```

**Cause:**

- `iPlat/CMakeLists.txt` calls `find_package(Threads REQUIRED)` and links `Threads::Threads` as `PUBLIC`. An imported
  target is visible only in the directory that found it and below.
- `GalaxyBattleShip` links `iPlat` from a sibling directory, where `Threads::Threads` does not exist.
- On a second run it works by accident. `GalaxyBattleShip/CMakeLists.txt` sets `protobuf_MODULE_COMPATIBLE TRUE`
  as a normal variable. With policy CMP0077 unset, protobuf's `option()` clears that variable on the first run and
  leaves it alone once the cache entry exists. Only then does protobuf's module-compatibility code run and call
  `find_package(Threads)` in that directory.

Hito's developers keep their build folder, so they never see the first-run failure.

**Fix:** one line in the top-level `CMakeLists.txt`, above `add_subdirectory(iElement)`:

```cmake
find_package(Threads REQUIRED)
```

With it, a single `cmake ..` configures and the build completes.

## Other build defects

- **Cross-compiler set after `project()`.** The top-level file sets `CMAKE_C_COMPILER`, `CMAKE_CXX_COMPILER` and
  `CMAKE_SYSTEM_NAME` after `project(HitoQrNav)`. CMake's compiler detection therefore reports the host GCC 11.4, and
  `CMakeCache.txt` records `/usr/bin/c++`. The generated makefiles still call the ARM compiler, so the output is
  correct, but the setup is fragile. A toolchain file is the proper fix.
- **Hardcoded paths.** `/home/michaelyuan998/libs/grpc_aarch64_linux` appears in four `CMakeLists.txt` files.
  `protoc_compile.sh` points at `~/code/Russia_GalaxyBattleShip_roller_v3.0`.
- **Output mixed with inputs.** Archives and the executable are written into `libs/`, beside the prebuilt
  libraries.
- **Do not use a Release build type.** `NDEBUG` would remove the `assert(...)` calls that perform initialization
  ([04-issues.md](04-issues.md), item 16).

## Do not run the `make*.sh` scripts as they are

`make.sh`, `make_release.sh` and `make_debug.sh` build, then SSH to hardcoded vehicle IPs with the root password in
plain text, run `killall -9 main`, and copy the new binary over. The IPs are Hito's and the image lacks `sshpass` and
`rsync`, so today they fail after the build step. They would be dangerous once pointed at our vehicles.

## Getting the source out of the image

```bash
cid=$(docker create --network none volley-frame:v1.0.0)
docker cp "$cid":/wll/volley_galaxybattle_frameware .
docker rm "$cid"
```

The copy includes `.git`. The local working clone is at `~/repos/hito/hito-galaxybattleship-firmware`.

## Git remote and access

Updated 2026-12-01, after Hito granted access and Volley created its own repository.

**Volley's repository (work here):**

| | |
|---|---|
| Remote | `git@gitee.com:volley-automation/hito-galaxybattleship-firmware.git`, private |
| Branches | `main` only |
| History | `9875076` vendor import of V2.2.5 (same files as Hito's `b2ad081`), `f880353` Hito's update of 2026-12-02 with the version set to V2.2.6, `6bba6ff` the merge of pull request !1 |
| Protection | Nobody can push to `main`. A pull request needs one approval and is merged by a repository administrator, as a merge commit. |
| Branch names | `<author initials>/<kebab-case-summary>`, for example `wll/driving-state-and-node-theta` |
| Commit messages | Conventional Commits, for example `feat(vda5050): ...` |

**Hito's repository (the source of vendor updates):**

| | |
|---|---|
| Remote | `git@gitee.com:fendou-wang-leilei/volley_galaxybattle_frameware.git`, a personal Gitee account |
| Branches | `master` only; no tags |
| History | `b2ad081` (2026-11-11) and `c0e2be1` (2026-12-02), both by `wangleilei` |
| Our access | Readable over SSH since 2026-12-01 |

The two histories share no commits, because the import's commit message was reworded. Hito's `c0e2be1` was brought
over by applying it on a branch from our `main` and opening a pull request.

Gitee is sometimes slow or unreachable from the US. Retry after a minute before assuming an access problem.

To check access to either remote:

```bash
git ls-remote git@gitee.com:volley-automation/hito-galaxybattleship-firmware.git
```

## Relation to `hito-devcontainer`

Dan's `VolleyAutomation/hito-devcontainer` (branch `dpa/initial-devcontainer`) builds an equivalent environment from
public sources. Its guessed versions match the vendor image: GCC 8.3-2019.03, gRPC 1.34.0, SDL2 2.30.7. Differences
to reconcile before building this source there:

- The vendor's CMake files expect gRPC at `/home/michaelyuan998/libs/grpc_aarch64_linux` and the toolchain at
  `/opt/aarch64-linux-gnu`; the devcontainer installs dependencies under `/opt/deps`.
- The source links prebuilt `libs/libyaml-cpp.a`, `libSDL2.a` and `libudev_static.a` from the repository, where the
  devcontainer builds yaml-cpp and SDL2 itself.
- `vdaAgent` is a Go program with no source delivered; neither environment builds it.
