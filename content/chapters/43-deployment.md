---
title: Deployment and LLMOps
part: Production
minutes: 12
summary: Ship prompts, models and data changes with the same care as code, and be able to go back.
book: 10:465-474; 5:233-235
terms: deployment versioning CI monitoring pipeline orchestration prompts versions
---
On Thursday you improve one sentence in the prompt. It is not even code, so you put it live at once. On Friday, the assistant answers in English to all German customers. You want to go back, but what exactly was running on Wednesday? Which prompt, which model, which documents? This chapter makes sure that you know, that you notice such a thing earlier, and that going back takes a minute.

After this chapter you can:

- describe everything that was running at a given moment
- test changes automatically, without blocking every change
- release to a few users first, and say how many are enough
- exchange a search index or a table without anybody noticing

You need [evaluation](#/c/evaluation) and [observability](#/c/observability), and a rough idea of Git.

## Four things change, not one

In ordinary web software, a Git commit hash usually tells you everything running in production. In an AI application, four independent artefacts can change, and any one of them can silently break live behaviour even when your Python or TypeScript code has not changed a line: your **code**, your **prompts**, your **models**, and your **retrieval data or index**.

Treat all four as first-class versioned inputs, and bind each tested combination together as one immutable **release** manifest so you can always see what ran yesterday and return to it cleanly:

```yaml A release you can return to
release: 2026-12-23.1
code: 8c5bb2f
prompts: { answer: 4, rewrite: 2 }
models: { answer: claude-opus-5-6, embed: text-embedding-3-small }
index: handbook-v12
eval: { set: handbook-qa@7, pass: 0.91, cost_per_answer: 0.018 }
```

Each line of this file answers one of Friday's questions. To go back, you do not repair anything. You point to the file from Wednesday.

## Evaluation in CI

Before such a release goes out, it should be tested. **CI** (continuous integration) means that a machine does this for every change.

Running a full thousand-case evaluation on every pull request would stall development and burn a small fortune. Instead, split verification into fast checks that guard every merge and heavier checks that run on a schedule and during rollout:

```flow On every pull request
Unit tests | seconds -> Fast evaluation | 50 cases, minutes -> Review -> Merge -> Full evaluation | nightly -> Canary -> Everyone
```

Because model outputs have natural run-to-run variance, a release gate that insists `"the new score must be at least as high as main"` will randomly fail perfectly healthy pull requests and teach engineers to click bypass. A practical gate checks three rules instead: an absolute minimum floor, a regression margin slightly wider than normal noise, and a zero-tolerance list of critical safety or compliance cases that must never fail. Implement that gate here:

```exercise A release gate
Return a list of reasons to block. `"critical"` if any critical case failed, `"floor"` if the pass rate is under `floor`, `"regression"` if it is more than `margin` below `baseline`. An empty list means ship. Results are dicts with `ok` and an optional `critical`.
=== starter
def gate(results, baseline, floor=0.85, margin=0.03):
    return []

results = [{"ok": True}] * 88 + [{"ok": False}] * 12
print(gate(results, baseline=0.93))
=== check
Blocks a large drop :: gate([{"ok": True}] * 88 + [{"ok": False}] * 12, 0.93) == ["regression"]
Accepts noise :: gate([{"ok": True}] * 92 + [{"ok": False}] * 8, 0.93) == []
Critical always blocks :: "critical" in gate([{"ok": True}] * 99 + [{"ok": False, "critical": True}], 0.9)
Absolute minimum :: "floor" in gate([{"ok": True}] * 80 + [{"ok": False}] * 20, 0.80)
=== hint
`rate = sum(r["ok"] for r in results) / len(results)`. Use `r.get("critical")`, since most cases lack the key.
=== solution
def gate(results, baseline, floor=0.85, margin=0.03):
    rate = sum(r["ok"] for r in results) / len(results)
    reasons = []
    if any(r.get("critical") and not r["ok"] for r in results):
        reasons.append("critical")
    if rate < floor:
        reasons.append("floor")
    if baseline - rate > margin:
        reasons.append("regression")
    return reasons

results = [{"ok": True}] * 88 + [{"ok": False}] * 12
print(gate(results, baseline=0.93))
```

## A build that tests AI

Here is what that looks like in a real configuration file.

A clean CI pipeline separates cheap deterministic checks from live model calls so everyday code edits stay fast while prompt and tool edits get real behavioural scrutiny:

```yaml What happens on a pull request
jobs:
  test:                       # 1 minute, always
    steps: [lint, type-check, unit tests with a fake model]
  quick-eval:                 # 5 minutes, only if prompts/, tools/ or models.yaml changed
    needs: test
    steps:
      - run: python -m evals.run --set smoke@12 --max-cost 2.00 --out result.json
      - run: python -m evals.compare result.json --against main --comment   # posts broken cases
  build:
    needs: [test, quick-eval]
    steps: [build image once, tag with commit]      # the same image goes to every environment
```

A few hard-won habits keep AI pipelines from becoming expensive or brittle. Always pass a strict **spending ceiling** to CI evaluations, because an accidental retry loop on a feature branch will happily drain your billing card overnight. Cache evaluation outcomes by a *content hash* of the prompt, model, settings, and test case so unchanged cases cost zero tokens on re-runs. Never put production API keys or customer data into pull-request runners. Finally, keep prompts in ordinary versioned files inside the repository. Editing a prompt in a web dashboard outside Git hides the fact that you just changed the behaviour of your program.

## Releasing

The tests are green. That means that the change *may* go out. It does not mean that everybody should get it at once.

Passing offline evaluation means a change deserves to meet live users, cautiously. Three mechanisms turn risky big-bang launches into calm, reversible steps:

- **Canary rollout**: expose the new release to 1% of traffic, then 10%, then everyone, watching error rates, latency, cost per run, and quality proxies at each step before promoting.
- **Feature flags**: keep model choices, prompt versions, and risky tools behind runtime switches so you can flip them in seconds without waiting for a full redeploy. Make sure you test the `"off"` path too, or it will break on the night you actually need it.
- **Rehearsed rollback**: practice reverting a release in staging until it takes minutes rather than an hour. Code rolls back easily; data and search indexes are the hard part, so always keep the previous index intact until the new one has proven itself under real load.

```note production Feature flags and shadow traffic vs big-bang cutovers
Big-bang deploys tie every prompt or model change to a full CI/CD build, turning a 30-second rollback into a 20-minute incident. Production teams decouple deployment from release with feature flags (`LaunchDarkly`, `Statsig`, `PostHog`, `Unleash`) for instant switching, run async shadow traffic to score new models on live queries with zero user impact, and bind code, prompt, model, and index versions into one immutable manifest in Git.
```

## Canary, with numbers

The first of the three mechanisms raises a question that is seldom asked: how long do you have to watch?

Teams love saying `"we watched the 1% canary for ten minutes and everything looked green"` without checking how many requests actually flowed through it. On a typical B2B product, 1% for ten minutes might be forty or fifty requests, far too small a sample to distinguish a broken release from normal luck. In the program, a good release fails in 2% of the requests, and a bad one in 5%. How likely is it that you notice the bad one after 50 requests?

```python run How long must a canary run?
from math import comb
def chance_to_notice(n, normal, bad, alarm_at):
    """Probability that n requests show at least alarm_at failures when the release is bad / normal."""
    tail = lambda p: 1 - sum(comb(n, k) * p**k * (1 - p)**(n - k) for k in range(alarm_at))
    return tail(bad), tail(normal)
normal, bad = 0.02, 0.05
for n in (50, 200, 800):
    alarm = next(a for a in range(1, n) if chance_to_notice(n, normal, bad, a)[1] < 0.03)
    hit, false = chance_to_notice(n, normal, bad, alarm)
    print(f"{n:4d} requests, alarm at {alarm:2d} failures: notices a bad release {hit:.0%}, false alarm {false:.0%}")
```

Look at the 50-request row: even when the failure rate more than doubles from 2% to 5%, a tiny canary misses the regression most of the time. Promote canaries based on **request volume**, not minutes on a wall clock. And remember what canaries *cannot* catch: rare, catastrophic failures (such as leaking private records once in 1,000 runs) will sail straight past a 500-request canary; preventing those belongs to hard code guardrails and offline tests.

Always compare the canary against the *current production version running during the exact same window*, never against yesterday's metrics. Monday morning traffic, weekend traffic, and lunch-hour traffic look completely different.

```note pitfall Unsegmented canaries hide tenant-specific regressions
Sending 5% of global traffic to a canary and watching only aggregate HTTP errors and average latency will stay green even if a new prompt breaks structured JSON output for one key enterprise tenant's custom tools or jumps German refusal rates from 2% to 35%. By the time you promote to 100%, your biggest customer is filing a severity-one ticket. Always segment canary dashboards by tenant, feature, and language before promoting.
```

## Changing an index without anyone noticing

A prompt can be switched back and forth. With a search index it is not so simple.

Re-embedding a whole document collection or changing your chunking strategy is one of the trickiest production updates because you cannot compare vectors produced by two different embedding models. Replacing an index in place guarantees either downtime or silent garbage results. Follow a five-step blue/green swap instead:

1. Create `chunks_v13` alongside `chunks_v12` and dual-write newly uploaded or updated documents to both tables.
2. Backfill `chunks_v13` in the background with rate limits so embedding workers do not starve live database or API traffic.
3. Verify row counts first, run your offline evaluation suite against `v13`, and shadow-score 500 real user queries against both indexes side by side.
4. Ramp live reads with a feature flag: 5%, then 50%, then 100%, watching empty-retrieval rates and citations at every step.
5. Keep `v12` around for two weeks as an instant rollback net, and only drop it once `v13` has run cleanly through real traffic cycles.

Crucially, the **query embedding model** must switch in exact lockstep with the **index version**. Store both inside one paired configuration object so it is structurally impossible for an engineer to flip the index while queries are still embedded by the old model.

## Database changes

The same idea, putting the new beside the old, also helps when you change a table.

Schema migrations are the quickest way to cause downtime during a deployment. If you rename or drop a column in a single step, the old web containers still serving live requests immediately crash with SQL errors while the new ones are starting up.

Use the **expand and contract** pattern instead: add the new column or table first, deploy code that writes to both old and new, backfill historical rows in throttled batches, switch reads over to the new column, and only drop the old one in a later release once no running process touches it. Every phase can be deployed and reversed independently. A migration tool such as Alembic handles the schema mechanics cleanly; keeping the phases in the right order is up to you.

## Rolling back, really

Suppose something does go wrong, and you go back.

Reverting a container tag takes sixty seconds. Reverting everything *around* the container is where real rollbacks stumble, so think through state compatibility before you ever click deploy: can the previous release read conversation records written by the new one? What about rows carrying a new JSON schema version, or response caches now populated with outputs from a broken prompt?

Put the release version inside every cache key so a rollback naturally bypasses bad cached answers. Pin long-running agents to the release version they started on so a mid-run switch does not confuse an active loop, and keep pending human-approval payloads backwards-compatible. Whenever a release introduces a new stored format that older code cannot parse, split the rollout into two deploys: first ship a version that can *read* both formats, and only in the following deploy start *writing* the new one.

## Infrastructure

All this runs on machines, and they too can be described in files.

Define your cloud resources in version-controlled code (Terraform, OpenTofu, or similar) so staging genuinely mirrors production rather than drifting into a one-off snowflake. Store API keys and database credentials in a dedicated secrets manager and rotate them on a schedule. Run application containers as a non-root user, and write `/health` endpoints carefully: verify that your process is alive and can reach its database, but **never call the language model inside a health check**. If an upstream model provider has a two-minute hiccup, a health check that calls it will convince your orchestrator that every healthy app container is dead and trigger a needless restart storm.

```note contexttrace From local Compose to production shipping
Local development files like `compose.yaml` often hardcode a throwaway database password for convenience, a shortcut that must never travel to production. In **Shipping**, taking an **LLM gateway** or RAG service live cleanly means a pinned production Dockerfile, a managed Postgres instance, API keys and database credentials injected from a secrets manager, migrations wired as a release step, separate worker processes for background jobs, a lightweight `/health` endpoint that checks the process and database without calling upstream models, and structured **Monitoring** from the first request.
```

## A small, good production setup

That was a lot of machinery. For a first product, you need surprisingly little of it.

It is easy to over-engineer AI infrastructure with service meshes and six microservices before you have fifty daily users. A clean, boring production footprint like this carries most products remarkably far:

```yaml Enough for most first products
web:       2 containers, no state, /health checks the database only
worker:    1 to 3 containers, same image, different command
database:  managed Postgres, daily backups, restore tested each quarter
storage:   object storage, private, versioning on
secrets:   a manager, never in the image or the repository
releases:  migrate -> deploy worker -> deploy web -> smoke test (one real question, checked)
switches:  model, prompt version, each risky feature, "answers off, search only"
```

That final switch (`"answers off, search only"`) has saved more evenings and weekends than almost any other engineering investment. When a model provider goes down or a prompt regression starts hallucinating policy details, flipping one switch degrades the product cleanly into a fast, honest search page instead of a broken screen full of stack traces.

## What to remember

- Code, prompt, model and data can each change the behaviour. Write their versions into one file for each release.
- Test quickly on every change, thoroughly at night, and allow for the noise.
- Give a new release to a few users first. Count requests, not minutes.
- Put the new index or column beside the old one, and remove the old one much later.
- Have a switch for "search only", and test it.

Everything is running. What do people actually see? [The next chapter](#/c/ai-ux) is about the surface. To set up all of this, build [the shipping project](#/b/shipping).

```quiz
Q: Why not demand that every evaluation score at least match the last one?
- It is too slow
+ Normal variation would block good changes at random
- Scores cannot be compared
> Use a margin larger than the noise, plus a list of cases that must never fail.

Q: Should a health check call the language model?
+ No, a provider outage would restart healthy servers
- Yes, to be thorough
- Only at night
> Report provider problems separately. The health check should ask only whether this process can do its work.

Q: The canary served 40 requests without an error. The old failure rate is 2%, and a bad version would have 5%. What do you know?
- The release is safe
+ Hardly anything, there is not enough traffic to tell them apart
- The release is better
> Even at 5%, 40 requests without failure happen about one time in eight. Wait for more requests.

Q: You switch the index to a new embedding model but the questions are still embedded with the old one. What happens?
+ Results are nonsense without any error
- The database refuses
- Results are slightly worse
> Vectors from different models cannot be compared. Tie both to a single setting.
```
