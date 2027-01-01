---
title: Ask the database
level: Medium
summary: Somebody asks "What was our revenue in February?", a model writes the database query, and a number comes back. You build everything that decides whether this number can be trusted.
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

## What you will build

A company's numbers are in a **database**, and to get them out you need **SQL**, a language that most people in the company do not speak. You build an assistant that translates: a question in plain words goes in, and a table comes out, together with the query that produced it.

A small shop database and a stand-in model are in `shop.py`. The model behaves like a real one: it writes better queries if you describe the data to it.

## Before you start

You need functions, dictionaries and exceptions. You do **not** need to know SQL. The first lesson explains the little that you need, and the model writes the rest.

## How the lessons connect

1. **Explain the data.** The model has never seen your tables (lesson 1).
2. **Prevent damage.** Nothing may be changed (lesson 2), and no query may block the database for everybody (lesson 3).
3. **Measure.** Compare what the queries find, not how they look (lesson 4).
4. **Make it useful.** Repair mistakes (lesson 5), let checked answers win (lesson 6), and give it to people who know no SQL (lesson 7).

## Why this matters at work

Companies have wanted this for decades, and now it works well enough to be used, by data platforms such as Snowflake, Databricks and Metabase. Queries that do not run are the smaller problem. The bigger one is a query that runs and answers a **different question**. "Revenue" may mean one thing to sales and another to accounting. No model can know which one you mean.

If you join a team with such a tool, look for a list of agreed definitions. If there is none, writing down the ten most important ones helps more than a better model.

## In production

Teams let the model work on a copy of the database, with a user that may only read, and a time limit for each query. The queries are checked with a real SQL parser instead of text patterns.

What goes wrong most often:

- **A list of forbidden words instead of real read-only access.** There is always one more way to write it.
- **No limit.** One forgotten condition connects every row with every other, and the database stands still.
- **Tables without explanations.** The model adds up cents, includes refunds, and calls the result revenue in euros.
