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

With ordinary software, you look at the code, and know what is running. With AI, there are four things that can change, and each of them can break something, even if nobody has touched the code: your **code**, your **prompts**, your **models**, and your **documents** with their index.

So give all four a version, and write down which ones belong together. This list is called a **release**. Then you always know what was running yesterday, and can go back to it:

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

You can't ask a thousand test questions each time somebody changes a line. That would take too long and cost too much. So divide them up. Quick checks run each time. The big ones run at night, and before you give it to your users:

```flow On every pull request
Unit tests | seconds -> Fast evaluation | 50 cases, minutes -> Review -> Merge -> Full evaluation | nightly -> Canary -> Everyone
```

A model's results always go up and down a little. If you demand that the new version must be at least as good as the old one, good changes will fail at random. Soon, everybody just clicks it away.

These three rules work better. There is a lowest score. It may be a little worse than before, but only as much as chance can explain. And there are a few questions that must **never** go wrong. Write that:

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

First come the checks that are quick and cost nothing. Only if somebody has changed a prompt or a tool is a real model asked too:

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

A few habits save money and trouble:

- **Set a limit on the money.** A mistake in a loop can use up a lot overnight.
- **Don't ask the same thing twice.** If neither the question nor the prompt has changed, use the result from last time.
- **No real keys and no real customer data** in these tests.
- **Keep the prompts next to the code.** If somebody changes one on a web page, nobody notices that the program now behaves differently.

## Releasing

The tests are green. That means that the change *may* go out. It does not mean that everybody should get it at once.

Your tests are fine. So you can show it to real people now, but carefully. Three things help with that:

- **First a few people** (**canary**). 1% get the new version, then 10%, and then everybody. Each time, look at errors, time and cost before you go on.
- **Feature flags**: keep model choices, prompt versions, and risky tools behind runtime switches so you can flip them in seconds without waiting for a full redeploy. Make sure you test the `"off"` path too, or it will break on the night you actually need it.
- **Practise going back** (**rollback**), until it only takes minutes. With the code, that is easy. With the index, it isn't. So keep the old one until the new one has proved itself.

```note production A switch instead of a big jump
If each change to a prompt means setting everything up again, going back takes 20 minutes too. It is better to have a switch. Then the new version is already there, and you turn it on for a few people. If something is wrong, you turn it off in seconds.

Also write down what belongs together: which code, which prompt and which model.
```

## Canary, with numbers

The first of the three mechanisms raises a question that is seldom asked: how long do you have to watch?

Teams like to say, `"We watched 1% for ten minutes, and everything was fine."` But how many requests were there? Perhaps only fifty. That is far too few.

In the program, a good version fails in 2% of cases, and a bad one in 5%. How likely is it that you notice the bad one after 50 requests?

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

Look at the row with 50. The bad version fails more than twice as often, and still you usually don't notice. So don't go by minutes, but by the **number of requests**.

And some things you will never see this way. If something terrible happens once in 1,000 times, 500 requests won't show it. You need firm rules in the code for that, and tests beforehand.

Always compare with the old version **at the same time**, and not with yesterday. People ask different things on Monday morning than they do at the weekend.

```note pitfall Look at the small test closely too
You let 5% of people try the new version. On average, everything looks good. But for one large customer, nothing works any more. And in German, the AI now refuses every third question. You can't see that in the average.

So look at each customer, each feature and each language separately, before you give it to everybody.
```

## Changing an index without anyone noticing

A prompt can be switched back and forth. With a search index it is not so simple.

If you change the model for your embeddings, all the texts have to be converted again. You can't just do that in place, because then nothing fits together for a while. Do it like moving into a new flat, before you give up the old one:

1. Create `chunks_v13` next to `chunks_v12`. From now on, write everything new into both.
2. Convert the old texts in the background, and not too fast, so that the users don't notice.
3. Check if there are as many as before. Run your tests. Then put 500 real questions to both, and compare.
4. Ramp live reads with a feature flag: 5%, then 50%, then 100%, watching empty-retrieval rates and citations at every step.
5. Keep `v12` for two more weeks, so that you can go back at once. Only then delete it.

One thing is especially important: the **questions** have to be converted with the same model as the **index**. So write both into the same setting. Then nobody can change just one of them.

## Database changes

The same idea, putting the new beside the old, also helps when you change a table.

If you rename a column in the database, the old program is still running for a moment, and is looking for the old name. It crashes, while the new one hasn't even started yet.

So do it in small steps. This is called **expand and contract**:

1. Add the new column, and leave the old one.
2. Write everything into both.
3. Copy the old entries over, a few at a time.
4. Read from the new one.
5. Delete the old one only when nobody uses it any more.

After each step, you can go back. A tool such as Alembic helps with the changes. But you have to get the order right yourself.

## Rolling back, really

Suppose something does go wrong, and you go back.

Starting the old program again takes a minute. But what about everything that the new one has written in the meantime? Can the old one read that? And are there still wrong answers stored somewhere that will be shown again? Think about that **before** you begin.

Three things help:

- Put the version into the name of everything you store for later. Then the old program doesn't find the wrong answers of the new one.
- If an agent is in the middle of a job, let it finish with the version it started with.
- If you want to save something in a new form, do it in two steps. First comes a version that can **read** both, and only then one that **writes** the new form.

## Infrastructure

All this runs on machines, and they too can be described in files.

Three more things about the servers:

- **Write down how they are set up**, in files next to the code (for example with Terraform). Then the test environment looks exactly like the real one.
- **Keep keys in a place made for them**, and change them regularly. And don't run your program with all rights.
- **Be careful with the page `/health`.** It says if your program is alive. It should check the database, but **never ask the model**. Otherwise, if the provider has trouble for two minutes, all your healthy servers are thought to be dead, and are restarted.

```note contexttrace What works at home isn't ready for the world
On your own computer, a simple password in a file is fine. On the real server, it isn't. In **Shipping**, you will go through what has to change. Keys go to a safe place, and somebody looks after the database. Slow work runs in separate programs, and a small page shows if everything is alive. And keep an eye on it from the first day.
```

## A small, good production setup

That was a lot of machinery. For a first product, you need surprisingly little of it.

It is easy to build far too much before you even have fifty users. This simple setup is enough for most products for a long time:

```yaml Enough for most first products
web:       2 containers, no state, /health checks the database only
worker:    1 to 3 containers, same image, different command
database:  managed Postgres, daily backups, restore tested each quarter
storage:   object storage, private, versioning on
secrets:   a manager, never in the image or the repository
releases:  migrate -> deploy worker -> deploy web -> smoke test (one real question, checked)
switches:  model, prompt version, each risky feature, "answers off, search only"
```

The last switch, `"no answers, only search"`, has saved many people's weekends. If the model is down or says nonsense, you flip it. Your users then get an ordinary search that works, and not a page full of errors.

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
