#!/usr/bin/env python3
"""Read or switch the lid logo light on the Lenovo Legion Pro 7 16IAX10H (83F5).

The logo is driven by the Lenovo "Spectrum" lighting protocol: a 960-byte HID feature report with
report id 7, sent over the keyboard's hidraw node (ITE 048d:c197). The opcodes come from Lenovo Legion
Toolkit (``LENOVO_SPECTRUM_OPERATION_TYPE``):

    get logo status   07 A5 C0 03          response byte 4: 1 = on, 0 = off
    set logo status   07 A6 C0 03 <0|1>

The "Lenovo Lighting" interface (048d:c193) carries the same report but answers the get with EPIPE,
so the keyboard interface is preferred. Needs root (hidraw nodes are root-only):

    sudo python3 -I legion_logo.py status
    sudo python3 -I legion_logo.py off
    sudo python3 -I legion_logo.py on --device /dev/hidraw4

The setting is not persistent across reboot; see ``legion-pro-7-16iax10h-ubuntu-fixes.md``.
"""

import argparse
import fcntl
import os
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from enum import IntEnum, StrEnum
from pathlib import Path
from types import TracebackType
from typing import Final, Self

ITE_VENDOR_ID: Final = 0x048D
KEYBOARD_PRODUCT_ID: Final = 0xC197
REPORT_ID: Final = 0x07
REPORT_LENGTH: Final = 960
SYSFS_HIDRAW: Final = Path("/sys/class/hidraw")

# Report descriptor fragments: "Report ID (7)" and "Report Count (959)".
_DESCRIPTOR_REPORT_ID: Final = b"\x85\x07"
_DESCRIPTOR_REPORT_COUNT: Final = b"\x96\xbf\x03"

_STATUS_OFFSET: Final = 4


class Opcode(IntEnum):
    """Spectrum operation types used here."""

    GET_LOGO_STATUS = 0xA5
    SET_LOGO_STATUS = 0xA6


class Command(StrEnum):
    STATUS = "status"
    ON = "on"
    OFF = "off"


class SpectrumError(RuntimeError):
    """The lighting device is missing, unreachable, or answered unexpectedly."""


def _hid_ioctl(number: int, size: int) -> int:
    """Build ``_IOC(_IOC_READ | _IOC_WRITE, 'H', number, size)`` from ``linux/hidraw.h``."""
    read_write = 0b11
    return (read_write << 30) | (size << 16) | (ord("H") << 8) | number


HIDIOCSFEATURE: Final = _hid_ioctl(0x06, REPORT_LENGTH)
HIDIOCGFEATURE: Final = _hid_ioctl(0x07, REPORT_LENGTH)


@dataclass(frozen=True, slots=True)
class HidrawNode:
    path: Path
    product_id: int | None = None

    def __str__(self) -> str:
        if self.product_id is None:
            return str(self.path)
        return f"{self.path} ({ITE_VENDOR_ID:04x}:{self.product_id:04x})"


def _parse_hid_id(uevent: str) -> tuple[int, int] | None:
    """Return ``(vendor, product)`` from a uevent's ``HID_ID=bus:vendor:product`` line."""
    for line in uevent.splitlines():
        key, _, value = line.partition("=")
        if key == "HID_ID":
            match value.split(":"):
                case [_, vendor, product]:
                    return int(vendor, 16), int(product, 16)
    return None


def _has_spectrum_report(descriptor: bytes) -> bool:
    return _DESCRIPTOR_REPORT_ID in descriptor and _DESCRIPTOR_REPORT_COUNT in descriptor


def find_spectrum_nodes(sysfs_root: Path = SYSFS_HIDRAW) -> list[HidrawNode]:
    """ITE hidraw nodes that expose the Spectrum report, keyboard interface first."""
    nodes: list[HidrawNode] = []
    for entry in sorted(sysfs_root.glob("hidraw*")):
        device = entry / "device"
        ids = _parse_hid_id((device / "uevent").read_text())
        if ids is None or ids[0] != ITE_VENDOR_ID:
            continue
        if _has_spectrum_report((device / "report_descriptor").read_bytes()):
            nodes.append(HidrawNode(Path("/dev") / entry.name, ids[1]))
    return sorted(nodes, key=lambda node: node.product_id != KEYBOARD_PRODUCT_ID)


