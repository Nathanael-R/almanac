---
title: Write a PNG that says where it comes from
stage: The working program
file: pngfile.py
gives: A PNG any program can open, with its recipe inside
prod: The EU AI Act wants AI-made pictures to carry a mark that machines can read. A text field like this one is a start, but anybody can delete it. **C2PA** is the industry standard for signing where a picture came from.
deep: image-generation#Say that it is artificial | privacy-and-governance#The EU AI Act
---
Your pictures exist only as lists in Python. To send one to somebody, you need a file format that every program understands. PNG is one, and it is less mysterious than it looks. You will write one byte by byte. And you put something useful inside: a note that says how the picture was made, and that a machine made it.

## A file made of pieces

After eight fixed bytes at the beginning, a PNG consists of pieces, called **chunks**. Every piece is built in the same way:

| Length | Name | Data | Checksum |
|---|---|---|---|
| 4 bytes | 4 letters | as many as stated | 4 bytes |

`IHDR` contains the size, `IDAT` the picture, `tEXt` a note, and `IEND` ends the file.

`struct.pack(">I", n)` turns a number into four bytes, and `zlib.crc32` calculates a checksum. If a single byte changes on the way, the checksum no longer fits:

```python
import struct, zlib

print(struct.pack(">I", 5), struct.pack(">I", 300))
print(zlib.crc32(b"hello"), zlib.crc32(b"hellp"))
```

```output
b'\x00\x00\x00\x05' b'\x00\x00\x01,'
907060870 3138956147
```

The checksum covers the **name and the data**. If you forget the name, some programs open the file and others refuse it. Such mistakes take days to find.

## The rows

Every row of the picture begins with one extra byte, the filter. 0 means "no filter". Then one byte for each dot, from 0 for black to 255 for white. Your dots go from -1 to 1, so they have to be converted:

```python
for v in [-1, 0, 1]:
    print(v, "->", round((v + 1) / 2 * 255))
row = b"\0" + bytes([0, 128, 255])
print(row, len(row))
```

```output
-1 -> 0
0 -> 128
1 -> 255
b'\x00\x00\x80\xff' 4
```

## Say that it is artificial

A note such as "made by AI" in the file can be read by other programs. In the EU, a marking that machines can read is becoming mandatory for such pictures. It is only a beginning, because anybody can delete a note. The industry standard **C2PA** adds a signature that cannot be forged so easily.

```predict
Q: Your file opens in your browser, but a customer's program says "damaged". What is likely?
- The customer's program is too old >> PNG has hardly changed for decades.
+ Your file breaks a rule that your browser does not check >> Many programs are generous, and strict ones are not. A wrong checksum is a typical case.
- The picture is too small >> There is no minimum size.
```

```build
=== task
Two bytes make the difference:

1. In `chunk`, calculate the checksum over `name + data`.
2. In `to_png`, begin each row with a zero byte, `b"\0"`.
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

## What you have now

A real PNG file that everybody can open, with its history inside. Many mysterious formats turn out to be a list of pieces when you look closely.

The program can make a thousand pictures a day. Who looks at them all?
