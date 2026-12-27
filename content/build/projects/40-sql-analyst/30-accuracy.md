---
title: Compare answers, not text
stage: The parts that do the work
file: sqleval.py
gives: A fair score for generated SQL
prod: Public text-to-SQL benchmarks call this [[execution-accuracy|execution accuracy]], though twenty real questions from your own business will teach you far more than any public leaderboard. Watch especially for a sneaky [[sql-join|join]] that duplicates rows and inflates sums.
deep: evaluation#Three kinds of grader | retrieval-evaluation
---
There are dozens of valid ways to write the exact same SQL query. One model writes `SELECT count(*) FROM orders`; another writes `SELECT COUNT(id) FROM orders AS o`. If your grader compares the raw query strings, it marks perfectly accurate SQL wrong, and hides real gains whenever you improve your prompt or schema notes.

The honest way to grade generated SQL is to run both the candidate query and the reference query against the same database and compare **the rows that come back**. A few small details keep that comparison fair: round floating-point numbers slightly, count syntax errors as wrong, preserve row order only when the reference query actually uses `ORDER BY`, and keep duplicate rows intact so missing `DISTINCT` bugs never slip through.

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
