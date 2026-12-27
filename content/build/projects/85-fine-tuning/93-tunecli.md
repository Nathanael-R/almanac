---
title: From rows to a live model
stage: The working program
file: cli.py
gives: The whole life of a fine-tuned model in four commands
prod: When you move to a hosted fine-tuning provider, the only thing that changes is the middle `train` step: uploading your JSONL file and polling a job for an hour. Every safeguard around it (pre-flight data checks, registry scoring, gated promotion, and instant rollback) stays identical.
deep: fine-tuning | deployment
---
Fine-tuning is not a one-off notebook experiment: it is a repeatable release cycle. This CLI puts the whole lifecycle behind four clear commands: `prepare` inspects your split and writes the JSONL training file, `train` fits a LoRA adapter at a chosen rank and step count and logs its score in the model registry, `promote` switches live traffic only if the verdict approves it, and `rollback` flips straight back to the previous model.

For automation to trust this tool, the exit codes have to mean what they say: `prepare` must refuse to write the file and exit `1` whenever any leak or private record is spotted, and `promote` must exit `1` whenever the registry rejects a weak candidate.

```build
=== task
`distance(a, b)` is the average absolute difference of two tables. `main` knows `prepare FILE`, `train NAME RANK STEPS`, `promote NAME` and `rollback`. `prepare` writes the training rows only if nothing leaked and nothing is private, else code 1. `train` sets the task score to `1 - distance(tuned, WANTED) / distance(FROZEN, WANTED)`, at least 0. `promote` returns 1 when the verdict is neither `first` nor `ship`.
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
