---
title: Settings: check everything before using anything
stage: Run it for real
file: settings.py
gives: Settings are checked as a whole before anything uses them
prod: A lot of big outages started with a settings change that nobody checked the way they'd check code. Keep settings in Git, review them, test them in CI with **this same function**, and try them on one server first.
deep: deployment | incidents#Eight you will meet
---
Routes, budgets and limits change every week, so they are in a file and not in the code. That makes them easy to change. And easy to break: one wrong letter in the name of a model, and `smart` fails for the whole company. Many large outages began with a small change to a settings file that nobody had tested.

The rule is [[fail-fast]]: read everything, check everything, and only then begin to use it.

## Report all problems at once

If you stop at the first mistake, somebody corrects it, uploads the file, and sees the next. So collect them in a list, and raise at the end:

```python
known = {"alpha-large", "beta-large"}
routes = {"smart": ["alpha-larg"], "fast": []}
bad = []
for name, models in routes.items():
    if not models:
        bad.append(f"route {name}: needs a list of models")
    bad += [f"route {name}: no model called {m}" for m in models if m not in known]
print("\n".join(bad))
```

```output
route smart: no model called alpha-larg
route fast: needs a list of models
```

## Unknown names are mistakes

If somebody writes `per_minut: 500` and you ignore it, they believe that a limit is active, and there is none. This is worse than an error message. You know this idea from the request in lesson 2.

## Invalid JSON

A missing comma raises a `JSONDecodeError`. The code that reloads the settings expects your `BadSettings`. So turn one into the other, as you did with the errors of the providers:

```python
import json

try:
    json.loads('{"routes": {} "budgets": {}}')
except json.JSONDecodeError as e:
    print("not valid JSON:", e)
```

```output
not valid JSON: Expecting ',' delimiter: line 1 column 15 (char 14)
```

```predict
Q: The gateway is running. Somebody loads new settings that contain a mistake. What should happen?
- It stops, because the settings are invalid >> Then a typing mistake is an outage for the whole company.
+ It reports the mistake, and keeps running with the old settings >> The old ones worked a minute ago. A failed change should change nothing.
- It uses the parts that are correct >> Half new and half old is a state that nobody has ever tested.
```

```build
=== task
`load_settings(text)` returns `Settings`, or raises `BadSettings` with a list of **all** problems:

1. The text must be valid JSON, and a dictionary without unknown names.
2. `routes` must not be empty, and each route is a non-empty list of known models.
3. `budgets`: each is a number, 0 or more. If they are missing, `{}`.
4. `per_minute`: a whole number above 0, by default 100,000. `patience`: a number above 0, by default 30 seconds.
=== starter
import json
from dataclasses import dataclass
from world import MODELS

@dataclass(frozen=True)
class Settings:
    routes: dict
    budgets: dict
    per_minute: int = 100_000
    patience: float = 30.0

class BadSettings(Exception):
    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems))
        self.problems = problems

def load_settings(text: str) -> Settings:
    raw = json.loads(text)
    for name, models in raw["routes"].items():
        for m in models:
            if m not in MODELS:
                raise BadSettings([f"route {name}: no model {m}"])
    return Settings(raw["routes"], raw.get("budgets", {}))
=== lines
raw = json.loads(text) :: A missing comma raises `JSONDecodeError`. The reload code catches `BadSettings`, so this one gets past it.
raise BadSettings([f"route {name} :: Stops at the first problem. You fix it, deploy, and meet the next one. Put them all in a list.
raw.get("budgets", {})) :: Silently drops `per_minute` and everything else. Somebody writes `per_minut: 500`, sees no error, and believes it works.
=== check
Good settings load :: _ok() == Settings({"smart": ["alpha-large"]}, {"a": 5}, 500, 30.0)
Broken JSON is a settings problem :: len(_p("{")) == 1
An unknown model :: any("alpha-larg" in p for p in _p(routes={"smart": ["alpha-larg"]}))
An empty route :: any("smart" in p for p in _p(routes={"smart": []}))
Names with typing errors :: any("per_minut" in p for p in _p(per_minut=5))
Odd numbers :: len(_p(budgets={"a": -1, "b": "ten"}, per_minute=0)) == 3
All problems at once :: len(_p(routes={"smart": ["x"], "fast": ["y"]}, patience=0)) == 3
=== helpers
_BASE = {"routes": {"smart": ["alpha-large"]}, "budgets": {"a": 5}, "per_minute": 500}
def _ok(): return load_settings(json.dumps(_BASE))
def _p(text=None, **kw):
    try: load_settings(text or json.dumps({**_BASE, **kw}))
    except BadSettings as e: return e.problems
    return []
=== hint
A small `number(x)`: `isinstance(x, (int, float)) and not isinstance(x, bool)`. Unknown names: `set(raw) - {"routes", "budgets", "per_minute", "patience"}`. At the end: `if bad: raise BadSettings(bad)`.
=== solution
import json
from dataclasses import dataclass
from world import MODELS

@dataclass(frozen=True)
class Settings:
    routes: dict
    budgets: dict
    per_minute: int = 100_000
    patience: float = 30.0

class BadSettings(Exception):
    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems))
        self.problems = problems

def is_number(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool)

def load_settings(text: str) -> Settings:
    try:
        raw = json.loads(text)
    except json.JSONDecodeError as e:
        raise BadSettings([f"not valid JSON: {e}"]) from e
    if not isinstance(raw, dict):
        raise BadSettings(["the settings must be a JSON object"])
    bad = [f"unknown setting: {k}" for k in sorted(set(raw) - set(Settings.__dataclass_fields__))]
    routes, budgets = raw.get("routes"), raw.get("budgets", {})
    if not isinstance(routes, dict) or not routes:
        bad.append("routes: at least one is needed")
        routes = {}
    for name, models in routes.items():
        if not isinstance(models, list) or not models:
            bad.append(f"route {name}: needs a list of models")
            continue
        bad += [f"route {name}: no model called {m}" for m in models if m not in MODELS]
    if not isinstance(budgets, dict):
        bad.append("budgets: must be team names with dollars")
        budgets = {}
    bad += [f"budget {t}: must be zero or more dollars" for t, d in budgets.items() if not is_number(d) or d < 0]
    rate, patience = raw.get("per_minute", 100_000), raw.get("patience", 30.0)
    if type(rate) is not int or rate < 1:
        bad.append("per_minute: must be a whole number above 0")
    if not is_number(patience) or patience <= 0:
        bad.append("patience: must be above 0 seconds")
    if bad:
        raise BadSettings(bad)
    return Settings(routes, budgets, rate, patience)
```

## What you have now

Settings that are either completely right, or not used at all. Keep them in Git like code, let somebody review them, and run **this same function** as an automatic test.

You now have twenty files, and each does its part. It is time to put them together.
