---
title: Explain the tables
stage: The parts that do the work
file: schemacard.py
gives: Everything the model needs to know about the data, in little space
prod: The description of the tables is called the [[database-schema|schema]], and sending it is the heart of [[text-to-sql]]. With 500 tables you cannot send them all. Teams search for the relevant tables first, as with documents. Wrong table choice is the main reason for wrong answers.
deep: advanced-retrieval | context-engineering#Just in time beats just in case
---
The model has never seen your database. It knows that shops tend to have orders. It does not know that your `cents` are cents, or that `status` can be *refunded*. So describe the tables, with **notes** and **example values**.

```build
=== task
Return one line per column: `table.column TYPE`, then the note if there is one, then for text columns up to 3 different values. Read the tables from the database itself.
=== starter
def schema_card(db, notes: dict[str, str]) -> str:
    tables = [r[0] for r in db.execute("select name from sqlite_master where type = 'table' order by name")]
    return "\n".join(tables)
=== lines
sqlite_master :: The database describes itself. Postgres has `information_schema`. Reading it live means the description never goes out of date.
return "\n".join(tables) :: Names alone make the model guess. `pragma table_info(name)` gives each column's name (position 1) and type (position 2). Example values settle questions such as "is it Lagos, lagos or LOS?".
=== check
Has the columns :: "orders.cents INTEGER" in _card()
Includes notes :: "divide by 100" in _card()
Shows example values :: "Lagos" in next(l for l in _card().split("\n") if l.startswith("customers.city"))
At most three :: next(l for l in _card().split("\n") if l.startswith("orders.day")).count("2026") == 3
No samples of numbers :: "5000" not in _card()
=== helpers
from shop import connect, NOTES
def _card(): return schema_card(connect(), NOTES)
=== hint
For text columns: `db.execute(f"select distinct {col} from {table} limit 3")`. The names come from the database, not from a user, so building this string is acceptable.
=== solution
def schema_card(db, notes: dict[str, str]) -> str:
    tables = [r[0] for r in db.execute("select name from sqlite_master where type = 'table' order by name")]
    lines = []
    for table in tables:
        for _, col, kind, *_ in db.execute(f"pragma table_info({table})").fetchall():
            line = f"{table}.{col} {kind.upper()}"
            if f"{table}.{col}" in notes:
                line += f" -- {notes[f'{table}.{col}']}"
            if kind.upper() == "TEXT":
                values = [str(r[0]) for r in db.execute(f"select distinct {col} from {table} limit 3")]
                line += f" (e.g. {', '.join(values)})"
            lines.append(line)
    return "\n".join(lines)
```

Example values leave your database and go to the model provider. For names, health or salaries, leave them out.
