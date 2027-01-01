---
title: The whole life of a model in four commands
stage: The working program
file: cli.py
gives: The whole life of a fine-tuned model in four commands
prod: With a hosted provider, only the `train` step changes: you upload your JSONL file and wait an hour or so. You still check the data first, record the score, decide whether to switch, and keep a way back.
deep: fine-tuning | deployment
---
Fine-tuning is not something that you do once. New tickets arrive, the base model is replaced, and everything begins again. So make a procedure of it that anybody in the team can repeat:

| Command | What it does | It ends with 1 if |
|---|---|---|
| `prepare FILE` | checks the rows and writes the file | something leaked, or is private |
| `train NAME RANK STEPS` | trains and enters it in the registry | the name exists |
| `promote NAME` | makes it live | the verdict is against it |
| `rollback` | goes back | there is nothing to go back to |

The last column is important. If another program calls these commands, it sees only this number.

## How much has it learned?

In this project, "learned" can be measured directly. There is the frozen matrix, and the one we would like to have. How far apart are they, before and after?

```python
from cli import distance
from lora import apply_adapter, new_adapter, train_adapter
from target import FROZEN, WANTED

print("before:        ", round(distance(FROZEN, WANTED), 3))
for rank in [1, 2, 4]:
    a = train_adapter(new_adapter(8, 8, rank), FROZEN, WANTED, 300)
    left = distance(apply_adapter(FROZEN, a), WANTED)
    print(f"rank {rank}, after: ", round(left, 3))
```

```output
before:         0.898
rank 1, after:  0.295
rank 2, after:  0.0
rank 4, after:  0.0
```

The change we want has a simple structure, of rank 2. With rank 1 a part of it can never be reached, no matter how long you train. With 2 it works. More does not hurt here, but costs memory.

The score is the share of the way that was covered:

```python
before, after = 0.8, 0.2
print(f"{1 - after / before:.0%} of the change learned")
```

```output
75% of the change learned
```

```predict
Q: `prepare` finds a phone number, prints a warning, and writes the file anyway. The next command uploads it automatically. What have you gained?
- A warning, which is better than nothing >> Who has read it?
+ Nothing, since the data is with the provider >> A check that does not stop anything is a comment. So do not write the file at all, and end with 1.
- Time, because it was not interrupted >> The time until somebody notices.
```

