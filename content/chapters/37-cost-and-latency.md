---
title: Cost and latency engineering
part: Serving models
minutes: 19
summary: Make it cheaper and faster in the right order, without hurting quality.
book: 10:456-463; 4:177-179
terms: caching router gateway cost latency semantic cache prompt caching
---
## Measure first

Record input, cached and output tokens per request, with feature, customer and prompt version. Then sort by total cost. One feature, one customer or one loop is usually responsible for most of it.

```lab cost
```

## The order that works

1. **Remove calls.** Skip the model when a rule or a stored answer will do.
2. **Cache the prompt prefix.** Often the largest saving for no loss of quality.
3. **Send less.** Fewer chunks, shorter tool results, trimmed history.
4. **Ask for less.** Output tokens usually cost several times as much as input, and they take the time.
5. **Batch** what can wait.
6. **Lower the effort setting** on easy tasks.
7. **Use a smaller model** where evaluation proves it holds.
8. **Fine-tune or self-host** when volume justifies the work.

The first five rarely affect quality. From six on, run your evaluation before and after.

## Caching answers

- **Exact cache**: the same normalised request returns the stored answer. Safe if the key contains everything that affects the answer: model, prompt version, user permissions, document version.
- **Semantic cache**: a *similar* question returns the stored answer. Tempting and dangerous.

```exercise A safe cache key
Two users with different roles must not share answers. Build a stable key from `model`, `prompt_version`, `role`, `docs_version` and the question. Questions that differ only in case or spacing should match.
=== starter
import hashlib, json

def cache_key(req):
    return hashlib.sha256(req["question"].encode()).hexdigest()

base = {"model": "m1", "prompt_version": 3, "role": "staff", "docs_version": 12, "question": "How much leave?"}
print(cache_key(base)[:16])
=== check
Case and spacing do not matter :: cache_key(base) == cache_key({**base, "question": "  how  much LEAVE? "})
Roles are separate :: cache_key(base) != cache_key({**base, "role": "hr"})
New documents invalidate it :: cache_key(base) != cache_key({**base, "docs_version": 13})
Key order does not matter :: cache_key(base) == cache_key(dict(reversed(list(base.items()))))
=== hint
Normalise with `" ".join(q.lower().split())`. Then hash `json.dumps({...}, sort_keys=True)`.
=== solution
import hashlib, json

def cache_key(req):
    parts = {k: req[k] for k in ("model", "prompt_version", "role", "docs_version")}
    parts["question"] = " ".join(req["question"].lower().split())
    return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()

base = {"model": "m1", "prompt_version": 3, "role": "staff", "docs_version": 12, "question": "How much leave?"}
print(cache_key(base)[:16])
```

"Can I cancel within 14 days?" and "Can I cancel after 14 days?" are nearly identical to an embedding, and have opposite answers. Use a semantic cache only for low-risk public content, with a strict threshold you have measured.

## Routing

Send easy requests to a cheap model and hard ones to a strong one. The router can be rules, a small classifier or a cheap model. Alternatively **cascade**: try the cheap one, check the result, and escalate on failure. This needs a check you trust. Prefix caches are not shared between models, so routing within one conversation can cost more than it saves.

```note production Gateways, routers, and batch APIs in production
Instead of scattering pricing tables, fallback logic, and token caps across every microservice, route calls through an AI gateway (`LiteLLM`, `Portkey`, `Cloudflare AI Gateway`, or a thin internal proxy) for central spend limits and per-tenant cost attribution. Pair live routing with provider Batch APIs (OpenAI, Anthropic, Gemini) for offline evals, nightly tagging, and backfills — cutting token spend by 50% with zero quality trade-off.
```

## Making it feel faster

Stream. Show what is happening ("Searching the handbook…"). Run independent calls together. Start retrieval while the user is still typing. Do slow quality checks after the answer. And look at the 95th percentile: averages hide the people who are angry.

## A cost review, step by step

A real-looking example: a support assistant costs $9,000 a month. What do you do on Monday?

1. **Split the bill.** By feature: answering 62%, summarising 24%, a nightly tagging job 14%.
2. **Split one call.** Answering: 9,800 input tokens (1,900 of them cached) and 420 output.
3. **Look at the input.** Tools 3,100, system prompt 1,800, passages 3,600, history 1,300.
4. **Ask of each part: who would notice?** Eleven of the 16 tools were never used in 30 days. Eight passages are sent, and evaluation shows no difference with four.
5. **Why is so little cached?** The customer's name is on the second line of the system prompt.

