---
title: Tracing: see what one request really did
stage: Run it for real
file: tracing.py
node: trace
gives: "It was slow" becomes "the reranker was slow"
prod: In a real system these would be OpenTelemetry traces, and you'd look at them in Langfuse, LangSmith, Datadog or Jaeger. Put the trace ID in error messages and support tickets, so whoever picks one up can go straight to the step that failed.
deep: observability#Trace the whole request | observability#From complaint to cause in five minutes | observability#What not to log | maths-you-use#Averages lie about speed
---
A user writes: "At 14:02 I waited six seconds, and the answer was strange." What happened? Was the search slow? Did the reranker fail? Did the model get the wrong chunks? With a normal log you search for hours, because the lines of a hundred requests are all mixed up.

A [[trace]] is the record of **one** request, from beginning to end. It consists of [[span|spans]]: each step is a span with a name, a start and an end. (This is where ContextTrace has its name from.)

## Measure a block of code

With `with` you can put something around a block of code. You know this from `with open(...)`. You can write such a thing yourself: everything before `yield` happens at the start, and everything after it at the end:

```python
from contextlib import contextmanager

@contextmanager
def step(name):
    print("start", name)
    try:
        yield
    finally:
        print("end", name)

try:
    with step("search"):
        raise TimeoutError
except TimeoutError:
    print("the error still arrives")
```

```output
start search
end search
the error still arrives
```

The word `finally` is important. That part runs **even if there is an error inside**. Without it, a failed step would have no end, and the failed step is the very one you are looking for.

## Which step belongs to which?

`ask` contains `search` and `model`. So each span remembers its **parent**. A list of the steps that are currently open is enough. The last one in it is the parent:

```python
open_steps, parents = [], {}
for action, name in [("in", "ask"), ("in", "search"), ("out", "search"), ("in", "model")]:
    if action == "in":
        parents[name] = open_steps[-1] if open_steps else None
        open_steps.append(name)
    else:
        open_steps.pop()
print(parents)
```

```output
{'ask': None, 'search': 'ask', 'model': 'ask'}
```

## Averages lie about speed

Nine requests take one second each, and one takes thirty:

```python
import math

times = sorted([1] * 9 + [30])
print("average:", sum(times) / 10)
for p in [50, 90, 95]:
    print(f"p{p}:", times[math.ceil(p / 100 * 10) - 1])
```

```output
average: 3.9
p50: 1
p90: 1
p95: 30
```

Nobody waited 3.9 seconds. The [[p95]] says: 95 of 100 requests were at least this fast. It shows what your unlucky users experience.

```predict
Q: At 14:00, p95 doubled, but p50 stayed the same. What does that tell you?
- Everything has become slower >> Then p50 would have risen too.
+ Only some of the requests are affected >> Perhaps very long documents, one customer, or requests that are repeated. Open the slowest traces since 14:00.
- It is a mistake in the measurement >> It is a typical picture, and it says a lot.
```

