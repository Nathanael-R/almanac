---
title: What does a picture cost?
stage: The parts that do the work
file: imagecost.py
gives: The right size before you send, and no surprise on the bill
prod: Providers bill images as [[vision-tokens|image tokens]]. Each vendor and model version uses its own exact tile size and ceiling, so always look up the current docs and verify against real usage, though the same resize-then-count arithmetic applies everywhere.
deep: multimodal#What an image costs
---
Because a vision model slices every picture into patch tokens, uploading an image is not free: its token bill scales directly with its pixel **area**. Send a raw 4,000×3,000 phone photo straight to an API and you waste both bandwidth and tokens; most providers shrink oversized images to a maximum longest side anyway, only after you have already paid to upload them.

Shrinking images yourself before sending keeps costs predictable and speeds up every request. One easy mistake is forcing width and height both to the same maximum, which squashes a wide receipt into an unreadable square. Instead, scale both dimensions by the same ratio (never enlarging small images), then estimate the token count (roughly `width × height / 750`) so you can balance readability against cost.

```build
=== task
`shrink` returns the new `(width, height)`: longest side at most `longest`, same proportions, rounded, never enlarged. `image_tokens` returns the tokens **after** shrinking, rounded up.
=== starter
import math

def shrink(width: int, height: int, longest: int = 1568) -> tuple[int, int]:
    return longest, longest

def image_tokens(width: int, height: int, longest: int = 1568) -> int:
    return math.ceil(width * height / 750)
=== lines
return longest, longest :: This stretches every picture into a square. Letters become wide, circles become eggs, and reading gets worse. Use **one** factor for both sides: `min(1, longest / max(width, height))`. The `min` prevents enlarging, which costs more and adds nothing.
width * height / 750 :: Halving both sides gives a **quarter** of the tokens. That is the cheapest saving in any system that handles pictures. Check that the model can still read the text you need.
=== check
Keeps the proportions :: shrink(3136, 1568) == (1568, 784)
Never enlarges :: shrink(200, 100) == (200, 100)
Tall ones too :: shrink(1000, 4000) == (392, 1568)
Counts after shrinking :: image_tokens(3136, 1568) == math.ceil(1568 * 784 / 750)
=== hint
`f = min(1, longest / max(width, height))`, then `round(width * f)`.
=== solution
import math

def shrink(width: int, height: int, longest: int = 1568) -> tuple[int, int]:
    f = min(1, longest / max(width, height))
    return round(width * f), round(height * f)

def image_tokens(width: int, height: int, longest: int = 1568) -> int:
    w, h = shrink(width, height, longest)
    return math.ceil(w * h / 750)
```

```play 10,000 scanned pages
look :: Small print must stay readable, but every extra pixel costs.
pick longest = 1500:1500 pixels, 800:800, 400:400, 2000:2000 :: Longest side
===
from imagecost import image_tokens, shrink
import view
t = image_tokens(2480, 3508, longest); w, h = shrink(2480, 3508, longest)
view.figures([("One A4 page", f"{t:,} tokens"), ("10,000 pages at $3 per million", f"${t * 10_000 * 3 / 1e6:,.0f}"), ("Height of normal 10-point text", f"{h / 3508 * 42:.0f} pixels", "good" if h / 3508 * 42 >= 12 else "bad")])
```
