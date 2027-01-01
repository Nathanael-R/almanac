---
title: The maths you actually use
part: Foundations
minutes: 14
summary: Vectors, probabilities, logs and slopes, each tied to the place you will meet it.
book: 3:118-125
terms: entropy cross entropy perplexity probability embedding similarity
---
"Do I need maths for this?" A little, and less than most people fear. You need to know what a handful of ideas mean, and to recognise them when they turn up in a search engine, a training log or a test report. This chapter goes through them one at a time, always with a program you can run.

After this chapter you can:

- compare two meanings with a vector, and many with a matrix
- turn scores into probabilities, and probabilities into a measure of surprise
- say whether 92% is really better than 88%, or only luck
- explain why an accurate alarm is still wrong most of the time

You need addition, multiplication and division. Where a formula appears, the text says in words what it does. You do not have to read it all today: the first five sections belong to how models work, and the last five to how you measure them.

## Vectors: meaning as a list of numbers

A **vector** is a list of numbers. Two numbers can be drawn as an arrow on paper: so far to the right, so far up. With a thousand numbers nobody can draw it, but the arithmetic is the same.

Why would you want that? Because an **embedding** turns a piece of text into such a list, often 1,536 of them, arranged so that texts with similar meanings point in roughly the same direction in space. When you want to ask "how close are these two passages in meaning?", you measure the angle between their arrows rather than how long the arrows happen to be. Cosine similarity is that measurement: `1.0` means pointing the exact same way, `0.0` means unrelated at a right angle, and `-1.0` means opposite. Drag the arrows in the lab below until you can predict the number.

```lab vectors
```

```python run Cosine similarity, from ContextTrace
import math

def cosine_similarity(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))

leave    = [0.9, 0.1, 0.2]
vacation = [0.8, 0.2, 0.1]
deploy   = [0.1, 0.9, 0.3]
print(round(cosine_similarity(leave, vacation), 3))
print(round(cosine_similarity(leave, deploy), 3))
```

The top of the fraction multiplies the two lists place by place and adds up the results. That is the **dot product**, and it is large when both lists are large in the same places. The bottom divides by the two lengths, so that only the direction counts. "Leave" and "vacation" score 0.987, "leave" and "deploy" only 0.271.

## Matrices: many comparisons at once

Doing cosine similarity on two vectors is tidy, but in real retrieval you need to compare one question against thousands or millions of stored chunks. Writing a Python `for` loop works for demos, yet computers and GPUs are built to do all of those dot products in a single sweeping operation.

Stack all of your chunk vectors as rows in a **matrix** (a two-dimensional table of numbers). When you multiply that matrix by a single question vector, hardware computes the dot product with every row at once. That exact same matrix multiplication is both a full brute-force vector search and the core computation inside every layer of a neural network.

```python run Search is one multiplication
import numpy as np
rng = np.random.default_rng(0)
chunks = rng.normal(size=(1000, 64))
chunks /= np.linalg.norm(chunks, axis=1, keepdims=True)    # every row now has length 1
question = chunks[42] + rng.normal(scale=0.05, size=64)    # nearly the same as chunk 42
question /= np.linalg.norm(question)

scores = chunks @ question                                 # 1000 cosines
best = np.argsort(-scores)[:3]
print("shape:", chunks.shape, "@", question.shape, "=", scores.shape)
for i in best: print(i, round(float(scores[i]), 3))
```

Get into the habit of reading shapes aloud: `(1000, 64) @ (64,) → (1000,)`. The inner numbers must match, and they collapse out of the result. When you start reading model code or writing vector pipelines, most bugs are shape mismatches, and printing shapes catches them in seconds.

Look at the second-best score in the output too. It is the luckiest of 999 unrelated random vectors, and it still sits far behind the real match. In 1,536 dimensions, random vectors sit even closer to a right angle near `0`. Real text embedding models behave differently: their vectors tend to cluster inside a narrower cone of space, so completely unrelated sentences can easily score `0.3` or `0.6`. **A raw cosine score has no universal meaning.** Always judge scores relative to the same model on your own data, never against a magical "above 0.8 means relevant" rule copied from a blog post.