def build_request(opcode: Opcode, *payload: int) -> bytes:
    """Build a zero-padded Spectrum feature report: id, opcode, size marker, tail marker, payload."""
    header = (REPORT_ID, opcode, 0xC0, 0x03)
    return bytes(header + payload).ljust(REPORT_LENGTH, b"\x00")


def parse_logo_status(response: bytes) -> bool:
    """Decode a GET_LOGO_STATUS response into on (True) / off (False)."""
    if len(response) <= _STATUS_OFFSET or response[:2] != bytes((REPORT_ID, Opcode.GET_LOGO_STATUS)):
        raise SpectrumError(f"unexpected logo status response: {response[:8].hex(' ')}")
    return response[_STATUS_OFFSET] == 1


class SpectrumDevice:
    """An open hidraw node speaking the Spectrum protocol; use as a context manager."""

    def __init__(self, node: HidrawNode) -> None:
        self.node = node
        self._fd: int | None = None

    def __enter__(self) -> Self:
        try:
            self._fd = os.open(self.node.path, os.O_RDWR)
        except PermissionError as error:
            raise SpectrumError(f"cannot open {self.node.path}: run as root") from error
        except OSError as error:
            raise SpectrumError(f"cannot open {self.node.path}: {error.strerror}") from error
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        traceback: TracebackType | None,
    ) -> None:
        if self._fd is not None:
            os.close(self._fd)
            self._fd = None

    @property
    def _descriptor(self) -> int:
        if self._fd is None:
            raise SpectrumError("device is not open")
        return self._fd

    def _set_feature(self, report: bytes) -> None:
        try:
            fcntl.ioctl(self._descriptor, HIDIOCSFEATURE, report)
        except OSError as error:
            raise SpectrumError(f"{self.node.path} rejected the request: {error.strerror}") from error

    def _get_feature(self) -> bytes:
        buffer = bytearray(REPORT_LENGTH)
        buffer[0] = REPORT_ID
        try:
            fcntl.ioctl(self._descriptor, HIDIOCGFEATURE, buffer)
        except OSError as error:
            raise SpectrumError(f"{self.node.path} sent no response: {error.strerror}") from error
        return bytes(buffer)

    def logo_is_on(self) -> bool:
        self._set_feature(build_request(Opcode.GET_LOGO_STATUS))
        return parse_logo_status(self._get_feature())

    def set_logo(self, *, on: bool) -> None:
        self._set_feature(build_request(Opcode.SET_LOGO_STATUS, int(on)))


def _parse_args(argv: Sequence[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0] if __doc__ else None)
    parser.add_argument(
        "command",
        nargs="?",
        type=Command,
        choices=list(Command),
        default=Command.STATUS,
        help="read the logo state (default) or switch it on/off",
    )
    parser.add_argument(
        "--device",
        type=Path,
        metavar="/dev/hidrawN",
        help="hidraw node to use instead of auto-detection",
    )
    return parser.parse_args(argv)


def run(command: Command, node: HidrawNode) -> bool:
    """Apply ``command`` to ``node`` and return the logo state read back afterwards."""
    with SpectrumDevice(node) as device:
        if command is not Command.STATUS:
            device.set_logo(on=command is Command.ON)
        return device.logo_is_on()


def select_node(device: Path | None) -> HidrawNode:
    """Return the node given on the command line, else the best auto-detected one."""
    if device is not None:
        return HidrawNode(device)
    if nodes := find_spectrum_nodes():
        return nodes[0]
    raise SpectrumError("no Lenovo Spectrum lighting device found")


def main(argv: Sequence[str] | None = None) -> int:
    """Run the command-line interface and return the process exit code."""
    args = _parse_args(argv)
    try:
        node = select_node(args.device)
        is_on = run(args.command, node)
    except SpectrumError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    print(f"{node}: logo is {'on' if is_on else 'off'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