```build
=== task
1. In `Tracer.span`, take the parent from `self.open`, and add the name to that list while the step is running.
2. Use `try`, `except` and `finally`: on an error, write its type into `error` and raise it again. In every case, set `end` and remove the name from the list.
3. `percentile(values, p)` returns the value at position `ceil(p / 100 * n)`, counted from 1, of the sorted values.
=== starter
import math, time
from contextlib import contextmanager

class Tracer:
    def __init__(self, clock=time.perf_counter):
        self.clock, self.spans, self.open = clock, [], []

    @contextmanager
    def span(self, name: str, **facts):
        record = {"name": name, "parent": None, "start": self.clock(), "end": None, "error": None, **facts}
        self.spans.append(record)
        yield record
        record["end"] = self.clock()

def percentile(values: list[float], p: float) -> float:
    return sum(values) / len(values)
=== lines
@contextmanager :: Makes `with tracer.span("search"):` possible. Everything before `yield` runs on entry, everything after it on the way out. You know this from `with open(...)`.
"parent": None :: Parents turn a list into a tree: `ask` contains `search`, which contains `embed`. Real systems use ids and pass them to the next service in a header. **OpenTelemetry** is the common standard for it.
yield record :: If the code inside raises, the lines below never run. The span that failed is the one you wanted to see, and it stays without an end. That is what `finally` is for.
return sum(values) / len(values) :: The average of nine requests at 1 s and one at 30 s is 3.9 s, a time that nobody experienced. **p95** says: 95 of 100 were at least this fast. It is how speed is discussed at work.
**facts :: Extra details: model name, tokens, prompt version, chunk ids, scores. Not the customer's text by default. A trace store full of private documents is a second place to leak from.
=== check
Records start and end :: (lambda s: s["end"] is not None)(_one())
Knows its parent :: [s["parent"] for s in _nested()] == [None, "ask"] :: Keep names on `self.open`: read the last one, append yours, pop it at the end.
Siblings share a parent :: _siblings() == [None, "ask", "ask"]
A failure still ends the span :: (lambda s: (s["end"] is not None, s["error"]))(_failing()) == (True, "ValueError") :: `except Exception as e: record["error"] = type(e).__name__; raise`, then `finally`.
The error is not swallowed :: _raises()
p95 of 1 to 100 is 95 :: percentile(list(range(1, 101)), 95) == 95
p50 is a real value :: percentile([30, 1, 1, 1, 1], 50) == 1
=== helpers
def _one():
    t = Tracer()
    with t.span("a"): pass
    return t.spans[0]
def _nested():
    t = Tracer()
    with t.span("ask"):
        with t.span("search"): pass
    return t.spans
def _siblings():
    t = Tracer()
    with t.span("ask"):
        with t.span("a"): pass
        with t.span("b"): pass
    return [s["parent"] for s in t.spans]
def _failing():
    t = Tracer()
    try:
        with t.span("a"): raise ValueError("x")
    except ValueError: pass
    return t.spans[0]
def _raises():
    t = Tracer()
    try:
        with t.span("a"): raise ValueError("x")
    except ValueError: return True
    return False
=== hint
`parent = self.open[-1] if self.open else None`. Then `self.open.append(name)`, and `try: yield record` / `except … raise` / `finally:` set the end and pop.
=== solution
import math, time
from contextlib import contextmanager

class Tracer:
    def __init__(self, clock=time.perf_counter):
        self.clock, self.spans, self.open = clock, [], []

    @contextmanager
    def span(self, name: str, **facts):
        parent = self.open[-1] if self.open else None
        record = {"name": name, "parent": parent, "start": self.clock(), "end": None, "error": None, **facts}
        self.spans.append(record)
        self.open.append(name)
        try:
            yield record
        except Exception as e:
            record["error"] = type(e).__name__
            raise
        finally:
            record["end"] = self.clock()
            self.open.pop()

def percentile(values: list[float], p: float) -> float:
    ordered = sorted(values)
    return ordered[max(0, math.ceil(p / 100 * len(ordered)) - 1)]
```

## What you have now

A timeline of each request. In the experiment, make one step slow, and find it. Note one thing: do not write your users' texts into the trace by default. Otherwise you have a second place from which private data can get out.

The trace says how long something took. It can also say what it cost.

```play One request, taken apart
select slow = nothing, reranker, model :: What is slow today
===
from tracing import Tracer
import view
now = [0.0]
t = Tracer(clock=lambda: now[0])
work = [("embed question", 90), ("search", 40), ("rerank", 1900 if slow == "reranker" else 120), ("model", 4200 if slow == "model" else 1300), ("check citations", 5)]
try:
    with t.span("ask"):
        for name, ms in work:
            with t.span(name):
                now[0] += ms / 1000
except Exception as e:
    view.say(f"The tracer stopped: {e}", "bad")
if t.spans and t.spans[0].get("end") is not None:
    view.lanes([(s["name"], s["start"], max(s["end"], s["start"] + .03), f"{(s['end'] - s['start']) * 1000:.0f} ms", "bad" if s["end"] - s["start"] > 1.8 and s["name"] != "ask" else "") for s in t.spans])
    top = max(t.spans[1:], key=lambda s: s["end"] - s["start"])
    view.say(f"Most time went to: {top['name']}.")
```

```work Ines, on call
"[[p95]] doubled at 14:00, p50 didn't move. Where do you look?"
- "Everything got slower, check the servers." >> Then p50 would have moved as well.
+ "Something hits only some requests: long documents, one customer, or retries. I'll open the slowest traces from after 14:00." >> The shape tells you what kind of problem it is, the trace tells you which one.
- "It's fine, the median is okay." >> One in twenty people is waiting twice as long. For a heavy user that is several times a day.
```
