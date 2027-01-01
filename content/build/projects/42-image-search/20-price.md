---
title: What a picture costs in tokens
stage: The parts that do the work
file: imagecost.py
gives: The right size before you send, and no surprise on the bill
prod: You pay for images in [[vision-tokens|image tokens]]. Each model has its own tile size and maximum, so look those up and compare your estimate with what you were charged. The calculation is the same: resize, then count.
deep: multimodal#What an image costs
---
You pay a model provider per token, and a picture consists of tokens too. How many? That depends on its **area**: more dots, more tiles. A photo from a phone has 4,000 × 3,000 dots, and nobody needs that many to recognise a receipt.

## Count the tokens

Every provider has its own rule. A common one is the number of dots divided by 750:

```python
import math

for w, h in [(1000, 1000), (500, 500), (4000, 3000)]:
    print(f"{w} x {h}: {math.ceil(w * h / 750):,} tokens")
```

```output
1000 x 1000: 1,334 tokens
500 x 500: 334 tokens
4000 x 3000: 16,000 tokens
```

Compare the first two. Half the width **and** half the height gives a quarter of the tokens. That is the easiest saving in any system that works with pictures.

Most providers make very large pictures smaller themselves. But by then you have already waited for the upload, and you do not decide how it is done. So do it before you send.

## Keep the proportions

A receipt is narrow and tall. If you force every picture into 1,568 × 1,568, the letters are stretched and become hard to read. Use **one** factor for both sides:

```python
width, height, longest = 1000, 4000, 2000
factor = longest / max(width, height)
print(factor, "->", round(width * factor), "x", round(height * factor))
```

```output
0.5 -> 500 x 2000
```

And never make a small picture larger. That costs more, and no new detail appears. With `min(1, ...)`, the factor never gets above 1.

```predict
Q: Invoices are read well, but on delivery notes with small print the model invents numbers. You shrink all pictures to 800 dots. What do you try first?
- A better model >> It cannot read either what is no longer in the picture.
+ A larger size for the delivery notes, and compare the results >> If a letter is only three dots high, nobody can read it. Pay for more dots where they are needed.
- A stricter prompt: "do not invent anything" >> The model does not notice that it is guessing.
```

```build
=== task
1. `shrink(width, height, longest)` returns the new size. Use one factor for both sides, round, and never enlarge.
2. `image_tokens(width, height, longest)` should count the tokens **after** shrinking. The rule is `w * h / 750`, rounded up.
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

## What you have now

A price before you send, and pictures in a sensible size. Look up the exact rule of your provider, because the numbers differ. The steps are always the same: shrink, then count.

Now you know how a model reads a picture. But how does it know that a picture and the word "sunset" belong together?

```play 10,000 scanned pages
look :: Small print must stay readable, but every extra pixel costs.
pick longest = 1500:1500 pixels, 800:800, 400:400, 2000:2000 :: Longest side
===
from imagecost import image_tokens, shrink
import view
t = image_tokens(2480, 3508, longest); w, h = shrink(2480, 3508, longest)
view.figures([("One A4 page", f"{t:,} tokens"), ("10,000 pages at $3 per million", f"${t * 10_000 * 3 / 1e6:,.0f}"), ("Height of normal 10-point text", f"{h / 3508 * 42:.0f} pixels", "good" if h / 3508 * 42 >= 12 else "bad")])
```
