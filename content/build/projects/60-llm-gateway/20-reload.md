---
title: A typing error must not take it down
stage: Run it for real
file: settings.py
gives: Settings are checked as a whole before anything uses them
prod: Many large outages were not caused by code, but by a change of settings that skipped every check code goes through. So keep settings in Git, review them, check them in CI with **this same function**, and roll them out to one server first.
deep: deployment | incidents#Eight you will meet
---
Routes, budgets and limits change weekly, so they live in a file and not in the code. That makes them easy to change, and easy to break: one wrong letter in a model name, and `smart` fails for the whole company.

The rule is [[fail-fast]]: read everything, check everything, report **all** problems at once, and only then start using it.

```build
=== task
`load_settings` turns JSON text into `Settings`, or raises `BadSettings` with a list `problems`. Check: valid JSON; no unknown names at the top; `routes` not empty, each route a non-empty list of known models; every budget a number of dollars, zero or more; `per_minute` a whole number above 0, 100,000 by default; `patience` 30 seconds by default, above 0. Collect all problems before raising.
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
