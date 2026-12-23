---
title: Compare answers, not text
stage: The parts that do the work
file: sqleval.py
gives: A fair score for generated SQL
prod: This is [[execution-accuracy|execution accuracy]], the measure used in public text-to-SQL benchmarks. Your own twenty real questions tell you more than any of them. The classic mistake to look for is a [[sql-join|join]] that counts rows twice.
deep: evaluation#Three kinds of grader | retrieval-evaluation
---
`count(*)` and `count(id)` are different texts with the same result. So run both queries and compare **what comes out**. Order matters only if the question asked for one.

```build
=== task
`same_result` runs both queries and compares the rows: as a sorted collection, or in order if the correct query contains `order by`. Numbers are equal within 0.01. A query that fails is wrong. `accuracy` returns the share that is right.
=== starter
from readonly import run_query

def same_result(db, sql: str, gold: str) -> bool:
    return sql.strip().lower() == gold.strip().lower()

def accuracy(db, pairs: list[tuple[str, str]]) -> float:
    return sum(same_result(db, a, b) for a, b in pairs) / len(pairs)
=== lines
sql.strip().lower() :: Comparing text fails almost everything that is correct. It also hides progress: you improve the prompt, and the score does not move.
sum(same_result( :: One warning: a wrong query can return the right number by luck, on a small test database. Use data where wrong filters change the result, such as refunded orders in the right month.
=== check
Different text, same result :: same_result(connect(), "select count(id) from orders", "select count(*) from orders")
Order does not matter here :: same_result(connect(), "select city from customers group by city order by city desc", "select distinct city from customers")
Order matters there :: not same_result(connect(), "select id from orders order by id desc", "select id from orders order by id")
Duplicates count :: not same_result(connect(), "select city from customers", "select distinct city from customers")
A broken query is wrong :: same_result(connect(), "select nope", "select 1") is False
Rounding is fine :: same_result(connect(), "select 145.0001", "select 145")
=== helpers
from shop import connect
=== hint
A helper `clean(rows)` rounds numbers with `round(x, 2)`. If there is no `order by` in gold, sort both with `key=repr`.
=== solution
from readonly import run_query

def same_result(db, sql: str, gold: str) -> bool:
    def clean(rows):
        return [tuple(round(float(x), 2) if isinstance(x, (int, float)) else x for x in r) for r in rows]
    try:
        got = clean(run_query(db, sql)["rows"])
    except ValueError:
        return False
    want = clean(run_query(db, gold)["rows"])
    if "order by" not in gold.lower():
        got, want = sorted(got, key=repr), sorted(want, key=repr)
    return got == want

def accuracy(db, pairs: list[tuple[str, str]]) -> float:
    return sum(same_result(db, a, b) for a, b in pairs) / len(pairs)
```

```play What the notes are worth
===
from schemacard import schema_card
from sqleval import same_result
from shop import connect, model, NOTES, GOLD
import view
db = connect(); rows = []
for q, gold in GOLD:
    rows.append([q] + ["right" if same_result(db, model(q, schema_card(db, n)), gold) else "WRONG" for n in ({}, NOTES)])
view.table(["Question", "Without notes", "With notes"], rows)
view.say("Two lines of explanation fixed the money question. No new model, no tuning.")
```

```work Marta, finance
"Your assistant says 145 euros revenue in February. Our report says 128. Which is right?"
- "Ours, it's directly from the database." >> So is the report. Both can be correct answers to different questions.
+ "Can I see how the report defines revenue? Ours is paid orders without refunds. Here is the exact query." >> Showing the query turns an argument into a definition. Always display it.
- "The model must have hallucinated." >> The number came from SQL. The *meaning* of revenue was the guess.
```
