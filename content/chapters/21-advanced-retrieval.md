---
title: Advanced retrieval
part: Retrieval
minutes: 17
summary: Query rewriting, multi-step search, graphs, and answering from databases.
book: 6:268-275
terms: query rewriting contextual retrieval agentic RAG text-to-SQL tabular multimodal RAG
---
## Fix the question

"What about for contractors?" retrieves nothing useful by itself.

| Technique | What it does | Cost |
|---|---|---|
| Rewrite | Turns a follow-up into a full question | One small call |
| Decompose | Splits a two-part question into two searches | One call, more searches |
| Expand | Searches several phrasings and fuses them | More searches |
| Hypothetical answer | Embeds a made-up answer instead of the question | One call. Can mislead |
| Filter extraction | "Last month's invoices" becomes a date filter | One call. Very effective |

```note contexttrace Scoring multi-fact decomposition honestly
"How many days can I work from home, and how much funding can I get for training?" is a textbook decomposition case in **ContextTrace**, just as "waterproof trail shoes that match this photo" splits structured filters and visual retrieval in an **Image search** or **Recommender** pipeline. Search once per sub-question and merge the evidence, then score **evidence coverage** (did retrieval return *every* required fact, not just one?). Watch out for a classic harness bug when adding a harder multi-fact suite: make sure your runner actually switches to the multi-fact cases and checks every expected fact field rather than silently falling back to an easy single-fact set and reporting a flattering 100%.
```

## Let the model search

In agentic retrieval, search is a tool. The model looks, reads, decides that something is missing, and searches again. This suits research questions and messy collections. It is slower, costs more, and varies between runs. A good compromise is one normal retrieval, with permission for up to three more searches.

For code and other well-organised files, plain tools such as file listing and text search often beat embeddings, because the names carry meaning and the results are never stale.

## Graphs

Some questions are about connections: "Which suppliers share a director with a company we blocked?" No single chunk holds that. A graph of entities and links does. Building one means extracting entities with a model, merging duplicates and keeping it all current, which is serious work. Use it when relationships are the product. For broad questions such as "what are the main themes?", summaries of groups of documents are often enough.

## Tables and databases

Do not embed rows and hope the model adds them up. Let it write a query and let the database calculate.

```flow Text to SQL, safely
Question -> Pick tables | from described schemas -> Write SQL -> Check | parse it, SELECT only, add a limit -> Run | read-only role, timeout -> Explain | show the query and the result
```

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

This is only a first gate, and text checks can be fooled. The real protection is a database role that has read access to approved views and nothing else.

```note pitfall Unbounded text-to-SQL locks production replicas and leaks tenants
Allowing model-generated `SELECT` queries against your main database without hard guardrails fails fast. One bad four-way join without indexes can scan 50 million rows for eight minutes, pegging CPU at 100% and starving live web traffic; one forgotten `WHERE tenant_id = ...` filter exposes another customer's revenue numbers. Run generated SQL strictly through a read-only role restricted to per-tenant views, enforce `statement_timeout = '3s'`, and inject an automatic `LIMIT` before execution.
```

## Do you need any of this?

Each technique fixes a specific failure. If you cannot name the failure and show it in your evaluation set, you are adding delay for nothing.

## Rewriting, done carefully

A good rewriter gets the last few turns and returns a standalone question, or the original if nothing is needed. It has two typical failures: it *answers* instead of rewriting, and it adds assumptions ("for full-time employees in Lagos"). Test it with 30 pairs of its own. Always search with the original as well, and fuse the two, so that a bad rewrite cannot lose everything.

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

The long first half filled both places, so the training budget never arrived. Splitting also removed the small talk. Both searches used the same two places.

## An agentic search loop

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

Three parts do the real work: only *new* results count, failed searches are reported back, and it must answer or admit defeat when the budget ends.

Compare it honestly with plain retrieval, on easy and hard questions separately. A typical result: no gain on simple ones at several times the cost, and a clear gain on questions that need two or more documents. Then route: plain first, loop only when the first try is weak.

## Knowledge graphs, soberly

Building one: choose a small set of entity and relation types → extract with a schema → **merge names** ("ACME Ltd", "Acme Limited") → store the source of each link → update when documents change. Merging is the hard part. Too eager and two people become one. Too careful and every company exists five times.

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

No document says "Delta Foods is a risk". The answer exists only by joining. If your users ask such questions, a graph, or just three ordinary tables in Postgres, is worth it. "GraphRAG" is not a better default for ordinary questions.

## Text to SQL needs a dictionary

Most wrong queries come from meaning, not syntax. "Active customers": logged in within 30 days, or paying? Write definitions down, show the model a few solved examples close to the question, give it real values for the columns ("status is one of: open, closed, on_hold"), and let it see the error message once. Project 6 builds this in full.

## Pick the tool for the question

| The question | The tool |
|---|---|
| "What does policy X say?" | Hybrid retrieval |
| "How many… / total… / average…" | SQL |
| "Where is my order?" | An API call |
| "Compare A and B across these reports" | Decompose, then retrieve for each part |
| "What are the main themes?" | Summaries of groups, made in advance |
| "Who is connected to whom?" | Graph or joins |
| "Where is this function used?" | Text search and code tools |

A small router model that chooses between these, with "ask the user" as one of the options, beats any single clever method. Evaluate the router as a classifier, with its own confusion matrix.

```note production Hybrid RAG vs agentic search, semantic layers, and GraphRAG
Plain hybrid search plus reranking answers ~80% of enterprise questions in under a second. Keep it as your baseline. Add a lightweight query rewriter only for multi-turn follow-ups, and route aggregations to SQL over a governed semantic layer (curated Postgres views, dbt MetricFlow, or Cube) rather than raw schemas. Reserve agentic loops for hard multi-document synthesis, and reach for knowledge graphs (Neo4j or Postgres edge tables) only for explicit relationship queries; GraphRAG's entity-extraction and maintenance costs rarely pay off on ordinary Q&A.
```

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
