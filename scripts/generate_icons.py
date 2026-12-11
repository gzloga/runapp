"""Generate crisp PNG PWA / iOS touch icons using Python stdlib only."""
from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path


def write_png(path: Path, size: int, pixels: bytearray) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", crc)

    raw = bytearray()
    stride = size * 4
    for y in range(size):
        raw.append(0)  # filter type 0
        raw.extend(pixels[y * stride : (y + 1) * stride])

    ihdr = struct.pack("!IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


def blend(bg: tuple[int, int, int], fg: tuple[int, int, int], alpha: float) -> tuple[int, int, int]:
    a = max(0.0, min(1.0, alpha))
    return (
        int(bg[0] * (1.0 - a) + fg[0] * a),
        int(bg[1] * (1.0 - a) + fg[1] * a),
        int(bg[2] * (1.0 - a) + fg[2] * a),
    )


def dist_point_to_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    dx, dy = bx - ax, by - ay
    len_sq = dx * dx + dy * dy
    if len_sq == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len_sq))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def render_icon(size: int) -> bytearray:
    pixels = bytearray(size * size * 4)
    bg_dark = (11, 15, 23)
    bg_inner = (22, 30, 46)
    orange = (252, 76, 2)
    amber = (255, 138, 61)
    emerald = (16, 185, 129)

    cx = size * 0.5
    cy = size * 0.5
    ring_r = size * 0.34
    ring_w = size * 0.065

    # Geometric runner/bolt chevron coordinates normalized to [0..1]
    pts = [
        (0.36, 0.64),
        (0.49, 0.33),
        (0.55, 0.51),
        (0.67, 0.36),
    ]
    scaled = [(x * size, y * size) for x, y in pts]
    bolt_w = size * 0.055

    for y in range(size):
        for x in range(size):
            dx = x - cx
            dy = y - cy
            d_center = math.hypot(dx, dy)
            radial = max(0.0, 1.0 - d_center / (size * 0.7))
            col = blend(bg_dark, bg_inner, radial * 0.65)

            # Outer performance ring (270 deg orange, bottom-right emerald accent)
            angle = math.degrees(math.atan2(dy, dx))
            ring_dist = abs(d_center - ring_r)
            if ring_dist < ring_w * 0.75:
                aa = max(0.0, min(1.0, (ring_w * 0.6 - ring_dist) / max(1.2, size * 0.012) + 0.5))
                if 20 <= angle <= 115:
                    col = blend(col, emerald, aa)
                else:
                    grad = 0.5 + 0.5 * math.sin(math.radians(angle))
                    ring_col = blend(orange, amber, grad * 0.45)
                    col = blend(col, ring_col, aa)

            # Dynamic stride/pulse line in center
            d_seg = min(
                dist_point_to_segment(x, y, scaled[i][0], scaled[i][1], scaled[i + 1][0], scaled[i + 1][1])
                for i in range(len(scaled) - 1)
            )
            if d_seg < bolt_w:
                aa = max(0.0, min(1.0, (bolt_w * 0.75 - d_seg) / max(1.2, size * 0.012) + 0.5))
                col = blend(col, (255, 255, 255), aa)

            idx = (y * size + x) * 4
            pixels[idx] = col[0]
            pixels[idx + 1] = col[1]
            pixels[idx + 2] = col[2]
            pixels[idx + 3] = 255

    return pixels


def main() -> None:
    icons_dir = Path(__file__).resolve().parent.parent / "public" / "icons"
    for filename, sz in [
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
    ]:
        px = render_icon(sz)
        write_png(icons_dir / filename, sz, px)
        print(f"Generated {filename} ({sz}x{sz})")


if __name__ == "__main__":
    main()
