---
title: Incidents and debugging
part: Production
minutes: 12
summary: Eight failures you will meet, how each one looks from the outside, and where to look first.
book: 10:465-472; 6:298-300
terms: failure modes debugging monitoring incident latency error
---
It is 09:12. A colleague writes: "The answers are strange today." Nobody has released anything. All the lamps are green. Your heart beats faster, and you want to look at the code at once. Wait. There is an order for such moments, and people who know it are finished sooner. This chapter goes through it, and lets you solve a case yourself.

After this chapter you can:

- do the right things in the first ten minutes
- recognise eight typical failures by what they look like from outside
- find the cause of a single wrong answer, or of a sudden fall in quality
- write a report that prevents the next one

You need [traces](#/c/observability) and [releases to which you can go back](#/c/deployment). Without these two, most of this chapter is guesswork.

## First ten minutes

Here is the order. Notice that finding the cause comes last:

```flow
What do users see, since when? -> What changed? | deploy, prompt, model, data, traffic -> Stop the harm | roll back, switch off, fall back -> Read five real traces -> Then find the cause
```

**Stop the harm before you understand it.** If yesterday's version worked, go back to it. The users are helped, and you can search in peace. Many people do it the other way round, because the cause is so interesting. In the meantime, customers get wrong answers.

The most useful question is: **what has changed?** Systems rarely break by themselves. But do not only think of your own code. With AI, the change is often somewhere else: the provider has updated the model, somebody has edited a document, or a new customer sends different questions.

## Eight you will meet

Most incidents belong to a small number of families. Read this table now, and again when something happens:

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

Take the second row as an example. "Bill five times higher" can mean three things. If the number of *calls* has grown, it is a loop or a storm of retries. If the calls are the same and the *cached* tokens have fallen, the cache no longer works. Two numbers, and you know where to look.

The nastiest family has no error message at all:

```note pitfall Unpinned model aliases and empty swaps fail with HTTP 200
Pointing production at a floating alias like `latest`, or letting an indexing job delete old chunks before verifying new vectors, produces the sneakiest AI outage: every server returns HTTP 200, p95 latency actually improves, and standard error alerts stay silent while retrieval returns zero matches or JSON parsers fail on 30% of traffic. Pin dated model snapshots, make index swaps atomic, and alert on sudden *drops* in context size, citation rate, or token spend.
```

## A case to solve

Now it is your turn. Read slowly, and decide what you would do before you read on.

**09:12** Support writes: "The answers have been strange since this morning. It says it cannot find our price list."
**09:15** The dashboard: errors normal, answers *faster* than usual, cost down by 30%.

*Stop. What do "faster" and "cheaper" tell you?* Less text is being read. So the model is getting less material. Suspect the search, and not the model.

**09:18** A trace says `retrieve … 0 candidates`. Only for one customer? No, for all. But only for documents that have changed since yesterday.
**09:21** What has changed? Nothing was released. An import ran at 02:00, as it does every night.
**09:24** In the table `documents`, 1,900 are marked as "ready". For 340 of them, there is not a single chunk.

*What now? Repair it, or stop the harm?*

**09:26** Yesterday's index still exists. You switch back to it. At **09:28** the answers are right again. Now there is time to think.
**10:05** The cause: the embedding service had returned an empty list, with status 200. The import deleted the old chunks, inserted "all" the new ones, namely none, and wrote "ready".

**What was changed:** the import compares the number of vectors with the number of texts, and stops loudly if they differ. New chunks are inserted before the old ones are deleted. And there is an alarm when more searches than usual find nothing.

Two things helped here: a version to go back to, and a trace that said "0 candidates". One was missing. Nobody was alerted, although the cost graph had known since 02:10.

## Reading the shape of a graph

In that case, a graph had the answer hours before the people. Shapes tell you a lot, even before you know what the numbers mean:

| Shape | Usually |
|---|---|
| A step, at one moment | A deploy, a configuration change, a provider's change |
| A slow climb over weeks | Growth, drift, a leak, histories getting longer |
| A spike at the same time daily | A scheduled job |
| Saw teeth | Memory filling up and restarting |
| Better numbers than ever | Something is not being done at all |

Learn to fear the last one. If everything suddenly gets faster and cheaper, something is probably no longer being done.

With a step, the most important thing is the exact moment, because then you can ask what happened at that time. It can be calculated. The program has 120 measurements of the share of cached tokens. Somewhere among them it falls. It tries every position, and takes the one at which both sides are the most even. Then it looks for the nearest release:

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

At measurement 70 the share falls from 63% to 40%, and release r42 went out at 69. This does not prove that it was the cause. But you know now where to look first.

## Practise

Try it on another case yourself. The bill has gone up, and you suspect the [prefix cache](#/c/cost-and-latency). You have records from before and after. For which features has the cached share fallen by more than half?

Take care with one thing. The share of a feature is *all* its cached tokens divided by *all* its input tokens. If you calculate a share for each call and take the average of these, a tiny call counts as much as a huge one.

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

In a real case of this kind, somebody had written the current time into the first line of the instructions. It changes every second, so no two prompts began in the same way.

## One wrong answer

Not every problem is a wave. Often there is just one wrong answer, and somebody wants to know why. Go through it like this:

1. **Find the trace.** If you cannot, repair that first.
2. **Read the finished prompt**, exactly as it was sent.
3. **Was the necessary fact in it?** If not, go backwards: ranking, search, chunks, import. At one of these places it was lost.
4. **If it was there**, run the same prompt ten times. Is the answer always wrong, or only sometimes?
5. **Take parts away** until the mistake disappears. The part you removed last is your suspect.
6. **Write the test case** *before* you repair it. Otherwise you will not know whether you have.

Step 3 divides the world into two halves, and it takes a minute. Do not leave it out.

## Bisecting an AI regression

And if the quality has fallen between two releases, and *everything* has changed: code, prompt, model and index? Then do not guess. Take 20 cases that fail now, and put *one* part at a time back to its old state. If they are right again with the old prompt, it was the prompt.

With [recorded releases](#/c/deployment) this takes an hour. Without them it cannot be done.

Sometimes no single part explains it, because two are guilty together. The old prompt contained a trick against a weakness of the old model. The new model does not have this weakness, and the trick now confuses it. Then change both parts together, and look again.

```note contexttrace Spotting spikes, breaking circuits, and bisecting regressions
Three Almanac projects turn this incident playbook into code. **Monitoring** pairs `tail.py` (`percentile`) and `drift.py` (`psi`) to catch p99 spikes and topic shifts early, then runs `bisect_change.py` (`find_culprit`) to isolate the guilty change among 30 prompt, model, or config edits in just five eval runs. To stop the bleeding first, **LLM gateway**'s `circuit.py` (`Breaker`) and `failover.py` (`make_caller`) trip off failing providers automatically, while **Shipping**'s `canarysplit.py` (`judge`) and `releasetrain.py` (`release`) roll bad releases back between canary stages.
```

## Roles, even if you are only two

During an incident everybody wants to search for the cause. And nobody tells the customers. This is the most common mistake of all. So distribute three roles:

- One **leads**: decides, notes the times, and types nothing.
- One **searches**.
- One **informs** the others every 20 to 30 minutes, even if there is nothing new.

If you are alone, set a timer and change roles.

A first message can look like this: "Since about 09:00, some answers miss recent documents. Search still works. At 09:28 we went back to yesterday's data, and we are checking the rest. Next message at 10:00." It says what, since when, what still works, what is being done, and when you will write again. It does not guess about the cause.

```note production Kill switches, burn-rate alerts, and trace replay
At 2 a.m., waiting 15 minutes for CI to roll back a runaway agent or grepping raw JSON logs wastes precious minutes. Production teams wire SLO burn-rate alerts (`PagerDuty`, `Incident.io`, `Grafana OnCall`) to runtime kill switches (`LaunchDarkly`, `Statsig`, or a fast config table) for "search-only" fallback and provider switching, paired with a one-command trace replay tool (`Langfuse`, `Braintrust`, or a local replay script) to reproduce any failing run locally in seconds.
```

## Afterwards

It is over, and everybody is tired. Write one page all the same, within two days, while you still remember. What happened? Who was affected, and how much? The course of events with the times. The causes. What helped. And what will be changed, by whom, and by when.

The best change makes this kind of failure *impossible*. The second best makes it *loud*, so that you know about it within a minute. "Be more careful next time" is neither.

## A report people learn from

The tone decides whether the next person will tell you the truth. So look for *conditions* and not for guilty people.

Not: "Ade forgot to check the number." But: "The import could mark a document as ready although it had no chunks, and nothing compared the numbers." The second sentence can be repaired. The first one leads to Ade saying nothing next time. It helps to ask: "Why did this seem sensible at that moment?"

Then choose at most three changes, each with a name and a date. Of a list with fifteen, not one will be done.

Keep all reports together. After a year, read them in one go. You will see that a handful of causes are behind most of them, and know what to build next.

## What to remember

- First stop the harm, then look for the cause.
- Ask what has changed, and not only in your code.
- Suspiciously good numbers often mean that something is no longer being done.
- For one wrong answer: was the fact in the prompt or not?
- Distribute the roles, inform the others, and write down conditions instead of names.

Some harm appears on no graph at all, because the system does exactly what it was built to do. [The next chapter](#/c/responsible) is about that. To practise finding the guilty change, build [the monitoring project](#/b/monitoring).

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
