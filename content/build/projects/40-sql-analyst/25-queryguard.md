---
title: Stop one bad query from locking the database
stage: The parts that do the work
file: queryguard.py
gives: A SQL safety gate that blocks runaway scans and caps row counts
prod: Blocking `DROP` and `DELETE` is only step one in production text-to-SQL. Teams pair a read-only database role and `statement_timeout` with an AST parser like `sqlglot` that rejects `SELECT *`, blocks accidental `CROSS JOIN`s, and enforces a strict `LIMIT` so one curious question never scans 50 million rows and stalls the read replica.
deep: tool-use#Validate, then dispatch | security#Design for a fooled model
---
Making your SQL connection read-only stops the model from deleting tables, yet a completely legal `SELECT` can still take down production. Ask an analyst agent *"show me every order matched with every customer event"* and it can happily generate `SELECT * FROM orders CROSS JOIN events` with no `LIMIT`, scanning tens of millions of rows, saturating replica CPU, and dumping megabytes of raw rows straight into your model's [[context-window]].

Before any generated query ever touches the database, a deterministic query guard inspects and hardens it in code. It rejects wildcard `SELECT *` queries (which drag unexpected columns and PII into prompts), blocks `CROSS JOIN`s, caps oversized `LIMIT` clauses down to `max_rows`, and appends a safe `LIMIT` when the model forgot one.

```predict
Q: Your SQL analyst connects through a read-only Postgres user. Can a bad LLM-generated query still cause a production outage?
- No, read-only users cannot change data >> Data stays safe, yet availability does not: a huge unindexed join can pin CPU and memory on your database replica.
+ Yes. An unbounded `SELECT *` or `CROSS JOIN` can exhaust replica CPU and flood the model's context >> Read-only protects integrity; row limits, query guards, and statement timeouts protect availability and cost.
- Only if the user writes SQL injection >> Even a completely innocent question can trigger an accidental Cartesian join when schemas are ambiguous.
```

```build
=== task
Write `harden_sql(sql: str, max_rows: int = 100) -> dict` returning `{"ok": bool, "sql": str, "issues": list[str]}`. Strip trailing whitespace and semicolons. Add `"select_star"` if the query contains `SELECT *` (case-insensitive) and `"cross_join"` if it contains `CROSS JOIN`. If either issue is found, return `ok: False` with the cleaned SQL. Otherwise enforce `max_rows`: if a `LIMIT n` exists with `n > max_rows`, replace it with `LIMIT {max_rows}`; if no `LIMIT` exists, append ` LIMIT {max_rows}`; return `ok: True`.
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

```work Devon, database engineer
"The LLM analyst just ran a 45-second query with no LIMIT on our analytics replica during the board meeting."
- "Tell the prompt 'always add LIMIT 100'." >> Prompts are suggestions, not locks. A model will still forget `LIMIT` on complex CTEs or follow-ups.
+ "Enforce `LIMIT`, reject `SELECT *` and `CROSS JOIN` in code, and set a database `statement_timeout`." >> Deterministic query hardening plus a database-level timeout protects the replica even when the model makes a mistake.
- "Switch to a larger model. Smarter models write faster SQL." >> Even frontier models write unbounded queries when users ask for "all orders".
```
