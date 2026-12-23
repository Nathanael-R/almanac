---
title: ContextTrace in your repo
level: Core
time: 2 to 3 weeks
summary: The checklist for moving your finished steps into the real code, connecting real services, and putting it online.
needs: chunking, hybrid-and-reranking, rag, evaluation, retrieval-evaluation
book: 6:253-275; 4:200-208
terms: RAG retrieval chunks citations evaluation context
---
The steps in Fieldbook give you each file, tested against stand-ins. Here you connect them to Postgres, S3 and a real model, in your own code.

## Where you left it

You have more than half of a real system. This is what the code does today.

```flow Working
Upload .txt | hash, duplicate check, S3 -> Row in Postgres | status pending -> Index by hand | chunk, embed, store -> Retrieve by cosine distance -> Evaluation script and API
```

**Done well**: duplicates caught by hash, clean-up when a commit fails, embedding before deleting on re-index, a unique constraint on chunk position, saved evaluation runs, and a pure module for chunking.

**Missing**: generated answers, citations, automatic indexing, tests with assertions, a hard evaluation set, users and permissions.

## Stage 1: Repair the foundations

Work on a branch and commit what you have first, because several files are uncommitted.

1. `evaluate_retrieval` ignores which cases you wanted and always uses `eval_cases`. Pass the cases in. Your `multi-fact-baseline-v2.json` contains the easy questions, so rename or regenerate it.
2. `evaluate_evidence_coverage` reads `expected_facts`, but the cases define `expected_answer`. Pick one name.
3. Fill `chunking_strategy` from the function that ran. It currently always says `paragraph-aware-v1`.
4. Delete the commented-out block in `save_document_chunks`.
5. `storage.py` raises `ImportError` for a missing bucket name. Use `RuntimeError` with instructions.
6. Commit the "processing" status before the slow work begins.

```python One evaluation function, cases passed in
def evaluate_retrieval(session, cases, k_values=(1, 3, 5)):
    results = []
    for case in cases:
        found = retrieve_chunks(session, embed_question(case["question"]), top_k=max(k_values))
        texts = [c.content.casefold() for c, _ in found]
        ranks = [next((i for i, t in enumerate(texts, 1) if fact.casefold() in t), None) for fact in case["facts"]]
        results.append({
            "question": case["question"], "ranks": ranks,
            **{f"recall@{k}": sum(r is not None and r <= k for r in ranks) / len(ranks) for k in k_values},
        })
    return results
```

**Finished when** `pytest` runs chunking tests without a database, and each saved file truthfully describes its run.

## Stage 2: Make it hard

Run `scripts/fetch_handbook.py` and index 200 or more pages. Write 60 questions: single fact, two facts, different wording, similar policies that are easy to confuse, and 12 that the handbook cannot answer.

**Finished when** your score drops well below 100%. That is progress: now you can see.

## Stage 3: Index automatically

Add a worker that claims documents safely.

```sql Several workers, no double work
UPDATE documents SET status = 'processing', claimed_at = now()
WHERE id = (
  SELECT id FROM documents
  WHERE status = 'pending' OR (status = 'processing' AND claimed_at < now() - interval '10 minutes')
  ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED
) RETURNING id;
```

The `claimed_at` condition recovers documents whose worker died. You need a migration for that column. Embed in batches, since the API limits how much one request may hold.

**Finished when** you can kill the worker in mid-document, start it again, and get exactly one copy of every chunk.

## Stage 4: Better retrieval

Add a `tsvector` column with a GIN index, fuse with RRF, then try a reranker. Record every experiment as a row.

**Finished when** you can show which change helped which type of question.

## Stage 5: Answers with sources

Add `POST /ask`. Build the prompt from chapter 20, stream the answer, check citations, and return the chunk IDs and text so that the interface can display them. Return "not found" honestly.

**Finished when** every claim shows its source, and at least 10 of the 12 unanswerable questions are declined.

## Stage 6: Show your work

Your `contextview` frontend already lists documents and evaluation runs. Add an ask page with clickable citations, and a view of the trace for each answer: retrieved chunks, scores, prompt version, tokens, cost and time. The project is called ContextTrace. Let it trace.

**Finished when** someone else can find out why an answer was wrong without reading code.

## Stage 7: Ship it

Dockerfile, managed Postgres, secrets, migrations at release, evaluation in CI. Add sign-in, an `owner_id` on documents, and a permission filter inside the retrieval query.

**Finished when** user A cannot retrieve user B's text, and an automated test proves it.

## Every part, and why it exists

