---
title: Know which model is live, and get back in a minute
stage: The working program
file: modelregistry.py
gives: Every model has a birth certificate, and going back is one command
prod: MLflow, SageMaker and Hugging Face all have registries. You'll be glad of yours months later, when someone (often a lawyer) asks what data a model was trained on.
deep: deployment | fine-tuning
---
After three months there are twelve model files with names like `final_v2_new`. Which one is live? What was it trained on? Was it better than the one before?

A **registry** answers that. Each model is written down once, with the hash of its data and its scores, and is never changed afterwards. Only the pointer "live" moves.

```build
=== task
`Registry(path)` keeps a JSON file. `add(name, data, scores)` stores the sha256 of `data`; a name can be used only once (`ValueError`). `promote(name, cost)` asks `tuning_verdict(live scores, new scores, cost)`: only `"ship"` moves the pointer, and the verdict is returned. The first model goes live without a comparison (`"first"`). `rollback()` returns to the one before, and raises `ValueError` if there is none.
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
