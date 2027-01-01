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

You want to be able to trust these tests. Five habits help with that:

- **Begin from scratch each time.** Reset the files and the database. Otherwise, something is left over from the last run, and helps or disturbs the next one.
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

Two numbers that are easy to mix up:

- **At least one try works** (`pass@k`). That matters if a person picks the best of several suggestions.
- **All tries work** (`pass^k`). That is what a customer notices when the agent acts on its own.

So first decide which one matters for you. 70% can be very good or very bad.

For five tries the two numbers are 99.8% and 16.8%, from the very same agent.

## Anatomy of an agent task

Those habits need a place in your code. Here is what a single test for an agent looks like when it is written down completely.

A good task for an agent isn't a quiz question. It is more like an exam with a practical part. It says how things are at the beginning, what the user wants, how much it may cost, how it should be at the end, and what must never happen:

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

Three things in there are often forgotten:

- **`never`**: a good average can hide one terrible mistake. So write down what must not happen under any circumstances, and count it separately.
- **A sample solution**: solve the task yourself once. Otherwise, you may blame the agent for failing something that is impossible.
- **`limits`**: if an agent finds the right answer, but needs $9 and four minutes for it, that isn't good enough either.

## A simulated customer

That task had one message at the beginning. Real customers answer back, and often not very helpfully.

Real people leave out important things, change their minds and get impatient. You don't see that if you only ask one question. So let a second model play the customer. It gets a role, and knows things that it only tells if asked:

```text
You are Tunde. You ordered a kettle (order 1182) and it arrived broken. You want a refund, not a
replacement. You do not mention the order number unless asked. You answer in short sentences.
If you are asked the same thing twice you become annoyed. Say DONE when solved or when you give up.
```

Check the pretend customer too. Read at least twenty of the conversations before you believe the result. At first, they are far too polite and patient, and tell everything straight away. Real people are messier. Change the instructions until the conversations look like your real ones.

## How many runs?

You have tasks and a customer. How often do you have to run them before the result means something?

An agent does something slightly different each time. So with only a few tasks, a lot depends on luck. Let's say the new version really is five points better. If you run each task only once, can you see that? The program has 30 tasks, and compares the two versions 400 times. How often will the better one also get the better score?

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

Look at the first line. With 30 tasks and one try each, the better agent loses in more than a third of cases, just by bad luck. If you want to notice small improvements, you need more tries or more tasks. Or you concentrate on changes that bring so much that you can't miss them.

## Offline and online

Everything up to here happened before the release, with cases that you made up. This is called **offline** evaluation. **Online** means: with real users.

Strong offline evaluation tells you whether a change is safe enough to ship. Online evaluation tells you whether your offline suite actually reflects what real users care about. Neither replaces the other, which is why mature teams move changes through a staged ladder:

```flow Releasing a change
Offline set passes -> Shadow | run beside the old version, show nobody -> Small share of users -> A/B test -> Everyone, with a way back
```

When a change reaches an A/B test, lock down the rules before you turn traffic on. Pick **one** primary metric that defines a win, alongside guard metrics that must not regress: typically latency, cost per session, and user complaints or escalations. Assign by user (not by individual message) so the same person does not flip between versions mid-conversation. Most importantly, wait until the planned sample size or end date before calling it: checking the dashboard every morning and stopping the moment the chart looks green is one of the fastest ways to ship a false win.

```note production Give your tests their own little world
If an agent uses a database that others use too, the test turns out differently each time. So give it a fresh one each time, and recorded answers in place of real services.

If you then try something out with real users, use a ready-made tool for it. It makes sure that each person always sees the same version, and you can go back with one click.
```

## A/B tests, in practice

The fourth step on that ladder is the one that is most often done badly.

If you do have enough visitors, five rules help you not to fool yourself:

