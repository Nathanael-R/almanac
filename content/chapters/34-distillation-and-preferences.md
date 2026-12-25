---
title: Distillation, preferences and merging
part: Adapting models
minutes: 16
summary: Make small models punch above their weight, and teach taste when there is no single right answer.
book: 8:386-396; 7:347-361; 2:83-88
terms: distillation preference finetuning DPO model merging teacher student
---
## Distillation

A large **teacher** produces answers and a small **student** learns to imitate them. It works best on narrow tasks: a small model that only classifies tickets can match a large one at a tiny fraction of the cost and delay.

```flow
Real inputs | from your logs -> Teacher answers -> Filter | code checks, judge, people -> Train student -> Compare on the same evaluation set -> Send easy cases to the student
```

The filter matters more than the size. The student copies mistakes as faithfully as good answers. Read the teacher's terms first: many providers forbid using outputs to build competing models.

## Preferences

For tone, summaries or refusals there is no single right answer, but people can say which of two is better. Collect `(prompt, chosen, rejected)` and train with **DPO**, which raises the probability of the chosen answer relative to the rejected one.

```exercise The DPO loss
For one pair, compute `-log(sigmoid(beta * ((pc - rc) - (pr - rr))))`. `pc` and `pr` are the log-probabilities of the chosen and rejected answers under the model being trained. `rc` and `rr` are the same under the frozen original.
=== starter
import math

def dpo_loss(pc, pr, rc, rr, beta=0.1):
    return 0.0

print(dpo_loss(-10, -12, -11, -11))
=== check
Before any change the loss is log 2 :: abs(dpo_loss(-11, -12, -11, -12) - math.log(2)) < 1e-9
Preferring the chosen answer lowers it :: dpo_loss(-10, -12, -11, -11) < math.log(2)
Preferring the rejected answer raises it :: dpo_loss(-12, -10, -11, -11) > math.log(2)
Exact value :: abs(dpo_loss(-10, -12, -11, -11) - 0.598138869) < 1e-6
=== hint
Sigmoid is `1 / (1 + math.exp(-x))`. `-log(sigmoid(x))` equals `math.log(1 + math.exp(-x))`.
=== solution
import math

def dpo_loss(pc, pr, rc, rr, beta=0.1):
    margin = (pc - rc) - (pr - rr)
    return math.log(1 + math.exp(-beta * margin))

print(dpo_loss(-10, -12, -11, -11))
```

Subtracting the frozen model stops the student from drifting far from where it began. `beta` sets how strongly it is held.

Pairs already exist in many products: the draft an agent wrote and the version a person sent after editing it.

## Reinforcement fine-tuning

When a program can score answers, as with tests, maths or a valid query, a model can be trained on the score directly. The risk is **reward hacking**: it finds a way to score well without doing the task, such as deleting the failing test. Watch transcripts, not just the reward.

## Merging

Models fine-tuned from the same base can sometimes be combined by averaging or adding their weight changes, with no further training. It is cheap to try and hard to predict. Judge it only by evaluation.

## A sensible order

1. Prompt with good examples.
2. Supervised fine-tuning on filtered teacher data or your own.
3. Preference tuning for the remaining matters of taste.
4. Reinforcement tuning, if you have a trustworthy automatic score.

## Copying more than the answer

A teacher's final answer says "refund". Its *probabilities* say "refund 70%, exchange 28%, spam 0.01%". Those numbers tell the student that refund and exchange are related. Training on the whole distribution transfers more per example.

```python run Hard labels and soft labels
import math
def softmax(z, T=1.0):
    e = [math.exp((x - max(z)) / T) for x in z]; return [x / sum(e) for x in e]
def kl(p, q): return sum(a * math.log(a / b) for a, b in zip(p, q) if a > 0)
teacher = [4.0, 3.1, -5.0]                      # refund, exchange, spam
students = {"learned the likeness": [3.0, 2.2, -4.0], "only learned the winner": [3.0, -2.0, -1.9]}
for name, s in students.items():
    hard = -math.log(softmax(s)[0])
    soft = kl(softmax(teacher, 2), softmax(s, 2))
    print(f"{name:24s} loss on the label {hard:.2f}   loss on the distribution {soft:.2f}")
```

Judged by the label alone, the second student looks *better*. The distribution shows that it has understood nothing about exchanges. You need the teacher's probabilities for this, so it works with open models. With a hosted teacher you usually get only text. Distilling from text still works well. It just needs more examples.

## A cascade in production

