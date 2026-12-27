---
title: See the slow ones, not the average
stage: Run it for real
file: metrics.py
gives: The four numbers a dashboard needs, in a format Prometheus can read
prod: You **can't average percentiles**. If ten servers each report a p95, the average of those isn't the p95 for all of them. So servers send counts per bucket. You can add those up, and work out the percentile at the end.
deep: observability#Three dashboards | observability#Alerts worth waking up for
---
Logs explain one request. Metrics show all of them, cheaply enough to keep for a year.

The average hides exactly what you are looking for. If 95 requests take 1 second and 5 take 20, the average is under 2 and looks fine. One person in twenty has already left. So look at the [[p95]]: 95% were faster than this.

Keeping every time in memory costs too much. Count instead how many fall under each of a few limits. This is a **histogram**.

```build
=== task
`record(line)` takes a log line and counts it by team and status class (`"2xx"`), and puts `ms` into every bucket that is large enough. `quantile(q)` returns the smallest limit under which at least the share `q` of requests falls, or `None` without data. `render` gives Prometheus text: `gateway_requests_total{team="a",status="2xx"} 3`, and `gateway_ms_bucket{le="500"} 2` for every limit and `+Inf`. Requests without a team count as `none`.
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

```work Your manager
"The average response time is 1.8 seconds. So we're fine?"
- "Yes, under two is good." >> With an average you cannot know that.
+ "The typical request takes 0.9 seconds, but one in twenty takes over 20. Let me find out who those are." >> Averages mix the many fast with the few terrible. Users remember the terrible ones.
```
