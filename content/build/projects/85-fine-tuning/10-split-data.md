---
title: Do not test on what you taught
stage: The parts that do the work
file: dataset.py
gives: A test score you can believe
prod: If someone tells you their tuned model reaches 98%, suspect [[data-leakage]]. Split your data by customer, document or date, not by row. Then look for near-copies that ended up on both sides.
deep: datasets#Clean | datasets#From raw logs to a training file | fine-tuning#How much data?
---
**What is [[fine-tuning]]?** More training, on your examples, starting from a finished model. It teaches **behaviour**: style, format, a narrow skill. For *facts*, use search. Facts change, and weights do not.

Before anything else, put part of the data aside for testing. If the same customer, or nearly the same question, is on both sides, the model can recite instead of understand.

```build
=== task
Remove rows whose prompt is the same after cleaning (lower case, letters and digits only), keeping the first. Then split **by customer**: a customer goes to `test` if the hash number modulo 100 is below `percent`. Return `(train, test)`.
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
