---
title: The engineering you stand on
part: Foundations
minutes: 20
summary: Async calls, validation, HTTP and tests. Most AI outages are ordinary software problems.
book: 1:35-46
terms: software engineering full-stack API latency concurrency
---
## Waiting is the workload

A model call can take from half a second to several minutes, and nearly all of that is waiting. Code that waits one call at a time wastes it. `asyncio` lets one process wait on many calls together.

```python run Ten calls, one at a time and then together
import asyncio, time

async def call_model(i):
    await asyncio.sleep(0.2)      # stands in for the network
    return f"answer {i}"

start = time.time()
for i in range(10):
    await call_model(i)
print(f"one at a time: {time.time() - start:.1f}s")

start = time.time()
answers = await asyncio.gather(*(call_model(i) for i in range(10)))
print(f"together:      {time.time() - start:.1f}s", answers[:2])
```

Unlimited concurrency gets you rate limited, so cap it with a semaphore. You will use this pattern in every batch job and every evaluation run.

```exercise Limit concurrency
Finish `run_all` so that no more than `limit` calls run at the same time, and results come back in the original order.
=== starter
import asyncio

running = 0
peak = 0

async def call_model(i):
    global running, peak
    running += 1
    peak = max(peak, running)
    await asyncio.sleep(0.01)
    running -= 1
    return i * 10

async def run_all(n, limit):
    # your code here
    return []

results = await run_all(12, limit=3)
print(results, "peak:", peak)
=== check
All 12 results, in order :: results == [i * 10 for i in range(12)]
Never more than 3 at once :: 0 < peak <= 3
It does run in parallel :: peak > 1
=== hint
Create `asyncio.Semaphore(limit)`. Write a small inner function that does `async with sem:` around the call, then `gather` over it. `gather` keeps the order for you.
=== solution
import asyncio

running = 0
peak = 0

async def call_model(i):
    global running, peak
    running += 1
    peak = max(peak, running)
    await asyncio.sleep(0.01)
    running -= 1
    return i * 10

async def run_all(n, limit):
    sem = asyncio.Semaphore(limit)
    async def one(i):
        async with sem:
            return await call_model(i)
    return await asyncio.gather(*(one(i) for i in range(n)))

results = await run_all(12, limit=3)
print(results, "peak:", peak)
```

## Blocking inside async

```note contexttrace A real bug pattern in main.py
`upload_document` is declared `async def`, but inside it uses the synchronous SQLAlchemy session and synchronous boto3. While a file uploads to S3, that worker's event loop is stuck and every other request waits. Two fixes: declare it with plain `def`, so FastAPI runs it in a thread pool, or use async clients throughout. For this code, plain `def` with `file.file.read()` is the smaller change.
```

The rule: inside `async def`, never call anything slow that you do not `await`.

## Validate at the edges

Types on data entering your system turn mysterious failures into clear ones. That includes data from a model, which should be trusted no more than a form submission.

```python Pydantic at the boundary
from pydantic import BaseModel, Field

class Question(BaseModel):
    text: str = Field(min_length=3, max_length=2000)
    top_k: int = Field(default=3, ge=1, le=20)

Question(text="How many leave days?", top_k=500)  # raises, with the field named
```

## Tests when outputs vary

Split the system so the unpredictable part is thin.

| Layer | How to test it |
|---|---|
| Chunking, parsing, prompt building, metrics | Normal unit tests, exact answers |
| Code that calls the model | A fake client that returns recorded responses |
| Quality of the model's answers | An evaluation set with a pass rate, covered in Part 5 |

```note contexttrace Your tests folder
`tests/test_indexing.py` and its neighbours are scripts: they need a live database, S3 and OpenAI, and contain no `assert`. `text_chunking.py`, on the other hand, is pure functions, so it can have dozens of fast tests today. Splitting it from `chunking.py` was the right move.
```

## The rest of the toolkit

- **Postgres**: transactions, indexes, `EXPLAIN ANALYZE`, migrations. One database covers most AI products.
- **Queues**: anything over a few seconds leaves the request cycle.
- **Docker**: same environment everywhere.
- **Git and CI**: prompts are code and belong in the same review process.
- **SQL and pandas**: you will read logs for a living.

## Three kinds of waiting

| Work | Example | Tool |
|---|---|---|
| Waiting on a network | Model calls, database, S3 | `asyncio` |
| A blocking library you cannot change | An old SDK, a file parser | A thread: `await asyncio.to_thread(fn, …)` |
| Heavy calculation in Python | Parsing 5,000 PDFs | Separate processes, or a worker service |

Mixing these up causes most "the server is slow but the processor is idle" mysteries. An event loop is one person juggling. It handles a hundred balls in the air, but if one ball must be *held* for two seconds, all the others drop.

