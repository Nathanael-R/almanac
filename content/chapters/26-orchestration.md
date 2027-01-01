---
title: Multi-agent systems and durable execution
part: Agents
minutes: 12
summary: When several agents help, when they hurt, and how to run work that lasts for hours.
book: 6:281-300; 10:472-474
terms: planning multi-agent orchestration pipeline parallel subtasks
---
One [agent](#/c/agent-loop) can do a great deal. But some jobs are too large for one context, and some last longer than a server stays up. For the first there are teams of agents, for the second there is a way of working that survives a crash. Both are useful, and both are used far too often. This chapter shows when they are worth it.

After this chapter you can:

- decide with a calculation whether several agents pay off
- write a brief that a helper can work with
- make a long job continue after a crash, without doing anything twice
- undo half a job, and wait for a person for three days

You need [the agent loop](#/c/agent-loop). The programs are short, and none of them needs a real model.

## Why use more than one

There are three good reasons to divide work among several agents:

- **The parts are independent** and can be done at the same time. "Compare these eight products."
- **A side task would flood the context.** Somebody has to read 200 pages to find one number. Let a helper read, and return only the number.
- **Different steps need different permissions.** The one who reads mail from strangers should not be the one who can send money.

There is also a bad reason, and it is popular: to copy an office, with a "manager agent" and a "designer agent" that send each other compliments.

What works best in practice looks like this:

```flow The pattern that works most often
Lead | plans, holds the goal -> Workers | separate context, one question each -> Lead | combines the short reports -> Checker | tests the result against the goal
```

The lead keeps the goal. The workers begin with an empty context, get one question each, and return a short report. A last one checks the result against the goal. The workers do not talk to each other.

## A brief that works

A worker knows only what you tell it. It has not seen the conversation, it does not know why you ask, and it does not know that three others are working on something similar. So everything depends on the instruction. Here is a weak one:

```text Weak
Research the competitor.

```

And here is a strong one, for the same job:

```text Strong
GOAL     Find out what Acme charges teams of 50 for its help-desk product, so we can set our price.
KNOWN    They have three plans. The public page shows prices only for the smallest.
LOOK     Their pricing page, documentation, customer reviews from the last 12 months.
SKIP     Company history and funding. Another worker covers features.
RETURN   Price per user per month, what is included, source and date for each number.
         If you cannot find it, say what you tried. Do not estimate.
LIMIT    15 searches.
```

Compare them line by line. Without `SKIP`, two workers do the same work. Without `LIMIT`, one of them searches for an hour. And without "Do not estimate", you get a number that was made up. The lead cannot notice it, because it never saw the sources.

A good brief contains the goal, what is already known, where to look, what to leave out, what to return, and when to stop. If this sounds like a good instruction for a person, that is no accident.

## The arithmetic of splitting

Does a team save time and money? Both can be calculated. The program below compares one agent with five workers, for jobs with 2, 8 and 20 parts.

Two effects work against each other. A team has extra work: briefs, reports, putting it all together. A single agent drags its whole history along, and that history gets longer with each part. Which effect wins with 2 parts, and which with 20?

```python run When do several agents pay off?
def plan(parts, minutes_each, tokens_each, overhead_tokens=12000, workers=1):
    batches = -(-parts // workers)
    extra = 0 if workers == 1 else overhead_tokens + parts * 1500      # briefs, reports, combining
    # one agent drags its whole history along; workers start clean
    history = sum(i * tokens_each for i in range(parts)) if workers == 1 else 0
    return batches * minutes_each + (2 if workers > 1 else 0), parts * tokens_each + extra + history * 0.1
for parts in (2, 8, 20):
    a, b = plan(parts, 3, 20000), plan(parts, 3, 20000, workers=5)
    print(f"{parts:2d} parts   one agent {a[0]:3d} min {a[1]:9,.0f} tokens    five workers {b[0]:3d} min {b[1]:9,.0f} tokens")
```

With 2 parts, the team needs more tokens and saves one minute. It is not worth it. With 8 parts it is three times as fast and slightly cheaper. With 20 parts it needs a quarter of the time and little more than half the tokens.

The numbers are invented, but the shape is real: the history of a single agent grows with the square of the number of parts. All this holds only if the parts really are independent.

## What it costs

The calculation leaves something out: teams make mistakes that a single agent does not make. They do work twice. They come to contradictory results. And at each hand-over details are lost, because a report is always shorter than what it reports.

One rule prevents the worst of it: **reading in parallel is safe, writing in parallel is not.** If two agents change the same file, one of them destroys the work of the other, and neither notices. So give every writer a territory of its own, or let only one write.

## Work that outlives a process

Now to the second kind of large job, the long one. An agent works for forty minutes. After thirty, a colleague releases a new version, the server restarts, and everything is gone. The work was only in memory.

The remedy is a diary. After each step you write its result to a place that survives the crash. When the program starts again, it reads the diary, skips what is done, and goes on. This is called **durable execution**. The heart of it is a single function, and you can write it now:

```exercise Resume without repeating
`journal` survives crashes. Write `step(journal, name, fn)`: if `name` was already completed, return the saved result without calling `fn`. Otherwise call it, save the result and return it.
=== starter
calls = []

def step(journal, name, fn):
    return fn()

def workflow(journal, crash=False):
    order = step(journal, "load", lambda: calls.append("load") or {"id": 7})
    step(journal, "charge", lambda: calls.append("charge") or "paid")
    if crash:
        raise RuntimeError("server restarted")
    return step(journal, "email", lambda: calls.append("email") or "sent")

journal = {}
try:
    workflow(journal, crash=True)
except RuntimeError as e:
    print("crashed:", e)
print(workflow(journal), calls)
=== check
The customer is charged once :: calls.count("charge") == 1
The workflow still finishes :: calls[-1] == "email"
Saved results are returned :: step({"x": 5}, "x", lambda: 9) == 5
A saved None counts as done :: step({"x": None}, "x", lambda: 9) is None
=== hint
Test `if name in journal`, not `if journal.get(name)`. A step may legitimately return `None`.
=== solution
calls = []

def step(journal, name, fn):
    if name in journal:
        return journal[name]
    journal[name] = fn()
    return journal[name]

def workflow(journal, crash=False):
    order = step(journal, "load", lambda: calls.append("load") or {"id": 7})
    step(journal, "charge", lambda: calls.append("charge") or "paid")
    if crash:
        raise RuntimeError("server restarted")
    return step(journal, "email", lambda: calls.append("email") or "sent")

journal = {}
try:
    workflow(journal, crash=True)
except RuntimeError as e:
    print("crashed:", e)
print(workflow(journal), calls)
```

There is still a hole in it. Suppose `fn()` sends an email, and the server crashes *before* the result is written down. After the restart, the diary knows nothing of the email, and it is sent a second time.

You cannot close this hole on your side alone. The other side has to help. Send an **idempotency key** with every such action, a fixed name such as `run-17-step-4`. If the same key arrives again, the other service knows that it has already done this.

There are finished systems for it, for example Temporal, Restate, DBOS and Inngest. A table in Postgres is a respectable start.

## Durable execution: the rules

Such a system starts your program again from the beginning after a crash, and hands it the stored results for the steps that are done. That only works if your program makes the *same decisions* the second time. Four rules follow from this:

- **No clock, no chance, no network** directly in the workflow. `if today is Monday` may go another way after the restart. Put such things into a step, so that their result is stored.
- **Every step may run more than once.** Make each one safe to repeat.
- **Be careful when you change the code** while jobs are running. An old diary no longer fits the new program. Give your workflows versions, and let old runs finish with the old one.
- **Choose the size of a step** so that repeating it does not hurt, and so that you do not store thousands of them.

```note pitfall Non-deterministic replays and colliding writers corrupt live runs
Two orchestration bugs trigger ugly production outages. First, calling `datetime.now()`, generating a random UUID, or editing branch order inside a durable workflow while old runs are still active breaks replay determinism, crashing hundreds of in-flight jobs on deploy. Second, running five parallel sub-agents that write to the same Git branch or CRM record causes silent last-write-wins overwrites. Move all I/O and clock reads inside recorded steps, version workflow code, and give every parallel writer an isolated workspace or record lock.
```

```note contexttrace Splitting batches, stopping research, and idempotent schedules
Three Almanac projects show orchestration mechanics in plain Python. In **Document pipeline**, `splitting.py` (`split_documents`) segments multi-page scans into independent jobs and `review.py` (`decide`) escalates only missing, low-confidence, or over-5,000 items to people. In **Research agents**, `briefing.py` (`brief`) scopes each worker with teammates' topics (`others`) and call caps, while `stopping.py` (`why_stop`) halts runs on budget, round limits, or two dry rounds in a row. For unattended schedules, **Agent harness**'s `clock.py` (`slot`, `decide`, `begin`, `finish`) prevents overlapping or duplicate cron runs across restarts.
```

## Undoing half a job

A crash is one way for a job to end in the middle. Another is that a step simply cannot be done. You reserve the money, book the flight, and there is no hotel room left. Now you have a flight that nobody wants.

Inside a single database, you could take everything back at once. Here two companies are involved, and there is no common "undo". So you write an undo for every step yourself, and if something fails, you run them **backwards**. This is called a **saga**.

```python run Undo in reverse order
def saga(steps):
    done = []
    for name, act, undo in steps:
        try:
            act(); print("did   ", name); done.append((name, undo))
        except Exception as e:
            print("failed", name, "-", e)
            for n, u in reversed(done):
                u(); print("undid ", n)
            return False
    return True
def fail(): raise RuntimeError("no rooms left")
saga([("hold the money", lambda: None, lambda: None), ("book the flight", lambda: None, lambda: None), ("book the hotel", fail, None)])
```

The third step fails, and then the second is undone, then the first. The order matters: what was built last is taken down first.

Two pieces of advice from practice. Put the step that is hardest to undo at the *end*. An email cannot be called back, so send it when everything else is certain. And an undo can fail as well, so it needs repeated attempts, and an alarm for a person.

## Waiting for people

Some steps wait for a person. Your agent wants to refund $900, and the manager has to agree. The manager is on holiday until Thursday.

Do not keep a program running for three days. **Save the state, and end.** When the answer arrives, start again and continue from the saved state. With the diary from above this costs you nothing extra.

Give each request an expiry date, because after a month nobody knows any more what it was about. And show exactly what will happen. "Refund $42.00 to order 1182" can be judged. "Approve action?" cannot.

## Approvals that people really read

An approval only protects you if somebody thinks about it. After the fiftieth "Approve?", people click without looking.

So show four things in each request: the exact action, the reason in one sentence, the evidence, and what happens if they do nothing. You may group similar cases, but never hide an unusual one among them.

And measure how long people take. If the average is two seconds, nobody is reading, and the step gives you a false feeling of safety. Then ask *less often*. Let small, harmless cases pass without approval, so that the few important ones get attention.

## Choosing where the work runs

You now know several ways to run a job. Which one do you need? Start with the question of how long it lasts:

| Length and need | Use |
|---|---|
| Seconds, one user waiting | The web request, streaming |
| Under a few minutes | A background worker and a jobs table |
| Many steps, waits, days | A workflow engine |
| Runs code or edits files | A sandbox per run, thrown away afterwards |
| You do not want to host the loop | A provider's managed agent service |

Read the table from the top, and stop at the first row that fits. Most work that calls itself "an agent" fits into the first two. A chat answer is a web request. A report that takes two minutes is a job for a background worker. Only when the work has to wait for people, or lasts for days, do you need the third row, and with it a new system that somebody has to look after.

```note production Postgres job table vs Temporal, Restate, Inngest, and LangGraph
Do not stand up a distributed workflow cluster on day one. For multi-step jobs lasting under a few minutes, a Postgres `jobs` table using `FOR UPDATE SKIP LOCKED` plus step checkpoints handles thousands of runs with zero extra infrastructure. Graduate to Temporal, Restate, DBOS, or Inngest when workflows sleep for days waiting on human approvals or coordinate cross-service sagas, and choose LangGraph when your primary need is stateful agent-graph checkpointing and UI streaming inside Python or TypeScript.
```

## Frameworks

There are many frameworks for agents. They take work off your hands: storing the state, streaming, repeating, logging. They hurt when you can no longer see what is actually sent to the model. Then a wrong answer is a riddle that you cannot solve.

So write the loop yourself once, as in [the chapter on the agent loop](#/c/agent-loop). After that you know what a framework does for you. Then ask of each candidate:

- Can I read exactly what was sent?
- Can I change every part of it?
- Can I leave again, without rewriting everything?

If the answer is yes three times, use it with a clear conscience.

## What to remember

- Use several agents when the parts are independent, would flood one context, or need different permissions.
- A worker knows only its brief: goal, known facts, where to look, what to skip, what to return, when to stop.
- Reading in parallel is safe, writing in parallel is not.
- Write down the result of every step, and send a key with every action, so that nothing happens twice.
- For half-finished jobs, undo backwards. For people, save the state and end.

You have now built agents. [The next chapter](#/c/coding-agents) is about working with one yourself. To practise this one, build [the research agents](#/b/research-agents) or [the document pipeline](#/b/document-pipeline).

```quiz
Q: Which job suits parallel agents best?
- Three agents editing one file
+ Researching eight companies separately
- A strict five-step process
> Independent reading parallelises well. Shared writes conflict, and fixed steps belong in code.

Q: A step charged a card, then the server crashed before saving. What prevents a second charge?
+ An idempotency key sent to the payment service
- A longer timeout
- A bigger journal
> Your journal cannot know the step ran. The payment service can, if you send the same key again.

Q: A workflow calls `now()` directly to decide between two branches. What can go wrong after a crash?
+ The replay may take the other branch and not match the stored steps
- Nothing
- The clock stops
> Replay must make the same decisions. Read the time in a recorded step.

Q: Where in a booking process should "send confirmation email" stand?
- First, so the customer is informed quickly
+ Last, because it cannot be undone
- Anywhere
> Put steps that cannot be compensated after everything that might fail.
```
