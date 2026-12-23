---
title: A real file that says where it comes from
stage: The working program
file: pngfile.py
gives: A PNG any program can open, with its recipe inside
prod: The European AI Act asks for artificial pictures to be marked in a form machines can read. The industry standard for signed origin data is **C2PA**. A text field like yours is only the simple beginning: anybody can remove it.
deep: image-generation#Say that it is artificial | privacy-and-governance#The EU AI Act
---
A PNG file is less mysterious than it looks: eight fixed bytes, then pieces. Each piece has a length, a four-letter name, its data, and a checksum. One kind of piece, `tEXt`, holds a keyword and a text. That is where the recipe goes: words, seed, steps, and that a machine made it.

```build
=== task
`chunk(name, data)` returns length (4 bytes, big-endian), name, data, and the CRC-32 of **name and data**. `to_png` enlarges each dot to `scale` × `scale` grey pixels, puts a 0 byte before every row, compresses with `zlib`, and adds one `tEXt` piece per entry of `notes`: keyword, a zero byte, text. `read_notes` gets them back, and raises `ValueError` if a checksum is wrong.
=== starter
import struct, zlib

START = b"\x89PNG\r\n\x1a\n"

def chunk(name: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + name + data + struct.pack(">I", zlib.crc32(data))

def to_png(picture: list[float], notes: dict[str, str], scale: int = 32) -> bytes:
    size = round(len(picture) ** 0.5)
    lines = b""
    for y in range(size):
        greys = [round((max(-1, min(1, v)) + 1) / 2 * 255) for v in picture[y * size:(y + 1) * size]]
        line = b"" + b"".join(bytes([g]) * scale for g in greys)
        lines += line * scale
    head = struct.pack(">IIBBBBB", size * scale, size * scale, 8, 0, 0, 0, 0)
    texts = [chunk(b"tEXt", key.encode("latin-1") + b"\0" + str(text).encode("latin-1", "replace")) for key, text in notes.items()]
    return START + chunk(b"IHDR", head) + b"".join(texts) + chunk(b"IDAT", zlib.compress(lines)) + chunk(b"IEND", b"")

def read_notes(png: bytes) -> dict[str, str]:
    notes, at = {}, len(START)
    while at < len(png):
        length = struct.unpack(">I", png[at:at + 4])[0]
        name, data = png[at + 4:at + 8], png[at + 8:at + 8 + length]
        if png[at:at + 12 + length] != chunk(name, data):
            raise ValueError(f"Damaged piece: {name!r}")
        if name == b"tEXt":
            key, _, text = data.partition(b"\0")
            notes[key.decode("latin-1")] = text.decode("latin-1")
        at += 12 + length
    return notes
=== lines
zlib.crc32(data) :: The checksum covers the name too. Strict programs refuse the file, tolerant ones open it, and you search for days.
line = b"" + :: Every row starts with a filter byte. Without it, the picture is skewed or does not open.
=== check
Starts like a PNG :: _png()[:8] == b"\x89PNG\r\n\x1a\n" and _png()[-12:] == chunk(b"IEND", b"")
The checksum covers the name :: chunk(b"IEND", b"").hex() == "0000000049454e44ae426082"
The rows are complete :: len(zlib.decompress(_data())) == 64 * 65
Notes come back :: read_notes(_png()) == {"Software": "test", "seed": "7"}
Damage is noticed :: _broken() == "ValueError"
=== helpers
from album import ALBUM
def _png(): return to_png(ALBUM["box"][0], {"Software": "test", "seed": "7"}, 8)
def _data(): p = _png(); i = p.index(b"IDAT"); return p[i + 4:i + 4 + int.from_bytes(p[i - 4:i], "big")]
def _broken():
    p = bytearray(_png()); p[p.index(b"seed") + 6] ^= 1
    try: read_notes(bytes(p))
    except ValueError as e: return type(e).__name__
=== hint
The first piece is `IHDR`: width, height, then the five bytes 8, 0, 0, 0, 0 for "8 bits, grey".
=== solution
import struct, zlib

START = b"\x89PNG\r\n\x1a\n"

def chunk(name: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + name + data + struct.pack(">I", zlib.crc32(name + data))

def to_png(picture: list[float], notes: dict[str, str], scale: int = 32) -> bytes:
    size = round(len(picture) ** 0.5)
    lines = b""
    for y in range(size):
        greys = [round((max(-1, min(1, v)) + 1) / 2 * 255) for v in picture[y * size:(y + 1) * size]]
        line = b"\0" + b"".join(bytes([g]) * scale for g in greys)
        lines += line * scale
    head = struct.pack(">IIBBBBB", size * scale, size * scale, 8, 0, 0, 0, 0)
    texts = [chunk(b"tEXt", key.encode("latin-1") + b"\0" + str(text).encode("latin-1", "replace")) for key, text in notes.items()]
    return START + chunk(b"IHDR", head) + b"".join(texts) + chunk(b"IDAT", zlib.compress(lines)) + chunk(b"IEND", b"")

def read_notes(png: bytes) -> dict[str, str]:
    notes, at = {}, len(START)
    while at < len(png):
        length = struct.unpack(">I", png[at:at + 4])[0]
        name, data = png[at + 4:at + 8], png[at + 8:at + 8 + length]
        if png[at:at + 12 + length] != chunk(name, data):
            raise ValueError(f"Damaged piece: {name!r}")
        if name == b"tEXt":
            key, _, text = data.partition(b"\0")
            notes[key.decode("latin-1")] = text.decode("latin-1")
        at += 12 + length
    return notes
```
