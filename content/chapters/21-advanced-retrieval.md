---
title: Advanced retrieval
part: Retrieval
minutes: 14
summary: Query rewriting, multi-step search, graphs, and answering from databases.
book: 6:268-275
terms: query rewriting contextual retrieval agentic RAG text-to-SQL tabular multimodal RAG
---
Your [RAG system](#/c/rag) answers most questions well. A few kinds keep failing: "And for contractors?", "How many tickets did we close in March?", "Which of our suppliers belong to the same owner?" Better vectors will not help with any of them, because each fails for another reason. This chapter goes through the reasons, and gives each its remedy.

After this chapter you can:

- turn an unclear question into one or more good searches
- let a model search in several steps, within a budget
- answer questions about numbers from a database, safely
- choose the tool for a question, and leave out what you do not need

You need the whole path from [chunks](#/c/chunking) to [RAG](#/c/rag). For one section it helps to have seen SQL.

## Do you need any of this?

Each method in this chapter costs something: another call to a model, more time, another part that can break. And each repairs one particular kind of failure. So begin at the other end. Take twenty questions that your system got wrong, and write next to each *why*:

- The search did not understand the question.
- The answer needs two facts from two places.
- The answer must be calculated.
- The answer lies in the connection between things.

Then read the section for the largest group. If you cannot name the failure and show it in your test cases, you are adding delay for nothing.

## Fix the question

The commonest reason is the first. In a conversation, people say "What about for contractors?" and everybody knows what they mean. A search engine does not. It looks for texts that are similar to this sentence, and finds nothing useful.

So a small model works on the question before the search does. There are several ways:

| Technique | What it does | Cost |
|---|---|---|
| Rewrite | Turns a follow-up into a full question | One small call |
| Decompose | Splits a two-part question into two searches | One call, more searches |
| Expand | Searches several phrasings and fuses them | More searches |
| Hypothetical answer | Embeds a made-up answer instead of the question | One call. Can mislead |
| Filter extraction | "Last month's invoices" becomes a date filter | One call. Very effective |

The fourth row needs a word of explanation. A question and its answer often look quite different. So you let the model *invent* an answer, and search for texts that resemble it. The invented answer may be wrong. It only has to sound like the page you are looking for. That is clever, and sometimes it leads you to the wrong page.

The last row is the least spectacular and often the most useful. "Last month's invoices" is not a question about meaning at all. It is a date.

```note contexttrace Scoring multi-fact decomposition honestly
"How many days can I work from home, and how much funding can I get for training?" is a textbook decomposition case in **ContextTrace**, just as "waterproof trail shoes that match this photo" splits structured filters and visual retrieval in an **Image search** or **Recommender** pipeline. Search once per sub-question and merge the evidence, then score **evidence coverage** (did retrieval return *every* required fact, not just one?). Watch out for a classic harness bug when adding a harder multi-fact suite: make sure your runner actually switches to the multi-fact cases and checks every expected fact field rather than silently falling back to an easy single-fact set and reporting a flattering 100%.
```

## Rewriting, done carefully

Rewriting the question is a small job, and it goes wrong in two typical ways. Sometimes the model *answers* the question instead of rewriting it. And sometimes it adds something that nobody said: "How much leave do I get?" becomes "How much leave do full-time employees in Lagos get?"

So give it a clear task: return a question that can be understood without the conversation, and return the original if nothing is missing. Test this step alone, with thirty pairs. And always search with the original as well, and combine the two lists. Then a bad rewrite cannot lose everything.

Dividing a question is especially useful. The program below has a question with two parts, and four short texts. In both attempts, the search may return two texts. First it searches with the whole question, then with each part separately. What will the first attempt miss?

```python run Two questions in one, scored honestly
chunks = {
    "remote":   "employees may work from home three days per week",
    "training": "the training budget is 1500 a year",
    "office":   "how to get home from the office and how many days a week it is open",
    "travel":   "travel for training needs approval from your manager",
}
def search(q, k):
    words = set(q.lower().split())
    return sorted(chunks, key=lambda c: -len(words & set(chunks[c].split())))[:k]

question = "i have a small child and would like to know how many days per week i can work from home and what is the training budget"
parts = ["how many days per week can i work from home", "what is the training budget"]   # a model writes these
needed = {"remote", "training"}
for name, found in (("one search", search(question, 2)), ("one per part", [search(p, 1)[0] for p in parts])):
    print(f"{name:13s} {found}  facts covered {len(needed & set(found))}/{len(needed)}")
```

The first part of the question is long and full of small talk, so it filled both places, one of them with a page about the way home. The training budget never arrived. Searching for each part found both facts, with the same two places.

## Let the model search

With a divided question you know in advance what to look for. Sometimes you only know it after reading the first result. "Which policy applied when this contract was signed?" You need the contract first, then its date, and only then the right policy.

For such questions you give the search to the model as a tool. It searches, reads, notices that something is missing, and searches again. This is called **agentic retrieval**.

It is slower, costs more, and goes a different way each time. A good compromise is to do one normal search first, and to allow the model up to three more if that was not enough.

For program code and other tidy files, simple tools often beat embeddings: list the files, look for a word, open a file. The names carry meaning, and the result is never out of date.

## An agentic search loop

How do you keep such a model from searching forever? With a loop that has a budget:

```python The loop, with a budget
found, notes = {}, []
for round in range(4):
    step = model.decide(question, notes, titles=[c.title for c in found.values()])
    if step.action == "answer":
        break
    new = [c for c in search(step.query, user=user) if c.id not in found]
    if not new:
        notes.append(f"'{step.query}' found nothing new")      # tell it, or it will ask again
        continue
    found.update({c.id: c for c in new})
    notes += [f"[{c.id}] {c.text}" for c in rerank(step.query, new)[:4]]
return answer(question, notes)      # also when the budget has run out
```

Read it line by line. In each round the model decides: search again, or answer. `found` collects what is known so far. After four rounds it is over, and the model answers with what it has.

Three small things in it do the real work:

- Only *new* results count. Otherwise the same page appears in every round.
- A search without success is reported back. Without this line, the model would ask the same thing again.
- When the budget is used up, it must answer, or admit that it did not find enough.

Is the effort worthwhile? Compare it with a simple search, for easy and hard questions *separately*. The typical result: nothing gained for the easy ones, at several times the price, and a clear gain where two or more documents are needed. So search simply first, and use the loop only when the first attempt is weak.

## Tables and databases

"How many tickets did we close in March?" No text in the world contains this answer. It has to be counted. If you turn the rows of a table into vectors and hope that the model adds them up, you get a number that looks good and is wrong.

Instead, let the model write a query, and let the database calculate. That is called **text to SQL**. The model is good at writing, and the database never makes a mistake in adding:

```flow Text to SQL, safely
Question -> Pick tables | from described schemas -> Write SQL -> Check | parse it, SELECT only, add a limit -> Run | read-only role, timeout -> Explain | show the query and the result
```

The box in the middle is the important one. The text of this query comes from a model, and that model has read the text of a stranger. You must not simply run it. Write a first check:

```exercise A first gate for generated SQL
Return `True` only for a single `SELECT` statement with no forbidden keyword. Match whole words, ignore case, and allow one trailing semicolon.
=== starter
import re
FORBIDDEN = ["insert", "update", "delete", "drop", "alter", "grant", "truncate", "create"]

def looks_safe(sql):
    return True

print(looks_safe("DROP TABLE users"))
=== check
Allows a select :: looks_safe("SELECT name FROM users;") is True
Blocks a drop :: looks_safe("DROP TABLE users") is False
Blocks a second statement :: looks_safe("SELECT 1; DELETE FROM users") is False
Whole words only :: looks_safe("select updated_at, created_by from users") is True
=== hint
Strip whitespace and one trailing `;`. Reject if `;` remains or it does not start with `select`. Then test each word with `\b`.
=== solution
import re
FORBIDDEN = ["insert", "update", "delete", "drop", "alter", "grant", "truncate", "create"]

def looks_safe(sql):
    s = sql.strip().removesuffix(";").strip().lower()
    if ";" in s or not re.match(r"select\b", s):
        return False
    return not re.search(r"\b(" + "|".join(FORBIDDEN) + r")\b", s)

print(looks_safe("DROP TABLE users"))
```

This is only a *first* gate, and somebody will find a way around a check that looks at words. The real protection is in the database: a user for this purpose that may only read, and only a few approved views.

```note pitfall Unbounded text-to-SQL locks production replicas and leaks tenants
Allowing model-generated `SELECT` queries against your main database without hard guardrails fails fast. One bad four-way join without indexes can scan 50 million rows for eight minutes, pegging CPU at 100% and starving live web traffic; one forgotten `WHERE tenant_id = ...` filter exposes another customer's revenue numbers. Run generated SQL strictly through a read-only role restricted to per-tenant views, enforce `statement_timeout = '3s'`, and inject an automatic `LIMIT` before execution.
```

## Text to SQL needs a dictionary

Models rarely make mistakes in the grammar of SQL. They make mistakes in the *meaning*. "How many active customers do we have?" Does that mean customers who logged in during the last 30 days, or customers who pay? Your company knows. The model takes one of the two, and does not mention it.

So give it what a new colleague would need:

- **A dictionary**: what your company means by "active", "revenue" or "churn".
- **A few solved examples** that are close to the question.
- **The real values** of the columns: "status is one of: open, closed, on_hold". Otherwise it searches for `'Open'` and finds nothing.
- **One second chance** with the error message, if the query fails.

And show the user the query, or at least a sentence about it: "I counted customers with a login in the last 30 days." Then they can object. [The SQL analyst](#/b/sql-analyst) builds all of this.

## Graphs

The last kind of difficult question is about connections. "Which suppliers share a director with a company we have blocked?" One document names the director of one company, another document that of the other. No single text contains the answer, so no search can find it.

A **knowledge graph** stores things and the links between them: "Delta Foods, director, R. Okafor". Then such a question is a walk along the links.

But somebody has to build the graph and keep it up to date, and that is serious work. Use it if the connections *are* the product, as in fighting fraud or searching for patents. For broad questions such as "What are the main themes?" you do not need one. Summaries of groups of documents, written in advance, usually do.

## Knowledge graphs, soberly

If you do need one, this is the work, in five steps: choose a few kinds of things and links, let a model extract them with a [schema](#/c/structured-output), **merge the names**, store the source of every link, and update everything when a document changes.

The third step is the hard one. "ACME Ltd" and "Acme Limited" are the same company. "J. Smith" in two documents may be two people. If you merge too eagerly, two people become one. If you are too careful, every company exists five times.

The program below has six links, and answers the question about the directors. Can you find the answer by reading the list, before you run it?

```python run A question that search cannot answer
links = [("Delta Foods", "director", "R. Okafor"), ("Harbour Trade", "director", "R. Okafor"),
         ("Harbour Trade", "status", "blocked"), ("Delta Foods", "supplies", "us"), ("Nile Parts", "supplies", "us"),
         ("Nile Parts", "director", "S. Bauer")]
who = lambda rel, obj: {a for a, r, b in links if r == rel and b == obj}
directors = lambda company: {b for a, r, b in links if a == company and r == "director"}
for supplier in sorted(who("supplies", "us")):
    for bad in who("status", "blocked"):
        shared = directors(supplier) & directors(bad)
        if shared: print(f"{supplier} shares {shared} with blocked {bad}")
```

No document says "Delta Foods is a risk". The answer exists only if you connect two facts. Notice also how little was needed: six rows, and a few lines of code. For many companies, three ordinary tables in Postgres are enough of a graph. "GraphRAG" is not a better starting point for ordinary questions.

## Pick the tool for the question

You have now seen a remedy for each kind of question. Together they give you a table that tells you what to use:

| The question | The tool |
|---|---|
| "What does policy X say?" | Hybrid retrieval |
| "How many… / total… / average…" | SQL |
| "Where is my order?" | An API call |
| "Compare A and B across these reports" | Decompose, then retrieve for each part |
| "What are the main themes?" | Summaries of groups, made in advance |
| "Who is connected to whom?" | Graph or joins |
| "Where is this function used?" | Text search and code tools |

A small model can make this choice for you, as a **router**. Give it these tools, and one more: "ask the user what they mean". Such a router with simple tools behind it beats any single clever method. Test it like the classifiers in [machine learning](#/c/machine-learning), and look at which kinds of questions it confuses.

```note production Hybrid RAG vs agentic search, semantic layers, and GraphRAG
Plain hybrid search plus reranking answers ~80% of enterprise questions in under a second. Keep it as your baseline. Add a lightweight query rewriter only for multi-turn follow-ups, and route aggregations to SQL over a governed semantic layer (curated Postgres views, dbt MetricFlow, or Cube) rather than raw schemas. Reserve agentic loops for hard multi-document synthesis, and reach for knowledge graphs (Neo4j or Postgres edge tables) only for explicit relationship queries; GraphRAG's entity-extraction and maintenance costs rarely pay off on ordinary Q&A.
```

## What to remember

- Name the failure first, then choose the method. Otherwise you only add delay.
- Rewrite unclear questions, divide double ones, and always search with the original as well.
- A search loop helps with questions that need several documents. Give it a budget.
- Let the database calculate. Run generated queries with a user that can only read.
- Graphs are for connections, and three tables may be enough.

In the search loop, a model decided by itself what to do next. That is the subject of the next part, and it begins with [tools](#/c/tool-use). To practise, build [the SQL analyst](#/b/sql-analyst) or [the research agents](#/b/research-agents).

```quiz
Q: What truly protects the database in a text-to-SQL feature?
- A strict prompt
- A keyword filter
+ A read-only role limited to approved views
> Prompts and filters can be bypassed. Permissions in the database cannot be talked out of.

Q: "Total sales by region last quarter" should be answered by:
+ A generated query that the database runs
- Vector search over rows
- A bigger context window
> Aggregation is what databases are for. Language models are unreliable at adding long lists.

Q: An agentic search asks nearly the same query four times. What is usually missing?
- A larger model
+ Telling it that the search found nothing new
- A higher budget
> Without that feedback every round looks the same to the model. Record failed attempts in its notes.

Q: Agentic retrieval beats plain retrieval by 1 point overall and costs six times as much. What do you check before rejecting it?
+ The result on multi-document questions alone
- The colour of the dashboard
- Whether top-k was 5
> The average hides where it helps. If it wins clearly on hard questions, route only those to it.
```
