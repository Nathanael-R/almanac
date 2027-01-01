---
title: A model registry, and the way back
stage: The working program
file: modelregistry.py
gives: Every model has a birth certificate, and going back is one command
prod: MLflow, SageMaker and Hugging Face all have registries. You'll be glad of yours months later, when someone (often a lawyer) asks what data a model was trained on.
deep: deployment | fine-tuning
---
After three months there are twelve files: `final`, `final_v2`, `final_v2_new`. Which one are the customers using? What was it trained on? Was it better than the one before? Nobody can say.

A **registry** answers this. It has two parts:

- **The models.** Each is entered once, with the fingerprint of its data and its scores. After that, the entry is never changed.
- **The history.** A list of the models that were live. The last one is live now.

```python
history = []
for step in ["v1", "v2", "back"]:
    if step == "back":
        history.pop()
    else:
        history.append(step)
    print(step, "->", history, "| live:", history[-1])
```

```output
v1 -> ['v1'] | live: v1
v2 -> ['v1', 'v2'] | live: v2
back -> ['v1'] | live: v1
```

Going back means removing the last entry. No file is copied, and nothing is trained. This takes a second, and this is how a [[rollback]] should be.

## A name is given only once

```predict
Q: You train a second time and call the result "v2" again. The registry replaces the old entry. What is lost?
- Nothing, the new one is better >> And if a customer complains about an answer from March?
+ Nobody knows any more what was live in March >> A register whose entries can be changed proves nothing. So a new model needs a new name, and otherwise there is an error.
- Memory >> This is a few lines of text.
```

## The gate is already there

Whether a new model may go live is decided by your `tuning_verdict`. It compares the scores of the live one with those of the new one. Only the first model needs no comparison, since there is nothing yet.

Look at how it is used:

```python
import os, tempfile
from modelregistry import Registry

r = Registry(os.path.join(tempfile.mkdtemp(), "models.json"))
r.add("v1", b"data 1", {"task": .80, "general": .90, "monthly": 1000})
r.add("v2", b"data 2", {"task": .81, "general": .90, "monthly": 500})
r.add("v3", b"data 3", {"task": .90, "general": .90, "monthly": 500})
for name in ["v1", "v2", "v3"]:
    print(name, "->", r.promote(name, 1000), "| live:", r.live())
print("back to", r.rollback())
```

```output
v1 -> first | live: v1
v2 -> no gain | live: v1
v3 -> ship | live: v3
back to v1
```

```build
=== task
Two safeguards do not work:

1. `add` accepts a name that already exists. Raise a `ValueError`.
2. `promote` asks for the verdict and then ignores it. Only `"first"` and `"ship"` may change what is live.
=== starter
import hashlib, json, os
from verdict import tuning_verdict

class Registry:
    def __init__(self, path: str):
        self.path, self.state = path, {"models": {}, "history": []}
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                self.state = json.load(f)

    def _save(self) -> None:
        with open(self.path + ".tmp", "w", encoding="utf-8") as f:
            json.dump(self.state, f, indent=1)
        os.replace(self.path + ".tmp", self.path)

    def live(self) -> str | None:
        return self.state["history"][-1] if self.state["history"] else None

    def add(self, name: str, data: bytes, scores: dict) -> None:
        if False:
            raise ValueError(f"There is already a model called {name}")
        self.state["models"][name] = {"data": hashlib.sha256(data).hexdigest(), "scores": scores}
        self._save()

    def promote(self, name: str, cost: float) -> str:
        if name not in self.state["models"]:
            raise ValueError(f"There is no model called {name}")
        models, verdict = self.state["models"], "first"
        if self.live():
            verdict = tuning_verdict(models[self.live()]["scores"], models[name]["scores"], cost)
        if True:
            self.state["history"].append(name)
            self._save()
        return verdict

    def rollback(self) -> str:
        if len(self.state["history"]) < 2:
            raise ValueError("There is no earlier model to go back to")
        self.state["history"].pop()
        self._save()
        return self.live()
=== lines
if False: :: A second "v2" replaces the first one, and nobody knows any more what was live in March.
if True: :: Compares, and then ships anyway.
=== check
The first one goes live :: _in(lambda r: (r.add("v1", b"d", _s(.8)), r.promote("v1", 0), r.live())[1:]) == ("first", "v1")
A better one replaces it :: _in(lambda r: (_two(r), r.promote("v2", 100), r.live())[1:]) == ("ship", "v2")
A useless one does not :: _in(lambda r: (_two(r, .805), r.promote("v2", 100), r.live())[1:]) == ("no gain", "v1")
Back in one step :: _in(lambda r: (_two(r), r.promote("v2", 100), r.rollback(), r.live())[2:]) == ("v1", "v1")
Nothing to go back to :: _in(lambda r: (_two(r), _err(r.rollback))[1]) == "ValueError"
A name is used once :: _in(lambda r: (_two(r), _err(lambda: r.add("v1", b"x", _s(1))))[1]) == "ValueError"
Remembers the data, after a restart too :: _in(lambda r: (_two(r), Registry(r.path).state["models"]["v1"]["data"][:8])[1]) == hashlib.sha256(b"d").hexdigest()[:8]
=== helpers
import tempfile
def _s(task): return {"task": task, "general": .9, "monthly": 1000 if task == .8 else 400}
def _in(fn): return fn(Registry(os.path.join(tempfile.mkdtemp(), "r.json")))
def _two(r, score=.9): r.add("v1", b"d", _s(.8)); r.promote("v1", 0); r.add("v2", b"e", _s(score))
def _err(fn):
    try: fn()
    except ValueError as e: return type(e).__name__
=== hint
Keep the list of everything that was live: `"history": ["v1", "v2"]`. Live is the last one. Rolling back removes it.
=== solution
import hashlib, json, os
from verdict import tuning_verdict

class Registry:
    def __init__(self, path: str):
        self.path, self.state = path, {"models": {}, "history": []}
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                self.state = json.load(f)

    def _save(self) -> None:
        with open(self.path + ".tmp", "w", encoding="utf-8") as f:
            json.dump(self.state, f, indent=1)
        os.replace(self.path + ".tmp", self.path)

    def live(self) -> str | None:
        return self.state["history"][-1] if self.state["history"] else None

    def add(self, name: str, data: bytes, scores: dict) -> None:
        if name in self.state["models"]:
            raise ValueError(f"There is already a model called {name}")
        self.state["models"][name] = {"data": hashlib.sha256(data).hexdigest(), "scores": scores}
        self._save()

    def promote(self, name: str, cost: float) -> str:
        if name not in self.state["models"]:
            raise ValueError(f"There is no model called {name}")
        models, verdict = self.state["models"], "first"
        if self.live():
            verdict = tuning_verdict(models[self.live()]["scores"], models[name]["scores"], cost)
        if verdict in ("first", "ship"):
            self.state["history"].append(name)
            self._save()
        return verdict

    def rollback(self) -> str:
        if len(self.state["history"]) < 2:
            raise ValueError("There is no earlier model to go back to")
        self.state["history"].pop()
        self._save()
        return self.live()
```

## What you have now

A birth certificate for each model, and a way back that takes one line. You will be glad of it when, half a year later, somebody asks which data was used. It may well be a lawyer.

Now connect everything, from the row to the live model.