```note pitfall Hardcoded similarity cutoffs fail silently
If you copy a threshold like `if score < 0.80: return "No match"` from a tutorial, you can silently break retrieval with zero exceptions in your logs. Many modern embedding models place genuine matches between `0.45` and `0.65`, especially on short user queries. Worse, swapping embedding models shifts the entire score range overnight, suddenly dropping half of valid answers to fallback. Always calibrate cutoffs on your own labelled queries, and re-calibrate every time the embedding model changes.
```

## Softmax: scores into probabilities

Search compares meanings. The second place where numbers meet language is the moment a model chooses its next word.

Inside a language model, the final layer does not output probabilities directly. It outputs one raw score, called a **logit**, for every token in the vocabulary. Logits can be negative, huge, or tightly bunched together, so they cannot be used as chances on their own.

**Softmax** converts that list of raw scores into a clean probability distribution where every number is positive and the whole list sums to 1. Because it exponentiates each score, even a modest lead in raw score turns into a commanding lead in probability. Dividing the logits by `temperature` first acts like a contrast dial: a low temperature exaggerates the leader until it takes nearly all the probability mass, while a high temperature flattens the field and gives runners-up a real shot.

One numerical detail trips up almost everyone who writes softmax the first time: `math.exp(1000)` overflows floating-point limits and crashes. Subtracting the largest logit from every entry before exponentiating changes the final ratios not at all, while keeping every exponent safely at or below zero.

```exercise Softmax with temperature
Write `softmax(logits, temperature)`. Subtract the largest logit before `exp`, otherwise large scores overflow.
=== starter
import math

def softmax(logits, temperature=1.0):
    return logits

print(softmax([2.0, 1.0, 0.1]))
print(softmax([1000.0, 999.0]))
=== check
Sums to 1 :: abs(sum(softmax([2.0, 1.0, 0.1])) - 1) < 1e-9
Correct value :: abs(softmax([2.0, 1.0, 0.1])[0] - 0.6590011) < 1e-5
Lower temperature is sharper :: softmax([2.0, 1.0], 0.5)[0] > softmax([2.0, 1.0], 1.0)[0]
Large scores do not overflow :: abs(softmax([1000.0, 999.0])[0] - 0.7310585) < 1e-5
=== hint
`m = max(logits)`, then `math.exp((x - m) / temperature)` for each, then divide each by the total.
=== solution
import math

def softmax(logits, temperature=1.0):
    m = max(logits)
    e = [math.exp((x - m) / temperature) for x in logits]
    total = sum(e)
    return [x / total for x in e]

print(softmax([2.0, 1.0, 0.1]))
print(softmax([1000.0, 999.0]))
```

## Logs: surprise

Once a model assigns probabilities to every possible next token, we need a way to score how well it predicted the token that actually came next. That score is `-log(p)`, and the easiest way to think of it is **surprise**. If the model gave the right token a probability of `0.95`, surprise is near zero; if it gave the right token `0.05`, surprise spikes sharply because the model was caught completely off guard.

Averaging that surprise across a whole passage gives **cross-entropy loss**, which is the exact number language-model training tries to push down. Raising *e* to that average gives **perplexity**, a friendlier number you can read in plain English: a perplexity of 8 means the model is roughly as uncertain as if it were picking uniformly among 8 equally likely choices at each step.

```python run Loss and perplexity by hand
import math
probs_given_to_the_right_token = [0.9, 0.6, 0.05, 0.8]
losses = [-math.log(p) for p in probs_given_to_the_right_token]
loss = sum(losses) / len(losses)
print([round(x, 2) for x in losses])
print("loss", round(loss, 3), " perplexity", round(math.exp(loss), 2))
```

Notice how that single `0.05` token dominates the entire average. In production, that sensitivity works in your favour: inspecting per-token surprise (via log-probabilities) can highlight corrupted OCR, odd phrasing, or a suspicious value in an extracted answer.

