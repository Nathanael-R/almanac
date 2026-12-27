---
title: Stop one noisy tenant from starving everyone else
stage: The parts that do the work
file: quotas.py
gives: Per-tenant sliding-window token quotas that prevent noisy-neighbour outages
prod: Multi-tenant AI platforms share upstream provider rate limits across all customers. Without per-tenant request and token quotas enforced in Redis (via atomic Lua scripts) or an API gateway, a single customer running a bulk backfill burns your entire Anthropic or OpenAI TPM quota, throwing 429 errors at every other paying tenant on the platform.
deep: reliability#Limits protect you as well | privacy-and-governance#Questions a big customer will ask
---
When you host an AI platform for a hundred companies, your upstream model providers give *you* one shared rate limit (tokens per minute and requests per minute). If you do not enforce per-tenant quotas at your own front door, one customer kicking off an automated script at 9 a.m. can burn your entire shared token allowance, and suddenly every other tenant starts seeing `429 Too Many Requests` errors.

A sliding-window quota tracker isolates tenants cleanly. For each tenant, it remembers `(timestamp, tokens)` entries inside the last `window_s` seconds, evicts expired entries before checking, and rejects a new request with a clear `retry_after` wait time whenever adding it would breach that tenant's token ceiling, keeping one noisy neighbour completely contained.

```predict
Q: Customer A starts a 50,000-document backfill on your multi-tenant AI platform. Within two minutes, Customer B's live support chat starts failing with 429 errors. What is missing?
- A larger context window >> Context length does not change upstream tokens-per-minute limits.
+ Per-tenant rate and token quotas isolating each customer's share of your upstream provider limit >> Without per-tenant isolation, one customer's burst consumes the shared provider quota for everyone.
- More retries in Customer B's frontend >> Retrying into an exhausted upstream quota creates a retry storm and makes the outage worse.
```

```build
=== task
Write class `TenantQuota(window_s: int, limits: dict[str, int], default_limit: int)` with `allow(tenant: str, tokens: int, now: int) -> dict`. Evict that tenant's entries with `ts <= now - window_s`. Let `limit = limits.get(tenant, default_limit)` and `used = sum(t for _, t in history)`. If `used + tokens <= limit`, record `(now, tokens)` and return `{"allowed": True, "remaining": limit - used - tokens, "retry_after": 0}`. Otherwise do not record it; compute `retry_after` as the fewest seconds until enough oldest entries expire to fit `tokens` (or `window_s` if `tokens > limit`), and return `{"allowed": False, "remaining": max(0, limit - used), "retry_after": retry_after}`.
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

```work Jordan, enterprise SRE
"Why can't we just buy a higher rate limit tier from our model provider instead of building per-tenant quotas?"
- "Good idea. A higher tier solves noisy neighbours without extra code." >> A single runaway script or infinite loop from one customer can burn any tier in minutes unless each tenant has its own ceiling.
+ "Higher tiers raise total headroom, yet per-tenant quotas are what stop one customer's bug or burst from taking down every other tenant." >> Isolation protects your SLA for all paying customers and gives you clear `Retry-After` signals for the bursting tenant.
- "Just slow down every request by 500ms globally." >> Artificial global delays punish well-behaved customers while still letting a heavy tenant monopolise concurrency.
```
