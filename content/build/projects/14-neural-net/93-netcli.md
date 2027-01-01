---
title: Train on your own table and predict
stage: The working program
file: cli.py
gives: A classifier for any table of numbers, from CSV to prediction
prod: Plenty of the models that make companies money are this small. They work on tables and predict things like fraud, churn or prices. XGBoost often does better on that kind of data, but you still fit, validate, save and predict.
deep: machine-learning | neural-networks
---
In the last lesson all parts come together. Someone has a table of numbers in a **CSV file**, a text file with one row per line and commas between the values. The last column is the label, `1` for yes and `-1` for no. Your program trains on it and then answers for new rows:

```text
python run.py train mail.csv spam.json
python run.py predict spam.json 0.9 0.7
```

## Columns of different size

One thing can ruin the result. Imagine the first column is an age and the second a salary. The salary is a thousand times larger, so at the start it dominates every sum, and the age hardly counts.

The cure is **scaling**: move every column into the range from 0 to 1. The lowest value becomes 0, the highest becomes 1:

```python
def scale(x, lowest, highest):
    return (x - lowest) / (highest - lowest)

print([scale(age, 20, 60) for age in [20, 30, 60]])
print([scale(pay, 20_000, 100_000) for pay in [20_000, 60_000, 100_000]])
```

```output
[0.0, 0.25, 1.0]
[0.0, 0.5, 1.0]
```

If all values of a column are equal, you would divide by zero. Such a column says nothing, so it becomes 0.

## The scale belongs to the model

The network has learned with scaled numbers. If you ask it about an age of 30, you have to turn the 30 into 0.25 with the **same** lowest and highest values as in training. So the scale is saved together with the weights, in `info`.

The scale is also computed from the training rows only, not from the validation rows. Otherwise knowledge about the test data would slip into training.

## What main does for `train`

1. Read the rows and shuffle them once.
2. Set a quarter aside for validation.
3. Compute the scale and apply it to all rows.
4. Build a network, train it with `fit`, and save it with its scale.
5. Report how many of the unseen rows it gets right.

```predict
Q: The model is saved without its scale. What happens when somebody asks for a prediction with age 30 and salary 50,000?
- An error >> The network accepts any numbers.
+ It gives an answer, with great confidence and without any meaning >> 50,000 is far outside of what it saw in training. Mistakes without an error message are the ones that stay longest.
- The network adapts to the new numbers >> It only learns while it is being trained.
```

