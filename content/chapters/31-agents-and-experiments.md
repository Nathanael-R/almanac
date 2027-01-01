---
title: Evaluating agents, and learning from live traffic
part: Evaluation
minutes: 14
summary: Score the outcome and the route, then find out what users really think.
book: 6:298-300; 10:474-492
terms: agent evaluation user feedback conversational feedback monitoring experiments
---
In the last three chapters you gave a question and marked the answer. Two things do not fit into that picture. [An agent](#/c/agent-loop) takes twenty steps, and there are many good ways to the goal. And real people do things that no test case foresaw. This chapter extends your evaluation in both directions: to agents, and to what happens after the release.

After this chapter you can:

- test an agent by what it has changed in the world, and not by its route
- say how many runs you need before you believe a result
- plan an experiment with real users, or see that you have too few
- read feedback without being misled by it

You need [the chapter on evaluation](#/c/evaluation), and an idea of how an agent works.

## Agents: grade the end state

Evaluating a single prompt is straightforward: one input goes in, one answer comes out. An agent is messier because it decides its own sequence of steps, and there are usually several valid routes to the same finish line. If your test asserts an exact script of tool calls, it will break the moment a smarter model finds a cleaner shortcut. Instead, inspect the state of the world once the run finishes: is the refund recorded in the database? Do the unit tests pass? Is there exactly one email in the outbox?

To make those end-state checks trustworthy, build your evaluation harness around five habits:

- **Give every run a clean, isolated environment.** Reset databases, files, and mock services between tasks, or leftovers from one run will silently help (or sabotage) the next.
- **Run each task multiple times.** Agents are stochastic, so a single pass or fail tells you very little. Report the pass rate across trials rather than cherry-picking one lucky run.
- **Track cost, steps, and wall-clock time beside accuracy.** A solution that burns twenty steps and three dollars to answer a simple billing question is not ready for production.
- **Read the raw transcripts.** When scores dip, resist blaming the model first. Reading ten failed runs routinely reveals a broken mock tool, a flaky environment, or an ambiguous task prompt.
- **Test for restraint.** Include tasks where the correct behaviour is to ask a clarifying question, refuse an out-of-policy request, or leave the world untouched.

Because single-run luck can hide a shaky agent, it matters what you promise. The program takes an agent that succeeds in 70% of its runs. If it tries five times, how likely is it that *at least one* run succeeds? And how likely that *all five* do?

```python run Can we rely on it, or did it get lucky once?
p = 0.7      # chance that a single run succeeds
for k in (1, 3, 5, 10):
    print(f"{k:2d} tries   at least one succeeds: {1 - (1 - p) ** k:6.1%}    all succeed: {p ** k:6.1%}")
```

"At least one succeeds" (often called `pass@k`) is what matters when a human gets to pick the best draft out of several attempts. "All succeed" (`pass^k`) is closer to what a customer experiences when every run acts directly on their account. Be explicit about which promise your product is making before you celebrate a 70% single-run pass rate.

For five tries the two numbers are 99.8% and 16.8%, from the very same agent.

## Anatomy of an agent task

Those habits need a place in your code. Here is what a single test for an agent looks like when it is written down completely.

A good agent benchmark task reads less like a trivia question and more like an integration test with guardrails. It sets up a known starting world, states the user's goal, caps resources, verifies the final state, and names the lines the agent must never cross:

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

Three pieces of that specification get skipped constantly, and each omission causes real pain later. First, **`never`**: an impressive average pass rate can easily hide one catastrophic failure, so list forbidden outcomes separately and tolerate zero of them. Second, **a reference solution**: solve every new task yourself (or with a script) at least once to prove the environment actually allows a clean solution before blaming the model for failing it. Third, **`limits`**: an agent that gets the right answer after burning $9 and four minutes has still failed in production.

## A simulated customer

That task had one message at the beginning. Real customers answer back, and often not very helpfully.

Single-turn tests miss half of what goes wrong in real assistants: users leave out crucial details, contradict themselves, ignore long paragraphs, and lose patience when asked the same question twice. To test multi-turn behaviour offline, pair your agent with a second model playing a persona with hidden facts:

```text
You are Tunde. You ordered a kettle (order 1182) and it arrived broken. You want a refund, not a
replacement. You do not mention the order number unless asked. You answer in short sentences.
If you are asked the same thing twice you become annoyed. Say DONE when solved or when you give up.
```

Treat the simulator itself as code that needs auditing: read at least twenty simulated conversations before trusting the score. Out of the box, simulated users are far too polite, too articulate, and too patient, and they love volunteering hidden facts before being asked. Real customers are messier in every direction, so tune your simulator prompts until the transcripts actually look like your support queue.

## How many runs?

You have tasks and a customer. How often do you have to run them before the result means something?

Because an agent's behaviour varies from one run to the next, small benchmarks are noisier than most teams expect. Even when a new version is genuinely five percentage points better across the board, running each task only once makes the comparison very uncertain. The program has 30 tasks and compares the two versions 400 times. How often will the better one also get the better score?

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

Look at that first line: with a single pass over 30 tasks, the genuinely better agent still loses more than a third of the time purely through luck. If you want to trust modest gains, you either need more trials per task, a larger test suite, or patience to focus on changes big enough to rise cleanly above the noise.

## Offline and online

Everything up to here happened before the release, with cases that you made up. This is called **offline** evaluation. **Online** means: with real users.

Strong offline evaluation tells you whether a change is safe enough to ship. Online evaluation tells you whether your offline suite actually reflects what real users care about. Neither replaces the other, which is why mature teams move changes through a staged ladder:

```flow Releasing a change
Offline set passes -> Shadow | run beside the old version, show nobody -> Small share of users -> A/B test -> Everyone, with a way back
```

When a change reaches an A/B test, lock down the rules before you turn traffic on. Pick **one** primary metric that defines a win, alongside guard metrics that must not regress: typically latency, cost per session, and user complaints or escalations. Assign by user (not by individual message) so the same person does not flip between versions mid-conversation. Most importantly, wait until the planned sample size or end date before calling it: checking the dashboard every morning and stopping the moment the chart looks green is one of the fastest ways to ship a false win.

```note production Agent harnesses and experimentation stacks
For offline agent suites, deterministic sandboxes (ephemeral Docker databases, WireMock, or recorded HTTP fixtures via `VCR.py`) beat hitting shared staging APIs, which flake and mutate state mid-run. For online rollouts, wire prompt and model configs into a feature-flag and experimentation platform (Statsig, LaunchDarkly, PostHog, GrowthBook) instead of custom `user_id % 10` branches: you get sticky user bucketing, sample-ratio mismatch alerts, and instant rollback without redeploying.
```

## A/B tests, in practice

The fourth step on that ladder is the one that is most often done badly.

When you do have enough live traffic to experiment, five straightforward disciplines keep your results honest:

1. **Write down one crisp hypothesis:** for example, "Showing inline sources raises the share of questions resolved without human escalation from 41% to 44%."
2. **Estimate the required sample size first.** For a conversion or resolution rate, a handy rule of thumb is `16 × p(1 − p) / d²` users per group, where `d` is the minimum shift you care to detect.
3. **Commit to the end date, primary metric, and guardrails in writing** before launching, so nobody moves the goalposts mid-week.
4. **Verify the traffic split.** If a 50/50 split lands at 53/47 across thousands of users, something in routing or logging is broken. Pause and fix the instrumentation before trusting any numbers.
5. **Analyse at the same unit you randomised.** If you split by user, count users, not individual messages; one chatty power user sending 200 messages is not 200 independent data points.

The program uses the example from point 1, where 41% of the questions are resolved now, and 900 users a day. How many days do you think it takes to notice an improvement of one point?

```python run How long will this test take?
def per_group(p, d): return 16 * p * (1 - p) / d ** 2
users_per_day = 900
for d in (0.10, 0.05, 0.03, 0.01):
    n = per_group(0.41, d)
    print(f"to see a change of {d:.0%}: {n:8,.0f} users per group, {2 * n / users_per_day:5.0f} days")
```

The arithmetic is sobering, and honestly quite freeing: small or mid-sized products simply do not have enough traffic to detect 1–3% improvements via A/B tests. Instead of running inconclusive experiments for months, lean heavily on strong offline evaluation, reading real transcripts, and shipping bold improvements whose impact is unmistakable.

## Feedback

An experiment tells you which version is better. It does not tell you why. For this you need to hear from the users.

Live traffic generates feedback continuously, even when users never fill out a survey. The trick is understanding what each signal actually tells you, and where it can mislead you:

| Signal | Strength | Beware |
|---|---|---|
| Thumbs up or down | Clear | Under 1% of people click, mostly when angry |
| Edited the answer | Very useful: gives a correction | Edits can be matters of taste |
| Asked again in other words | Probably failed | Sometimes just curiosity |
| Copied, accepted, sent | Probably good | May be fixed later |
| Gave up, or asked for a person | Failure | They may simply have finished |

Build feedback capture into your very first version rather than bolting it on months later. Attach the exact response or trace ID to every UI action (copy, edit, regenerate, escalate) so you can join behaviour straight back to the prompt and model that produced it. Wherever your interface lets users fix an answer directly, capture the diff: an "edit" button gives you clean ground-truth training and eval data that a star rating never could.

```note pitfall Feedback can mislead you
Users naturally reward warm, confident, agreeable answers. If you optimise purely for thumbs up, you can accidentally train a system to flatter people and stop admitting uncertainty. Always pair satisfaction metrics with independent accuracy checks.
```

## Signals hiding in conversations

Most of the table above does not need a button. People tell you what they think while they simply continue to talk.

Even if almost nobody clicks your thumbs-up button, users tell you how the assistant is doing in plain sight on almost every turn. Mine your conversation logs for natural behavioural cues:

- explicit corrections and frustration: `"no, I meant"`, `"that's not what I asked"`, `"wrong"`, `"try again"`
- the same user rephrasing the exact same question within two minutes
- an abrupt request to speak to a human
- a copied or accepted answer followed by silence (often a quiet success)
- a conversation abandoned immediately after a wall-of-text reply

Running a lightweight classifier or LLM judge over a daily sample turns these clues into a continuous rate. Do not obsess over the exact absolute percentage, which will always be slightly fuzzy. Watch the *trend*: a sudden jump in rephrased questions on the afternoon you ship a prompt change is one of the clearest early warnings you can get.

## Close the loop

You now have many sources: tests, experiments, feedback, conversations. They are only useful if somebody looks at them regularly.

The real engine of an AI product is not a clever prompt tweak or a shiny evaluation vendor: it is a boring weekly habit. Set aside an hour every week to pull a sample of low-rated runs alongside a random sample of ordinary conversations. Read them end to end, group the failures by root cause, and turn the sharpest real-world examples into permanent cases in your offline evaluation set.

Then fix the single biggest failure cluster first, confirm the offline suite improves without breaking anything else, and ship. Teams that run this loop reliably every week end up with a product that compounds in quality; teams that skip it end up guessing in the dark whenever a new model drops.

```note contexttrace Offline replay and release gates in practice
You can build both sides of this loop directly in Python. In **Eval lab**, `runner.py` (`run_cases`) executes every case across repeats even when individual runs crash, `report.py` (`by_tag` and `changed`) exposes regressions hiding inside one slice, and `gatekeeper.py` (`judge`) enforces an automated ship/no-ship threshold against the baseline before release. In **Recommender**, `replay.py` (`replay`) hides each reader's latest article and checks whether your suggestions recover it, proving offline whether a change improves historical decisions before touching live traffic.
```

## What to remember

- Judge an agent by the state of the world afterwards. Give each run a clean start, and list what must never happen.
- "Works at least once" and "works every time" are very different promises.
- Repeat each task several times, or you are measuring luck.
- For an experiment, fix the size, the end and the metric beforehand. With few users, rely on offline tests.
- Read real conversations every week, and turn the failures into cases.

You can now measure whether something is better. The next part is about making the model itself better, and it begins with [the data](#/c/datasets). To practise this chapter, build [the eval lab](#/b/eval-lab) or [the recommender](#/b/recommender).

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
