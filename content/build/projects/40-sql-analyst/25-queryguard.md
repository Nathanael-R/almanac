---
title: Limit expensive queries
stage: The parts that do the work
file: queryguard.py
gives: A check that stops runaway queries before they start
prod: A query doesn't have to delete anything to cause trouble. An accidental `CROSS JOIN` can read 50 million rows and slow the database down for everyone. Teams use a parser such as `sqlglot` to refuse those and to add a `LIMIT`, on top of a read-only user and a `statement_timeout`.
deep: tool-use#Validate, then dispatch | security#Design for a fooled model
---
"Show me all orders and all events." The model writes a query that is allowed, since it only reads. But it connects **every** order with **every** event, and the database starts to calculate:

```python
orders, events = 50_000, 200_000
print(f"{orders * events:,} rows")
```

```output
10,000,000,000 rows
```

For the next minutes, nobody else gets an answer. So a second check looks at the query **before** it runs. It looks for three things.

| Problem | Why | What to do |
|---|---|---|
| `select *` | all columns, also those nobody asked for, perhaps with private data | refuse |
| `cross join` | every row with every row | refuse |
| no `limit`, or a very high one | far too many rows | add one, or lower it |

The first two are refused, because you cannot know what was meant. The model then has to write it again. The third can be repaired without asking.

## Search for patterns

SQL ignores capitals and extra spaces: `SELECT *`, `select   *` and `Select *` are all the same. A regular expression can cover all of them. `\s+` means "one or more spaces", and `\*` is a real star:

```python
import re

for sql in ["SELECT * from a", "select   * from a", "select id from a"]:
    print(bool(re.search(r"\bSELECT\s+\*", sql, re.I)), "|", sql)
```

```output
True | SELECT * from a
True | select   * from a
False | select id from a
```

`re.I` ignores capitals.

## Replace a piece of the text

If a limit is too high, only the number should change. The match tells you where it is. `m.start()` and `m.end()` are the positions, and `m.group(1)` is the part in round brackets:

```python
import re

sql = "select id from orders limit 5000"
m = re.search(r"\bLIMIT\s+(\d+)\b", sql, re.I)
print(m.group(1), "|", sql[:m.start()] + "LIMIT 100" + sql[m.end():])
```

```output
5000 | select id from orders LIMIT 100
```

```predict
Q: Your database user may only read. Can a query written by a model still cause an outage?
- No, reading does not change anything >> The data is safe. The database can still be overloaded.
+ Yes, one huge query can use all its power >> Read-only access protects the data. Limits protect everybody else who is waiting.
- Only if somebody does it on purpose >> A perfectly innocent question can lead to it.
```

```build
=== task
`harden_sql(sql, max_rows)` returns `{"ok", "sql", "issues"}`. The first line, which removes spaces and semicolons at the end, is finished.

1. Find `select *` in any spelling, and note `"select_star"`.
2. Find `cross join` in any spelling, and note `"cross_join"`.
3. With issues, return `ok: False` with the cleaned query and the list.
4. Otherwise replace a limit above `max_rows` with `LIMIT {max_rows}`, or add ` LIMIT {max_rows}` if there is none. Return `ok: True` and an empty list.
=== starter
import re

def harden_sql(sql: str, max_rows: int = 100) -> dict:
    clean = sql.strip().rstrip(";").strip()
    issues = []
    if "SELECT *" in clean:
        issues.append("select_star")
    return {"ok": not issues, "sql": clean, "issues": issues}
=== lines
if "SELECT *" in clean :: Models often write lowercase `select *` or extra spaces like `SELECT   *`. Use `re.search(..., re.I)` for both `SELECT\s+\*` and `CROSS\s+JOIN`.
return {"ok": not issues :: When there are no blocking issues, check for `\bLIMIT\s+(\d+)\b`. Cap any limit above `max_rows`, and append ` LIMIT {max_rows}` when `LIMIT` is missing entirely.
=== check
Adds missing limit :: harden_sql("SELECT id, total FROM orders;", 50) == {"ok": True, "sql": "SELECT id, total FROM orders LIMIT 50", "issues": []}
Caps excessive limit :: harden_sql("select id from orders limit 5000", 100) == {"ok": True, "sql": "select id from orders LIMIT 100", "issues": []}
Keeps safe smaller limit :: harden_sql("SELECT id FROM orders LIMIT 10", 100) == {"ok": True, "sql": "SELECT id FROM orders LIMIT 10", "issues": []}
Blocks wildcard and cross join :: harden_sql("select  * from orders cross join users", 50)["ok"] is False and harden_sql("select  * from orders cross join users", 50)["issues"] == ["select_star", "cross_join"]
=== helpers
=== hint
Check `re.search(r"\bSELECT\s+\*", clean, re.I)` and `re.search(r"\bCROSS\s+JOIN\b", clean, re.I)`. For `LIMIT`, use `m = re.search(r"\bLIMIT\s+(\d+)\b", clean, re.I)`; if found and `int(m.group(1)) > max_rows`, replace that span with `f"LIMIT {max_rows}"`; if not found, append `f" LIMIT {max_rows}"`.
=== solution
import re

def harden_sql(sql: str, max_rows: int = 100) -> dict:
    clean = sql.strip().rstrip(";").strip()
    issues = []
    if re.search(r"\bSELECT\s+\*", clean, re.I):
        issues.append("select_star")
    if re.search(r"\bCROSS\s+JOIN\b", clean, re.I):
        issues.append("cross_join")
    if issues:
        return {"ok": False, "sql": clean, "issues": issues}
    m = re.search(r"\bLIMIT\s+(\d+)\b", clean, re.I)
    if m:
        if int(m.group(1)) > max_rows:
            clean = clean[:m.start()] + f"LIMIT {max_rows}" + clean[m.end():]
    else:
        clean = f"{clean} LIMIT {max_rows}"
    return {"ok": True, "sql": clean, "issues": []}
```

## What you have now

A second wall in front of the database. Text patterns do have limits, as you saw in the last lesson, so this one is for accidents, not for attackers. In real systems a proper SQL parser does this work, together with a time limit in the database itself.

The queries are safe now. Whether they are also **right** is another question.

```work Devon, database engineer
"The LLM analyst just ran a 45-second query with no LIMIT on our analytics replica during the board meeting."
- "Tell the prompt 'always add LIMIT 100'." >> Prompts are suggestions, not locks. A model will still forget `LIMIT` on complex CTEs or follow-ups.
+ "Enforce `LIMIT`, reject `SELECT *` and `CROSS JOIN` in code, and set a database `statement_timeout`." >> Deterministic query hardening plus a database-level timeout protects the replica even when the model makes a mistake.
- "Switch to a larger model. Smarter models write faster SQL." >> Even frontier models write unbounded queries when users ask for "all orders".
```