1. **Write down one crisp hypothesis:** for example, "Showing inline sources raises the share of questions resolved without human escalation from 41% to 44%."
2. **First work out how many people you need.** There is a rule of thumb for that: `16 × p(1 − p) / d²` in each group. Here, `p` is how often it works today, and `d` is the smallest improvement that you want to notice.
3. **Write down beforehand** when it ends, which number counts, and what must not get worse. Then nobody can change it halfway through.
4. **Verify the traffic split.** If a 50/50 split lands at 53/47 across thousands of users, something in routing or logging is broken. Pause and fix the instrumentation before trusting any numbers.
5. **Count what you divided up.** If you put people into two groups, count people and not messages. One person with 200 messages is still one person.

The program uses the example from point 1, where 41% of the questions are resolved now, and 900 users a day. How many days do you think it takes to notice an improvement of one point?

```python run How long will this test take?
def per_group(p, d): return 16 * p * (1 - p) / d ** 2
users_per_day = 900
for d in (0.10, 0.05, 0.03, 0.01):
    n = per_group(0.41, d)
    print(f"to see a change of {d:.0%}: {n:8,.0f} users per group, {2 * n / users_per_day:5.0f} days")
```

This is sobering, but also a relief. Most products just don't have enough visitors to notice an improvement of 1 to 3%. So you don't even have to try. Use your own test questions, read real conversations, and make changes that are so big that everybody notices them.

## Feedback

An experiment tells you which version is better. It does not tell you why. For this you need to hear from the users.

People tell you something all the time, even if they never fill in a form. You only have to know what each sign means, and when it can mislead you:

| Signal | Strength | Beware |
|---|---|---|
| Thumbs up or down | Clear | Under 1% of people click, mostly when angry |
| Edited the answer | Very useful: gives a correction | Edits can be matters of taste |
| Asked again in other words | Probably failed | Sometimes just curiosity |
| Copied, accepted, sent | Probably good | May be fixed later |
| Gave up, or asked for a person | Failure | They may simply have finished |

Build that in from the beginning. Give each answer a number, and save it along with each click. Then you can see later which prompt and which model an answer came from.

The best thing you can have is an "edit" button. It shows you exactly what should have been there. No number of stars can tell you that.

```note pitfall A thumbs-up doesn't mean it is right
People like answers that are friendly and sound sure. If you only go by the thumbs, your AI learns to flatter, and stops admitting when it doesn't know something. So also check if the answers are true.
```

## Signals hiding in conversations

Most of the table above does not need a button. People tell you what they think while they simply continue to talk.

Even if nobody clicks on the thumb, people show you what they think. Look for signs like these in the conversations:

- explicit corrections and frustration: `"no, I meant"`, `"that's not what I asked"`, `"wrong"`, `"try again"`
- the same user rephrasing the exact same question within two minutes
- an abrupt request to speak to a human
- a copied or accepted answer followed by silence (often a quiet success)
- a conversation abandoned immediately after a wall-of-text reply

Running a lightweight classifier or LLM judge over a daily sample turns these clues into a continuous rate. Do not obsess over the exact absolute percentage, which will always be slightly fuzzy. Watch the *trend*: a sudden jump in rephrased questions on the afternoon you ship a prompt change is one of the clearest early warnings you can get.

## Close the loop

You now have many sources: tests, experiments, feedback and conversations. But they only help if somebody looks at them regularly.

The most important thing in an AI product isn't a clever prompt. It is a boring habit. Take one hour each week. Read a few conversations that went badly, and a few picked at random. Ask what went wrong, and sort that into groups. Turn the worst cases into test questions.

Then repair the biggest group first. Check with your tests that nothing else has broken, and give it to your users. If you do that every week, your product gets better all the time. If you don't, you have to guess each time a new model comes out.

```note contexttrace Where you will build this
In **Eval lab**, you run through all the questions several times, even if one crashes (`runner.py`). You find the groups that have got worse (`report.py`). And you set a limit that a new version has to reach (`gatekeeper.py`).

In **Recommender**, you hide the last article that each person read, and check if your program would have suggested it (`replay.py`).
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
