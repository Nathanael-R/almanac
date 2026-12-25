---
title: Incidents and debugging
part: Production
minutes: 14
summary: Eight failures you will meet, how each one looks from the outside, and where to look first.
book: 10:465-472; 6:298-300
terms: failure modes debugging monitoring incident latency error
---
## First ten minutes

```flow
What do users see, since when? -> What changed? | deploy, prompt, model, data, traffic -> Stop the harm | roll back, switch off, fall back -> Read five real traces -> Then find the cause
```

Stop the harm before you understand it. The question that solves most incidents is **what changed**, and with AI the answer is often not your code.

## Eight you will meet

| What you see | Often the cause | Check first |
|---|---|---|
| Answers worse since this morning, no deploy | Provider update, or re-indexed data | Model version, index version, nightly evaluation |
| Bill five times higher | A loop, a retry storm, or lost caching | Cost by feature, calls per request, cached tokens |
| Slow for some people | Long histories, large tenants | Latency by input size, by tenant |
| 429 errors at 9:00 | A nightly job running late, shared limits | Usage by key and job |
| "Not found" for a document that exists | Failed indexing, or a permission filter | Document status, then the search as that user |
| One customer sees another's data | Missing tenant filter, or a bad cache key | Turn the feature off now, then the key and the query |
| JSON errors since the new model | Cut-off output, changed format | Stop reasons, token limit |
| An agent did something nobody asked for | Injection in content it read | The tool results before that step |

```note pitfall Unpinned model aliases and empty swaps fail with HTTP 200
Pointing production at a floating alias like `latest`, or letting an indexing job delete old chunks before verifying new vectors, produces the sneakiest AI outage: every server returns HTTP 200, p95 latency actually improves, and standard error alerts stay silent while retrieval returns zero matches or JSON parsers fail on 30% of traffic. Pin dated model snapshots, make index swaps atomic, and alert on sudden *drops* in context size, citation rate, or token spend.
```

## Practise

```exercise Find the expensive bug
Each trace lists calls with `input` and `cached` token counts. Return the names of features whose overall cached share fell by more than half between `before` and `after`, sorted.
=== starter
def lost_caching(before, after):
    return []

before = [{"feature": "chat", "input": 1000, "cached": 800}, {"feature": "search", "input": 500, "cached": 50}]
after = [{"feature": "chat", "input": 1000, "cached": 0}, {"feature": "search", "input": 500, "cached": 45}]
print(lost_caching(before, after))
=== check
Finds chat :: lost_caching(before, after) == ["chat"]
Adds up several calls :: lost_caching([{"feature": "a", "input": 100, "cached": 90}, {"feature": "a", "input": 100, "cached": 10}], [{"feature": "a", "input": 100, "cached": 40}]) == []
A missing feature is not an error :: lost_caching(before, []) == []
=== hint
Write a helper that sums input and cached per feature and returns the share. Compare only the features present in both.
=== solution
from collections import defaultdict

def shares(calls):
    t = defaultdict(lambda: [0, 0])
    for c in calls:
        t[c["feature"]][0] += c["input"]
        t[c["feature"]][1] += c["cached"]
    return {f: cached / total for f, (total, cached) in t.items()}

def lost_caching(before, after):
    b, a = shares(before), shares(after)
    return sorted(f for f in b if f in a and a[f] < b[f] / 2)

before = [{"feature": "chat", "input": 1000, "cached": 800}, {"feature": "search", "input": 500, "cached": 50}]
after = [{"feature": "chat", "input": 1000, "cached": 0}, {"feature": "search", "input": 500, "cached": 45}]
print(lost_caching(before, after))
```

In a real case like this, somebody added the current time to the top of the system prompt.

## One wrong answer

1. Find the trace. If you cannot, fix that first.
2. Read the final prompt as sent.
3. Was the needed fact in it? If not, walk back through reranking, retrieval, chunking and ingestion.
4. If it was, run the same prompt ten times. Sometimes wrong, or always?
5. Remove parts until the failure stops. The last part removed is your suspect.
6. Add the case to the evaluation set **before** fixing it.

## Afterwards

Write one page: what happened, the effect, the timeline, causes, what helped, and actions with owners. Blame systems, not people. The best action is one that makes the same class of failure impossible or loud.

## A case to solve

Read slowly, and decide what you would do before reading on.

**09:12** Support: "Answers are strange since this morning. It says it cannot find our price list."
**09:15** Dashboard: errors normal, latency *better* than usual, cost down 30%.

*Stop. What do "faster" and "cheaper" tell you?* Less text is going in. The model is working with less context. Suspect retrieval, not the model.

**09:18** Trace: `retrieve … 0 candidates`. For one customer? No, for all, but only for documents changed since yesterday.
**09:21** What changed? No deploy. A nightly import ran at 02:00, as always.
**09:24** `documents`: 1,900 rows are "ready". `chunks`: none for 340 of them.

*What now? Repair or stop the harm?*

