---
title: ContextTrace in your repo
level: Core
time: 2 to 3 weeks
summary: The checklist for moving your finished steps into the real code, connecting real services, and putting it online.
needs: chunking, hybrid-and-reranking, rag, evaluation, retrieval-evaluation
book: 6:253-275; 4:200-208
terms: RAG retrieval chunks citations evaluation context
---
In the app you built ContextTrace file by file, and every test passed. But the tests used stand-ins. The database was a small class, the model was a function, and no process ever died. Now you connect the same ideas to Postgres, S3 and a real model, in the repository you already have.

When you have finished, you can:

- run a question and answer service over real documents, with sources
- kill a worker in the middle of its work and lose nothing
- show with a hard test which change made retrieval better
- prove that one user cannot see the text of another

Build [ContextTrace in the app](#/b/contexttrace) first, at least up to the part you want to connect. The theory is in [chunking](#/c/chunking), [hybrid search and reranking](#/c/hybrid-and-reranking), [RAG](#/c/rag), [evaluation](#/c/evaluation) and [evaluating retrieval](#/c/retrieval-evaluation).

## Where you left it

You do not begin with an empty folder. More than half of a real system is in your repository, and this is what the code does today.

You have more than half of a real system. This is what the code does today.

```flow Working
Upload .txt | hash, duplicate check, S3 -> Row in Postgres | status pending -> Index by hand | chunk, embed, store -> Retrieve by cosine distance -> Evaluation script and API
```

**Done well**: duplicates are noticed by their fingerprint. If saving fails, everything is tidied up. New embeddings are made before the old ones are deleted. No two chunks can have the same position. The results of tests are saved. And the cutting up of texts is in a file of its own.

**Missing**: generated answers, citations, automatic indexing, tests with assertions, a hard evaluation set, users and permissions.

So you can already find a passage. What is missing is everything that turns this into an answer somebody may rely on. The next three parts show the finished system, so that you know where each stage is heading.

## Follow one upload

What should happen when somebody uploads a file? In the finished system, it goes like this.

1. The API checks size and type, and calculates the hash of the content. Same owner and same hash means: return the document that already exists.
2. It stores the file, and then writes `documents` and `jobs` in **one** transaction, so either both exist or neither. If that fails after the file was stored, you have a file without an owner, and a weekly clean-up removes it. The other order would be worse: a document that points at nothing.
3. It answers `202`, which means "accepted, not finished", with the id. The browser asks for the status.
4. A worker claims the job, commits `processing`, reads the file, splits it and embeds it in batches.
5. In one transaction it deletes that document's old chunks for this strategy, inserts the new ones, and sets `ready`. So a reader never sees half a document.

Today you start step 4 by hand. That changes in stage 3.

## Follow one question

The documents are in. Now somebody asks something:

1. Embed the question.
2. Fetch candidates by words and by meaning, with the filter for the owner *inside* the query.
3. Combine the two lists, rerank, and keep what fits the budget.
4. Let the model answer from these passages, with numbered sources.
5. Check that each number points at a passage that was really sent.
6. Store the trace, with one row and a duration for each step.

Today the path ends after the search by meaning in step 2. Stages 4 to 6 build the rest.

## Every part, and why it exists

Both paths write to these tables. `documents` and `chunks` exist already (your code calls the second one `document_chunks`). The others arrive when a stage needs them.

| Table or part | Holds | Why it matters |
|---|---|---|
| Object storage (S3) | The original file | Everything else can be rebuilt from it |
| `documents` | Owner, name, content hash, status, error | The status is a promise to the person waiting |
| `chunks` | Text, position, headings, strategy, vector, embedding model | Strategy *and* model on each row let two versions live side by side |
| `jobs` | What to do, attempts, when to try again, who holds it | Uploads answer at once and survive a crash |
| `retrievals` | Question, filters, chunk ids, scores, duration | The trace in the name. Without it you cannot explain an answer |
| `answers` | Text, cited chunk ids, model, prompt version, cost | Links what was said to what was seen |
| `eval_runs` | Commit, strategy, cases version, scores per case | Turns "feels better" into a table |

The status of a document deserves its own picture, because people look at it while they wait:

```flow Status of one document
pending -> processing -> ready | or failed, with a reason a person can act on
```

Your code says `completed` where this says `ready`. Keep either name, but only one.

The status must be committed at the moment it changes. Today `processing` is only set in memory and committed at the end. So a crash leaves the document at `pending` for ever, and nobody can tell a slow file from a dead one.

## How the stages connect

Seven stages are a lot, so here is why they come in this order.

1. **Repair.** What you measure is true.
2. **Make it hard.** The test has room to show an improvement.
3. **Index automatically.** Hundreds of documents get in without you.
4. **Better retrieval.** The hard questions find their passages.
5. **Answers.** A passage becomes an answer with a source.
6. **Show your work.** Somebody else can see why an answer was wrong.
7. **Ship it.** Other people can use it safely.

You could be tempted to begin with stage 5, since it is the one that impresses. But an answer built on the wrong passage is a confident mistake, and without stages 1 and 2 you would not notice.

## Stage 1: Repair the foundations

Several files in your repository are not committed yet. Commit what you have on a new branch before you change anything. Then repair six things. None is difficult, but each of them makes a later result untrue.

1. `evaluate_retrieval` ignores which cases you wanted and always uses `eval_cases`. So your `multi-fact-baseline-v2.json` contains the easy questions. Pass the cases in, then rename or regenerate that file.
2. `evaluate_evidence_coverage` reads `expected_facts`, but the cases define `expected_answer`. Pick one name. The code below uses `facts`, always as a list.
3. Fill `chunking_strategy` from the function that ran. It currently always says `paragraph-aware-v1`.
4. Delete the commented-out block in `save_document_chunks`. Git remembers it.
5. `storage.py` raises `ImportError` for a missing bucket name. Use `RuntimeError`, with a sentence that says what to set.
6. Commit the `processing` status before the slow work begins.

For the first two, one function is enough:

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

For each fact it notes the rank of the first passage that contains it, or `None`. Recall@k is then the share of the facts found in the first k passages.

**Finished when** `pytest` runs chunking tests without a database, and each saved file truthfully describes its run.

## Stage 2: Make it hard

Your measurements are honest now, and your score is probably close to 100%. That sounds good and is useless: if everything is right already, no change can make it better. Five easy questions about one short handbook are not a test.

1. Run `scripts/fetch_handbook.py` and index 200 or more pages. This will be tedious by hand, and that is the reason for the next stage.
2. Write 60 questions: some with a single fact, some with two, some in different words, and some about policies that are easy to confuse.
3. Make 12 of them questions that the handbook *cannot* answer. You need these in stage 5.

**Finished when** your score drops well below 100%. That is progress: now you can see.

## Crash the worker on purpose

Before you hand the indexing to a worker, think about its death. A server restarts, memory runs out, and the work stops in the middle. The queue then gives the same document to another worker. What is in the database after that?

This program indexes a document with three chunks in two ways. Each is interrupted once and then tried again. How many chunks do you expect from each?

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

`index_badly` leaves five chunks where there should be three. Two of them are duplicates, and they quietly push better results out of the first five. `index` prepares everything first and replaces the old chunks in one step, so the second attempt does no harm. Work that is safe to repeat is the most useful habit in this whole project.

## Stage 3: Index automatically

Now build that worker. Several of them may run at the same time, so the first problem is that two must never take the same document. Postgres can do this for you:

```sql Several workers, no double work
UPDATE documents SET status = 'processing', claimed_at = now()
WHERE id = (
  SELECT id FROM documents
  WHERE status = 'pending' OR (status = 'processing' AND claimed_at < now() - interval '10 minutes')
  ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED
) RETURNING id;
```

Read it from the inside. It picks the oldest waiting document, `FOR UPDATE` locks it, and `SKIP LOCKED` tells other workers to take the next one instead of waiting. The condition with `claimed_at` brings back documents whose worker died more than ten minutes ago.

1. Write a migration that adds the column `claimed_at`.
2. Write the worker: claim, commit, index, repeat.
3. `index_document` refuses everything that is not `pending`. The worker has already set `processing`, so move that check.
4. Embed in batches, since the API limits how much one request may hold.
5. Replace all chunks in one transaction, as `index` did above.

**Finished when** you can kill the worker in mid-document, start it again, and get exactly one copy of every chunk.

## Stage 4: Better retrieval

You have 200 pages, hard questions and a score with room above it. This is the moment for the ideas from [hybrid search and reranking](#/c/hybrid-and-reranking), one at a time.

1. Look at the questions that fail. Are they about exact names, different wording, or confusing neighbours?
2. Add a `tsvector` column with a GIN index. This is how Postgres searches by words.
3. Combine both lists with RRF, and measure.
4. Add a reranker, and measure again. Note the time it takes as well.
5. Save every experiment as a row, also those that did not help.

Expect search by words to rescue the names and codes, and the reranker to help with pages that resemble each other.

**Finished when** you can show which change helped which type of question.

## Stage 5: Answers with sources

The right passages arrive, so now a model may speak. The rules for its prompt are in [RAG end to end](#/c/rag): use only the passages, give a number for each claim, and say so if the answer is not there.

1. Add `POST /ask`, and build the prompt from the passages, each with its number.
2. Stream the answer, so that the person sees something at once.
3. Check every citation in code: does this number belong to a passage that was sent?
4. Return the ids and text of the passages too, so that the interface can show them.
5. If nothing good enough was found, answer "not found". Do not let the model try.

Now your 12 questions without an answer earn their place.

**Finished when** every claim shows its source, and at least 10 of the 12 unanswerable questions are declined.

## Stage 6: Show your work

An answer is wrong. Was the passage missing, was it ranked too low, or did the model ignore it? At the moment only you can find out, by reading the code. The name of the project promises something better.

1. Your `contextview` frontend already lists documents and evaluation runs. Add a page to ask a question.
2. Make each citation a link that opens its passage.
3. Store a trace for every answer: the retrieved chunks with their scores, the prompt version, tokens, cost and time.
4. Show it on a page of its own, one row for each step.

Then test it on a real failure. Open the trace of a wrong answer and follow it from top to bottom. The first row that looks wrong is the cause.

**Finished when** someone else can find out why an answer was wrong without reading code.

## Stage 7: Ship it

Everything works on your computer, for one person. As soon as there are two, the most important question is who may see what.

1. Add sign-in, and an `owner_id` on every document.
2. Put the filter for the owner *inside* the retrieval query. If you filter afterwards, five forbidden passages can use up all five places, and the person gets nothing.
3. Write a test in which user A asks about a document of user B.
4. Then prepare the release: a Dockerfile, a managed Postgres, secrets outside the code, migrations that run with each release, and your evaluation in CI.

**Finished when** user A cannot retrieve user B's text, and an automated test proves it.

## Decisions you will have to defend

Each of these questions will come up in a review or an interview. The first column of answers is enough for your size. The second tells you which evidence should change it.

| Question | Start with | Change when |
|---|---|---|
| A queue in Postgres, or Redis or SQS? | Postgres with `SKIP LOCKED` | Queue traffic hurts normal queries |
| pgvector or a separate vector database? | pgvector | Size or filters make it too slow, measured |
| New embedding model? | Add rows beside the old, evaluate, switch, delete | Never mix two models in one search |
| How many chunks to send? | 5 | Evaluation shows the answer is often at 6 to 10 |

## What breaks in production

Your system is now online, and these four failures are the ones to expect first. The second you have already met in stage 3.

| Failure | Why | Defence |
|---|---|---|
| Confident answer from an old policy | Both versions are indexed | Mark replaced versions, show dates |
| Documents stuck in "processing" | Worker crashed | Reclaim after a timeout |
| Upload request blocks the others | Blocking calls in `async def` | Use `def`, or async clients |
| The answer ignores the third chunk | Too much context | Rerank, send fewer |

## Dropped into a system like this at work

When you take over somebody else's RAG system, ask to see five things:

- ten random chunks
- the final prompt of one bad answer
- the evaluation set
- the time from upload to searchable
- the place where permissions are applied

Read the ten chunks first. If you cannot understand them without the rest of the document, the model cannot either. These five things tell you nearly everything.

## What to remember

- Repair the measurement before you improve the system.
- A test that everything passes cannot show an improvement.
- Write work so that doing it twice does no harm. Then a crash is only a delay.
- Filter by owner inside the query, never afterwards.
- A trace turns "the answer is wrong" into "this step is wrong".

In this brief you compared versions by hand. The next one builds the tool that does it for every project you have: [Evaluation harness and release gate](#/p/eval-platform).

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
