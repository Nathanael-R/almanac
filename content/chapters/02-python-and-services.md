---
title: The engineering you stand on
part: Foundations
minutes: 18
summary: Async calls, validation, HTTP and tests. Most AI outages are ordinary software problems.
book: 1:35-46
terms: software engineering full-stack API latency concurrency
---
In [the last chapter](#/c/the-job), you saw that an AI engineer builds something reliable around a model. Most of what makes it reliable is ordinary software. This chapter shows you the few skills that matter most here. Why these? Because a model is slow, sometimes doesn't answer, and never says exactly the same thing twice.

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

This mistake is nasty, because you don't notice it on your own. You send one request, and everything works. Then ten people come at once. One slow upload stops everything for two seconds, and suddenly parts of the program that have nothing to do with it stop answering.

```note contexttrace Where this goes wrong in real projects
In the **Document pipeline** and the **LLM gateway**, it is easy to write `async def` and then call something slow inside it that isn't async. An upload is an example. While it runs, everybody else has to wait, even people who are in the middle of a chat.

There are two ways out:

- Write plain `def`. FastAPI then runs the slow part to one side.
- Or use tools that are made for async, such as `httpx.AsyncClient`.
```

Keep one rule tattooed on the back of your mind: inside `async def`, never call anything slow that you do not `await`.

## Three kinds of waiting

Slow code can be slow for two reasons. Either it is **waiting** for something, or it is **working** hard. Each needs a different tool. So what do you do with code that can't `await`? First ask yourself which of the two it is.

| Work | Example | Tool |
|---|---|---|
| Waiting on a network | Model calls, database, S3 | `asyncio` |
| A blocking library you cannot change | An old SDK, a file parser | A thread: `await asyncio.to_thread(fn, …)` |
| Heavy calculation in Python | Parsing 5,000 PDFs | Separate processes, or a worker service |

Think of a juggler with a hundred balls. It works, as long as they touch each ball only for a moment. If they have to hold one for two seconds, all the others fall down.

The program below measures that. `heartbeat` stands for all the other users, and wants a turn every 50 milliseconds. Run it, and see what a single `time.sleep` does to it.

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

```note pitfall One slow call can stop the whole server
Picture a shop with one person at the till. They leave to fetch something from the cellar, and the whole queue stands still. That is what happens if you call `requests` or read a PDF inside `async def`.

It gets worse. Something regularly asks the server, "Are you still there?" There is no answer, so it thinks that the server is dead, and restarts it. All this time, the computer had almost nothing to do.

Use tools made for async, or wrap the slow call in `asyncio.to_thread`, or write plain `def`.
```

With the polite handler, nobody waits longer than about 60 ms. With the rude one, everybody waits 300 ms, although only one request did anything wrong.

## One failure among many

So far every call has succeeded. In real life some do not.

When you fire off 200 model calls in a batch, something will eventually fail: a transient timeout, a rate limit, or a malformed response. By default, `asyncio.gather` raises the very first exception it hits, which throws away the other 199 answers you already waited and paid for.

If you send many requests, a few will nearly always fail. You don't want to lose the good answers because of that. With `return_exceptions=True`, an error comes back like an ordinary result. Then you can keep what worked, and repeat only the rest. In the example, every fourth one fails:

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

If a user is waiting for an answer, you often want the opposite. Suppose you need two things, and one fails. Then you can't answer anyway, and there is no point in finishing the other one. `asyncio.TaskGroup` stops the others at once. So think about it each time: carry on, or stop together?

Two more habits save money. Set a time limit for everything that goes out into the network, for example `async with asyncio.timeout(30)`. Otherwise, your program may wait for ever. And if somebody closes the page, stop the model too. Or you will pay for words that nobody reads.

## Validate at the edges

The answers that did arrive are the next concern. Can your program trust them?

Every service has boundaries where messy outside data enters: HTTP requests from browsers, webhooks from third parties, rows from legacy files, and JSON returned by language models. Treat model output with the exact same healthy suspicion you give a public web form. A model is happy to invent a field name, return `"twenty"` where you expected `20`, or send `top_k=500` when a client misbehaves.

If you check everything at the door, an error is noticed straight away, and it says which field is wrong. Without the check, something breaks much later, in a completely different place. After the door, the rest of your code can rely on the data.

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

If everything is in one function, the prompt, the database and the call to the model, you can't test any of it on its own. It is easier if you split it into three layers.

```flow What lives where
Route | validate, authorise, answer -> Service | the steps of the feature -> Clients | model, search, storage -> Provider
```

- **Routes** speak HTTP: validate the request, check who the caller is, call the service, and map errors to status codes. They know nothing about prompts.
- **Services** hold the feature's workflow and accept their clients as arguments. Passing dependencies in lets any unit test hand over a fake model or fake search store in two lines.
- **Clients** are the connections to other services. Create them once at the start, and use them again and again. Setting up a new connection takes time. If you do it for each request, everybody waits longer.
- **Settings** are read and checked once, when the program starts. If a key is missing, it should stop at once, with a clear message. Otherwise, the first customer finds out.

Now you can also test what is difficult, for example, "If the JSON is broken, ask once more." That takes ten lines, and no network.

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

Many people stop testing because "the model says something different each time anyway". But you can get around that. Keep the part that is unpredictable as small as possible. Put everything else into ordinary code that always does the same.

Building the prompt, cutting up texts, checking, trying again and counting are all ordinary code. You can test that exactly, in milliseconds, after each change. Then only one question is left for which you need other tests: are the model's answers any good?

| Layer | How to test it |
|---|---|
| Chunking, parsing, prompt building, metrics | Normal unit tests, exact answers |
| Code that calls the model | A fake client that returns recorded responses |
| Quality of the model's answers | An evaluation set with a pass rate, covered in Part 5 |

```note contexttrace Keep the thinking apart from the talking
Some of your code only **thinks**: it cuts up a text, or works out how long to wait. Some of it **talks** to others: the database, a file, a model. Keep the two in separate files.

Then you can test the thinking part in milliseconds, after each change, without a network. In the **Document pipeline** and the **Chat client**, you will do just that. For the talking part, a few tests are enough.
```

## Streaming to a browser

Tests make a service correct. It must also feel quick, although the model is slow.

If you look at an empty screen for ten seconds, you think that it is broken. If the first words come after half a second, it feels fast, even if the whole answer takes just as long. To send an answer bit by bit, there is a simple way, called **server-sent events (SSE)**. The server sends lines that begin with `data:`, with an empty line between them.

On your own computer, this usually works at once. On a real server, there are three common problems:

- **Something in between collects the text first.** Often that is Nginx, which passes requests on. Switch off this collecting for your page.
- **The text is compressed**, and the program waits until there is enough of it. So don't compress this page.
- **The server has already said "everything is fine"** before an error happens. It can't take that back. So send the error as a message in the stream, and let your page show it.

## Postgres knowledge that pays off weekly

Nearly all AI products keep their data in a database, often in Postgres. A few habits will save you a lot of trouble. That is truer here than elsewhere, because a model is so slow. Mistakes that you would never notice in an ordinary app suddenly hurt.

- **Read `EXPLAIN (ANALYZE, BUFFERS)`** whenever a query slows down. Look for sequential scans on large tables and for planner row estimates that are wildly off from reality.
- **Don't hold on to the database while the model is thinking.** That is like standing at the counter while you go through your whole shopping list. If 20 people do it for 30 seconds each, nobody else gets served. So read what you need, and let go. Ask the model. Then come back and save the result.
- **Use `INSERT … ON CONFLICT`.** Then nothing bad happens if the same job arrives twice.
- **Use `FOR UPDATE SKIP LOCKED`** when you need multiple workers pulling jobs from a Postgres table without stepping on each other.
- **Migrate big tables in safe steps:** add a nullable column first, backfill it in manageable batches, and add the `NOT NULL` constraint or index only after the data is in place.

## The rest of the toolkit

Concurrency, validation and tests are what is special about AI services. The rest is what every service needs.

Most AI incidents in production have nothing to do with prompts or weights. They are ordinary software failures: a missing index, a hung request, an unreviewed config change, or a worker that ran out of memory. Five everyday tools carry almost all of the weight:

- **Postgres**: reading, writing and indexes, and how to change tables safely. `EXPLAIN ANALYZE` shows you why a query is slow. One well-kept database is enough for most AI products.
- **Queues**: anything that takes more than a few seconds, such as PDF ingestion or bulk re-embedding, does not belong inside a web request. Hand it to a background worker and return immediately.
- **Docker**: packs your program together with everything it needs. So it runs in the same way on your computer and on the server.
- **Git and CI**: prompts, schemas, and evaluation scripts are code. Put them in version control and review changes with the same discipline you apply to business logic.
- **SQL and pandas**: you will spend a surprising share of your career querying production logs, slicing failure rates, and checking distributions before deciding what to fix next.

```note production Boring is good
One web service and one Postgres database carry most AI products, even with tens of thousands of requests a day. Postgres can also hold the waiting line for slow jobs.

Add a separate queue or another tool only when this is no longer enough. Each extra part is one more thing that can break at three in the morning.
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