| Table or part | Holds | Why it matters |
|---|---|---|
| Object storage (S3) | The original file | Everything else can be rebuilt from it |
| `documents` | Owner, name, content hash, status, error | The status is a promise to the person waiting |
| `chunks` | Text, position, headings, strategy, vector, embedding model | Strategy *and* model on each row let two versions live side by side |
| `jobs` | What to do, attempts, when to try again, who holds it | Uploads answer at once and survive a crash |
| `retrievals` | Question, filters, chunk ids, scores, duration | The trace in the name. Without it you cannot explain an answer |
| `answers` | Text, cited chunk ids, model, prompt version, cost | Links what was said to what was seen |
| `eval_runs` | Commit, strategy, cases version, scores per case | Turns "feels better" into a table |

```flow Status of one document
uploaded -> processing -> ready | or failed, with a reason a person can act on
```

The status must be committed when it changes. If `processing` is only set in memory and committed at the end, a crash leaves the document at `uploaded` for ever, and nobody can tell a slow file from a dead one.

## Follow one upload

1. The API checks size and type, and hashes the bytes. Same owner and same hash means: return the existing document.
2. It stores the file, then writes `documents` and `jobs` in **one** transaction. If storage works and the transaction fails, you have an orphan file, which a weekly clean-up removes. The other order could leave a document that points at nothing.
3. It answers `202` with the id. The browser asks for the status.
4. A worker claims the job, commits `processing`, reads the file, splits it and embeds in batches.
5. In one transaction it deletes that document's old chunks for this strategy, inserts the new ones, and sets `ready`. Readers never see half a document.

## Follow one question

Embed the question → filter by owner *in the query* → fetch keyword and vector candidates → fuse → rerank → keep what fits the budget → answer with numbered sources → check each citation points at a chunk that was sent → store the trace. In a trace viewer, each arrow is one row with its duration.

## Crash the worker on purpose

```python run Does a crash lose or repeat work?
class Crash(Exception): pass

def index(doc, db, crash_at=None):
    """Replace the chunks in one step, so a retry is safe."""
    db["status"][doc] = "processing"
    new = [f"{doc}#{i}" for i in range(3)]
    if crash_at == "before commit":
        raise Crash
    db["chunks"] = [c for c in db["chunks"] if not c.startswith(doc + "#")] + new
    db["status"][doc] = "ready"

def index_badly(doc, db, crash_at=None):
    """Adds chunks one at a time, as they are ready."""
    for i in range(3):
        if crash_at == "before commit" and i == 2:
            raise Crash
        db["chunks"].append(f"{doc}#{i}")
    db["status"][doc] = "ready"

for work in (index_badly, index):
    db = {"chunks": [], "status": {}}
    try:
        work("policy", db, crash_at="before commit")
    except Crash:
        pass
    work("policy", db)   # the queue tries again
    print(f"{work.__name__:12s} {len(db['chunks'])} chunks: {db['chunks']}")
```

Five chunks where there should be three: duplicates that quietly push better results out of the top five. Safe-to-repeat work is the most useful habit in this whole project.

## Decisions you will have to defend

| Question | Start with | Change when |
|---|---|---|
| A queue in Postgres, or Redis or SQS? | Postgres with `SKIP LOCKED` | Queue traffic hurts normal queries |
| pgvector or a separate vector database? | pgvector | Size or filters make it too slow, measured |
| New embedding model? | Add rows beside the old, evaluate, switch, delete | Never mix two models in one search |
| How many chunks to send? | 5 | Evaluation shows the answer is often at 6 to 10 |

## What breaks in production

| Failure | Why | Defence |
|---|---|---|
| Confident answer from an old policy | Both versions are indexed | Mark replaced versions, show dates |
| Documents stuck in "processing" | Worker crashed | Reclaim after a timeout |
| Upload request blocks the others | Blocking calls in `async def` | Use `def`, or async clients |
| The answer ignores the third chunk | Too much context | Rerank, send fewer |

## Dropped into a system like this at work

Ask to see: ten random chunks, the final prompt of one bad answer, the evaluation set, the time from upload to searchable, and where permissions are applied. Those five things tell you nearly everything.

```quiz
Q: Your score drops from 100% to 71% after Stage 2. What happened?
- The system got worse
+ The test became honest
- The embedding model changed
> Nothing in the system changed. The harder set shows what was always true, and gives you room to improve.

Q: A worker dies half-way through a document. What brings it back?
- Nothing, it needs fixing by hand
+ Claimed rows that are too old become available again
- The unique constraint
> The constraint prevents duplicate chunks. The timeout on the claim is what gets the document processed.
```