Working in logarithms also solves a practical computing headache. The probability of a whole paragraph is the product of hundreds of tiny numbers, which quickly underflows to `0.0` in floating-point arithmetic. Taking logs turns multiplication into addition, so you can sum thousands of log-probabilities without ever losing precision.

## Slopes: how learning happens

The loss says how wrong a model is. The next question is what to change so that it becomes less wrong.

Training a neural network sounds mysterious until you see how simple the core step is. Imagine standing on a foggy hillside where your altitude is the loss and your coordinates are the model's weights. You cannot see the whole valley, but you can feel which way the ground slopes beneath your feet.

That local slope is the **gradient**: it tells you both which direction lowers the loss and how steeply. Training repeats one straightforward update millions of times: `weight = weight - learning_rate * gradient`. The `learning_rate` controls your stride length. Too small and training crawls forever; too large and you leap straight across the valley and bounce out of control. The next two chapters build directly on this loop.

## Statistics: is that better, or luck?

That was the mathematics inside a model. From here on, it is the mathematics of judging one.

Out of all the maths in this chapter, the piece you will reach for most often is simple sampling statistics. Every week you will tweak a prompt, swap a model, or change a chunking rule and ask, "Did that actually help, or did I just get lucky on my test cases?"

On a small test set, pass rates swing much further by pure chance than human intuition expects. Seeing 88% turn into 92% on 40 cases feels like a solid win, yet it is easily within random noise. Play with the interactive lab below to see how wide the uncertainty stays until your sample size grows.

```lab samples
```

```note contexttrace Where you write every one of these formulas
Every formula in this chapter becomes working code across Almanac's projects: you implement temperature-scaled softmax and perplexity in **A tiny language model** (`softmax.py`, `perplexity.py`), gradients and backprop in **A neural network that learns** (`backward.py`), confidence intervals in **An evaluation lab** (`interval.py`), and p95/p99 tail latency in **Production monitoring** (`tail.py`).
```

## Interval by hand

The lab shows the uncertainty. You can also work it out on the back of an envelope.

You do not need to open a notebook every time someone shares an evaluation score in a meeting. For a pass rate `p` measured across `n` independent cases, the 95% margin of error is roughly `± 2 × √(p(1 − p) / n)`. At a 90% pass rate on 100 cases, that works out to `± 6` percentage points; on 400 cases, it shrinks to `± 3`. Because `n` sits inside a square root, **halving your uncertainty takes four times as many test cases.**

Keep one edge case in mind: near 0% or 100%, that formula breaks down and fools you into thinking uncertainty is zero. If you run `n` cases and see zero failures, the handy "rule of three" says the true failure rate could still easily be up to `3 / n`. Fifty clean runs do not prove your feature is bug-free; they only give you reasonable confidence that failures happen less than about 6% of the time.

```note production Fast libraries and paired tests over hand maths
Never run vector math in pure Python loops in production: NumPy (backed by BLAS) scores 100,000 vectors in milliseconds, and beyond that `pgvector` or FAISS handles indexing. For comparing two prompts on the same evaluation set, prefer a paired check (McNemar's test or paired bootstrap resampling in `scipy.stats`) over comparing two separate confidence intervals. Because both prompts see the exact same hard and easy cases, paired tests detect real gains with three to four times fewer examples.
```

## Averages lie about speed

Quality is one thing you measure, and speed is the other. Here a different mistake is common.

When someone says "our assistant responds in 1.4 seconds on average," ask for the percentiles instead. Network calls and token generation have a long right tail: most requests finish quickly, while a stubborn minority stall on long generations, retries, or noisy neighbours. An arithmetic mean hides those painful waits and ends up describing nobody's real experience.

Use **percentiles** instead. **p50** (the median) is what a typical request feels like; **p95** is the wait endured by one user in twenty, and in a busy app that is a lot of frustrated users. Things get even more surprising when a single user action kicks off several calls in parallel.

```python run Slow steps add up faster than you expect
import random
random.seed(2)
def step(): return random.lognormvariate(0, 0.6)          # seconds, with a long tail
def pct(xs, p): return sorted(xs)[int(len(xs) * p)]
for steps in (1, 5, 10):
    parallel = [max(step() for _ in range(steps)) for _ in range(20000)]
    print(f"{steps:2d} calls in parallel: p50 {pct(parallel, .5):.1f}s  p95 {pct(parallel, .95):.1f}s")
```