```build
=== task
Two lines are wrong:

1. `scaled` should move each number into the range 0 to 1 with the formula from the lesson. If `hi` is not larger than `lo`, the result is `0.0`.
2. When saving, store the scale as `{"scale": scale}` so that `predict` can use it.
=== starter
import random
from checkpointing import load_net, save_net
from fitting import fit
from network import Net

USAGE = """python run.py train CSV OUT            last column is the label: 1 or -1
python run.py predict MODEL NUMBER...  yes or no, and how sure"""

def read_rows(lines) -> list[tuple]:
    table = [[float(x) for x in line.split(",")] for line in lines if line.strip()]
    return [(tuple(r[:-1]), r[-1]) for r in table]

def scale_of(rows: list[tuple]) -> list[tuple[float, float]]:
    return [(min(c), max(c)) for c in zip(*(x for x, _ in rows))]

def scaled(numbers, scale) -> list[float]:
    return [x / hi for x, (lo, hi) in zip(numbers, scale)]

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["train", source, out]:
                with open(source, encoding="utf-8") as f:
                    rows = read_rows(f)
                rng = random.Random(1)
                rng.shuffle(rows)
                cut = len(rows) * 3 // 4
                scale = scale_of(rows[:cut])
                rows = [(scaled(x, scale), y) for x, y in rows]
                sizes = [len(scale), 6, 1]
                net = Net(sizes, rng)
                history = fit(net, rows[:cut], rows[cut:], 60, 4, 0.1, rng, 10)
                save_net(net, sizes, out, {})
                right = sum((net(x).value > 0) == (y > 0) for x, y in rows[cut:])
                print(f"{len(history)} epochs. Right on {right} of {len(rows) - cut} rows it never saw.")
            case ["predict", path, *numbers] if numbers:
                net, info = load_net(path)
                value = net(scaled([float(x) for x in numbers], info["scale"])).value
                print(f"{'yes' if value > 0 else 'no'} ({abs(value):.0%} sure)")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError, IndexError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
x / hi :: Ignores the lowest value, and divides by zero when a column is all zeros.
{} :: Without the scale the saved model is useless: new numbers would arrive in another unit.
=== check
Reads a table :: read_rows(["1,2,1", "", "3,4,-1"]) == [((1.0, 2.0), 1.0), ((3.0, 4.0), -1.0)]
Columns become equal :: scaled((30, 5), [(20, 40), (5, 5)]) == [0.5, 0.0]
Train and predict :: _run()[:2] == ([0, 0, 0], True)
Usage and errors :: [_do([])[0], _do(["predict", "nope.json", "1"])[0]] == [2, 1]
=== helpers
import contextlib, io, os, tempfile
def _do(a):
    b = io.StringIO()
    with contextlib.redirect_stdout(b): c = main(a)
    return c, b.getvalue()
def _run():
    with tempfile.TemporaryDirectory() as d:
        s, m = os.path.join(d, "a.csv"), os.path.join(d, "m.json")
        with open(s, "w") as f: f.write("\n".join(f"{20 + i},{i * 1000},{1 if i > 15 else -1}" for i in range(30)))
        a, _ = _do(["train", s, m]); b, yes = _do(["predict", m, "48", "28000"]); c, no = _do(["predict", m, "21", "1000"]); return [a, b, c], "yes" in yes and "no" in no
=== hint
Shuffle once with a fixed seed, keep a quarter for validation, and use `Net([columns, 6, 1], rng)`.
=== solution
import random
from checkpointing import load_net, save_net
from fitting import fit
from network import Net

USAGE = """python run.py train CSV OUT            last column is the label: 1 or -1
python run.py predict MODEL NUMBER...  yes or no, and how sure"""

def read_rows(lines) -> list[tuple]:
    table = [[float(x) for x in line.split(",")] for line in lines if line.strip()]
    return [(tuple(r[:-1]), r[-1]) for r in table]

def scale_of(rows: list[tuple]) -> list[tuple[float, float]]:
    return [(min(c), max(c)) for c in zip(*(x for x, _ in rows))]

def scaled(numbers, scale) -> list[float]:
    return [(x - lo) / (hi - lo) if hi > lo else 0.0 for x, (lo, hi) in zip(numbers, scale)]

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["train", source, out]:
                with open(source, encoding="utf-8") as f:
                    rows = read_rows(f)
                rng = random.Random(1)
                rng.shuffle(rows)
                cut = len(rows) * 3 // 4
                scale = scale_of(rows[:cut])
                rows = [(scaled(x, scale), y) for x, y in rows]
                sizes = [len(scale), 6, 1]
                net = Net(sizes, rng)
                history = fit(net, rows[:cut], rows[cut:], 60, 4, 0.1, rng, 10)
                save_net(net, sizes, out, {"scale": scale})
                right = sum((net(x).value > 0) == (y > 0) for x, y in rows[cut:])
                print(f"{len(history)} epochs. Right on {right} of {len(rows) - cut} rows it never saw.")
            case ["predict", path, *numbers] if numbers:
                net, info = load_net(path)
                value = net(scaled([float(x) for x in numbers], info["scale"])).value
                print(f"{'yes' if value > 0 else 'no'} ({abs(value):.0%} sure)")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError, IndexError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

A complete machine learning program: it reads data, trains, checks itself on unseen rows, saves the result and predicts. Many models that earn money in companies are not much larger than this one.

You also know now how large models learn, because the method is the same. In the next project you use one of them: **A chat client that behaves** talks to a language model over the network, and deals with everything that can go wrong on the way.
