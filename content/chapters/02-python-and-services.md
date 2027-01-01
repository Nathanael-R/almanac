---
title: The engineering you stand on
part: Foundations
minutes: 18
summary: Async calls, validation, HTTP and tests. Most AI outages are ordinary software problems.
book: 1:35-46
terms: software engineering full-stack API latency concurrency
---
In [the last chapter](#/c/the-job) you saw that an AI engineer builds a dependable product around a model. Most of what makes it dependable is ordinary software, and most outages are ordinary software problems. This chapter covers the few skills that matter more here than elsewhere, because a model is slow, sometimes fails, and never says exactly the same thing twice.

After this chapter you can:

- run many slow calls at the same time, without overloading anybody
- say why one careless line can freeze a service for all users
- check data at the border, and test a program whose answers vary
- lay out a small AI service in layers you can test

You should have written some Python: functions, loops and lists. `async` is explained as we go. If the word is new to you, read the first three sections slowly and run every program.

## Waiting is the workload

When an AI service feels slow, people often assume the server is working hard. Usually the opposite is true. A single model call can take anywhere from half a second to several minutes, and nearly all of that time your program does nothing. It waits for an answer to come back over the network.

If you wait for one call before you start the next, a hundred calls take a hundred times as long. Think of a cook who puts a pan on the stove and stares at it until it boils, then starts the next pan. A better cook starts all the pans, and looks after whichever one needs it.

Python does this with `asyncio`. Three words are enough to read the program below:

- `async def` marks a function that is allowed to wait.
- `await` means: wait here, and let others work in the meantime.
- `asyncio.gather(...)` starts many such functions together and collects their answers in the original order.

Here `asyncio.sleep(0.2)` stands in for a model call that takes 0.2 seconds. How long will ten of them take, one after the other, and together?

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

The work is the same, and the time is a tenth, because the waiting overlaps.

That raises a new problem. Start 500 calls at once, and the provider answers `429 Too Many Requests`, or your own service runs out of connections and memory. You want something in between: as fast as possible, but never more than, say, eight calls at a time. The tool for that is a **semaphore**. Picture a box with eight tickets. A call takes a ticket before it starts, and puts it back when it is done. If the box is empty, the call waits. In Python, `async with sem:` does the taking and the putting back.

You will use this in every job that processes many items, so write it once yourself:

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

All of this works only if every function plays along. This section is about the one that does not.

`asyncio` is cooperative multitasking on a single thread. It only gets to switch to another user's request when the current function hits an `await`. If you call an ordinary, synchronous network or file library inside an `async def` handler, the event loop cannot switch away: the whole worker freezes until that blocking call finishes.

This bug is sneaky because it passes every local test you run by yourself. You send one request, it returns cleanly, and everything looks fine. Then ten users hit the service at once, one slow upload stalls the loop for two seconds, and health checks start timing out across completely unrelated endpoints.

```note contexttrace Blocking calls in upload and gateway routes
In a **Document pipeline** ingestion API or an **LLM gateway** proxy, it is easy to declare an `async def` FastAPI route and accidentally call a synchronous SQLAlchemy session, synchronous `boto3` S3 upload, or blocking `requests.post` inside it. While a file uploads or an upstream model thinks, that worker's event loop freezes and every other request (including streaming turns in a **Chat client**) sits waiting in line. You have two clean fixes: declare the route with plain `def` so FastAPI dispatches it to its thread pool, or use true async clients (`httpx.AsyncClient`, `asyncpg`, `aioboto3`) end to end.
```

Keep one rule tattooed on the back of your mind: inside `async def`, never call anything slow that you do not `await`.

## Three kinds of waiting

Not all slow work behaves the same way, and reaching for the wrong concurrency tool is what causes most "the server is crawling even though CPU usage is 5%" mysteries. So what do you do with code that cannot `await`? Match the tool to what the code is actually waiting on.

| Work | Example | Tool |
|---|---|---|
| Waiting on a network | Model calls, database, S3 | `asyncio` |
| A blocking library you cannot change | An old SDK, a file parser | A thread: `await asyncio.to_thread(fn, …)` |
| Heavy calculation in Python | Parsing 5,000 PDFs | Separate processes, or a worker service |

Think of an event loop as one juggler keeping a hundred balls in the air as long as each touch takes a fraction of a millisecond. The instant one ball has to be *held* for two seconds, every other ball hits the floor. The program below measures it. `heartbeat` stands for all the other users: it wants a turn every 50 ms. Run it and watch how a single `time.sleep` freezes a heartbeat that should tick every 50 ms.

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

```note pitfall Blocking the event loop takes down healthy endpoints
If you call synchronous `requests`, `boto3`, a PDF parser, or a local tokenizer inside an `async def` route, that single worker stops serving every other request until the call finishes. Under 20 concurrent users, a few 800 ms blocking calls queue up fast enough that Kubernetes liveness and readiness probes time out, triggering rolling restarts while CPU sits near 10%. Use truly async clients, wrap unavoidable sync libraries in `asyncio.to_thread`, or declare the route with plain `def`.
```

With the polite handler, nobody waits longer than about 60 ms. With the rude one, everybody waits 300 ms, although only one request did anything wrong.

## One failure among many

So far every call has succeeded. In real life some do not.

When you fire off 200 model calls in a batch, something will eventually fail: a transient timeout, a rate limit, or a malformed response. By default, `asyncio.gather` raises the very first exception it hits, which throws away the other 199 answers you already waited and paid for.

In batch processing and evaluations, partial failure is normal. Pass `return_exceptions=True` so exceptions come back as ordinary values in your results list; then you can save the good answers, inspect the failures, and retry only the ones that broke. In the example, every fourth call fails:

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

Inside a live user request you usually want the opposite behaviour. If a page needs both permissions and retrieval to answer safely and one fails, there is no point paying to finish the other; `asyncio.TaskGroup` cancels sibling tasks immediately when one raises. Choose between "keep going" and "fail together" deliberately rather than by accident.

Two more habits save real money in production. Put an explicit timeout around every `await` that leaves your process (`async with asyncio.timeout(30)`), because hung network connections can otherwise sit open forever. And when a user closes their browser tab mid-generation, let that cancellation propagate through to the upstream model call so you are not paying for tokens nobody will ever read.

## Validate at the edges

The answers that did arrive are the next concern. Can your program trust them?

Every service has boundaries where messy outside data enters: HTTP requests from browsers, webhooks from third parties, rows from legacy files, and JSON returned by language models. Treat model output with the exact same healthy suspicion you give a public web form. A model is happy to invent a field name, return `"twenty"` where you expected `20`, or send `top_k=500` when a client misbehaves.

Validating with strict types right at the boundary turns baffling downstream crashes into clear, immediate errors that name the exact field that broke. Once data crosses that gate, the rest of your code can relax and trust the shape it is working with.

The usual library for this in Python is **Pydantic**. You describe the data as a class, with a type and a range for each field. Creating an object checks everything:

```python Pydantic at the boundary
from pydantic import BaseModel, Field

class Question(BaseModel):
    text: str = Field(min_length=3, max_length=2000)
    top_k: int = Field(default=3, ge=1, le=20)

Question(text="How many leave days?", top_k=500)  # raises, with the field named
```

## The shape of an AI service

You have now met the parts: waiting, failing and checking. The question is where each belongs.

When prompts, HTTP parsing, database queries, and SDK calls all live inside one route handler, testing even a simple retry rule becomes painful. A clean three-layer split keeps every piece small, readable, and easy to test without touching the network.

```flow What lives where
Route | validate, authorise, answer -> Service | the steps of the feature -> Clients | model, search, storage -> Provider
```

- **Routes** speak HTTP: validate the request, check who the caller is, call the service, and map errors to status codes. They know nothing about prompts.
- **Services** hold the feature's workflow and accept their clients as arguments. Passing dependencies in lets any unit test hand over a fake model or fake search store in two lines.
- **Clients** are created once at start-up and reused across requests. Instantiating a fresh HTTP client inside every request throws away pooled TCP and TLS connections, forcing every call to pay the handshake cost all over again.
- **Settings** are loaded and validated once at start-up, then passed in. A missing API key or bad URL should crash the process immediately on boot, not silently wait for the first customer request.

With that separation in place, testing tricky model behaviour, like retrying once when JSON parsing fails, takes ten lines and zero network calls.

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

## Tests when outputs vary

Look at the last test again. It checks a feature that uses a model, without calling a model. That is the idea behind testing everything in this field.

Engineers new to AI often give up on automated testing too early because "the model says something slightly different every time." The trick is to design your system so the unpredictable part is as thin as possible, and push everything else into plain, deterministic code.

When you separate prompt assembly, chunking, validation, retry logic, and metric calculations from the actual network call, most of your codebase can be tested with fast, exact unit tests that run in milliseconds on every commit. You save statistical evaluations for the one thing that genuinely varies: whether the model's answers are good.

| Layer | How to test it |
|---|---|
| Chunking, parsing, prompt building, metrics | Normal unit tests, exact answers |
| Code that calls the model | A fake client that returns recorded responses |
| Quality of the model's answers | An evaluation set with a pass rate, covered in Part 5 |

```note contexttrace Separate pure logic from live I/O
A common early mistake in a **Document pipeline**, **Chat client**, or **LLM gateway** repo is letting test files turn into manual scripts that require a live database, object store, and model API, with no real assertions. Keep pure logic (text splitting, retry backoff, token budgeting, and streaming frame parsers) in standalone modules with zero I/O imports. Those modules can carry dozens of fast, deterministic `pytest` unit tests on every commit, leaving live API calls strictly for thin integration checks and scheduled eval runs.
```

## Streaming to a browser

Tests make a service correct. It must also feel quick, although the model is slow.

A ten-second model response feels broken if the user stares at a blank spinner, yet feels snappy if the first words appear after half a second. Server-sent events (SSE) are the simplest way to stream tokens to a browser: they are just ordinary HTTP responses made of lines starting with `data:`, separated by blank lines.

Streaming usually works fine on `localhost` and then breaks the day you put it behind production infrastructure. Three things regularly trip teams up: a reverse proxy like Nginx buffers the whole response and dumps it all at once (switch off proxy buffering for the route); gzip or brotli middleware waits for a full compression block before flushing (exclude streaming routes from compression); and because the HTTP `200 OK` header was already sent before the first token, any failure mid-generation cannot return a `500` status code. It has to travel down the stream *as an error event* that the frontend knows how to render gracefully.

## Postgres knowledge that pays off weekly

Because most AI backends already rely on Postgres for users, documents, permissions, and logs, knowing a handful of operational habits pays dividends every week. Long-running model calls in particular expose database mistakes that ordinary fast web apps can get away with for years.

- **Read `EXPLAIN (ANALYZE, BUFFERS)`** whenever a query slows down. Look for sequential scans on large tables and for planner row estimates that are wildly off from reality.
- **Keep transactions short, and never hold one open during a model call.** A 30-second model call multiplied by 20 concurrent users ties up 20 database connections doing nothing, which will exhaust your pool and bring the whole app down. Read what you need, close the transaction, call the model, then open a brief transaction to save the result.
- **Use `INSERT … ON CONFLICT`** so retried jobs and duplicate webhooks are harmless instead of crashing with uniqueness errors.
- **Use `FOR UPDATE SKIP LOCKED`** when you need multiple workers pulling jobs from a Postgres table without stepping on each other.
- **Migrate big tables in safe steps:** add a nullable column first, backfill it in manageable batches, and add the `NOT NULL` constraint or index only after the data is in place.

## The rest of the toolkit

Concurrency, validation and tests are what is special about AI services. The rest is what every service needs.

Most AI incidents in production have nothing to do with prompts or weights. They are ordinary software failures: a missing index, a hung request, an unreviewed config change, or a worker that ran out of memory. Five everyday tools carry almost all of the weight:

- **Postgres**: transactions, indexes, `EXPLAIN ANALYZE`, and clean migrations. One well-run Postgres database covers the vast majority of AI products without extra infrastructure.
- **Queues**: anything that takes more than a few seconds, such as PDF ingestion or bulk re-embedding, does not belong inside a web request. Hand it to a background worker and return immediately.
- **Docker**: keeps local development, CI, and production running the same Python version, system libraries, and PDF parsers so bugs do not appear only after deploy.
- **Git and CI**: prompts, schemas, and evaluation scripts are code. Put them in version control and review changes with the same discipline you apply to business logic.
- **SQL and pandas**: you will spend a surprising share of your career querying production logs, slicing failure rates, and checking distributions before deciding what to fix next.

```note production Boring stack vs dedicated infrastructure
One async web service (FastAPI with `httpx.AsyncClient`, or Node/TypeScript with the provider SDK) backed by Postgres (`FOR UPDATE SKIP LOCKED` for background jobs) comfortably carries most AI products past tens of thousands of daily requests. Only add a dedicated broker (Redis/ARQ, Celery, SQS) or a durable workflow engine (Temporal) when job volume, long-running multi-hour retries, or cross-service fan-out outgrow a single database queue. Every extra moving part multiplies what can page you at 3 a.m.
```

## What to remember

- A model call is mostly waiting. Let the waits overlap with `asyncio`, and limit them with a semaphore.
- Inside `async def`, never call anything slow without `await`. It freezes everybody on that worker.
- In a batch, keep the good results and retry the failed ones. In a live request, fail together.
- Check everything that comes from outside, and that includes the model's answers.
- Keep the unpredictable part thin. Then nearly all of your code can be tested exactly.

Next is [the maths you use](#/c/maths-you-use), with every idea tied to a place where you will meet it. To practise this chapter, build [the chat client](#/b/chat-client).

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