When you wait for ten parallel calls to finish before replying, your user waits for the *slowest* of the ten. A rare 1-in-20 hiccup on a single call happens in roughly four out of ten requests when you fan out ten ways. That is why tail latency, tight timeouts, and hedging matter so much in multi-step AI pipelines.

## Conditional probability: why alarms disappoint

The next trap is about rare events, and it catches experienced people as well.

One of the sharpest traps in AI safety and monitoring is forgetting how rare the thing you are hunting for actually is. Suppose you build a prompt-injection detector that catches 95% of real attacks and only misfires on 2% of normal messages. On paper, those numbers look stellar. Now imagine that in live traffic, only 1 message in 1,000 is actually an attack. When your alarm goes off, what are the odds it caught a real attacker?

```python run Count people, not percentages
messages = 100_000
attacks = messages * 0.001
caught = attacks * 0.95
false_alarms = (messages - attacks) * 0.02
print(f"{caught:.0f} real, {false_alarms:.0f} false")
print(f"an alarm is real {caught / (caught + false_alarms):.1%} of the time")
```

Counting concrete people instead of juggling percentages makes the answer unmistakable: out of roughly 2,100 alarms, fewer than a hundred are real, meaning over 95% of blocked users were completely innocent. Whenever the event you are looking for is rare, even a very accurate detector produces mostly false alarms. That is why high-recall classifiers should usually trigger a smarter second check or a soft review step rather than hard-blocking users outright.

## Expected value: deciding under doubt

You can now measure how often something goes wrong. The last idea turns that into a decision.

Because AI outputs are probabilistic, you will constantly make trade-offs under uncertainty: should we retry a shaky extraction, route hard tickets to a pricier model, or send borderline cases to a human reviewer? Expected value turns those gut-feel arguments into clean arithmetic.

The rule is simple: multiply every possible outcome by its probability and add them up. Suppose a second repair call costs $0.01 and fixes an extraction error 60% of the time, while letting an error reach the customer costs $0.50. Running the repair call saves `0.6 × $0.50 = $0.30` whenever there really is an error, so it pays for itself as soon as the chance of an error crosses `0.01 / 0.30`, roughly 3%. Whenever a team cannot agree on a confidence threshold or review policy, writing out the expected value usually settles the debate in five minutes.

## What to remember

- **Cosine similarity** compares the direction of two vectors, and so the meaning of two texts. The number only means something compared with others from the same model.
- **Softmax** turns scores into chances. A low temperature favours the leader, a high one gives the others a turn.
- **Loss** is average surprise. Training goes downhill on it, one small step at a time.
- For a pass rate, the margin is about `2 × √(p(1 − p) / n)`. Half the uncertainty takes four times the cases.
- For speed, look at p95 and not at the average. For rare events, count people and not percentages.

You will see the statistics again in [machine learning you still need](#/c/machine-learning), which comes next. To write these formulas yourself, build [a tiny language model](#/b/language-model).

```quiz
Q: Two embeddings point the same way, but one is twice as long. What is their cosine similarity?
- 0.5
+ 1.0
- 2.0
> Cosine ignores length and looks only at direction.

Q: Prompt B scores 92% and prompt A scores 88%, each on 50 cases. What can you conclude?
- B is better
+ Not much yet
- A was better before
> With 50 cases each interval is well over ten points wide. Add cases, or compare the two prompts case by case.

Q: You ran 100 cases with no harmful answer. What can you claim about the harmful rate?
- It is zero
+ It is probably below about 3%
- Nothing at all
> The "rule of three": with zero events in n tries, the 95% upper limit is about 3 / n.

Q: Your new embedding model gives scores around 0.45 where the old one gave 0.80. What does that mean?
- The new model is worse
- The vectors are corrupted
+ Nothing by itself; compare rankings on your test questions
> Each model has its own score range. Only the order, measured against known answers, tells you about quality.
```
