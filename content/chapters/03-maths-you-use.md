---
title: The maths you actually use
part: Foundations
minutes: 30
summary: Vectors, probabilities, logs and slopes, each tied to the place you will meet it.
book: 3:118-125
terms: entropy cross entropy perplexity probability embedding similarity
---
## Vectors: meaning as a list of numbers

An embedding is a list of numbers, such as 1,536 of them, placed so that similar meanings point in similar directions. To compare two, measure the angle.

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

## Softmax: scores into probabilities

A model outputs one raw score, called a logit, for every token it knows. Softmax turns those into probabilities that sum to 1. Dividing by temperature first makes the result sharper or flatter.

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

If a model gave the right token a probability of 0.5, its surprise is `-log(0.5)`. Averaging surprise over a text gives **cross-entropy**, which is what training reduces. Raising *e* to that average gives **perplexity**: roughly, how many equally likely options the model was choosing between.

```python run Loss and perplexity by hand
import math
probs_given_to_the_right_token = [0.9, 0.6, 0.05, 0.8]
losses = [-math.log(p) for p in probs_given_to_the_right_token]
loss = sum(losses) / len(losses)
print([round(x, 2) for x in losses])
print("loss", round(loss, 3), " perplexity", round(math.exp(loss), 2))
```

One badly predicted token dominates. That is useful: per-token surprise can flag corrupted text or a suspicious answer.

You also work in logs because multiplying thousands of small probabilities underflows to zero. Adding their logs does not.

## Slopes: how learning happens

A gradient says which way, and how steeply, the loss changes when you nudge a weight. Training repeats one move: `weight = weight - learning_rate * gradient`. The next two chapters use it.

## Statistics: is that better, or luck?

You will compare prompt A with prompt B more than you will do any other maths. The interval below is the tool.

```lab samples
```

## Matrices: many comparisons at once

A matrix is a table of numbers. Multiplying a matrix by a vector takes the dot product with every row. That single operation is one network layer, and it is also a search over all of your chunks.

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

Read shapes aloud: `(1000, 64) @ (64,) → (1000,)`. The inner numbers must match and disappear. Most bugs in model code are shape bugs, and printing shapes finds them.

Notice the second-best score. It is the luckiest of 999 unrelated vectors, and still far behind. With 1,536 numbers instead of 64, unrelated random vectors sit even closer to a right angle, near 0. Real embedding models are different: they tend to crowd into one region, and unrelated texts can score 0.3 or 0.6. **A cosine has no absolute meaning.** Compare scores within one model, never with a fixed "0.8 is good" from a blog post.

## Expected value: deciding under doubt

Multiply each outcome by its probability and add up. Suppose a repair call costs $0.01 and fixes an error 60% of the time. An error costs $0.50. It is worth it whenever the chance of an error is above `0.01 / (0.6 × 0.5)`, about 3%. You will use this to choose thresholds, retries, model routing and human review.

## Conditional probability: why alarms disappoint

Your injection detector catches 95% of attacks and wrongly flags 2% of normal messages. One message in 1,000 is an attack. When it goes off, how likely is a real attack?

```python run Count people, not percentages
messages = 100_000
attacks = messages * 0.001
caught = attacks * 0.95
false_alarms = (messages - attacks) * 0.02
print(f"{caught:.0f} real, {false_alarms:.0f} false")
print(f"an alarm is real {caught / (caught + false_alarms):.1%} of the time")
```

When the thing you look for is rare, a good detector still produces mostly false alarms. That is why such a detector should trigger a cheap second check instead of blocking the user.

## Averages lie about speed

Response times have a long tail, so the mean describes nobody. Use percentiles: p50 is the typical request, and p95 is the one that one user in twenty suffers.

```python run Slow steps add up faster than you expect
import random
random.seed(2)
def step(): return random.lognormvariate(0, 0.6)          # seconds, with a long tail
def pct(xs, p): return sorted(xs)[int(len(xs) * p)]
for steps in (1, 5, 10):
    parallel = [max(step() for _ in range(steps)) for _ in range(20000)]
    print(f"{steps:2d} calls in parallel: p50 {pct(parallel, .5):.1f}s  p95 {pct(parallel, .95):.1f}s")
```

Waiting for ten parallel calls means waiting for the slowest of ten. An event that is rare for one call becomes normal for the whole request.

## Interval by hand

For a pass rate `p` on `n` cases, the uncertainty is roughly `± 2 × √(p(1 − p) / n)`. At 90% on 100 cases: ± 6 points. On 400 cases: ± 3. **Four times the cases halves the doubt.** Near 0% or 100% this shortcut fails. With zero failures in `n` cases, the true failure rate could still be about `3 / n`, so 50 clean runs do not prove better than 94%.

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
