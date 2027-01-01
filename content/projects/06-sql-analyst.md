---
title: Data analyst that shows its work
level: Core
time: about 2 weeks
summary: Ask a database questions in plain language, safely, and see the query behind each number.
needs: advanced-retrieval, structured-output, security, retrieval-evaluation
book: 6:273-281; 4:161-172
terms: text-to-SQL tabular query functional correctness execution
---
"What did we earn in Lagos last quarter?" Your tool answers: 48,200. It sounds precise, there is a chart, and the number goes into a presentation. It is also wrong, because the query counted some orders three times. No error appeared. This brief is about that kind of mistake.

When you have finished, you can:

- turn a question in plain language into a query, and run it safely
- define words such as "revenue" once, so that everybody gets the same answer
- recognise a wrong total that looks right
- show a number in a way that lets others notice a mistake

Build [Ask the database](#/b/sql-analyst) in the app first. Here you use a larger database, real questions and a real model. You should be able to read a simple `SELECT` with a `JOIN`. The theory is in [advanced retrieval](#/c/advanced-retrieval), [structured output](#/c/structured-output), [security](#/c/security) and [evaluating retrieval](#/c/retrieval-evaluation).

## What you are building

You are building a tool for questions such as "Which products lost the most revenue in Lagos last quarter?" It writes the database query, runs it safely, and shows a table and a chart. If a question isn't clear, it says so.

```flow
Question -> Clear enough? | or ask back -> Choose tables -> Write SQL -> Check -> Run read-only -> Explain with the query visible
```

Look at the last box. The query is always shown with the answer. Most people will not read it. But the one person who knows the data will, and that is how mistakes get found.

## Follow one question

Take the example, "Which products lost the most revenue in Lagos last quarter?" It sounds simple, and it hides at least three decisions.

1. **Is it clear?** "Lost" could mean the biggest fall since the quarter before, or the largest refunds. The tool asks, or it picks one and says so.
2. **Terms.** *Revenue* comes from a glossary. *Last quarter* becomes two dates in the time zone of the shop, worked out by code.
3. **Tables.** A search returns `sales_lines`, `products` and `shops`. Their descriptions go into the prompt, with two similar questions that were solved before.
4. **Query.** The model writes it, and a parser checks it against the columns that exist. A misspelt column goes back with the list of real ones.
5. **Run.** It runs as a user with few rights, for at most 10 seconds.
6. **Sanity.** No rows? A total ten times as high as last month? Then say so before you show a chart.
7. **Explain.** The period, the definitions and the query, in that order.

The model does one of these seven steps alone, the fourth. The others are where trust comes from.

## Every part, and why it exists

These parts do the work in that list. Read the last column as a list of accidents.

| Part | Holds or does | Without it |
|---|---|---|
| Glossary | `revenue = sum(amount) where status = 'paid', refunds as negatives` | Two people get two answers to one question |
| Table cards | Purpose, one row means what, columns, joins, warnings | The model guesses from column names |
| Table chooser | Search over the cards | Hundreds of tables fill the context and mislead |
| Example store | Checked question and query pairs | The same mistake every week |
| Parser and checker | One statement, `SELECT` only, known tables, a limit | Errors arrive late and from the database |
| Limited role | Grants on reporting views | One clever sentence away from an incident |
| Result card | Table, query, definitions, period, row count | Wrong numbers look exactly like right ones |

A **table card** is a short description of one table. Its most useful line is **"one row means…"**. "One row is one order *line*", and not one order, prevents the most common wrong total there is. You will see it happen before stage 5.

## How the stages connect

First you make the data understandable, then you let a model use it, then you find out how often it is wrong.

1. **A database.** There is something worth asking, with real traps in it.
2. **Descriptions.** The words and tables have a fixed meaning.
3. **Generate and check.** Questions become queries that run.
4. **Safety.** No query can do damage.
5. **Scores.** You know how many answers are *right*, not only how many ran.
6. **Visible mistakes.** Users can catch the rest.

Between stage 3 and stage 5 lies the most important difference in this brief. A query that runs has proved only that its grammar is fine.

## Stage 1: A database worth asking about

A clean practice database teaches you nothing, since every query on it is right. Real data has history. So use a public sample shop, or generate a year of sales, and make sure that it contains these traps:

1. refunds as rows with a negative amount
2. orders by test customers
3. two date columns, for example ordered and paid
4. prices in cents
5. shops in two time zones

Then write down, in one paragraph, what "revenue" means here. Do refunds count? Tax? The day of the order, or the day of the payment? You will notice that the question is not technical at all.

**Finished when** you have written down what "revenue" means here, exactly.

## Stage 2: Describe the data

You know the traps, because you built them. The model sees only names such as `amount` and `created_at`, and it will guess. So give it what you would give a new colleague.

1. Write a card for each table: its purpose, what one row means, the columns with sample values, and the warnings.
2. Write down the correct joins between tables.
3. Define each business term once: revenue, active customer, churn.
4. Keep everything in files, next to the code, so that changes are reviewed.

This is called a **semantic layer**: a layer of meaning between the words people use and the tables. It will improve your results more than any trick in the prompt.

**Finished when** a new colleague could write correct queries from your document.

## Stage 3: Generate and check

Now the model can write a query. Do not run it yet. A query is text from a model, so treat it as you treated the invoices: check first.

1. Find the cards that fit the question and send only those. Hundreds of tables would fill the prompt and mislead the model.
2. Parse the reply with a real SQL parser such as `sqlglot`. Searching the text for forbidden words is not enough.
3. Allow exactly one `SELECT` with known tables and columns, and add a `LIMIT`.
4. Send errors back at most twice. After that, tell the user that it did not work.

**Finished when** 50 varied questions run without an execution error. Whether they are right comes in stage 5.

## Stage 4: Make it safe

Your parser refuses everything except a `SELECT`. What if it has a bug? Then one clever sentence stands between a stranger and your data. The protection that really counts sits in the database itself, where no prompt can reach it.

```sql The protection that counts
CREATE ROLE analyst_bot LOGIN PASSWORD '…' NOSUPERUSER;
GRANT USAGE ON SCHEMA reporting TO analyst_bot;
GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO analyst_bot;   -- approved views only
ALTER ROLE analyst_bot SET statement_timeout = '10s';
ALTER ROLE analyst_bot SET default_transaction_read_only = on;
```

This creates a user that can read the approved views in one schema and nothing else. It also stops every query after 10 seconds. Rely on the `GRANT` lines above all: a session can switch the read-only default off again, but it cannot give itself rights.

1. Create views without personal data, and give the role access only to them.
2. If users may see different rows, add a rule for that in the database as well.
3. Sign in as this role yourself, and try to delete, change and read what you should not.

**Finished when** you connect as that role yourself and cannot do damage.

## The bug that looks right

Your tool is safe, and its queries run. So are the answers right? SQLite runs in this page, so try it. There are three orders, and each has a shipping cost of 10. Two of them went to Lagos. The total shipping cost for Lagos is therefore 20. Order 1 contains three products. Both queries below work. What will the first one say?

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

It says 40. Joining the orders with their lines repeats an order once for each of its lines. Order 1 has three lines, so its shipping cost is added three times. This is called a **fan-out**. There is no error and no warning, and the chart looks fine.

The last lines show a cheap way to notice it: four joined rows for only two orders. Build this check into your tool.

## Stage 5: Score by result

Since a wrong query can look perfect, you need questions with known answers.

1. Write 80 questions, each with a reference query that you have checked by hand.
2. Run both queries and compare the **result tables**, not the SQL. Many different queries are correct.
3. Ignore the order of the rows, unless the question asks for one.
4. Include unclear questions. The right reaction there is to ask back, or to state the assumption.
5. Sort every error into one group: wrong table, wrong join, wrong filter, wrong definition, wrong interpretation.

Each group has its own cure. Wrong joins need better cards, and wrong definitions need a better glossary. Hardly any of them needs a larger model.

**Finished when** you can divide your errors into these five groups.

## Stage 6: Make mistakes visible

Suppose 90% of your answers are right. Then one in ten is wrong, and it looks like the other nine. You cannot remove it, but you can help people to notice it.

1. Put the period in plain words above the chart: "1 July to 30 September, Lagos time".
2. Show the definition of each term that was used: "Revenue excludes refunds."
3. Show the number of rows, and the query behind a click.
4. If the tool made an assumption, say so at the top, and offer the other reading.

Then show it to somebody who does not write code. Give them an answer with a wrong date range, and say nothing.

**Finished when** a non-programmer spots a wrong date range from the screen.

## Decisions you will have to defend

People will base real decisions on these numbers, so expect to be asked how they come about. The second row has no exception, and that is on purpose.

| Question | Start with | Change when |
|---|---|---|
| Free SQL, or fixed measures the model picks from? | Free SQL over a few clean views | Official numbers are involved: then fixed measures |
| Raw tables or views? | Views | Never raw tables. They hold personal data and old mistakes |
| Send result rows back to the model? | Only a few, for the explanation | The data is sensitive: then none, and explain from the query |
| Unclear question: ask or assume? | Assume the common reading, and show it | The two readings give very different answers |

## When the numbers move, look here first

Sooner or later somebody says: "Your number is not the same as mine." Do not begin with the SQL. Most of the time, both queries are right and answer different questions.

- **A total disagrees with finance.** Compare definitions before queries. Refunds, tax and time zone explain most of it.
- **Accuracy fell after a release elsewhere.** A column was renamed or got a new meaning. Test the cards against the live schema every night.
- **Queries time out.** Look for a missing date filter on a large table, and make it a rule in the checker.

## What breaks in production

Your own database stood still while you built this. A real one changes every week, and other systems depend on it. That is where these failures come from.

| Failure | Why | Defence |
|---|---|---|
| Plausible but wrong total | A join duplicated rows | Test totals, describe the joins |
| Database slows for everyone | Heavy query on the main server | Replica, timeout, limit |
| Two answers for one term | Definitions disagree | One semantic layer |
| Column renamed | The descriptions are old | Generate from the schema, test nightly |

## Dropped into a system like this at work

Somebody has already connected a model to the company's database. Ask at once:

- Which role does it connect with?
- Where is "revenue" defined?
- How is correctness tested?
- Can a user see the query?
- Who is told when a wrong number reaches a board meeting?

Begin with the first question. If the answer is "the normal application user", repair that today, and the rest later.

## What to remember

- A query that runs is not yet a query that is right.
- Define each business term once, in one place.
- Say for every table what one row means. That prevents the fan-out.
- Safety belongs into the rights of the database role, not into the prompt.
- Compare results, not SQL, and show people what the number is based on.

So far you have handled one question or one document at a time, while somebody watched. Next come ten thousand in one night, while nobody does: [Document processing at scale](#/p/document-pipeline).

```quiz
Q: Two different queries return the same correct table. How do you score them?
+ Both correct
- Only the one matching the reference
- Prefer the shorter
> Functional correctness is about the result. Text comparison would punish valid alternatives.
```
