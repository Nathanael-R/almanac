---
title: Cost and latency engineering
part: Serving models
minutes: 12
summary: Make it cheaper and faster in the right order, without hurting quality.
book: 10:456-463; 4:177-179
terms: caching router gateway cost latency semantic cache prompt caching
---
It is the first of the month, and the bill for the model is $9,000. Somebody asks: "Can't we just take a cheaper model?" Perhaps. But this is the seventh thing to try, not the first. Usually more than half of the bill pays for things that nobody needs, and the same things also make the answers slow. This chapter shows how to find them.

After this chapter you can:

- find out what your money is really spent on
- reduce cost in an order that does not harm the quality
- use the two kinds of cache, and avoid the dangerous one
- make answers faster, or at least feel faster

You need to know what [tokens](#/c/tokens) are, and how [a call to a model](#/c/model-apis) is billed.

## Measure first

You cannot save what you cannot see. So write down three numbers for each call: the input tokens, how many of them came from the cache, and the output tokens. Add which feature it was for, which customer, and which version of the prompt.

Then sort by total cost. Almost always the result is lopsided: one feature, one customer, or one loop that got out of control is responsible for most of it.

In the lab you can see how the parts of a bill work together. Try what changes more: half the input, or half the output?

```lab cost
```

## The order that works

You know where the money goes. This is the order in which to save it, beginning with what cannot do any harm:

1. **Leave out calls.** If a rule or a stored answer is enough, do not ask a model.
2. **Use the prefix cache.** This is often the largest saving, and the answers stay the same.
3. **Send less.** Fewer passages, shorter tool results, less history.
4. **Ask for less.** Output usually costs several times as much as input, and it takes the most time.
5. **Let work wait** that can wait. Many providers charge half for it.
6. **Reduce the effort** for easy tasks.
7. **Take a smaller model**, where your evaluation allows it.
8. **Train or run your own**, if the volume is large enough.

The first five rarely harm the quality. From the sixth on, run [your evaluation](#/c/evaluation) before and after. Many teams begin with number seven.

## A cost review, step by step

Let us do this once, for the bill of $9,000. It belongs to a support assistant.

1. **Divide the bill.** Answering questions makes up 62%, summaries 24%, and a job that labels tickets at night 14%.
2. **Look at one call.** An answer needs 9,800 input tokens and 420 output tokens. Only 1,900 of the input tokens come from the cache.
3. **Divide the input.** Tools 3,100, instructions 1,800, passages 3,600, history 1,300.
4. **Ask of each part: who would notice if it were gone?** 11 of the 16 tools were not used once in 30 days. Eight passages are sent, and with four the evaluation shows no difference.
5. **Ask why so little is cached.** The name of the customer is in the second line of the instructions. After that, everything is different for each customer.

So there are four things to do. The program calculates the monthly bill for answering questions after each of them. Guess how much is left at the end:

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

46% is left. More than half is gone, and nobody has touched the model. On top of that, the nightly job costs half as much if it goes through the batch service.

Each step was checked with the evaluation. This is how most *first* reviews go. Only the second one needs clever ideas.

## When does caching pay?

The third step moved a name, and the bill went down. Here is why. A provider can store the *beginning* of your prompt. If the next one begins in exactly the same way, that part is read from the store, for perhaps a tenth of the price. Storing it costs a little more than usual, though. So how often must it be used before it pays?

```python run Break-even for a cached prefix
write, read = 1.25, 0.10           # relative to normal input; check your provider
for uses in (1, 2, 3, 10):
    print(f"used {uses:2d} times: {(write + read * (uses - 1)) / uses:.2f} of the normal price")
```

From the second use on. But the store is emptied after some minutes, or at most after an hour or so. If somebody asks once every two hours, it is filled anew each time, and you pay *more* than without it.

This gives you the right order for every prompt. First comes what is the same for *everybody*: the tools and the rules. Then what is the same for this customer. Then the conversation. And at the very end what changes each time.

```note pitfall Busting your own prefix cache triples the bill
Inserting a live timestamp, random request ID, customer name, or unsorted tool list at the top of your system prompt invalidates the provider's prefix cache on every single call. You still pay the cache-write surcharge (often 1.25x base input) while achieving a 0% hit rate, tripling input spend and doubling TTFT under load. Keep static instructions and sorted tool schemas strictly first, and alert whenever your cached-token ratio suddenly drops.
```

## Caching answers

The prefix cache stores the beginning of a prompt. You can also store the finished *answer*, and then you do not need the model at all. There are two ways, and one of them is dangerous.

With an **exact cache**, the same question gets the stored answer. This is safe if the key contains *everything* on which the answer depends: the model, the version of the prompt, the rights of the user, the state of the documents. Forget the rights, and an intern reads the answer that was meant for the management.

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

With a **semantic cache**, a *similar* question is enough. This is tempting, because people ask the same thing in many ways. But compare "Can I cancel **within** 14 days?" with "Can I cancel **after** 14 days?" For an [embedding](#/c/embeddings) they are nearly identical, and the answers are opposite. So use it only for harmless, public content, with a strict limit that you have measured.

## Routing

Not every question needs your best model. "What are your opening hours?" can be answered by the cheapest. So a **router** decides first. It can be a simple rule, a small [classifier](#/c/machine-learning), or a cheap model.

The other way is the [cascade](#/c/distillation-and-preferences): the cheap model tries first, and if a check fails, the strong one takes over. This needs a check that you trust.

There is one trap. Each model has its own cache. If you switch back and forth within one conversation, the long beginning has to be paid for in full again each time. So it is best to decide once, at the beginning of a conversation.

```note production Gateways, routers, and batch APIs in production
Instead of scattering pricing tables, fallback logic, and token caps across every microservice, route calls through an AI gateway (`LiteLLM`, `Portkey`, `Cloudflare AI Gateway`, or a thin internal proxy) for central spend limits and per-tenant cost attribution. Pair live routing with provider Batch APIs (OpenAI, Anthropic, Gemini) for offline evals, nightly tagging, and backfills, cutting token spend by 50% with zero quality trade-off.
```

## Where the seconds go

Now to the time. As with the money, first divide it into parts:

| Part | Typical | Attack with |
|---|---|---|
| Network and sign-in | 50 to 150 ms | Reuse connections, right region |
| Rewriting the question | 300 to 800 ms | Skip it if it stands alone, run beside a first search |
| Retrieval and rerank | 100 to 400 ms | In parallel, time limits |
| Waiting for the first token | 400 ms to several seconds | Shorter or cached prompt, less thinking |
| Writing | output tokens ÷ speed | Shorter answers. The strongest lever for total time |
| Checks afterwards | 200 ms to 1 s | Run beside the display, block only if risky |

For most products, writing is the largest part. So the strongest measure is also the simplest: shorter answers.

Then draw the parts as bars on a line of time. If two of them do not need each other, they should lie *above* each other and not one after the other. A search and a permission check, for example, can run at the same time.

There is also a trick against the rare, very long wait, called **hedging**. If no first token has arrived after a time that 95% of the requests keep to, send the same request a second time, and use whichever answers first. It costs about 5% more, and removes the worst waits. Never do this with calls that change something, or the money is refunded twice.

```note contexttrace Cutting perceived latency and surprise token bills
Three Almanac projects put these levers into production code. **Voice agent**'s `sentences.py` (`sentences`) emits complete clauses to speech synthesis as soon as punctuation arrives instead of waiting for the full reply, while `bargein.py` (`Speaker`) stops playback immediately when the caller speaks. **LLM gateway**'s `caching.py` (`cache_key` and `with_cache`) short-circuits repeated queries under a strict TTL and `prices.py` (`worst_case`) prices requests upfront. For vision workloads, **Image search**'s `imagecost.py` (`shrink` and `image_tokens`) downscales oversized photos before calculating their patch-token bill.
```

## Making it feel faster

Sometimes you cannot make it faster. You can still make the waiting shorter, because what people feel is not the same as what the clock shows.

- **Stream** the answer, so that people can begin to read.
- **Show what is happening.** "Searching the handbook…" is much better than a spinning circle.
- **Begin early.** The search can start while the user is still typing.
- **Move checks to the end**, if they are not needed for safety.

And measure it correctly. The average hides the people who are angry. Look at the **95th percentile**: the time that one in twenty exceeds. If you have 10,000 requests a day, that is 500 people.

## Budgets that act

All of this makes the normal day cheaper. There is also the other kind of day, on which a loop runs wild or somebody abuses your public page. For this you need limits that act by themselves:

- **For each request:** a maximum number of tokens and steps, in the code.
- **For each user:** a limit per day, with a friendly message at 80%.
- **For everything:** an alarm when an hour costs three times as much as usual, and a hard stop at a sum that would really hurt.

An alarm by email is not a limit. If it arrives at two in the morning, nobody reads it before eight.

## Unit economics

At the end, translate everything into one number that everybody understands: **what does a solved task cost?** Include the failed attempts, the repeated calls, the judges and the search.

Suppose it is $0.11, and a person needs $4 for the same task. Then you do not have a cost problem. You could even afford a *better* model, if it solves more.

Now suppose your subscription costs $10 a month, and your keenest users cause $14 of cost. Then no prompt will save you. That is a question of the price, and it belongs on another desk. It is good to know this early.

## What to remember

- Measure by feature first. Usually one thing causes most of the cost.
- Leave out, cache and shorten before you change the model.
- What is the same for everybody belongs at the beginning of the prompt.
- Exact caches are safe with a complete key. Semantic caches can give the opposite answer.
- Shorter answers are the strongest way to save time. Set limits that act without you.

[The next chapter](#/c/inference-at-scale) looks into the large data centres where all this happens. If you will not run models yourself, you can skip it and go on to [architecture](#/c/architecture), which puts the parts together into a whole system. To build such controls, take [the LLM gateway](#/b/llm-gateway).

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
