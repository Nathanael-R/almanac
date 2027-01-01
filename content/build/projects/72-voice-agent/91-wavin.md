---
title: From a sound file to loudness
stage: The working program
file: wavin.py
gives: Your listener works on real recordings
prod: This is the [[sample-rate|sample rate]]. Phone lines send 8,000 numbers a second, in pieces of 20 ms, while [[speech-to-text|speech-to-text]] models want 16,000. If you mix them up, the voices play at the wrong speed and the transcript is nonsense.
deep: multimodal
---
So far, you have been given the loudness. Where does it come from? Sound is moving air. A microphone measures the pressure, thousands of times per second, and writes down a number each time. A WAV file is a long row of such numbers, with a small label at the front that says how to read them.

How many numbers per second there are is called the [[sample-rate]]. A telephone uses 8,000, and many models for [[speech-to-text]] want 16,000. The number is on the label. If you simply assume one, everything is twice as fast or twice as slow, and nobody understands a word.

## How loud is a piece?

The obvious idea is the average. But the numbers swing around zero, up and down:

```python
import math

wave = [0.5, -0.5, 0.5, -0.5]
print("average:", sum(wave) / len(wave))
print("RMS:    ", math.sqrt(sum(x * x for x in wave) / len(wave)))
```

```output
average: 0.0
RMS:     0.5
```

Up and down cancel each other out. A scream would have a loudness of 0. So **square** each number first, which makes all of them positive. Then take the average, and the root. This is called **RMS**, root mean square, and is used wherever something swings.

## Numbers in 16 bits

In the file, each number is stored as a whole number from -32768 to 32767. If you write one yourself, it must fit in there:

```python
for x in [0.5, 1.0, 5.0]:
    print(x, "->", int(x * 32767), "| limited:", int(max(-1.0, min(1.0, x)) * 32767))
```

```output
0.5 -> 16383 | limited: 16383
1.0 -> 32767 | limited: 32767
5.0 -> 163835 | limited: 32767
```

The last number is too large, and Python would raise an error when storing it. `max` and `min` limit the value first. You know this from a cheap loudspeaker: if it is too loud, it is cut off and sounds rough.

```predict
Q: A recording has two channels, left and right. The numbers in the file take turns: left, right, left, right. What happens if you ignore this?
- Nothing, they are nearly the same >> There are twice as many numbers as you expect for each second.
+ You believe the recording is twice as long >> So all your times are wrong. First make one channel out of two, by taking the average of each pair.
- Only the left channel is heard >> You read both, one after the other.
```

```build
=== task
Three mistakes are in `wavin.py`:

1. `loudness` assumes 16,000 numbers per second. Use the `rate` from the file. A piece must have at least one number.
2. It takes the plain average. Calculate the RMS.
3. `write_wav` crashes for values above 1. Limit them to -1 to 1.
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

## What you have now

A bridge from real recordings to your listener. It works with every WAV file in 16 bits, so also with your own voice, if you record it with your phone and convert it.

Next, the agent has to put everything together, moment by moment.
