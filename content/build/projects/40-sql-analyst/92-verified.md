---
title: Let a person's knowledge win
stage: The working program
file: verified.py
gives: Questions somebody has checked always get the checked answer
prod: Snowflake, Databricks and Looker sell this as "verified queries" or a "[[semantic-layer|semantic layer]]". If two teams report different revenue, they've usually defined it differently, and a better model won't fix that.
deep: evaluation | datasets
---
"Revenue" means paid orders without refunds. That was decided in a meeting, and it is in no table. A model guesses it right most of the time, and "most of the time" is not enough for the board.

So keep a list: question, right SQL, and who checked it. If a question is on the list, the model is not asked at all. The same list is your test set.

```build
=== task
`Verified(path)` loads a JSON file. `add(db, question, sql, by)` runs the query first and refuses one that fails or finds nothing. `find(question)` ignores case, extra spaces and the question mark. `answer(db, question, ...)` uses the checked query if there is one (`checked_by` has the name), else `analyse` (`checked_by` is `None`). `pairs(model, schema)` gives `(model's sql, checked sql)` for `accuracy`.
=== starter
import json, os
from analyst import analyse
from readonly import run_query

class Verified:
    def __init__(self, path: str):
        self.path, self.known = path, {}
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                self.known = {self.key(r["question"]): r for r in json.load(f)}

    @staticmethod
    def key(question: str) -> str:
        return question

    def add(self, db, question: str, sql: str, by: str) -> None:
        found = run_query(db, sql)
        if False:
            raise ValueError("This query finds nothing, so it was not saved")
        self.known[self.key(question)] = {"question": question, "sql": sql, "by": by}
        with open(self.path, "w", encoding="utf-8") as f:
            json.dump(list(self.known.values()), f, ensure_ascii=False, indent=1)

    def find(self, question: str) -> dict | None:
        return self.known.get(self.key(question))

    def answer(self, db, question: str, model, notes: dict) -> dict:
        checked = self.find(question)
        if checked:
            return {**analyse(db, question, lambda q, s: checked["sql"], notes, 1), "checked_by": checked["by"]}
        return {**analyse(db, question, model, notes), "checked_by": None}

    def pairs(self, model, schema: str) -> list[tuple[str, str]]:
        return [(model(r["question"], schema), r["sql"]) for r in self.known.values()]
=== lines
return question :: "Revenue in february" misses "Revenue in February?", and the model guesses after all.
if False: :: A query that finds nothing is almost always a typing mistake, and now it would be official.
=== check
Found, however it is typed :: _in(lambda v, db: v.find("  what was our REVENUE in february"))["by"] == "ada"
The checked query answers :: _in(lambda v, db: v.answer(db, "What was our revenue in February?", _never, NOTES)["checked_by"]) == "ada"
Others go to the model :: _in(lambda v, db: v.answer(db, "How many customers are in Lagos?", model, NOTES)["checked_by"]) is None
Still there tomorrow :: _in(lambda v, db: Verified(v.path).find("What was our revenue in February?") is not None)
Refuses broken and empty queries :: [_in(lambda v, db, s=s: _try(v, db, s)) for s in ("select nope", "select id from orders where id = 99")] == ["ValueError"] * 2
Doubles as a test set :: _in(lambda v, db: accuracy(db, v.pairs(model, schema_card(db, NOTES)))) == 1
=== helpers
import tempfile
from schemacard import schema_card
from shop import connect, GOLD, NOTES, model
from sqleval import accuracy
def _never(q, s): raise AssertionError("the model was asked")
def _in(fn):
    with tempfile.TemporaryDirectory() as d: db = connect(); v = Verified(os.path.join(d, "v.json")); v.add(db, *GOLD[1], "ada"); return fn(v, db)
def _try(v, db, s):
    try: v.add(db, "q", s, "ada")
    except ValueError as e: return type(e).__name__
=== hint
Keep a dict from the cleaned question to `{"question", "sql", "by"}`, and save `list(d.values())`.
=== solution
import json, os
from analyst import analyse
from readonly import run_query

class Verified:
    def __init__(self, path: str):
        self.path, self.known = path, {}
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                self.known = {self.key(r["question"]): r for r in json.load(f)}

    @staticmethod
    def key(question: str) -> str:
        return " ".join(question.lower().split()).rstrip("? ")

    def add(self, db, question: str, sql: str, by: str) -> None:
        found = run_query(db, sql)
        if not found["rows"]:
            raise ValueError("This query finds nothing, so it was not saved")
        self.known[self.key(question)] = {"question": question, "sql": sql, "by": by}
        with open(self.path, "w", encoding="utf-8") as f:
            json.dump(list(self.known.values()), f, ensure_ascii=False, indent=1)

    def find(self, question: str) -> dict | None:
        return self.known.get(self.key(question))

    def answer(self, db, question: str, model, notes: dict) -> dict:
        checked = self.find(question)
        if checked:
            return {**analyse(db, question, lambda q, s: checked["sql"], notes, 1), "checked_by": checked["by"]}
        return {**analyse(db, question, model, notes), "checked_by": None}

    def pairs(self, model, schema: str) -> list[tuple[str, str]]:
        return [(model(r["question"], schema), r["sql"]) for r in self.known.values()]
```