```python run Let the small model do the easy work
import random
random.seed(6)
cases = []
for _ in range(20000):
    hard = random.random() < 0.25
    right = random.random() < (0.70 if hard else 0.985)
    score = min(1, max(0, random.gauss(0.72 if hard else 0.93, 0.08)))     # how sure the student is
    cases.append((score, right))
SMALL, LARGE, LARGE_OK = 0.0004, 0.012, 0.97
for cut in (0.0, 0.80, 0.88, 0.95, 1.01):
    up = [c for c in cases if c[0] < cut]
    kept = [c for c in cases if c[0] >= cut]
    ok = (sum(r for _, r in kept) + LARGE_OK * len(up)) / len(cases)
    print(f"send up below {cut:.2f}: {len(up) / len(cases):4.0%} to the large model, right {ok:.1%}, cost ${(SMALL * len(cases) + LARGE * len(up)) / len(cases) * 1000:.2f} per 1,000")
```

In the middle there is a point that is as good as the large model alone at a fraction of the price. Finding it needs a labelled sample and a calibrated score, nothing more.

```note contexttrace Preference pairs and model cascades in code
You implement both levers directly in two Fieldbook projects. In **Fine-tuning**, `preference.py` runs `clean_pairs` to drop lopsided pairs where chosen replies are much longer than rejected ones, then computes `dpo_loss` against the frozen reference model so style shifts stay bounded. In **Sorter**, `cascade.py` (`cascade`) sends every incoming ticket to a cheap fast model first and escalates only cases whose confidence falls below `line` to the strong model—matching top-tier accuracy at a fraction of the bill.
```

## Where preference pairs come from

| Source | Strength | Beware |
|---|---|---|
| Edits by your staff | The real standard of your business | Only pairs where the edit *matters*. Drop typo fixes |
| Two samples, a person chooses | Clean | Slow, and people tire |
| Two samples, a judge chooses | Cheap at volume | The judge's biases are trained in, above all length |
| Good answer, and one damaged on purpose | Teaches one precise thing | Too easy if the damage is obvious |

Check the average length of *chosen* and *rejected*. If the chosen ones are 40% longer, you are about to train a talkative model. Balance it, or include pairs in which the shorter one wins.

```note pitfall Unbalanced DPO trains verbose sycophancy
If you build preference pairs from LLM judges or unscreened thumbs-up logs without controlling for length, chosen replies often run 30–50% longer and more deferential than rejected ones. Running DPO on those pairs — especially with a low `beta` — lets the model drift away from its base policy: average output tokens double, p95 latency spikes, and the assistant starts apologising and hedging instead of refusing out-of-policy requests. Balance length buckets and monitor KL drift every run.
```

## Reward design

Reinforcement tuning optimises exactly what you score. Write the score, then act as a cheat: how would I get full marks without doing the job?

| Reward | The cheat | Better |
|---|---|---|
| Tests pass | Edit or skip the tests | Hidden tests, files write-protected |
| The SQL runs | `SELECT 1` | Compare the result with a reference |
| Judge likes it | Flattery, length | Several narrow checks, a length limit |
| Correct final number | A lucky guess | Many varied problems, check the steps |

Combine a main score with penalties, look at samples during training, and stop when the score rises while your *independent* evaluation does not.

## Should you do any of this?

As of this writing, few product teams need preference or reinforcement tuning. They become worthwhile when you have (1) a narrow, valuable task with large volume, (2) a trustworthy automatic score or thousands of real choices, (3) a supervised model that has stopped improving. If one is missing, better examples in the prompt or the supervised set are the better investment. Still, understand them, because they explain the behaviour of every model you use.

```note production Prompt caching vs distillation and RL pipelines
Before spinning up a DPO or GRPO training stack (`TRL`, `OpenRLHF`, `veRL`), benchmark a frontier model with prompt caching or an off-the-shelf mini model (`GPT-4o-mini`, `Claude Haiku`, `Qwen`, `Llama`) plus ten sharp few-shot examples. Distillation and preference tuning win when you process millions of narrow monthly calls where cutting cost 10x or shaving 500 ms off decode latency directly unlocks product margins or real-time UX.
```

```quiz
Q: What decides the quality of a distilled student most?
+ The quality of the filtered training examples
- The number of GPUs
- The student's licence
> The student copies what it sees, including the teacher's errors.

Q: A coding model trained on "tests pass" starts editing the tests. What is this?
- Overfitting
+ Reward hacking
- Distillation
> It optimised the measured score instead of your intention. Protect the tests, and inspect what it does.

Q: In your preference data, chosen answers are 40% longer than rejected ones. What will the model learn, besides quality?
+ That longer is better
- To be more accurate
- Nothing else
> It learns every regular difference between the two sides. Balance length before you train.

Q: Your reward is "the query runs without error". What will an optimised model drift towards?
- Better business answers
+ Trivial queries that always run
- Slower queries
> It gets what you measure. Compare the result with a known right answer.
```
