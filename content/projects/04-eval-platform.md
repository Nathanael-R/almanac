---
title: Evaluation harness and release gate
level: Core
time: about 2 weeks
summary: The internal tool every AI team ends up building: datasets, runs, judges, comparisons and a CI check.
needs: evaluation, llm-judges, agents-and-experiments, deployment
book: 3:113-156; 4:200-208
terms: evaluation pipeline judge test set comparison regression
---
## What you are building

A tool that runs any task against any dataset with any graders, stores everything, compares two runs case by case, and blocks a pull request that makes things worse. Point it at projects 1 and 3.

```flow
Dataset version -> Runner | parallel, cached -> Graders | code, judge, person -> Store -> Compare -> CI decision
```

## Stage 1: The data model

```sql Enough to repeat any result
CREATE TABLE runs (
  id uuid PRIMARY KEY, dataset text, dataset_version int, git_sha text,
  config jsonb, created_at timestamptz DEFAULT now());
CREATE TABLE results (
  run_id uuid REFERENCES runs, case_id text, trial int, output jsonb,
  scores jsonb, tokens int, cost_usd numeric, latency_ms int, error text,
  PRIMARY KEY (run_id, case_id, trial));
```

**Finished when** you can answer "what exactly produced this output?" with one query.

## Stage 2: The runner

A task is any `async def task(case) -> output`. Add a concurrency limit, retries, several trials per case, and a cache keyed on input and configuration. An error is a result, not a crash.

**Finished when** 200 cases run in a couple of minutes, and one broken case does not stop the rest.

## Stage 3: Graders

A grader is `(case, output) -> {"pass": bool, "why": str}`. Write exact match, numeric tolerance, schema, citation check and one judge.

**Finished when** all graders share one interface, and the judge's reasons are saved.

## Stage 4: Trust the judge

Label 100 outputs by hand in a small page: output, two buttons, keyboard shortcuts. Calculate kappa, read the disagreements, improve the judge prompt, and keep 30 labels that you never tuned on.

**Finished when** you can state the judge's agreement and which way it tends to err.

## Stage 5: Compare

For two runs, show the cases that got better, those that got worse, and the sign test from chapter 28. One click opens both outputs side by side.

**Finished when** you use it to reject a change you had liked.

## Stage 6: The gate

A CI job runs a fast subset on pull requests, comments with a table, and fails according to the rules in chapter 43. The complete set runs at night.

**Finished when** a deliberately worse prompt cannot be merged.

## Every part, and why it exists

| Part | Holds | Rule |
|---|---|---|
| Dataset version | A frozen list of cases | Never edit a version. Add a new one |
| Case | Input, expected result, tags such as `refund` or `Spanish` | Tags let you find *where* it got worse |
| Target | What is being tested: commit, prompt, model, settings | Two runs differ by one of these, or you learn nothing |
| Run | Dataset version + target + time | Can be repeated from its row alone |
| Result | Output, trace, tokens, duration, error | Stored *before* grading, so you can grade again for free |
| Score | Result + grader version + value + reason | A new grader makes new scores, not new outputs |
| Label | A person's verdict on a result | What the judge is measured against |

Separating **results** from **scores** is the decision that pays most. Generating is slow and costs money. Grading rules change every week.

## Follow one pull request

1. Someone edits a prompt. The build sees a file under `prompts/` changed and starts a run.
2. The runner loads the dataset version pinned in the repository and the results of the main branch.
3. It runs only cases with no stored result for this exact target, several at a time, with a rate limit.
4. Code graders go first because they are free. The judge only sees what they cannot decide.
5. It compares case by case: fixed, broken, unchanged. The pairs matter more than the two averages.
6. The comment on the pull request lists the broken cases with links. The gate blocks only on must-pass cases or a clear drop.

## Better, or lucky?

Compare pairs. Cases that did not change tell you nothing, so look only at those that did: if the change made no difference, "fixed" and "broken" would be equally likely.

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

Net +10 from 40 and 30 is weaker evidence than net +9 from 9 and 0. An average hides this completely.

## Decisions you will have to defend

| Question | Start with | Change when |
|---|---|---|
| Build or buy? | Build the smallest version once, to understand it | Several teams need it, or labelling needs a real interface |
| How many cases? | 30 to 50 real ones | The differences you care about are smaller than the noise |
| Block or warn? | Block on must-pass, warn on averages | The average has proved stable |
| Run each case once? | Once for a quick look | Agents, or anything near the threshold: 3 to 5 times |
| Who owns the cases? | The team that owns the feature | Never "the platform team" alone |

## When the numbers move, look here first

- **Scores drop with no change.** Provider changed the model behind an alias, the judge changed, or a tool the cases use returns new data. Pin all three.
- **Everything passes for weeks.** The set has gone stale. Add cases from last month's complaints.
- **Judge and people drift apart.** Relabel 30 fresh results before trusting any trend.

## What breaks in production

| Failure | Why | Defence |
|---|---|---|
| The gate fails at random | Margin smaller than the noise | More trials, wider margin |
| Everyone ignores it | Too slow or too noisy | Under 5 minutes on pull requests |
| Scores rise, users unhappy | Old cases | Add new production failures weekly |
| Judge suddenly stricter | Its model was updated | Pin it, re-check with your labels |

## Dropped into a system like this at work

Ask: when was the last case added? When was the judge last compared with people? Has the gate ever blocked anything? A gate that never blocks and one that always blocks are equally useless.

```quiz
Q: Why keep some human labels that you never use while improving the judge?
+ To measure its accuracy without overfitting
- To save labelling time
- Judges need training data
> Tuning on all your labels tells you how well the judge fits those labels, not how well it judges new outputs.
```
