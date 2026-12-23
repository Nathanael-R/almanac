---
title: Data analyst that shows its work
level: Core
time: about 2 weeks
summary: Ask a database questions in plain language, safely, and see the query behind each number.
needs: advanced-retrieval, structured-output, security, retrieval-evaluation
book: 6:273-281; 4:161-172
terms: text-to-SQL tabular query functional correctness execution
---
## What you are building

A tool for questions such as "Which products lost the most revenue in Lagos last quarter?" It writes SQL, runs it safely, shows the table and a chart, and admits when a question is unclear.

```flow
Question -> Clear enough? | or ask back -> Choose tables -> Write SQL -> Check -> Run read-only -> Explain with the query visible
```

## Stage 1: A database worth asking about

Use a public sample shop database or generate a year of sales. Include traps: refunds as negative rows, test customers, two date columns, prices in cents, and two time zones.

**Finished when** you have written down what "revenue" means here, exactly.

## Stage 2: Describe the data

Write a description of each table and column, with sample values and the correct joins. Define business terms once: revenue, active customer, churn. This **semantic layer** will improve results more than any prompt trick.

**Finished when** a new colleague could write correct queries from your document.

## Stage 3: Generate and check

Give the model only the relevant tables. Parse the result with a real SQL parser such as `sqlglot`. Allow one `SELECT`, add a `LIMIT`, and send errors back at most twice.

**Finished when** 50 varied questions run without an execution error. Correctness comes next.

## Stage 4: Make it safe

```sql The protection that counts
CREATE ROLE analyst_bot LOGIN PASSWORD '…' NOSUPERUSER;
GRANT USAGE ON SCHEMA reporting TO analyst_bot;
GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO analyst_bot;   -- approved views only
ALTER ROLE analyst_bot SET statement_timeout = '10s';
ALTER ROLE analyst_bot SET default_transaction_read_only = on;
```

Rely on the grants first: a session can switch the read-only default off again. Apply row-level rules for each user.

**Finished when** you connect as that role yourself and cannot do damage.

## Stage 5: Score by result

Write 80 questions with reference queries. Compare **result tables**, not SQL text, since many queries are correct. Ignore row order unless the question asks for it. Include unclear questions, where the right response is to ask.

**Finished when** you can divide errors into wrong table, wrong join, wrong filter, wrong definition and wrong interpretation.

## Stage 6: Make mistakes visible

Show the query, the definition of each term, the number of rows, and the period covered, in plain words. "Revenue excludes refunds. 1 July to 30 September, Lagos time."

**Finished when** a non-programmer spots a wrong date range from the screen.

## Every part, and why it exists

| Part | Holds or does | Without it |
|---|---|---|
| Glossary | `revenue = sum(amount) where status = 'paid', refunds as negatives` | Two people get two answers to one question |
| Table cards | Purpose, one row means what, columns, joins, warnings | The model guesses from column names |
| Table chooser | Search over the cards | Hundreds of tables fill the context and mislead |
| Example store | Checked question and query pairs | The same mistake every week |
| Parser and checker | One statement, `SELECT` only, known tables, a limit | Errors arrive late and from the database |
| Limited role | Grants on reporting views | One clever sentence away from an incident |
| Result card | Table, query, definitions, period, row count | Wrong numbers look exactly like right ones |

The most useful line in a table card is **"one row means…"**. "One row is one order *line*" prevents the most common wrong total there is, as you will see below.

## Follow one question

"Which products lost the most revenue in Lagos last quarter?"

1. **Unclear?** "Lost" could mean the biggest fall from the quarter before, or the biggest refunds. The tool asks, or picks one and says so.
2. **Terms.** *Revenue* comes from the glossary. *Last quarter* becomes two dates, in the shop's time zone, worked out by code.
3. **Tables.** Search returns `sales_lines`, `products`, `shops`. Their cards go into the prompt with two similar solved examples.
4. **Query.** Written, parsed, checked against the known columns. A misspelt column goes back with the list of real ones.
5. **Run.** As the limited role, for at most 10 seconds.
6. **Sanity.** No rows? A total ten times last month's? Say so before showing a chart.
7. **Explain.** Period, definitions and query, in that order.

## The bug that looks right

SQLite runs in this page. Both queries work. Only one is true.

```python run A join that invents money
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE orders(id INTEGER, city TEXT, shipping REAL);
CREATE TABLE lines(order_id INTEGER, product TEXT, amount REAL);
INSERT INTO orders VALUES (1,'Lagos',10),(2,'Lagos',10),(3,'Abuja',10);
INSERT INTO lines VALUES (1,'kettle',30),(1,'cups',12),(1,'tea',5),(2,'kettle',30),(3,'tea',5);
""")
wrong = "SELECT SUM(o.shipping) FROM orders o JOIN lines l ON l.order_id = o.id WHERE o.city = 'Lagos'"
right = "SELECT SUM(shipping) FROM orders WHERE city = 'Lagos'"
print("with the join:   ", db.execute(wrong).fetchone()[0])
print("without the join:", db.execute(right).fetchone()[0])

# A cheap automatic warning: does the join repeat rows of the table we add up?
joined, distinct = db.execute("SELECT COUNT(*), COUNT(DISTINCT o.id) FROM orders o JOIN lines l ON l.order_id = o.id WHERE o.city = 'Lagos'").fetchone()
print(f"{joined} joined rows for {distinct} orders", "-> each order is counted more than once" if joined > distinct else "")
```

This is called a **fan-out**. Order 1 has three lines, so its shipping is added three times. No error, no warning, and a chart that looks fine. Build that last check into your tool.

## Decisions you will have to defend

| Question | Start with | Change when |
|---|---|---|
| Free SQL, or fixed measures the model picks from? | Free SQL over a few clean views | Official numbers are involved: then fixed measures |
| Raw tables or views? | Views | Never raw tables. They hold personal data and old mistakes |
| Send result rows back to the model? | Only a few, for the explanation | The data is sensitive: then none, and explain from the query |
| Unclear question: ask or assume? | Assume the common reading, and show it | The two readings give very different answers |

## When the numbers move, look here first

- **A total disagrees with finance.** Compare definitions before queries. Refunds, tax and time zone explain most of it.
- **Accuracy fell after a release elsewhere.** A column was renamed or got a new meaning. Test the cards against the live schema every night.
- **Queries time out.** Look for a missing date filter on a large table, and make it a rule in the checker.

## What breaks in production

| Failure | Why | Defence |
|---|---|---|
| Plausible but wrong total | A join duplicated rows | Test totals, describe the joins |
| Database slows for everyone | Heavy query on the main server | Replica, timeout, limit |
| Two answers for one term | Definitions disagree | One semantic layer |
| Column renamed | The descriptions are old | Generate from the schema, test nightly |

## Dropped into a system like this at work

Ask: which role does it connect with? Where is "revenue" defined? How is correctness tested? Can a user see the query? Who is told when a wrong number reaches a board meeting?

```quiz
Q: Two different queries return the same correct table. How do you score them?
+ Both correct
- Only the one matching the reference
- Prefer the shorter
> Functional correctness is about the result. Text comparison would punish valid alternatives.
```
