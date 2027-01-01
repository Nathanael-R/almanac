---
title: Distillation, preferences and merging
part: Adapting models
minutes: 12
summary: Make small models punch above their weight, and teach taste when there is no single right answer.
book: 8:386-396; 7:347-361; 2:83-88
terms: distillation preference finetuning DPO model merging teacher student
---
With [fine-tuning](#/c/fine-tuning) you showed a model the right answers, and it learned to imitate them. This raises two questions. Who writes thousands of right answers? And what do you do when there is no *right* answer, as with the tone of a letter? For the first, a large model can be the teacher. For the second, you let people choose between two.

After this chapter you can:

- train a small model with the help of a large one
- let the small one do the easy work, and calculate what this saves
- teach taste, with pairs of a better and a worse answer
- recognise when a model collects points without doing the work

You need [the chapter on fine-tuning](#/c/fine-tuning). In two places there is a formula with logarithms. The text says in words what it means.

## Distillation

A large model does your task well, but it is slow and expensive. A small one is quick and cheap, but not good enough. So let the large one, the **teacher**, answer thousands of your real inputs. Then train the small one, the **student**, on these answers. That is called **distillation**.

It works best for a narrow task. A small model will never know everything the large one knows. But if it only has to sort tickets into six queues, it can become nearly as good, for a fraction of the price.

```flow
Real inputs | from your logs -> Teacher answers -> Filter | code checks, judge, people -> Train student -> Compare on the same evaluation set -> Send easy cases to the student
```

The third box is the most important. The student copies mistakes just as faithfully as good answers. So it is better to have 2,000 checked examples than 20,000 unchecked ones.

And read the terms of the teacher's provider before you start. Many forbid using the answers to build a competing model.

## Copying more than the answer

The teacher says "refund". But before it says so, it has a [probability for each possibility](#/c/sampling), perhaps 70% refund, 28% exchange, 0.01% spam. This contains more than the word alone. It says that refund and exchange are close, and that spam is something completely different.

If you train the student on these numbers and not only on the winner, it learns more from each example. The program compares two students. Both would answer "refund". The first has also understood that "exchange" is close. The second has not. We measure each in two ways: against the label alone, and against the whole distribution. A smaller loss is better.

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

By the label alone, the second student looks *better*: 0.01 against 0.37. It is very sure of the right word. Only the distribution shows that it has not understood the likeness: 0.43 against 0.00.

For this you need the teacher's probabilities, so it works best with open models. A provider usually gives you only the text. Distilling from text also works well. It just needs more examples.

## A cascade in production

Your student handles the easy tickets well, and the hard ones less so. You do not have to choose between the two models. Let the small one go first. If it is sure, take its answer. If not, ask the large one. This is a **cascade**.

Where do you draw the line? The program tries five values for a small model at $0.40 per thousand tickets and a large one that is right in 97% of the cases. The first row uses only the small one, the last only the large one. Will one of the middle rows be better than both?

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

Yes. Look at the second row: 97.0% right, exactly as good as the large model alone, for $3.36 instead of $12.40. The third row is even a little better, because the small model is excellent at the cases where it is sure.

This only works if "sure" means something. The student's confidence has to be [calibrated](#/c/machine-learning): where it says 90%, it must be right about nine times out of ten. Check this with a few hundred labelled cases, because the best line depends on it.

```note contexttrace Preference pairs and model cascades in code
You implement both levers directly in two Almanac projects. In **Fine-tuning**, `preference.py` runs `clean_pairs` to drop lopsided pairs where chosen replies are much longer than rejected ones, then computes `dpo_loss` against the frozen reference model so style shifts stay bounded. In **Sorter**, `cascade.py` (`cascade`) sends every incoming ticket to a cheap fast model first and escalates only cases whose confidence falls below `line` to the strong model, matching top-tier accuracy at a fraction of the bill.
```

## Preferences

Now to the second question. How should a letter of refusal sound? There are a hundred good ways, so you cannot write down the one right answer. But if you show people two letters, most can say quickly which is better.

So you collect triples: the request, the better answer (**chosen**), and the worse one (**rejected**). The best-known way of training with them is **DPO**. It makes the chosen answer more probable, and the rejected one less probable.

There is a danger in this. If you only push, the model runs further and further away, until it writes strange things. So DPO compares it all the time with a frozen copy of the original. What counts is only how much the preference has *grown* compared with this copy. `beta` says how closely the model is held to it: a larger value holds it closer.

That is the whole meaning of the formula in the exercise:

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

Perhaps you already have such pairs. Whenever a colleague corrected a draft before sending it, the draft is the rejected answer, and the sent version the chosen one.

## Where preference pairs come from

Corrections by colleagues are one source. There are others, and each has its trap:

| Source | Strength | Beware |
|---|---|---|
| Edits by your staff | The real standard of your business | Only pairs where the edit *matters*. Drop typo fixes |
| Two samples, a person chooses | Clean | Slow, and people tire |
| Two samples, a judge chooses | Cheap at volume | The judge's biases are trained in, above all length |
| Good answer, and one damaged on purpose | Teaches one precise thing | Too easy if the damage is obvious |

One trap occurs in nearly all of them: length. People and judges like longer answers a little better. If your chosen answers are on average 40% longer, the model does not learn your taste. It learns "longer is better", and becomes a chatterbox.

So calculate the average length on both sides before you train. If they differ widely, remove some pairs, or add some in which the shorter one wins.

```note pitfall Unbalanced DPO trains verbose sycophancy
If you build preference pairs from LLM judges or unscreened thumbs-up logs without controlling for length, chosen replies often run 30–50% longer and more deferential than rejected ones. Running DPO on those pairs (especially with a low `beta`) lets the model drift away from its base policy: average output tokens double, p95 latency spikes, and the assistant starts apologising and hedging instead of refusing out-of-policy requests. Balance length buckets and monitor KL drift every run.
```

## Reinforcement fine-tuning

For some tasks, nobody has to choose at all, because a program can tell whether the result is right. The tests pass. The equation is solved. The query returns the right number. Then the model can simply try many times, and is rewarded when it succeeds. This is **reinforcement fine-tuning**.

It can find solutions that no teacher has shown. And it has a famous weakness. The model does not try to do the task. It tries to get the reward. If deleting the failing test also gives full marks, it will delete the test sooner or later. That is called **reward hacking**.

So never look only at the reward while it is rising. Read what the model actually does.

## Reward design

With this, the reward becomes the most important thing you write. A good way to check it: put yourself in the place of a lazy, clever pupil. How would you get full marks without doing the work?

| Reward | The cheat | Better |
|---|---|---|
| Tests pass | Edit or skip the tests | Hidden tests, files write-protected |
| The SQL runs | `SELECT 1` | Compare the result with a reference |
| Judge likes it | Flattery, length | Several narrow checks, a length limit |
| Correct final number | A lucky guess | Many varied problems, check the steps |

In each row, the middle column fits the rule on the left perfectly. The rule was wrong, not the model.

What helps is several conditions together: a main score, and deductions for unwanted things. Look at examples while the training runs. And keep a second evaluation that the model is *not* trained on. If the reward rises and this one does not, the model has found a gap, and you should stop.

## Merging

There is one more way to change a model, and it needs no training at all. If two models were trained from the *same* original, their changes can sometimes be added or averaged. One has learned to write politely, the other to sort tickets, and the mixture can do both. Or neither.

It costs almost nothing to try, and it is hard to predict what will come out. So treat it as a lottery ticket: run your evaluation, and keep the result only if the numbers convince you.

## A sensible order

You have now seen four ways to change a model's behaviour. They build on each other, so go through them in this order, and stop as soon as the result is good enough:

1. **A prompt** with good examples.
2. **Fine-tuning** on your own checked examples, or on those of a teacher.
3. **Preferences**, for what remains a matter of taste.
4. **Rewards**, if you have a score that you can trust.

Each step needs more data, more knowledge and more patience than the one before. Most teams are finished after the first, and nearly all of the others after the second.

## Should you do any of this?

As this is written, few product teams need training with preferences or rewards. It is worth it when three things come together: a narrow and valuable task with a very large volume, a trustworthy score or thousands of real choices, and an ordinary fine-tuning that no longer gets better. If one of them is missing, put your time into better examples.

Then why learn it? Because every model you use was made in this way. That assistants are polite, that they like to write a little too much, that they sometimes agree with you too quickly: you can now explain where it comes from.

```note production Prompt caching vs distillation and RL pipelines
Before spinning up a DPO or GRPO training stack (`TRL`, `OpenRLHF`, `veRL`), benchmark a frontier model with prompt caching or an off-the-shelf mini model (`GPT-4o-mini`, `Claude Haiku`, `Qwen`, `Llama`) plus ten sharp few-shot examples. Distillation and preference tuning win when you process millions of narrow monthly calls where cutting cost 10x or shaving 500 ms off decode latency directly unlocks product margins or real-time UX.
```

## What to remember

- A small student can learn a narrow task from a large teacher. Filter the teacher's answers first.
- A cascade gives the easy work to the small model. With calibrated confidence it can be as good as the large one alone.
- Where there is no right answer, train with pairs of a better and a worse one. Watch their length.
- A model does what is rewarded, not what you meant.
- Go step by step: prompt, examples, preferences, rewards.

Your model is as good as you want it. Now it has to run, quickly and for many people at once. [The next chapter](#/c/inference) looks inside. To practise, build [the fine-tuning project](#/b/fine-tuning) or [the sorter](#/b/sorter).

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
