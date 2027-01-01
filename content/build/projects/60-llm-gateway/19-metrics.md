---
title: Metrics: see the slow ones, not the average
stage: Run it for real
file: metrics.py
gives: The four numbers a dashboard needs, in a format Prometheus can read
prod: You **can't average percentiles**. If ten servers each report a p95, the average of those isn't the p95 for all of them. So servers send counts per bucket. You can add those up, and work out the percentile at the end.
deep: observability#Three dashboards | observability#Alerts worth waking up for
---
Logs explain a single request. Metrics show how everything is doing, and are so small that you can keep them for a year. You look at them on a dashboard, and they wake you up at night when something is wrong.

## Averages hide what you are looking for

95 requests take 1 second, and 5 take 20 seconds:

```python
times = [1] * 95 + [20] * 5
print("average:", sum(times) / len(times))
print("slower than 10 s:", sum(t > 10 for t in times), "of", len(times))
```

```output
average: 1.95
slower than 10 s: 5 of 100
```

An average below two seconds looks good. And one person in twenty has already left. So look at a **quantile**, such as the [[p95]]: 95% of the requests were at least this fast.

## Counting instead of storing

For an exact p95 you would have to keep every time. Instead, choose some limits, and count how many requests stayed below each. This is a **histogram**:

```python
limits = [100, 500, 1000, 5000]
buckets = {l: 0 for l in limits}
for ms in [80, 300, 450, 900, 4000]:
    for l in limits:
        if ms <= l:
            buckets[l] += 1
print(buckets)
print("p50 is at most", next(l for l in limits if buckets[l] >= 0.5 * 5))
```

```output
{100: 1, 500: 3, 1000: 4, 5000: 5}
p50 is at most 500
```

Each number contains the smaller ones: up to 500 there were three. The first limit that covers half of the requests is the answer for p50. It is not exact, but four numbers are enough, no matter whether there were five requests or five million.

There is a second advantage. You may add up such counts from ten servers. You may **not** take the average of ten p95 values, because the result means nothing.

```predict
Q: Somebody adds the request id to each metric, so that single requests can be found. What happens?
- The dashboard becomes more precise >> Look at how many different values an id has.
+ Each request creates a series of its own, and the metrics database collapses >> Only use labels with few values, such as team and status class. Single requests are what the log is for. The mistake is called **high cardinality**.
- Nothing, it is only one more field >> For a log line, that is true.
```

```build
=== task
1. `record(line)`: count by `(team, class)`. The class is the first digit of the status, such as `"2xx"`. No team counts as `"none"`. And count `ms` in **every** bucket that is large enough.
2. `quantile(q)`: the smallest limit that covers at least the share `q`, or `None` if there is no data.
3. `render()`: text in the format of Prometheus, one line each: `gateway_requests_total{team="a",status="2xx"} 3`, and `gateway_ms_bucket{le="500"} 2` for every limit. The last one is called `+Inf`.
=== starter
import math

LIMITS = (100, 250, 500, 1000, 2000, 5000, 10_000, 30_000, math.inf)

class Metrics:
    def __init__(self):
        self.requests, self.buckets = {}, {l: 0 for l in LIMITS}

    def record(self, line: dict) -> None:
        key = (line["id"], line["status"])
        self.requests[key] = self.requests.get(key, 0) + 1
        for l in LIMITS:
            if line["ms"] <= l:
                self.buckets[l] += 1
                break

    def quantile(self, q: float):
        total = self.buckets[math.inf]
        for l in LIMITS:
            if self.buckets[l] >= q * total:
                return l

    def render(self) -> str:
        return "\n".join(f"gateway_requests_total {n}" for n in self.requests.values()) + "\n"
=== lines
key = (line["id"], :: A request id is new every time, so this makes one series per request. Millions of them bring down the metrics database. It is the classic mistake, called **high cardinality**. Only use labels with few values: team, status class.
break :: Each bucket should count everything **up to** its limit, the smaller ones included. Without that, `quantile` cannot work, and Prometheus expects it too.
total = self.buckets[math.inf] :: With no data at all this is 0, and `0 >= 0` says "100 ms". A dead server would look like the fastest one you have.
=== check
Counted by team and class :: _m().requests == {("a", "2xx"): 2, ("a", "4xx"): 1, ("none", "5xx"): 1}
Each bucket holds the smaller ones :: [_m().buckets[l] for l in (100, 500, 1000, math.inf)] == [1, 2, 3, 4]
The average hides it, p95 does not :: _slow().quantile(0.95) == 1000 and _slow().quantile(0.99) == 30_000
No data is not fast :: Metrics().quantile(0.95) is None
Prometheus can read it :: 'gateway_requests_total{team="a",status="2xx"} 2' in _m().render().splitlines() and 'gateway_ms_bucket{le="500"} 2' in _m().render().splitlines()
The last bucket has its name :: 'gateway_ms_bucket{le="+Inf"} 4' in _m().render().splitlines()
=== helpers
def _l(team, status, ms, n=[0]): n[0] += 1; return {"id": f"r{n[0]}", "team": team, "status": status, "ms": ms}
def _m():
    m = Metrics(); [m.record(_l(*x)) for x in (("a", 200, 90), ("a", 200, 400), ("a", 429, 800), (None, 503, 40_000))]; return m
def _slow():
    m = Metrics(); [m.record(_l("a", 200, 900)) for _ in range(95)]; [m.record(_l("a", 200, 20_000)) for _ in range(5)]; return m
=== hint
`f"{line['status'] // 100}xx"`. In an f-string, braces that should appear are doubled: `f'gateway_ms_bucket{{le="{name}"}} {n}'`.
=== solution
import math

LIMITS = (100, 250, 500, 1000, 2000, 5000, 10_000, 30_000, math.inf)

class Metrics:
    def __init__(self):
        self.requests, self.buckets = {}, {l: 0 for l in LIMITS}

    def record(self, line: dict) -> None:
        key = (line["team"] or "none", f"{line['status'] // 100}xx")
        self.requests[key] = self.requests.get(key, 0) + 1
        for l in LIMITS:
            if line["ms"] <= l:
                self.buckets[l] += 1

    def quantile(self, q: float):
        total = self.buckets[math.inf]
        if not total:
            return None
        return next(l for l in LIMITS if self.buckets[l] >= q * total)

    def render(self) -> str:
        out = [f'gateway_requests_total{{team="{t}",status="{s}"}} {n}' for (t, s), n in sorted(self.requests.items())]
        out += [f'gateway_ms_bucket{{le="{"+Inf" if l == math.inf else l}"}} {n}' for l, n in self.buckets.items()]
        return "\n".join(out) + "\n"
```

## What you have now

Few numbers that say a lot, in a format that Prometheus can read, the best-known collector of metrics. Notice the `None` for "no data". A dead server without a single request would otherwise look like the fastest one you have.

If the numbers show that something has to be changed, you change the settings. That is where the next danger is.

```work Your manager
"The average response time is 1.8 seconds. So we're fine?"
- "Yes, under two is good." >> With an average you cannot know that.
+ "The typical request takes 0.9 seconds, but one in twenty takes over 20. Let me find out who those are." >> Averages mix the many fast with the few terrible. Users remember the terrible ones.
```
