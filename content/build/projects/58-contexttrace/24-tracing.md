---
title: See what one request really did
stage: Run it for real
file: tracing.py
node: trace
gives: "It was slow" becomes "the reranker was slow"
prod: In production, these nested spans become OpenTelemetry traces viewed in Langfuse, LangSmith, Datadog, or Jaeger, and attaching the trace ID to every user-facing error or support ticket lets an engineer jump straight to the slow or broken step in seconds.
deep: observability#Trace the whole request | observability#From complaint to cause in five minutes | observability#What not to log | maths-you-use#Averages lie about speed
---
When a user reports, "ContextTrace took six seconds and gave me a weird answer at 14:02," guesswork will not fix it. Was the embedding API stalling, did the reranker time out, or did the language model get fed the wrong chunks? A [[trace]] turns that mystery into a clear timeline of one request from start to finish. This is literally where ContextTrace gets its name.

Each trace is built from nested [[span|spans]]: an outer `ask` span wrapping inner steps like `embed`, `search`, `rerank`, and `model`, recording start times, end times, and errors even when something crashes mid-flight. Pair those durations with `percentile` (like p95 instead of a misleading average), and you can see immediately what is slowing down your slowest users.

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

```build
=== task
Finish `Tracer.span`. It records name, `parent` (the name of the span around it, or None), start and end, and it writes `end` **even when the code inside fails**, with the error's type in `error`. Then `percentile(values, 95)`: sort, and take the value at position `ceil(p / 100 * n)`.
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

```work Ines, on call
"[[p95]] doubled at 14:00, p50 didn't move. Where do you look?"
- "Everything got slower, check the servers." >> Then p50 would have moved as well.
+ "Something hits only some requests: long documents, one customer, or retries. I'll open the slowest traces from after 14:00." >> The shape tells you what kind of problem it is, the trace tells you which one.
- "It's fine, the median is okay." >> One in twenty people is waiting twice as long. For a heavy user that is several times a day.
```