```python run See one blocking call freeze everybody
import asyncio, time

async def heartbeat():
    """Stands in for all the other requests. It should tick every 50 ms."""
    gaps, last = [], time.time()
    for _ in range(8):
        await asyncio.sleep(0.05)
        now = time.time(); gaps.append(round((now - last) * 1000)); last = now
    return gaps

async def polite():  await asyncio.sleep(0.3)
async def rude():    time.sleep(0.3)          # blocks the whole loop

for name, handler in (("polite", polite), ("rude", rude)):
    gaps, _ = await asyncio.gather(heartbeat(), handler())
    print(f"{name:7s} longest wait for others: about {max(gaps)} ms")
```

## One failure among many

`gather` raises the first exception, and you lose the other 199 answers you paid for. In batch work, turn failures into data:

```python run Keep the good results
import asyncio

async def call(i):
    await asyncio.sleep(0.01)
    if i % 4 == 3:
        raise TimeoutError(f"case {i}")
    return f"ok {i}"

results = await asyncio.gather(*(call(i) for i in range(8)), return_exceptions=True)
good = [r for r in results if not isinstance(r, Exception)]
bad = [r for r in results if isinstance(r, Exception)]
print(len(good), "good,", len(bad), "to retry:", bad)
```

In a web request you usually want the opposite: if one part fails, cancel the rest at once. `asyncio.TaskGroup` does that. Choose on purpose.

Two more habits. Put a time limit on every await that leaves your process (`async with asyncio.timeout(30)`). And when a user closes the page, let the cancellation travel through to the model call, or you keep paying for text nobody will read.

## The shape of an AI service

```flow What lives where
Route | validate, authorise, answer -> Service | the steps of the feature -> Clients | model, search, storage -> Provider
```

- **Routes** know HTTP and nothing about prompts.
- **Services** hold the logic and take their clients as arguments, so that a test can pass fakes.
- **Clients** are created once at start-up. A new HTTP client per request throws away open connections, and every call pays for the connection set-up again.
- **Settings** are read once, checked at start-up, and passed in. A missing key should stop the program at once, not at the first customer.

```python A fake you will use every day
class FakeModel:
    """Answers from a list, and remembers what it was asked."""
    def __init__(self, *replies): self.replies, self.seen = list(replies), []
    async def complete(self, messages, **options):
        self.seen.append(messages)
        reply = self.replies.pop(0)
        if isinstance(reply, Exception): raise reply
        return reply

async def test_retries_once_on_invalid_json():
    model = FakeModel("not json", '{"total": 5}')
    assert (await extract("invoice text", model)).total == 5
    assert "not json" in str(model.seen[1])      # the retry shows the model its mistake
```

## Streaming to a browser

Server-sent events are ordinary HTTP: lines that start with `data:`, separated by blank lines. Three things go wrong in production. A proxy collects the stream and delivers it in one piece (switch off buffering). Compression waits for a full block (exclude the route). And the status was already sent as 200 when the error came, so errors after the first piece must travel *as an event* that the page knows how to show.

## Postgres knowledge that pays off weekly

- Read `EXPLAIN (ANALYZE, BUFFERS)`. Look for a sequential scan on a big table, and for estimates that are far from the real row count.
- Keep transactions short. **Never hold one open during a model call:** 30 seconds times 20 users uses up every connection you have.
- `INSERT … ON CONFLICT` makes retries harmless.
- `FOR UPDATE SKIP LOCKED` turns a table into a dependable queue.
- Change big tables in steps: add a nullable column, fill it in batches, then add the constraint.

```quiz
Q: A FastAPI route is `async def` and calls `boto3` directly. What happens under load?
- Nothing, boto3 is async
+ Other requests on that worker stall during each S3 call
- FastAPI moves the call to a thread automatically
> FastAPI only uses its thread pool for plain `def` routes. A blocking call in an async route freezes the event loop.

Q: Where should most of your exact-match unit tests live?
+ In the deterministic code around the model
- On the model's wording
- Nowhere, AI systems cannot be tested
> Keep the unpredictable part thin, test everything around it normally, and evaluate the model's output statistically.

Q: A handler opens a database transaction, calls a model for 20 seconds, then saves. What breaks first as traffic grows?
- The model's rate limit
+ The pool of database connections
- The disk
> Each waiting request holds a connection. Read, close the transaction, call the model, then open a new one to save.

Q: You run 500 evaluation cases with `gather`. Case 12 times out. What do you want?
+ 499 results and one recorded failure
- The whole run cancelled
- Case 12 silently skipped
> Failures in a batch are data: keep them, count them, and retry them. Hiding one changes your score.
```
