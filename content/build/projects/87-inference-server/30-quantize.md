---
title: Smaller numbers
stage: The parts that do the work
file: quantize.py
gives: A model in a quarter of the memory, slightly less exact
prod: You can tell from the file name: `Q4_K_M`, `AWQ`, `GPTQ`, `FP8`, `INT4`. At 8 bits you usually won't notice a difference. At 4 bits, test it on **your** task, because maths, code and rare languages get worse first.
deep: self-hosting#Quantization | self-hosting#Choosing the format
---
Weights are stored with 16 bits each. [[quantization]] stores them with 8 or 4: instead of 65,000 possible values only 16. How? Take a small group of numbers, note its smallest and its step size, and save for each number only *which step it is*.

```build
=== task
`squeeze` returns `{"low", "step", "codes"}` with codes from 0 to `2**bits - 1`. `restore` gives back approximate numbers. `squeeze_groups` cuts a long list into groups of `size`, each with its own `low` and `step`.
=== starter
def squeeze(numbers: list[float], bits: int = 4) -> dict:
    low, high = min(numbers), max(numbers)
    step = (high - low) / 2 ** bits
    return {"low": low, "step": step, "codes": [int((x - low) / step) for x in numbers]}

def restore(q: dict) -> list[float]:
    return [q["low"] + c * q["step"] for c in q["codes"]]

def squeeze_groups(numbers: list[float], bits: int = 4, size: int = 32) -> list[dict]:
    return [squeeze(numbers, bits)]
=== lines
(high - low) / 2 ** bits :: 16 values have only 15 gaps between them. With 16, the largest number becomes code 16, which needs a fifth bit. The classic **off-by-one** error.
int((x - low) / step) :: `int` always rounds down, so every error goes in the same direction and adds up. Use `round`. And if all numbers are equal, `step` is 0: then divide by 1.
[squeeze(numbers, bits)] :: One single huge number, an **outlier**, stretches the scale, and all small ones become the same code. In small groups it only spoils its neighbours. The K-types and AWQ are clever versions of this idea.
=== check
Codes fit in the bits :: all(0 <= c <= 15 for c in squeeze(_N)["codes"]) and max(squeeze(_N)["codes"]) == 15
The error is at most half a step :: _err(_N, 4) <= squeeze(_N)["step"] / 2 + 1e-9
More bits, less error :: _err(_N, 8) < _err(_N, 4) / 10
Equal numbers do not crash :: restore(squeeze([3.0, 3.0])) == [3.0, 3.0]
Groups limit the damage :: _groups() < 0.02
=== helpers
import random
_r = random.Random(2); _N = [_r.gauss(0, 1) for _ in range(64)]
def _err(n, bits): return max(abs(a - b) for a, b in zip(n, restore(squeeze(n, bits))))
def _groups():
    n = [0.01 * i for i in range(16)] + [100.0] + [0.01 * i for i in range(15)]
    back = [x for g in squeeze_groups(n, 4, 8) for x in restore(g)]
    return max(abs(a - b) for a, b in zip(n[:16], back[:16]))
=== hint
`step = (high - low) / (2 ** bits - 1) or 1.0`. Groups: `[squeeze(numbers[i:i + size], bits) for i in range(0, len(numbers), size)]`.
=== solution
def squeeze(numbers: list[float], bits: int = 4) -> dict:
    low, high = min(numbers), max(numbers)
    step = (high - low) / (2 ** bits - 1) or 1.0
    return {"low": low, "step": step, "codes": [round((x - low) / step) for x in numbers]}

def restore(q: dict) -> list[float]:
    return [q["low"] + c * q["step"] for c in q["codes"]]

def squeeze_groups(numbers: list[float], bits: int = 4, size: int = 32) -> list[dict]:
    return [squeeze(numbers[i:i + size], bits) for i in range(0, len(numbers), size)]
```

```play Squeeze a wave
look :: One extreme value ruins its whole group. What do small groups change?
pick bits = 3:3, 1:1, 4:4, 8:8 :: Bits per number
check outlier = off :: One extreme value
pick size = 64:One large group, 8:Small groups :: Scale
===
from quantize import squeeze_groups, restore
import view, math
xs = [math.sin(i / 6) for i in range(64)]
if outlier: xs[40] = 9.0
back = [x for g in squeeze_groups(xs, bits, size) for x in restore(g)]
view.curve([("original", xs), ("restored", back)], f"{bits} bits instead of 16", "64 numbers")
view.figures([("Memory", f"{bits / 16 + 4 / size:.0%}"), ("Average error", f"{sum(abs(a - b) for a, b in zip(xs, back)) / 64:.3f}")])
```
