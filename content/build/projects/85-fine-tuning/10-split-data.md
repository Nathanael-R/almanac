---
title: Split the data without leaks
stage: The parts that do the work
file: dataset.py
gives: A test score you can believe
prod: If someone tells you their tuned model reaches 98%, suspect [[data-leakage]]. Split your data by customer, document or date, not by row. Then look for near-copies that ended up on both sides.
deep: datasets#Clean | datasets#From raw logs to a training file | fine-tuning#How much data?
---
[[fine-tuning|Fine-tuning]] means: take a finished model, and train it a little more with your own examples. It learns **behaviour** from this, such as a style, a format, or a narrow skill.

Before you train anything, set a part of the examples aside. The model never sees them, and later you test it with them. That sounds easy. But look at these tickets:

```python
from tickets import ROWS

for r in ROWS[:3] + ROWS[-1:]:
    print(r["customer"], "|", r["prompt"])
```

```output
ada | My invoice is wrong
ada | my invoice is wrong!!
bayo | Reset my password
ivo | reset my PASSWORD
```

The first two are the same question. The third and the last are too, although they come from different people. If one of them is used for training and the other for the test, the model can recite the answer. It has not understood anything, and gets full marks. This is called [[data-leakage]].

```predict
Q: Somebody tells you: "Our fine-tuned model reaches 98% on the test." What is your first question?
- How large is the model? >> This explains neither a good nor a bad result.
+ How did you separate the test from the training data? >> A result that is too good is most often a leak. In the end, it is the real customers who find out.
- How long did you train? >> That does not tell you whether the number is right.
```

## Remove what is almost the same

Compare only letters and digits, in lower case:

```python
bare = lambda s: "".join(c for c in s.lower() if c.isalnum())
print(bare("My invoice is wrong"))
print(bare("my invoice is wrong!!") == bare("My invoice is wrong"))
```

```output
myinvoiceiswrong
True
```

## Split by customer, not by row

Suppose Ada has written five tickets. If three are used for training and two for the test, the model knows her way of writing already. So a **whole customer** belongs to one side.

Which side is decided by a [[hash]] of the name. It looks like chance, but it is always the same:

```python
from dataset import bucket

for customer in ["ada", "bayo", "chen", "ada"]:
    n = bucket(customer)
    print(customer, n, "-> test" if n < 40 else "-> train")
```

```output
ada 97 -> train
bayo 55 -> train
chen 18 -> test
ada 97 -> train
```

With a real dice, everything would be mixed again at each attempt. Test questions from yesterday would be training examples tomorrow.

```build
=== task
`split_rows` mixes the rows at random. Rewrite it:

1. Leave out rows whose prompt was there before, comparing only letters and digits in lower case. Keep the first one.
2. A row belongs to `test` if `bucket(customer)` is below `percent`, otherwise to `train`.
3. Do not change the list you were given.
=== starter
import hashlib, random

def bucket(customer: str) -> int:
    return int(hashlib.sha256(customer.encode()).hexdigest(), 16) % 100

def split_rows(rows: list[dict], percent: int = 20) -> tuple[list[dict], list[dict]]:
    random.shuffle(rows)
    n = len(rows) * percent // 100
    return rows[n:], rows[:n]
=== lines
def bucket :: The same customer always gets the same number, today and in a year. When new data comes in, nobody changes sides. A random split puts yesterday's test rows into tomorrow's training.
random.shuffle(rows) :: Splits by row: Ada's first ticket is trained, her second tested. It also changes the caller's list, which is a surprise nobody asked for.
=== check
Near-duplicates go :: sum(len(s) for s in split_rows(ROWS)) == 9
No customer on both sides :: not ({r["customer"] for r in split_rows(ROWS, 40)[0]} & {r["customer"] for r in split_rows(ROWS, 40)[1]}) and split_rows(ROWS, 40)[1] != []
The same split every time :: split_rows(ROWS, 40) == split_rows(list(ROWS), 40)
The original is unchanged :: _untouched()
All or nothing works :: split_rows(ROWS, 0)[1] == [] and split_rows(ROWS, 100)[0] == []
=== helpers
from tickets import ROWS
def _untouched():
    rows = list(ROWS); split_rows(rows); return rows == ROWS
=== hint
`key = "".join(c for c in r["prompt"].lower() if c.isalnum())` and a set `seen`.
=== solution
import hashlib

def bucket(customer: str) -> int:
    return int(hashlib.sha256(customer.encode()).hexdigest(), 16) % 100

def split_rows(rows: list[dict], percent: int = 20) -> tuple[list[dict], list[dict]]:
    seen, train, test = set(), [], []
    for r in rows:
        key = "".join(c for c in r["prompt"].lower() if c.isalnum())
        if key in seen:
            continue
        seen.add(key)
        (test if bucket(r["customer"]) < percent else train).append(r)
    return train, test
```

## What you have now

A test whose result you can believe. If new tickets arrive next month, each customer stays on their side.

You have the examples. But a model does not learn from "question" and "answer". It sees one long text.
