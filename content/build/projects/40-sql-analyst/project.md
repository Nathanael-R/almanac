---
title: Ask the database
level: Medium
summary: "What was our revenue in February?" A model can write the SQL. You make sure it understands the tables, cannot break anything, and is right about the number.
teaches: Text-to-SQL, schema context, read-only guards, execution accuracy
milestones: The parts that do the work :: It writes safe SQL | The working program :: It repairs its mistakes, and checked answers win
run: python run.py
brief: sql-analyst
---
```play Ask a question
select question = What was our revenue in February?, How many customers are in Lagos?, Who spent the most?, List the cities :: Question
check notes = on :: Give the model notes about the columns
===
from schemacard import schema_card
from readonly import run_query
from shop import connect, model, NOTES
import view
db = connect(); sql = model(question, schema_card(db, NOTES if notes else {}))
view.message("SQL", sql)
r = run_query(db, sql)
view.table(r["columns"], r["rows"])
if "February" in question: view.say("Right: only paid orders, in euros." if notes else "Wrong twice: it counts refunds, and the number is in cents.", "good" if notes else "bad")
```

## Where you meet it

- **"Chat with your data"** in analytics products such as Databricks, Snowflake and Metabase.
- **Internal assistants** for sales and operations, where the exact number matters more than the wording.

## If you join a team that uses it

The hard part is never the SQL. It is that "revenue" means three things in three departments. Look for a **semantic layer** (dbt metrics, Cube, a page of definitions). If there is none, writing down the ten most used definitions is the most valuable thing you can do.