**09:26** Yesterday's index still exists. Switch reading back to it. Answers are normal at **09:28**. Now there is time to think.
**10:05** Cause: the embedding provider returned an empty list for a batch, with status 200. The import deleted the old chunks, inserted "all" new ones (none), and set "ready".
**Actions:** compare the number of vectors with the number of texts, and fail loudly. Insert before deleting, in one transaction. Alert when the share of empty searches is above twice its normal value. Add the case to the tests.

Look at what helped: a version to switch back to, and a trace that showed "0 candidates". Look at what was missing: nobody was alerted, although the cost graph knew at 02:10.

## Reading the shape of a graph

| Shape | Usually |
|---|---|
| A step, at one moment | A deploy, a configuration change, a provider's change |
| A slow climb over weeks | Growth, drift, a leak, histories getting longer |
| A spike at the same time daily | A scheduled job |
| Saw teeth | Memory filling up and restarting |
| Better numbers than ever | Something is not being done at all |

Learn to fear the last one.

```python run Find the moment it changed
import random
random.seed(11)
cached = [random.gauss(0.62, 0.05) for _ in range(70)] + [random.gauss(0.38, 0.05) for _ in range(50)]
def change_point(xs, margin=5):
    def spread(a): m = sum(a) / len(a); return sum((x - m) ** 2 for x in a)
    return min(range(margin, len(xs) - margin), key=lambda i: spread(xs[:i]) + spread(xs[i:]))
i = change_point(cached)
print(f"changed at measurement {i}: {sum(cached[:i]) / i:.0%} -> {sum(cached[i:]) / (len(cached) - i):.0%}")
releases = {"r41": 22, "r42": 69, "r43": 101}
print("closest release:", min(releases, key=lambda r: abs(releases[r] - i)))
```

## Bisecting an AI regression

Quality fell somewhere between two releases, and code, prompt, model and index all changed. Do not guess. Take 20 failing cases and swap **one** part at a time back to the old version. If the old prompt with everything else new repairs it, it is the prompt. This takes an hour with recorded releases, and is impossible without them.

Two parts can also be guilty together: a new model *and* an old prompt that was written around the old model's weakness. Then neither swap alone explains everything. Test the pair.

```note contexttrace Spotting spikes, breaking circuits, and bisecting regressions
Three Fieldbook projects turn this incident playbook into code. **Monitoring** pairs `tail.py` (`percentile`) and `drift.py` (`psi`) to catch p99 spikes and topic shifts early, then runs `bisect_change.py` (`find_culprit`) to isolate the guilty change among 30 prompt, model, or config edits in just five eval runs. To stop the bleeding first, **LLM gateway**'s `circuit.py` (`Breaker`) and `failover.py` (`make_caller`) trip off failing providers automatically, while **Shipping**'s `canarysplit.py` (`judge`) and `releasetrain.py` (`release`) roll bad releases back between canary stages.
```

## Roles, even if you are only two

One person **leads**: decides, keeps the timeline, does not type. One **investigates**. One **informs** others every 20 to 30 minutes, even with "no news yet". Alone, set a timer and change hats. The commonest mistake is that everyone investigates and nobody has told the customers.

A first message that works: "Since about 09:00, some answers miss recent documents. Search still works. We have gone back to yesterday's data at 09:28 and are checking. Next update at 10:00." What, since when, what still works, what is being done, when you will write again. No guesses about the cause.

```note production Kill switches, burn-rate alerts, and trace replay
At 2 a.m., waiting 15 minutes for CI to roll back a runaway agent or grepping raw JSON logs wastes precious minutes. Production teams wire SLO burn-rate alerts (`PagerDuty`, `Incident.io`, `Grafana OnCall`) to runtime kill switches (`LaunchDarkly`, `Statsig`, or a fast config table) for "search-only" fallback and provider switching, paired with a one-command trace replay tool (`Langfuse`, `Braintrust`, or a local replay script) to reproduce any failing run locally in seconds.
```

## A report people learn from

Good causes are phrased as *conditions*, not as persons. Not "Ade forgot to check the count" but "the import could mark a document ready with no chunks, and nothing compared the numbers". Ask "how did this make sense at the time?" Then choose at most three actions, each with a name and a date. A list of fifteen will not be done.

Keep all reports in one folder. After a year, read them in one sitting. You will find that five kinds of failure make up most of them, and you will know what to build next.

```quiz
Q: Costs jumped overnight with the same traffic. What do you check first?
+ Calls per request and cached-token share
- The provider's new prices
- The number of users
> A loop or a broken cache multiplies cost with no change in traffic. Both show up quickly in the traces.

Q: One customer sees another's data in an answer. What is your first action?
- Look for the root cause
+ Turn the feature off
- Email the customer
> Stop the leak first, then investigate, and tell your security and legal contacts, because notification deadlines may apply.

Q: After the nightly job, cost falls by 30% and answers become faster. What should you think?
- A pleasant surprise
+ Something may no longer be happening, look at retrieval and context size
- The provider lowered its prices
> Unexpected improvement is a symptom. Less context means less cost, and worse answers.

Q: Code, prompt and model changed in one release and quality fell. What is the quickest reliable way to the cause?
+ Swap one part at a time back, on the failing cases
- Read all the code changes
- Ask the model why it fails
> Changing one variable at a time separates the suspects. It needs versions you can recombine.
```