```build
=== task
1. `prepare` must not write the file if something has `leaked` or is `private`. Print why, and return 1.
2. `promote` must return 1 if the verdict is neither `"first"` nor `"ship"`.
=== starter
from dataset import split_rows
from lora import apply_adapter, count_parameters, new_adapter, train_adapter
from modelregistry import Registry
from target import FROZEN, WANTED
from tickets import ROWS
from trainfile import inspect_rows, write_rows

USAGE = """python run.py prepare FILE              check the rows and write the training file
python run.py train NAME RANK STEPS     train an adapter and register it
python run.py promote NAME              make it live, if it is good enough
python run.py rollback                  back to the one before"""

def distance(a: list[list[float]], b: list[list[float]]) -> float:
    gaps = [abs(x - y) for r, s in zip(a, b) for x, y in zip(r, s)]
    return sum(gaps) / len(gaps)

def main(argv: list[str]) -> int:
    registry = Registry("models.json")
    train, test = split_rows(ROWS)
    data = write_rows(train, "You are a kind and brief support agent.")
    try:
        match argv:
            case ["prepare", path]:
                report = inspect_rows(train, test)
                print(report)
                if False:
                    print("Not written. Fix the rows first.")
                    return 1
                with open(path, "w", encoding="utf-8") as f:
                    f.write(data)
            case ["train", name, rank, steps]:
                adapter = train_adapter(new_adapter(8, 8, int(rank)), FROZEN, WANTED, int(steps))
                score = max(0.0, 1 - distance(apply_adapter(FROZEN, adapter), WANTED) / distance(FROZEN, WANTED))
                registry.add(name, data.encode(), {"task": score, "general": 0.9, "monthly": 1000 * (1.5 - score)})
                print(f"{name} learned {score:.1%} of the change with {count_parameters(8, 8, int(rank))} trained numbers.")
            case ["promote", name]:
                verdict = registry.promote(name, 100)
                print(f"Verdict: {verdict}. Live: {registry.live()}")
                return 0
            case ["rollback"]:
                print(f"Live again: {registry.rollback()}")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
if False: :: Prints the warning and writes the file anyway.
return 0 :: The deployment script cannot tell "shipped" from "refused".
=== check
Average difference :: distance([[1, 2]], [[2, 4]]) == 1.5
Writes a clean training file :: _run(["prepare", "t.jsonl"])[0][0] == 0
More rank fits better :: _score("4") > _score("1") > 0
The whole life :: [c for c, _ in _run(["train", "a", "1", "40"], ["promote", "a"], ["train", "b", "4", "300"], ["promote", "b"], ["rollback"])] == [0] * 5
A worse one is refused :: [c for c, _ in _run(["train", "b", "4", "300"], ["promote", "b"], ["train", "a", "1", "5"], ["promote", "a"])][-1] == 1
Codes :: [c for c, _ in _run([], ["promote", "nope"], ["rollback"])] == [2, 1, 1]
=== helpers
import contextlib, io, os, re, tempfile
def _run(*calls):
    here, out = os.getcwd(), []; os.chdir(tempfile.mkdtemp())
    try:
        for a in calls:
            b = io.StringIO()
            with contextlib.redirect_stdout(b): c = main(a)
            out.append((c, b.getvalue()))
    finally: os.chdir(here)
    return out
def _score(rank): return float(re.search(r"([\d.]+)%", _run(["train", "x", rank, "200"])[0][1])[1])
=== hint
`train_adapter(new_adapter(8, 8, rank), FROZEN, WANTED, steps)`, then `apply_adapter(FROZEN, adapter)`.
=== solution
from dataset import split_rows
from lora import apply_adapter, count_parameters, new_adapter, train_adapter
from modelregistry import Registry
from target import FROZEN, WANTED
from tickets import ROWS
from trainfile import inspect_rows, write_rows

USAGE = """python run.py prepare FILE              check the rows and write the training file
python run.py train NAME RANK STEPS     train an adapter and register it
python run.py promote NAME              make it live, if it is good enough
python run.py rollback                  back to the one before"""

def distance(a: list[list[float]], b: list[list[float]]) -> float:
    gaps = [abs(x - y) for r, s in zip(a, b) for x, y in zip(r, s)]
    return sum(gaps) / len(gaps)

def main(argv: list[str]) -> int:
    registry = Registry("models.json")
    train, test = split_rows(ROWS)
    data = write_rows(train, "You are a kind and brief support agent.")
    try:
        match argv:
            case ["prepare", path]:
                report = inspect_rows(train, test)
                print(report)
                if report["leaked"] or report["private"]:
                    print("Not written. Fix the rows first.")
                    return 1
                with open(path, "w", encoding="utf-8") as f:
                    f.write(data)
            case ["train", name, rank, steps]:
                adapter = train_adapter(new_adapter(8, 8, int(rank)), FROZEN, WANTED, int(steps))
                score = max(0.0, 1 - distance(apply_adapter(FROZEN, adapter), WANTED) / distance(FROZEN, WANTED))
                registry.add(name, data.encode(), {"task": score, "general": 0.9, "monthly": 1000 * (1.5 - score)})
                print(f"{name} learned {score:.1%} of the change with {count_parameters(8, 8, int(rank))} trained numbers.")
            case ["promote", name]:
                verdict = registry.promote(name, 100)
                print(f"Verdict: {verdict}. Live: {registry.live()}")
                return 0 if verdict in ("first", "ship") else 1
            case ["rollback"]:
                print(f"Live again: {registry.rollback()}")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

The complete life of a fine-tuned model: honest data, the right labels, a small correction, a strict verdict, and a way back. With a real provider, only the step `train` changes. You upload the file and wait for an hour.

Download the project. Train one model with rank 1 and one with rank 4, and try to make both of them live.

You have your own model. But who runs it when a hundred people ask at the same time? In the next project you build **a model server**.