```python run Each step on the bill
P = dict(inp=4.0, cached=0.40, out=20.0)          # per million tokens, example prices
def monthly(calls, inp, cached, out, factor=1.0):
    return calls * ((inp - cached) * P["inp"] + cached * P["cached"] + out * P["out"]) / 1e6 * factor
calls = 135_000
steps = [("today",                         9800, 1900, 420), ("remove 11 unused tools", 7700, 1900, 420),
         ("4 passages instead of 8",       5900, 1900, 420), ("move the name down, cache works", 5900, 2800, 420),
         ("ask for shorter answers",       5900, 2800, 260)]
first = monthly(calls, *steps[0][1:])
for name, *t in steps:
    c = monthly(calls, *t); print(f"{name:34s} ${c:6,.0f}  {c / first:4.0%}")
nightly = 1260
print(f"nightly job in the batch API           saves another ${nightly * .5:,.0f}")
```

More than half is gone and no model was changed. Every step was checked with the evaluation set. This is the usual result of a *first* review. Only the second one needs cleverness.

## When does caching pay?

Writing to a cache may cost a little more than normal input, and reading costs far less. Caches live for minutes to an hour, so what counts is how often the same beginning returns before it expires.

```python run Break-even for a cached prefix
write, read = 1.25, 0.10           # relative to normal input; check your provider
for uses in (1, 2, 3, 10):
    print(f"used {uses:2d} times: {(write + read * (uses - 1)) / uses:.2f} of the normal price")
```

From the second use on you save. A prefix that is used once an hour is written again each time and costs *more*. Shared beginnings (same tools and rules for everyone) are used most. Put them first, then the customer, then the conversation.

```note pitfall Busting your own prefix cache triples the bill
Inserting a live timestamp, random request ID, customer name, or unsorted tool list at the top of your system prompt invalidates the provider's prefix cache on every single call. You still pay the cache-write surcharge (often 1.25x base input) while achieving a 0% hit rate — tripling input spend and doubling TTFT under load. Keep static instructions and sorted tool schemas strictly first, and alert whenever your cached-token ratio suddenly drops.
```

## Where the seconds go

| Part | Typical | Attack with |
|---|---|---|
| Network and sign-in | 50 to 150 ms | Reuse connections, right region |
| Rewriting the question | 300 to 800 ms | Skip it if it stands alone, run beside a first search |
| Retrieval and rerank | 100 to 400 ms | In parallel, time limits |
| Waiting for the first token | 400 ms to several seconds | Shorter or cached prompt, less thinking |
| Writing | output tokens ÷ speed | Shorter answers. The strongest lever for total time |
| Checks afterwards | 200 ms to 1 s | Run beside the display, block only if risky |

Draw them as bars on a time line. Bars that do not depend on each other should overlap.

**Hedging**: if there is no first token after your 95th percentile, send a second request and use whichever answers first. It adds around 5% cost and cuts the worst waits sharply. Never do this for calls that change something.

```note contexttrace Cutting perceived latency and surprise token bills
Three Fieldbook projects put these levers into production code. **Voice agent**'s `sentences.py` (`sentences`) emits complete clauses to speech synthesis as soon as punctuation arrives instead of waiting for the full reply, while `bargein.py` (`Speaker`) stops playback immediately when the caller speaks. **LLM gateway**'s `caching.py` (`cache_key` and `with_cache`) short-circuits repeated queries under a strict TTL and `prices.py` (`worst_case`) prices requests upfront. For vision workloads, **Image search**'s `imagecost.py` (`shrink` and `image_tokens`) downscales oversized photos before calculating their patch-token bill.
```

## Budgets that act

Three levels. **Per request**: a maximum number of tokens and steps, enforced in code. **Per user and customer**: a daily limit, with a kind message at 80%. **For everything**: an alert when the hourly rate is three times normal, and a hard stop at a sum that would really hurt. The last one is for the night when a loop meets a public endpoint.

## Unit economics

Tell the business one number: **cost per solved task**, including failures, retries, judges and embeddings. If it is $0.11 and a person costs $4, there is room for a *better* model, not a cheaper one. If your subscription is $10 and heavy users cost $14, you have a pricing problem that no prompt will solve.

```quiz
Q: Which optimisation should normally come first?
+ Prompt caching and sending less
- Moving to a smaller model
- Self-hosting
> They reduce cost without lowering quality, so there is little to trade.

Q: Why is a semantic cache risky for policy questions?
- It is slow
+ Similar wording can have opposite answers
- It uses too much memory
> Embeddings hardly notice "before", "after" and "not". The wrong answer comes back fast and confidently.

Q: A cached prefix is used about once every two hours, and the cache lives for five minutes. What should you do?
+ Do not cache it, you only pay for writing
- Cache it with a longer key
- Send it twice
> Without a second use in time, there is only the surcharge.

Q: Your answers cost $0.02 less with a small model but 4% more of them need a person at $4. What is the result?
- A saving of 2 cents
+ A loss of about 14 cents per answer
- No change
> 4% of $4 is 16 cents, minus the 2 saved. Always calculate per solved task.
```
