---
title: Verified queries: checked answers win
stage: The working program
file: verified.py
gives: Questions somebody has checked always get the checked answer
prod: Snowflake, Databricks and Looker sell this as "verified queries" or a "[[semantic-layer|semantic layer]]". If two teams report different revenue, they've usually defined it differently, and a better model won't fix that.
deep: evaluation | datasets
---
What is "revenue"? In this company it is paid orders without refunds, a decision made in some meeting. It is in no table. The model guesses it right most of the time, and that is not enough if the number goes to the board.

## A list of checked questions

So people who know write down the right query for important questions, together with their name. If a question is on this list, the model is **not asked at all**. The checked query answers it. All other questions go to the model, and the answer says so.

Large providers sell this as "verified queries" or a [[semantic-layer]].

## The same question, typed differently

People write "What was our revenue in February?", or "  what was our REVENUE in february". Both must be found. So clean the question before you use it as a key:

```python
def key(question):
    return " ".join(question.lower().split()).rstrip("? ")

print(repr(key("What was our revenue in February?")))
print(key("What was our revenue in February?") == key("  what was our  REVENUE in february"))
```

```output
'what was our revenue in february'
True
```

`rstrip("? ")` removes question marks and spaces at the end.

## Check it before you save it

A query on this list counts as the truth. A typing mistake in it would be an official wrong answer. So run each one before it is saved. If it fails, or finds nothing at all, refuse it:

```python
from readonly import run_query
from shop import connect

for sql in ["select id from orders where status = 'payed'", "select id from orders where status = 'paid'"]:
    rows = run_query(connect(), sql)["rows"]
    print("save" if rows else "refuse: this finds nothing", "|", sql)
```

```output
refuse: this finds nothing | select id from orders where status = 'payed'
save | select id from orders where status = 'paid'
```

```predict
Q: The list of checked questions has a second use. Which?
+ It is a test set >> It contains questions with the right queries. Let the model answer them too, and you know how good it is at the questions people really ask.
- It makes the database faster >> The queries take as long as before.
- It teaches the model >> The model does not change. You could show it some of them as examples, but that is a different step.
```

```build
=== task
Two lines in `Verified` are wrong:

1. `key` should ignore capitals, extra spaces, and a question mark at the end.
2. `add` should refuse a query that finds no rows.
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

## What you have now

A growing list of answers you can rely on. If two departments report different numbers, the list also shows why: they have two different definitions, and no model can decide between them.

The analyst is reliable now. One step is missing: the people who are to use it do not write Python.
