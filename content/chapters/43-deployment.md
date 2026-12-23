---
title: Deployment and LLMOps
part: Production
minutes: 13
summary: Ship prompts, models and data changes with the same care as code, and be able to go back.
book: 10:465-474; 5:233-235
terms: deployment versioning CI monitoring pipeline orchestration prompts versions
---
## Four things change, not one

Code, prompts, models and data can each break production. Give each a version, and record the combination as one **release**.

```yaml A release you can return to
release: 2026-12-23.1
code: 8c5bb2f
prompts: { answer: 4, rewrite: 2 }
models: { answer: claude-opus-5-6, embed: text-embedding-3-small }
index: handbook-v12
eval: { set: handbook-qa@7, pass: 0.91, cost_per_answer: 0.018 }
```

## Evaluation in CI

```flow On every pull request
Unit tests | seconds -> Fast evaluation | 50 cases, minutes -> Review -> Merge -> Full evaluation | nightly -> Canary -> Everyone
```

Outputs vary, so a gate that demands "no worse at all" will fail at random. Set two rules: an absolute minimum, and a maximum drop larger than the noise. Add a list of critical cases that must always pass.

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

## Releasing

- **Canary**: 1%, then 10%, then everyone, watching errors, cost and quality at each step.
- **Feature flags**: switch a prompt or model without deploying. Test the "off" position too.
- **Rollback**: practise it. It should take minutes. Data changes are the hard part, so keep the old index until the new one has proved itself.

## Database changes

Use expand and contract: add the new column, write to both, fill in old rows, switch reading, then drop the old one. Each step can be deployed and reversed by itself. Alembic, which ContextTrace already uses, handles the mechanics. The order is up to you.

## Infrastructure

Describe it in code (Terraform or similar), so that staging matches production. Keep secrets in a manager and rotate them. Containers should run as an ordinary user, with health checks that verify the database but **do not call the model**: a provider problem should not make your platform restart healthy servers.

```note contexttrace From laptop to live
`compose.yaml` puts the development password in the file. That is fine locally and must not travel. A first deployment needs a Dockerfile, a managed Postgres with pgvector, secrets in the platform, `alembic upgrade head` as a release step, a worker process, and a `/health` route.
```

## A build that tests AI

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

Notes from practice. Give the evaluation a **spending limit**, because a loop in a branch will find your card. Store results by *content hash* of prompt, model and case, so unchanged cases cost nothing. Do not run it with production keys. And keep prompts in files, so that a change to a prompt looks like what it is: a change to the program.

## Canary, with numbers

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

"We watched 1% for ten minutes and it looked fine" is often fifty requests, which proves nearly nothing. Decide by *number of requests*, not minutes. For rare but serious faults, a canary cannot help. That is the job of tests and hard rules.

Compare the canary with the *old version at the same time*, not with yesterday. Monday morning is always different.

## Changing an index without anyone noticing

1. Create `chunks_v13` beside `chunks_v12`. Double-write new documents to both.
2. Fill v13 in the background, limited so that it does not disturb users.
3. Compare counts, then the evaluation set, then 500 real questions answered by both in shadow.
4. Switch reading with a flag: 5%, 50%, 100%.
5. Wait two weeks. Then delete v12.

The version of the *embedding model for questions* must switch together with the index. Keep both in one configuration value, so that it is impossible to change only one.

## Rolling back, really

Code goes back in a minute. Think about the rest now: conversations written by the new version (can the old one read them?), records with a new schema version, caches filled with new answers (put the release in the key), agents in the middle of a run (finish on the version they began with), and approvals waiting in the new format. If one of these cannot go back, the release has two steps: first a version that can *read* both, later the one that *writes* the new.

## A small, good production setup

```yaml Enough for most first products
web:       2 containers, no state, /health checks the database only
worker:    1 to 3 containers, same image, different command
database:  managed Postgres, daily backups, restore tested each quarter
storage:   object storage, private, versioning on
secrets:   a manager, never in the image or the repository
releases:  migrate -> deploy worker -> deploy web -> smoke test (one real question, checked)
switches:  model, prompt version, each risky feature, "answers off, search only"
```

The final switch has saved more evenings than any other: when the answers are wrong or the provider is down, the product turns into a decent search page instead of an error.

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
