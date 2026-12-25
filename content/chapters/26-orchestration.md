---
title: Multi-agent systems and durable execution
part: Agents
minutes: 17
summary: When several agents help, when they hurt, and how to run work that lasts for hours.
book: 6:281-300; 10:472-474
terms: planning multi-agent orchestration pipeline parallel subtasks
---
## Why use more than one

Good reasons: the work splits into independent parts that can run at once, a sub-task would flood the main context with reading, or different steps need different permissions. A poor reason: imitating an office, with a "manager agent" and a "designer agent" sending each other compliments.

```flow The pattern that works most often
Lead | plans, holds the goal -> Workers | separate context, one question each -> Lead | combines the short reports -> Checker | tests the result against the goal
```

A worker knows only what you tell it. A good brief states the goal, what is already known, where to look, what to return, and what not to do.

## What it costs

Several agents can use many times the tokens of one. They duplicate work, disagree, and lose details at every hand-over. Parallel **reading** is safe. Parallel **writing** to the same files or records causes conflicts, so give each writer separate territory.

## Work that outlives a process

Servers restart. A forty-minute agent that lives in memory dies with a deployment. **Durable execution** saves the result of each step, so that after a crash the program continues where it stopped.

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

One hole remains. If the crash comes after `fn()` runs but before the result is saved, the step repeats. So send an **idempotency key** with every external action, letting the other service recognise the repeat.

Temporal, Restate, DBOS, Inngest and cloud workflow services provide this. A jobs table in Postgres is a respectable start.

## Waiting for people

An approval can take three days. Do not keep a process alive for it. Save the state, end, and start again when the answer arrives. Give approvals an expiry, and show the person exactly what will happen: "Refund $42.00 to order 1182", not "Approve action?".

## Frameworks

They help with state, streaming, retries and tracing. They hurt when you cannot see the final prompt. Build the loop yourself once, as in chapter 23, then choose knowing what you are handing over. Ask of any framework: can I read exactly what was sent, change any part, and leave later?

## A brief that works

```text Weak
Research the competitor.

```

```text Strong
GOAL     Find out what Acme charges teams of 50 for its help-desk product, so we can set our price.
KNOWN    They have three plans. The public page shows prices only for the smallest.
LOOK     Their pricing page, documentation, customer reviews from the last 12 months.
SKIP     Company history and funding. Another worker covers features.
RETURN   Price per user per month, what is included, source and date for each number.
         If you cannot find it, say what you tried. Do not estimate.
LIMIT    15 searches.
```

Without the "SKIP" line two workers do the same thing. Without "do not estimate" you get a confident invention that the lead cannot recognise, since it never saw the sources.

## The arithmetic of splitting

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

The numbers are invented, the shape is real. The history of one agent, even at the cheap cached price (the `0.1`), grows with the square of the number of parts. For a small job, the overhead of a team never pays off. For a large one it can save tokens *and* time, as long as the parts really are independent.

## Durable execution: the rules

A durable engine replays your workflow from the start after a crash and hands back stored results for the finished steps. It works only if the workflow code itself makes the same decisions every time:

- **No clock, randomness or network** directly in the workflow. Put them in steps, so their results are recorded.
- **Every step may run more than once.** Make each one safe to repeat.
- **Changing the code while runs are in progress** can break the replay. Version your workflows and let old runs finish on the old version.
- **Keep steps small enough** that repeating one is acceptable, and large enough that you do not record thousands.

```note pitfall Non-deterministic replays and colliding writers corrupt live runs
Two orchestration bugs trigger ugly production outages. First, calling `datetime.now()`, generating a random UUID, or editing branch order inside a durable workflow while old runs are still active breaks replay determinism — crashing hundreds of in-flight jobs on deploy. Second, running five parallel sub-agents that write to the same Git branch or CRM record causes silent last-write-wins overwrites. Move all I/O and clock reads inside recorded steps, version workflow code, and give every parallel writer an isolated workspace or record lock.
```

```note contexttrace Splitting batches, stopping research, and idempotent schedules
Three Fieldbook projects show orchestration mechanics in plain Python. In **Document pipeline**, `splitting.py` (`split_documents`) segments multi-page scans into independent jobs and `review.py` (`decide`) escalates only missing, low-confidence, or over-5,000 items to people. In **Research agents**, `briefing.py` (`brief`) scopes each worker with teammates' topics (`others`) and call caps, while `stopping.py` (`why_stop`) halts runs on budget, round limits, or two dry rounds in a row. For unattended schedules, **Agent harness**'s `clock.py` (`slot`, `decide`, `begin`, `finish`) prevents overlapping or duplicate cron runs across restarts.
```

## Undoing half a job

Book the flight, book the hotel, the hotel fails. There is no transaction across two companies. So pair every step with a compensation, and run them backwards. This is called a **saga**.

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

Order steps so that the hardest to undo comes last. An email cannot be unsent, so send it when everything else is certain. And compensations can fail too: they need retries, and an alert for a person.

## Approvals that people really read

Show the exact action, the reason in one sentence, the evidence, and what happens if they do nothing. Group similar items, but never hide an unusual one within a group. Measure how long people take. When approvals average two seconds, nobody is reading, and the step only gives you false comfort. Raise the threshold so that they see fewer, more important cases.

## Choosing where the work runs

| Length and need | Use |
|---|---|
| Seconds, one user waiting | The web request, streaming |
| Under a few minutes | A background worker and a jobs table |
| Many steps, waits, days | A workflow engine |
| Runs code or edits files | A sandbox per run, thrown away afterwards |
| You do not want to host the loop | A provider's managed agent service |

```note production Postgres job table vs Temporal, Restate, Inngest, and LangGraph
Do not stand up a distributed workflow cluster on day one. For multi-step jobs lasting under a few minutes, a Postgres `jobs` table using `FOR UPDATE SKIP LOCKED` plus step checkpoints handles thousands of runs with zero extra infrastructure. Graduate to Temporal, Restate, DBOS, or Inngest when workflows sleep for days waiting on human approvals or coordinate cross-service sagas — and choose LangGraph when your primary need is stateful agent-graph checkpointing and UI streaming inside Python or TypeScript.
```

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
