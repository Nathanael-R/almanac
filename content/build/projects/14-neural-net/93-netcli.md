---
title: Train on your own table
stage: The working program
file: cli.py
gives: A classifier for any table of numbers, from CSV to prediction
prod: Plenty of the models that make companies money are this small. They work on tables and predict things like fraud, churn or prices. XGBoost often does better on that kind of data, but you still fit, validate, save and predict.
deep: machine-learning | neural-networks
---
The last file joins reading, splitting, training and saving. One trap waits here: columns of very different size. If one column is an age and the next a salary, the salary drowns the age. So every column is moved to the same range, and that **scale is saved with the model**, since predictions need exactly the same one.

```build
=== task
`read_rows` turns CSV lines into `((numbers...), label)`. The last column is the label, 1 or -1. `scale_of` returns `(lowest, highest)` per column, and `scaled` maps to 0..1 (a constant column gives 0). `main` knows `train CSV OUT` and `predict MODEL NUMBER...`. Exit codes: 0, 1 for errors, 2 for usage.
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
