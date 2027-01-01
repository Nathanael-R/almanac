---
title: Execution accuracy: compare results, not queries
stage: The parts that do the work
file: sqleval.py
gives: A fair score for generated SQL
prod: Public benchmarks call this [[execution-accuracy|execution accuracy]]. Twenty real questions from your own company will tell you more than their leaderboards. Look out for a [[sql-join|join]] that repeats rows, because it makes the totals too high.
deep: evaluation#Three kinds of grader | retrieval-evaluation
---
You want to know how good the generated queries are. As in the evaluation lab, you need questions with known answers. For each one, somebody has written the right query. How do you compare it with the model's?

## Different text, same answer

The same question can be asked in many ways:

```python
from readonly import run_query
from shop import connect

db = connect()
a = "select count(*) from orders"
b = "select count(id) from orders as o"
print(a == b)
print(run_query(db, a)["rows"], run_query(db, b)["rows"])
```

```output
False
[(6,)] [(6,)]
```

If you compare the text, a perfect query counts as wrong. So run both, and compare **what comes back**. This is called [[execution-accuracy]].

## What counts as the same?

- **Order.** Without `order by`, a database may return the rows in any order. So sort both results before you compare. Only if the right query contains `order by` does the order belong to the answer.
- **Rounding.** 145.0001 and 145 are the same amount.
- **Duplicates.** If the model returns `Lagos` twice and it should appear once, that is a mistake. So compare sorted lists, not sets, because a set would hide it:

```python
got, want = [("Lagos",), ("Lagos",), ("Oslo",)], [("Oslo",), ("Lagos",)]
print("as sets:", set(got) == set(want))
print("as sorted lists:", sorted(got, key=repr) == sorted(want, key=repr))
```

```output
as sets: True
as sorted lists: False
```

`key=repr` compares the rows as text. Otherwise Python cannot sort numbers together with empty values.

- **Errors.** A query that does not run is wrong.

```predict
Q: The model's query forgets that refunded orders do not count. Your test database has no refunded orders. What does the test say?
+ Right, although the query is wrong >> By chance, both return the same number. Good test data contains exactly the cases in which a mistake makes a difference.
- Wrong, the queries are different >> You only compare the results, and those are the same.
- It reports an error >> The query runs without any problem.
```

```build
=== task
1. `same_result(db, sql, gold)` runs both queries with `run_query` and compares the rows. Round numbers to 2 decimals. If the model's query raises a `ValueError`, return `False`. Unless `gold` contains `order by`, sort both lists.
2. `accuracy` is finished already. Look at how short it is.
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

## What you have now

A fair number. In the experiment you can see how much the notes from lesson 1 are worth. Twenty questions from your own company tell you more than any public ranking.

The number shows that some queries fail. Often the database says exactly why.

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
