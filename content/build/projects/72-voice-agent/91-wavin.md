---
title: From a sound file to loudness
stage: The working program
file: wavin.py
gives: Your listener works on real recordings
prod: This number is the [[sample-rate|sample rate]]. Phone lines send 8,000 numbers per second, in pieces of 20 ms. [[speech-to-text|Speech-to-text]] models want 16,000. A mix-up of the two makes everyone sound like a giant, and the transcript turns into nonsense.
deep: multimodal
---
Sound in a computer is a long row of numbers, thousands per second, each saying where the air pressure is. A WAV file is that row with a short label in front.

How loud is a piece of it? The plain average is about 0, since the numbers swing around zero. So square them, take the average, and take the root. This is called **RMS**.

```build
=== task
`loudness(path, ms)` returns one number from 0 to 1 per piece of `ms` milliseconds. Read the rate from the file. Only 16-bit files: otherwise raise `ValueError`. For stereo, average the channels. The last, shorter piece counts too. `write_wav(path, samples, rate)` writes numbers from -1 to 1 and cuts off what is louder.
=== starter
import math, sys, wave
from array import array

def loudness(path: str, ms: int = 100) -> list[float]:
    with wave.open(path, "rb") as w:
        if w.getsampwidth() != 2:
            raise ValueError("Only 16-bit files, please")
        rate, channels = w.getframerate(), w.getnchannels()
        numbers = array("h", w.readframes(w.getnframes()))
    if sys.byteorder == "big":
        numbers.byteswap()
    if channels > 1:
        numbers = [sum(numbers[i:i + channels]) / channels for i in range(0, len(numbers), channels)]
    size = 16000 * ms // 1000
    parts = [numbers[i:i + size] for i in range(0, len(numbers), size)]
    return [abs(sum(part) / len(part)) / 32768 for part in parts]

def write_wav(path: str, samples: list[float], rate: int = 8000) -> None:
    numbers = array("h", [int(x * 32767) for x in samples])
    if sys.byteorder == "big":
        numbers.byteswap()
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(numbers.tobytes())
=== lines
abs(sum(part) / len(part)) / 32768 :: Ups and downs cancel out, and a scream measures as silence.
size = 16000 * ms // 1000 :: Assumes one rate. The file says what it is, so read it.
x :: A value above 1 does not fit into 16 bits, and the program stops.
=== check
Silence and sound :: _near(_loud([0] * 800 + _tone(800)), [0, 0.354], 0.01)
The rate comes from the file :: len(_loud(_tone(1600), 16000)) == 1 and len(_loud(_tone(1600), 8000)) == 2
The rest counts too :: len(_loud(_tone(900))) == 2
Too loud is cut, not crashed :: _near(_loud([5.0] * 800), [1.0], 0.01)
Stereo becomes one :: _near(_stereo(), [0.5], 0.01)
Other formats are refused :: _eight() == "ValueError"
=== helpers
import os, tempfile
def _tone(n): return [0.5 * math.sin(i * 0.3) for i in range(n)]
def _p(): return os.path.join(tempfile.mkdtemp(), "a.wav")
def _loud(s, rate=8000): p = _p(); write_wav(p, s, rate); return loudness(p, 100)
def _near(a, b, e): return len(a) == len(b) and all(abs(x - y) < e for x, y in zip(a, b))
def _raw(ch, width, data):
    p = _p()
    with wave.open(p, "wb") as w: w.setnchannels(ch); w.setsampwidth(width); w.setframerate(8000); w.writeframes(data)
    return p
def _stereo(): return loudness(_raw(2, 2, array("h", [32767, 0] * 800).tobytes()), 100)
def _eight():
    try: loudness(_raw(1, 1, b"\x80" * 800), 100)
    except ValueError as e: return type(e).__name__
=== hint
`array("h", w.readframes(w.getnframes()))` turns the bytes into numbers from -32768 to 32767. In stereo, left and right take turns.
=== solution
import math, sys, wave
from array import array

def loudness(path: str, ms: int = 100) -> list[float]:
    with wave.open(path, "rb") as w:
        if w.getsampwidth() != 2:
            raise ValueError("Only 16-bit files, please")
        rate, channels = w.getframerate(), w.getnchannels()
        numbers = array("h", w.readframes(w.getnframes()))
    if sys.byteorder == "big":
        numbers.byteswap()
    if channels > 1:
        numbers = [sum(numbers[i:i + channels]) / channels for i in range(0, len(numbers), channels)]
    size = max(1, rate * ms // 1000)
    parts = [numbers[i:i + size] for i in range(0, len(numbers), size)]
    return [math.sqrt(sum(x * x for x in part) / len(part)) / 32768 for part in parts]

def write_wav(path: str, samples: list[float], rate: int = 8000) -> None:
    numbers = array("h", [int(max(-1.0, min(1.0, x)) * 32767) for x in samples])
    if sys.byteorder == "big":
        numbers.byteswap()
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(numbers.tobytes())
```
