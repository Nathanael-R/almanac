---
title: Quotas: one loud customer must not stop the rest
stage: The parts that do the work
file: quotas.py
gives: A limit for each customer, with an honest time to wait
prod: All your customers share the same limit at Anthropic or OpenAI. If one of them starts a huge import, it can use the lot, and everyone else gets 429 errors. Give each customer their own limit, in Redis or in an API gateway.
deep: reliability#Limits protect you as well | privacy-and-governance#Questions a big customer will ask
---
Monday, nine o'clock. A customer starts a script that is to summarise 50,000 documents. At 9:02, the chat of all the other customers stops working. What is the connection?

At your provider, you have **one** limit for tokens per minute, and all your customers share it. The script has used it up. This is called a [[noisy-neighbour]], as in a house with thin walls.

```predict
Q: What protects the other customers?
- A higher limit at the provider >> It is used up too, only two minutes later.
+ A limit for each customer at your own door >> Then the loud one hits their own limit, and the others notice nothing.
- That the others try again more often >> Then everybody sends even more, and it gets worse.
```

## A sliding window

For each customer, remember when they used how many tokens. Only the last 60 seconds count. What is older drops out:

```python
history = [(0, 60), (25, 30)]
for now in [30, 59, 60, 85]:
    recent = [(at, tokens) for at, tokens in history if at > now - 60]
    print("second", now, "->", sum(t for _, t in recent), "tokens in the last 60 seconds")
```

```output
second 30 -> 90 tokens in the last 60 seconds
second 59 -> 90 tokens in the last 60 seconds
second 60 -> 30 tokens in the last 60 seconds
second 85 -> 0 tokens in the last 60 seconds
```

This is called a **sliding window**, because it moves along with time.

## Say when to come back

"Too much, please try later" is not a helpful answer. The program at the other end does not know when, and tries again at once, and again. You can calculate it. Go through the entries from the oldest, and see when enough of them have dropped out:

```python
limit, wanted, now = 100, 50, 30
history = [(10, 60), (25, 30)]
used = sum(t for _, t in history)
for at, tokens in history:
    used -= tokens
    print(f"when the entry from second {at} drops out, {used} are left")
    if used + wanted <= limit:
        print("come back in", at + 60 - now, "seconds")
        break
```

```output
when the entry from second 10 drops out, 30 are left
come back in 40 seconds
```

And if somebody wants more at once than their limit allows at all? Then no waiting helps. In this case, return the whole window.

```build
=== task
Two things are wrong in `allow`:

1. Entries never expire. First keep only those with `ts > now - window_s`, and store this list.
2. `retry_after` is always the whole window. Calculate how long it takes until enough old entries have dropped out. If `tokens` alone is more than the limit, it stays at the whole window.

Requests that are refused are not written down.
=== starter
class TenantQuota:
    def __init__(self, window_s: int, limits: dict[str, int], default_limit: int):
        self.window_s = window_s
        self.limits = limits
        self.default_limit = default_limit
        self._log = {}

    def allow(self, tenant: str, tokens: int, now: int) -> dict:
        limit = self.limits.get(tenant, self.default_limit)
        used = sum(t for _, t in self._log.get(tenant, []))
        if used + tokens <= limit:
            self._log.setdefault(tenant, []).append((now, tokens))
            return {"allowed": True, "remaining": limit - used - tokens, "retry_after": 0}
        return {"allowed": False, "remaining": max(0, limit - used), "retry_after": self.window_s}
=== lines
used = sum(t for _, t in self._log.get(tenant, [])) :: Old entries never expire here, so a tenant stays permanently blocked once they hit their limit once. Filter out entries where `ts <= now - self.window_s` first.
"retry_after": self.window_s :: Returning the full window makes clients wait far longer than needed. Walk the remaining entries oldest-first, subtracting their tokens until `used + tokens <= limit`, and return `(ts + self.window_s) - now` for the entry that frees enough room.
=== check
Isolates noisy tenant from others :: (q := TenantQuota(60, {"acme": 100}, 100), q.allow("acme", 80, 0), q.allow("acme", 30, 10)["allowed"], q.allow("beta", 80, 10)["allowed"])[2:] == (False, True)
Expires old window entries :: (q := TenantQuota(60, {"acme": 100}, 100), q.allow("acme", 80, 0), q.allow("acme", 80, 60)) [2] == {"allowed": True, "remaining": 20, "retry_after": 0}
Computes exact retry_after :: (q := TenantQuota(60, {"acme": 100}, 100), q.allow("acme", 60, 10), q.allow("acme", 30, 25), q.allow("acme", 50, 30))[3] == {"allowed": False, "remaining": 10, "retry_after": 40} :: At `t=30`, `used=90`; once the `t=10` entry (60 tokens) expires at `t=70` (`40s` later), `used=30` and `30+50 <= 100`.
Oversized single request returns full window :: TenantQuota(60, {"acme": 100}, 100).allow("acme", 150, 0) == {"allowed": False, "remaining": 100, "retry_after": 60}
=== helpers
=== hint
Keep `hist = [(ts, t) for ts, t in self._log.get(tenant, []) if ts > now - self.window_s]` and store it back. When blocked and `tokens <= limit`, loop over `hist` in order, subtracting `t` from `used` until `used + tokens <= limit`, then `retry_after = ts + self.window_s - now`.
=== solution
class TenantQuota:
    def __init__(self, window_s: int, limits: dict[str, int], default_limit: int):
        self.window_s = window_s
        self.limits = limits
        self.default_limit = default_limit
        self._log = {}

    def allow(self, tenant: str, tokens: int, now: int) -> dict:
        hist = [(ts, t) for ts, t in self._log.get(tenant, []) if ts > now - self.window_s]
        self._log[tenant] = hist
        limit = self.limits.get(tenant, self.default_limit)
        used = sum(t for _, t in hist)
        if used + tokens <= limit:
            hist.append((now, tokens))
            return {"allowed": True, "remaining": limit - used - tokens, "retry_after": 0}
        retry = self.window_s
        if tokens <= limit:
            rem_used = used
            for ts, t in hist:
                rem_used -= t
                if rem_used + tokens <= limit:
                    retry = ts + self.window_s - now
                    break
        return {"allowed": False, "remaining": max(0, limit - used), "retry_after": retry}
```

## What you have now

Thick walls between the customers. If one goes wild, they get a polite refusal with a time, and nobody else notices.

With several servers, these lists would be in a shared place such as Redis. The calculation stays the same.

Your customers can now work in peace. But can they also trust you?

```work Jordan, enterprise SRE
"Why can't we just buy a higher rate limit tier from our model provider instead of building per-tenant quotas?"
- "Good idea. A higher tier solves noisy neighbours without extra code." >> A single runaway script or infinite loop from one customer can burn any tier in minutes unless each tenant has its own ceiling.
+ "Higher tiers raise total headroom, yet per-tenant quotas are what stop one customer's bug or burst from taking down every other tenant." >> Isolation protects your SLA for all paying customers and gives you clear `Retry-After` signals for the bursting tenant.
- "Just slow down every request by 500ms globally." >> Artificial global delays punish well-behaved customers while still letting a heavy tenant monopolise concurrency.
```
