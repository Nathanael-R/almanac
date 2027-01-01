---
title: Describe the tables to the model
stage: The parts that do the work
file: schemacard.py
gives: Everything the model needs to know about the data, in little space
prod: A description of the tables is called the [[database-schema|schema]], and [[text-to-sql]] depends on it. If you have 500 tables you can't send them all, so you search for the relevant ones first. When the answer is wrong, the model was often looking at the wrong table.
deep: advanced-retrieval | context-engineering#Just in time beats just in case
---
A manager asks: "What was our revenue in February?" The answer is in the database. A model can write the query, but it has never seen your tables. It would guess names such as `sales.amount`, and nothing like that exists. So the first step is to describe your data.

## SQL in five minutes

A database consists of **tables**, and a table of **columns** and **rows**. A query says which columns you want, from which table, and under which condition:

```python
from shop import connect

db = connect()
print(db.execute("select name, city from customers where city = 'Lagos'").fetchall())
print(db.execute("select count(*) from orders").fetchall())
```

```output
[('Ada', 'Lagos'), ('Bayo', 'Lagos')]
[(6,)]
```

`count(*)` counts rows, and `sum(cents)` adds up a column. Every row is a tuple. That is all you need here.

## The database describes itself

You could write the description by hand, but it would be out of date after the next change. It is better to ask the database. In SQLite, the one used here, the tables are listed in `sqlite_master`, and `pragma table_info` lists the columns:

```python
from shop import connect

db = connect()
print(db.execute("select name from sqlite_master where type = 'table'").fetchall())
for row in db.execute("pragma table_info(orders)").fetchall():
    print(row)
```

```output
[('customers',), ('orders',)]
(0, 'id', 'INTEGER', 0, None, 1)
(1, 'customer_id', 'INTEGER', 0, None, 0)
(2, 'day', 'TEXT', 0, None, 0)
(3, 'cents', 'INTEGER', 0, None, 0)
(4, 'status', 'TEXT', 0, None, 0)
```

Position 1 is the name of the column, and position 2 its type.

## Two things that no database tells you

**Notes.** A column is called `cents`, and nobody has written down that the amount has to be divided by 100. Another is called `status`, and refunded orders do not count as revenue. People know this, so they have to write it down.

**Examples.** Is it `Lagos`, `lagos` or `LOS`? Three example values answer that. For numbers they are of little use, so show them only for text.

A finished line looks like this: `customers.city TEXT (e.g. Lagos, Oslo, Lima)`.

```predict
Q: You show example values from the column `name` of your customers. What should you think about first?
- Whether three are enough >> For a column of names, examples do not help in any case.
+ That real names are sent to the company that runs the model >> Examples are real data from your database. For names, health or salaries, leave them out.
- That the description gets longer >> By three words. That is the smaller problem.
```

```build
=== task
`schema_card(db, notes)` returns only the names of the tables. It should return one line per column:

1. Go through the columns of each table with `pragma table_info(...)`.
2. Begin with `table.column TYPE`, with the type in capitals.
3. If `notes` has an entry for `table.column`, add ` -- ` and the note.
4. For a `TEXT` column, add up to three different values: ` (e.g. a, b, c)`. The query is `select distinct COLUMN from TABLE limit 3`.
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

## What you have now

A description that is never out of date, with the knowledge that is in no database. Such a description is called a [[database-schema|schema]]. If the answers are wrong later, look here first. Mostly a note is missing.

The model can now write useful queries. It can also write dangerous ones.
