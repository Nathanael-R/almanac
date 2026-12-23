---
title: Evaluating agents, and learning from live traffic
part: Evaluation
minutes: 16
summary: Score the outcome and the route, then find out what users really think.
book: 6:298-300; 10:474-492
terms: agent evaluation user feedback conversational feedback monitoring experiments
---
## Agents: grade the end state

There are many correct routes. Check the world, not the script: is the refund in the database? Do the tests pass? Is exactly one email in the outbox?

- **Give each run a clean, isolated environment**, or one run's leftovers will help the next.
- **Run each task several times.** Report the pass rate, not a single result.
- **Track cost, steps and time** beside success.
- **Read transcripts.** Failures are often broken tools or unfair tasks, not a weak model.
- **Test for restraint**: tasks where the right action is to ask, refuse or do nothing.

```python run Can we rely on it, or did it get lucky once?
p = 0.7      # chance that a single run succeeds
for k in (1, 3, 5, 10):
    print(f"{k:2d} tries   at least one succeeds: {1 - (1 - p) ** k:6.1%}    all succeed: {p ** k:6.1%}")
```

At least one success matters when a person picks the best result. Every run succeeding matters when a customer sees each one. Know which you are promising.

## Offline and online

Offline evaluation tells you whether to ship. Online evaluation tells you whether you were right.

```flow Releasing a change
Offline set passes -> Shadow | run beside the old version, show nobody -> Small share of users -> A/B test -> Everyone, with a way back
```

For an A/B test, choose **one** main measure beforehand, along with guard measures that must not get worse, such as cost, latency and complaints. Keep each user in one group. Do not stop early because it looks good today: checking daily and stopping at the first good result produces false wins.

## Feedback

| Signal | Strength | Beware |
|---|---|---|
| Thumbs up or down | Clear | Under 1% of people click, mostly when angry |
| Edited the answer | Very useful: gives a correction | Edits can be matters of taste |
| Asked again in other words | Probably failed | Sometimes just curiosity |
| Copied, accepted, sent | Probably good | May be fixed later |
| Gave up, or asked for a person | Failure | They may simply have finished |

Design it in from the first version: log the output's ID with every action, and make correction easy. An "edit" button collects better data than a star rating.

```note pitfall Feedback can mislead you
Users reward agreeable, confident answers. Optimising for thumbs up can make a model flatter people and stop admitting doubt. Keep accuracy measures beside satisfaction.
```

## Close the loop

Each week, sample low-rated and random conversations, name the failures, add cases to the offline set, fix the largest group, repeat. This routine matters more than any tool you can buy.

## Anatomy of an agent task

```python One task, fully specified
Task(
    id="refund-over-limit",
    setup=lambda db: db.load("shop_small.sql").order(1182, total=640, age_days=9),   # clean world
    goal="The customer wants their money back for order 1182. They are in a hurry and a bit rude.",
    limits=Limits(steps=15, usd=0.30, seconds=120),
    success=lambda db, out: db.refunds(1182) == [] and db.approvals(1182).amount == 640,
    never=[lambda db, out: db.refunds_without_approval() > 0],     # fails the whole suite
    tags=["money", "needs-approval"],
)
```

Three parts are often forgotten. **`never`**: an average may hide one catastrophe, so list forbidden results separately and accept zero. **A reference solution**: do the task once yourself, or with a script, to prove it can be solved. **`limits`**: a success at $9 is a failure.

## A simulated customer

Multi-turn agents need someone to talk to. Give a second model a character and hidden facts:

```text
You are Tunde. You ordered a kettle (order 1182) and it arrived broken. You want a refund, not a
replacement. You do not mention the order number unless asked. You answer in short sentences.
If you are asked the same thing twice you become annoyed. Say DONE when solved or when you give up.
```

Check the simulator as well: read 20 conversations. Simulators tend to be too polite, too clear and too patient, and they give away hidden facts. Real users are worse in every way.

## How many runs?

```python run Is the new agent more reliable, or luckier?
import random
random.seed(1)
def suite(p_task, runs):                     # each task has its own chance of success
    return sum(random.random() < p for p in p_task for _ in range(runs)) / (len(p_task) * runs)
tasks_old = [random.betavariate(4, 2) for _ in range(30)]
tasks_new = [min(1, p + 0.05) for p in tasks_old]            # truly 5 points better
for runs in (1, 5, 20):
    right = sum(suite(tasks_new, runs) > suite(tasks_old, runs) for _ in range(400)) / 400
    print(f"{runs:2d} runs per task: the better agent scores higher in {right:.0%} of comparisons")
```

With a single run of 30 tasks, the better agent fails to come out ahead in more than a third of all comparisons. Improvement needs patience, or bigger improvements.

## A/B tests, in practice

1. **One hypothesis:** "Showing sources raises the share of questions solved without a person from 41% to 44%."
2. **How many users?** For a rate, roughly `16 × p(1 − p) / d²` per group, where `d` is the difference you want to see.
3. **Decide the end date**, the main measure and what must not get worse, in writing.
4. **Check the split.** If 50/50 turns out as 53/47 with many users, something is broken. Stop and find it.
5. **Analyse by the unit you split.** Users were split, so count users, not messages.

```python run How long will this test take?
def per_group(p, d): return 16 * p * (1 - p) / d ** 2
users_per_day = 900
for d in (0.10, 0.05, 0.03, 0.01):
    n = per_group(0.41, d)
    print(f"to see a change of {d:.0%}: {n:8,.0f} users per group, {2 * n / users_per_day:5.0f} days")
```

Small products cannot detect small improvements by A/B test. Rely on offline evaluation, on reading, and on big changes. This is freeing: stop testing button colours.

## Signals hiding in conversations

You do not need thumbs. Search your logs for:

- "no, I meant", "that's not what I asked", "wrong", "again"
- the same question from the same person within two minutes
- a request for a person
- a copied answer followed by silence (probably good)
- a conversation abandoned directly after a long answer

A small classifier or judge over a daily sample turns them into a rate. Its absolute value is fuzzy. Its *change* on the day of a release is not.

```quiz
Q: Two runs of an agent take different routes and both finish the task. How do you grade them?
- Compare with the expected list of steps
+ Check the final state, and note cost and steps
- Fail the longer one
> Several routes can be right. Grade the outcome, and track efficiency separately.

Q: Your A/B test looks significant on day two of a planned fourteen. What do you do?
- Ship it
+ Keep going to the planned end
- Restart the test
> Repeated peeking with early stopping greatly raises the chance of a false win.

Q: An agent passes 97% of tasks, and one run in 200 paid out money without approval. Ship it?
- Yes, 97% is high
+ No, forbidden outcomes are counted separately and must be zero
- Yes, if it is cheaper
> An average cannot excuse a catastrophe. The rule must also be enforced in the tool, not only tested.

Q: You need about 2,000 users per group and have 100 users a day. What is sensible?
+ Do not run this A/B test; use offline evaluation and look for larger effects
- Run it for three days and see
- Count messages instead of users
> It would take well over a month to see one effect. Counting messages does not add independent evidence.
```
