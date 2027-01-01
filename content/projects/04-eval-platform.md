---
title: Evaluation harness and release gate
level: Core
time: about 2 weeks
summary: The internal tool every AI team ends up building: datasets, runs, judges, comparisons and a CI check.
needs: evaluation, llm-judges, agents-and-experiments, deployment
book: 3:113-156; 4:200-208
terms: evaluation pipeline judge test set comparison regression
---
A colleague changes one sentence in a prompt. The three examples they try look better, so the change goes live. A week later somebody notices that Spanish messages are now answered in English. Nobody was careless. There was simply no way to see it.

When you have finished, you can:

- run any AI task over a set of cases and repeat the run later
- grade with code, with a model as judge, and with people, and know how far to trust the judge
- tell a better version from a lucky one
- stop a change that makes things worse, automatically

Build [An evaluation lab](#/b/eval-lab) in the app first. It has the same ideas in small files. Here it becomes a tool with a database that several projects share. The theory is in [evaluation](#/c/evaluation), [models as judges](#/c/llm-judges), [evaluating agents](#/c/agents-and-experiments) and [deployment](#/c/deployment).

## What you are building

You are building a tool that runs any task on any set of cases, with any graders. It stores everything, compares two runs case by case, and blocks a change that makes things worse.

```flow
Dataset version -> Runner | parallel, cached -> Graders | code, judge, person -> Store -> Compare -> CI decision
```

Point it at work you already have: the [invoice extractor](#/p/invoice-extractor) and [ContextTrace](#/p/contexttrace). They are good first customers, because they are so different. If your tool serves both without special cases, its design is right.

## Follow one pull request

What will this look like on an ordinary day, when it is finished?

1. Somebody edits a prompt. The build sees that a file under `prompts/` changed, and starts a run.
2. The runner loads the version of the cases named in the repository, and the results of the main branch.
3. It runs only cases that have no stored result for exactly this version. It runs several at a time, within the provider's limit.
4. Graders written in code go first, because they are free. The judge sees only what they cannot decide.
5. It compares case by case: fixed, broken or unchanged. These pairs matter more than the two averages.
6. A comment on the pull request lists the broken cases, with links. The gate blocks only if a case that must pass has failed, or if the drop is clear.

Nobody had to remember to test. That is the whole purpose.

## Every part, and why it exists

To make step 5 possible, the tool has to remember exactly what was run. These are the things it stores.

| Part | Holds | Rule |
|---|---|---|
| Dataset version | A frozen list of cases | Never edit a version. Add a new one |
| Case | Input, expected result, tags such as `refund` or `Spanish` | Tags let you find *where* it got worse |
| Target | What is being tested: commit, prompt, model, settings | Two runs differ by one of these, or you learn nothing |
| Run | Dataset version + target + time | Can be repeated from its row alone |
| Result | Output, trace, tokens, duration, error | Stored *before* grading, so you can grade again for free |
| Score | Result + grader version + value + reason | A new grader makes new scores, not new outputs |
| Label | A person's verdict on a result | What the judge is measured against |

Look at the difference between a **result** and a **score**. A result is what the task produced. A score is somebody's opinion of it. Keeping them apart is the decision that pays most: generating is slow and costs money, while grading rules change every week. With stored results, a new grader can go over last month's outputs for free.

## How the stages connect

You build from the bottom: first the memory, then the work, then the judgement.

1. **The data model.** Every output can be traced to what produced it.
2. **The runner.** Hundreds of cases run without you.
3. **Graders.** Each output gets a verdict and a reason.
4. **Trust the judge.** You know how often the verdict is wrong.
5. **Compare.** Two versions become a list of fixed and broken cases.
6. **The gate.** The comparison happens by itself, on every change.

A gate without stage 4 would block people because of a judge nobody has checked. They would stop listening to it within a week.

## Stage 1: The data model

Begin with the question you will ask most often: "What exactly produced this output?" If the answer is missing, everything built on top is a guess. Two tables are enough to start.

```sql Enough to repeat any result
CREATE TABLE runs (
  id uuid PRIMARY KEY, dataset text, dataset_version int, git_sha text,
  config jsonb, created_at timestamptz DEFAULT now());
CREATE TABLE results (
  run_id uuid REFERENCES runs, case_id text, trial int, output jsonb,
  scores jsonb, tokens int, cost_usd numeric, latency_ms int, error text,
  PRIMARY KEY (run_id, case_id, trial));
```

A **run** is one version, tested on one set of cases. `git_sha` and `config` say exactly which version. A **result** is one output. The `trial` number is part of its key, because the same case may run several times with different outputs.

To keep the start small, this puts the `scores` beside the output. When your second grader arrives in stage 3, move them to a table of their own, as in the list of parts above.

**Finished when** you can answer "what exactly produced this output?" with one query.

## Stage 2: The runner

The tables are empty, so you need something to fill them. The runner must not know anything about invoices or documents. For it, a task is any function of the form `async def task(case) -> output`.

1. Run several cases at the same time, with a limit.
2. Try again when the provider fails for a moment.
3. Allow several trials for each case.
4. Keep a cache. Its key contains the input and the whole configuration, so that an unchanged case costs nothing the second time.
5. Store an error as a result. It is information about that case, and no reason to stop the others.

**Finished when** 200 cases run in a couple of minutes, and one broken case does not stop the rest.

## Stage 3: Graders

You have 200 outputs. Nobody wants to read them after every change, so the next step is to let something decide which are good. There are many ways to grade, and the tool should not care which one you use. So give them all one shape: `(case, output) -> {"pass": bool, "why": str}`.

1. Write the cheap ones first: exact match, a number within a tolerance, a valid schema, and citations that point at real passages.
2. Then write one judge, a model with a clear question, for what code cannot decide.
3. Save the `why` every time. Without the reason you cannot tell a bad output from a bad grader.

**Finished when** all graders share one interface, and the judge's reasons are saved.

## Stage 4: Trust the judge

The judge says that 91% are good. Is that so? It is a model too, and it makes mistakes. Before its number counts for anything, compare it with people.

1. Build a small page that shows one output and two buttons, with keyboard shortcuts. Label 100 outputs by hand.
2. Put 30 of these labels aside, and do not look at them while you work on the judge.
3. Compare the judge with the other 70. Calculate kappa, which measures agreement after subtracting what chance alone would give.
4. Read every disagreement. Improve the judge's prompt, or admit that your own label was wrong.
5. At the end, measure once on the 30.

[Models as judges](#/c/llm-judges) explains kappa and the usual biases.

**Finished when** you can state the judge's agreement, and whether it tends to be too strict or too kind.

## Better, or lucky?

You trust your verdicts now. Version A passes 80 cases and version B passes 88. Ship it?

Look at pairs of results for the same case. Cases that did not change tell you nothing, so look only at those that did. If the change made no difference, a case would be "fixed" or "broken" with equal chance, like a coin. The program asks how often a coin would give a split as uneven as yours. Before you run it, guess: which is stronger evidence, 40 fixed and 30 broken, or 9 fixed and none broken?

```python run How often would luck do this?
from math import comb

def luck(fixed, broken):
    """Chance of a split at least this uneven if the change did nothing."""
    n, k = fixed + broken, max(fixed, broken)
    if n == 0:
        return 1.0
    tail = sum(comb(n, i) for i in range(k, n + 1)) / 2 ** n
    return min(1.0, 2 * tail)

for fixed, broken in [(3, 1), (8, 2), (12, 3), (40, 30), (9, 0)]:
    print(f"fixed {fixed:2d}, broken {broken:2d}: net {fixed - broken:+3d}, luck explains it {luck(fixed, broken):.1%} of the time")
```

The net result of 40 and 30 is +10, but luck explains it 28% of the time. 9 and 0 is only +9, and luck explains it 0.4% of the time. An average hides this completely. Notice also the first row: with four changed cases you can hardly prove anything.

## Stage 5: Compare

Put that calculation into your tool. This is the sign test from [evaluation](#/c/evaluation), and it is small. The more useful half of this stage is what you show beside it.

1. Let the user choose two runs on the same version of the cases. Refuse to compare runs on different ones.
2. List the cases that got better and those that got worse, with the result of the sign test.
3. Open both outputs side by side with one click.
4. Group by tag, so that "Spanish: 6 broken" is visible at once.

Read the broken cases even when the total went up. The colleague from the beginning would have found the problem here.

**Finished when** you use it to reject a change you had liked.

## Stage 6: The gate

Everything works, as long as somebody remembers to run it. So let the build do it.

1. Choose a small, fast set of cases for pull requests. Run the complete set at night.
2. Write a comment with the table: fixed, broken, cost and time.
3. Decide when to block. Use the three rules from [deployment](#/c/deployment): a minimum score, a drop larger than the normal noise, and cases that must never fail.
4. Allow an exception, but record who made it and why.

Then attack your own gate. Make a prompt worse on purpose, and open a pull request.

**Finished when** a deliberately worse prompt cannot be merged.

## Decisions you will have to defend

A tool like this is used by other teams, so its choices will be questioned. These are the questions that come up first.

| Question | Start with | Change when |
|---|---|---|
| Build or buy? | Build the smallest version once, to understand it | Several teams need it, or labelling needs a real interface |
| How many cases? | 30 to 50 real ones | The differences you care about are smaller than the noise |
| Block or warn? | Block on must-pass, warn on averages | The average has proved stable |
| Run each case once? | Once for a quick look | Agents, or anything near the threshold: 3 to 5 times |
| Who owns the cases? | The team that owns the feature | Never "the platform team" alone |

## When the numbers move, look here first

The tool measures your products. But sometimes it is the measurement that has moved. Rule that out before you go looking in the product.

- **Scores drop with no change.** Provider changed the model behind an alias, the judge changed, or a tool the cases use returns new data. Pin all three.
- **Everything passes for weeks.** The set has gone stale. Add cases from last month's complaints.
- **Judge and people drift apart.** Relabel 30 fresh results before trusting any trend.

## What breaks in production

An evaluation tool dies when people stop believing it. All four of these failures lead there, and the first two do it fastest.

| Failure | Why | Defence |
|---|---|---|
| The gate fails at random | Margin smaller than the noise | More trials, wider margin |
| Everyone ignores it | Too slow or too noisy | Under 5 minutes on pull requests |
| Scores rise, users unhappy | Old cases | Add new production failures weekly |
| Judge suddenly stricter | Its model was updated | Pin it, re-check with your labels |

## Dropped into a system like this at work

Many companies already have a tool of this kind. Three questions tell you whether it is alive:

- When was the last case added?
- When was the judge last compared with people?
- Has the gate ever blocked anything?

A gate that never blocks and one that always blocks are equally useless. In both cases, people have learned to ignore it.

## What to remember

- Store enough to repeat any run, and keep outputs apart from scores.
- Use code to grade what code can decide, and a judge for the rest.
- A judge needs its own test, against labels you did not tune on.
- Compare case by case. An average hides what broke.
- A gate is useful only if people believe it, so keep it fast and quiet.

So far your systems have read and answered. The next one acts, and it can spend money: [Support agent with approvals](#/p/support-agent).

```quiz
Q: Why keep some human labels that you never use while improving the judge?
+ To measure its accuracy without overfitting
- To save labelling time
- Judges need training data
> Tuning on all your labels tells you how well the judge fits those labels, not how well it judges new outputs.
```
