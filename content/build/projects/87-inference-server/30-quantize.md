---
title: Quantization: smaller numbers
stage: The parts that do the work
file: quantize.py
gives: A model in a quarter of the memory, slightly less exact
prod: You can tell from the file name: `Q4_K_M`, `AWQ`, `GPTQ`, `FP8`, `INT4`. At 8 bits you usually won't notice a difference. At 4 bits, test it on **your** task, because maths, code and rare languages get worse first.
deep: self-hosting#Quantization | self-hosting#Choosing the format
---
The weights take up most of the memory. Each number has 16 bits, so it can have about 65,000 different values. Do you need it so exactly? [[quantization|Quantization]] stores each with only 8 or 4 bits. With 4 bits, there are only 16 values.

How can this work? Think of a ruler. For a group of numbers, note the smallest and the size of a step. Then for each number you store only **which step it is**:

```python
from quantize import restore, squeeze

numbers = [0.10, 0.13, 0.25, 0.40]
q = squeeze(numbers, 4)
print(q["codes"], "| step", round(q["step"], 3))
print([round(x, 2) for x in restore(q)])
```

```output
[0, 1, 7, 15] | step 0.02
[0.1, 0.12, 0.24, 0.4]
```

Four small whole numbers, plus the beginning and the step size for the group. The restored numbers are not quite the same, but close.

## 16 marks have 15 gaps

```predict
Q: With 4 bits, there are 16 codes, from 0 to 15. The numbers go from 0.0 to 1.5. How large is a step?
- 1.5 / 16 >> Then the largest number would be code 16. Is there such a code?
+ 1.5 / 15 >> Between 16 marks there are 15 gaps, as with fence posts. This off-by-one error is one of the most common ones in programming.
- 1.5 / 4 >> 4 is the number of bits, and not of the steps.
```

## Round, do not cut off

`int` always rounds down. Then **all** the numbers become a little too small, and the errors add up. `round` goes sometimes up and sometimes down, and they nearly cancel out:

```python
for x in [2.1, 2.9, 3.6]:
    print(x, "int:", int(x), "round:", round(x))
```

```output
2.1 int: 2 round: 2
2.9 int: 2 round: 3
3.6 int: 3 round: 4
```

## One outlier spoils the ruler

Suppose that among a thousand small numbers there is a single large one. The ruler has to reach that far, so the steps become huge, and all the small ones get the same code. So make small groups, for example of 32 numbers, each with its own ruler. Then one outlier spoils only its neighbours.

```build
=== task
1. In `squeeze`, the size of a step is wrong, and `int` cuts off. If all numbers are equal, the step would be 0; use 1.0 then.
2. `squeeze_groups` makes a single group. Cut the list into groups of `size` numbers.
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

## What you have now

A model in a quarter of the memory. On the internet you will find models with names such as `Q4_K_M` or `AWQ`. These are clever versions of what you have just written.

With 8 bits, you will hardly notice a difference. With 4 bits, test it with **your** task. Maths, code and rare languages suffer first.

More people fit now. Can each of them also get their answer faster?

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
