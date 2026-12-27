---
title: Ask the database
level: Medium
summary: Let anyone ask "What was our revenue in February?" in plain English and get a trustworthy number back. The model writes the SQL; you supply the schema context, enforce read-only safety, repair errors, and verify results against execution.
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

## Where you see this in real products

Business teams have wanted natural-language access to company data for decades, and text-to-SQL finally makes it practical, provided you engineer the guardrails around it:

- **"Chat with your data" analytics.** Data platforms like Databricks, Snowflake, BigQuery, and Metabase let analysts and product managers ask ad-hoc questions without writing every join by hand.
- **Internal operations and sales assistants.** Teams hook language models up to live reporting databases so account managers can check churn, pipeline, or inventory numbers on the fly, places where a confident wrong number is far worse than a slow answer.

## What to look for on an engineering team

Here is a lesson every analytics engineer learns the hard way: syntax errors are rarely the hardest part of text-to-SQL. The real trap is business ambiguity: "revenue" might mean gross bookings to sales, net paid invoices excluding refunds to finance, and cents rather than euros in the raw `orders` table. When you join a team building this, look immediately for a **semantic layer** (such as dbt metrics, Cube, or a curated dictionary of table notes and verified SQL examples) and verify that the database connection itself is strictly read-only. If no shared definitions exist yet, documenting the ten metrics everyone asks about will boost accuracy more than swapping to a bigger model.

## Production stack, trade-offs, and what blows up

The pure-Python SQLite guard and schema card you build here teach safe text-to-SQL anatomy; in production, teams point models at read-only replicas (`Postgres`, `Snowflake`, `BigQuery`) enforced by database row-level security, statement timeouts, a semantic layer (`dbt`, `Cube`), and SQL AST parsing (`sqlglot`) rather than regex checks. The trade-off is flexibility versus trust: open-ended SQL answers ad-hoc questions fast, while restricting models to pre-vetted parameterized metrics sacrifices breadth for finance-grade accuracy.

- **Relying on regex blocklists instead of a read-only role and AST parser:** a CTE, subquery, or inline comment slips past string filters, letting injected prompts mutate data or read system catalogs.
- **Omitting `LIMIT` caps and query timeouts on live warehouses:** one missing join predicate triggers a full-table Cartesian scan that stalls a replica or spikes serverless warehouse bills.
- **Passing raw schemas without semantic notes or tenant isolation:** the model silently sums refunded cents as euro revenue, or drops a tenant filter and leaks another customer's totals.
