---
title: The maths you actually use
part: Foundations
minutes: 14
summary: Vectors, probabilities, logs and slopes, each tied to the place you will meet it.
book: 3:118-125
terms: entropy cross entropy perplexity probability embedding similarity
---
"Do I need maths for this?" A little, and less than most people fear. You should know what a few ideas mean, and recognise them when you meet them. We will take them one at a time, and there is always a program that you can run.

After this chapter you can:

- compare two meanings with a vector, and many with a matrix
- turn scores into probabilities, and probabilities into a measure of surprise
- say whether 92% is really better than 88%, or only luck
- explain why an accurate alarm is still wrong most of the time

You need addition, multiplication and division. Where a formula appears, the text says in words what it does. You do not have to read it all today: the first five sections belong to how models work, and the last five to how you measure them.

## Vectors: meaning as a list of numbers

A **vector** is a list of numbers. Two numbers can be drawn as an arrow on paper: so far to the right, so far up. With a thousand numbers nobody can draw it, but the arithmetic is the same.

What is that good for? A model can turn a text into such a list of numbers, often 1,536 of them. That is called an **embedding**. Texts that mean something similar get arrows that point in a similar direction.

So if you want to know how close two texts are, you look at the angle between their arrows. How long the arrows are doesn't matter. This is called **cosine similarity**. `1.0` means the same direction, `0.0` means that they have nothing to do with each other, and `-1.0` means opposite directions. Move the arrows in the lab until you can guess the number.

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

Comparing two lists is easy. But in a real search, you compare one question with thousands or millions of texts. You could do that one after the other, in a loop. Computers have a much faster way: they do them all in one go.

For that, you put all the lists below each other, like rows in a table. Such a table of numbers is called a **matrix**. Then you multiply the whole table by your question, and get one number for each row: how well does it fit? The same calculation is at work in every layer of a neural network.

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

```note pitfall Don't copy a limit from a tutorial
You will often see a line like this: `if score < 0.80: return "No match"`. With your model, good matches may score only 0.45 to 0.65. Then this line throws away nearly everything, and there is no error message.

Every embedding model has its own range. So take some of your own questions, look at what good and bad matches score, and set the limit in between. Do it again whenever you change the model.
```

## Softmax: scores into probabilities

Search compares meanings. The second place where numbers meet language is the moment a model chooses its next word.

At the end, a language model gives a number to each token it knows. This number is called a **logit**. The higher it is, the better the token fits. But they aren't percentages yet. They can be negative or very large.

**Softmax** turns them into percentages. Afterwards, each number is above zero, and together they make 1. A small lead becomes a big one.

You can adjust how big with the **temperature**. Think of the contrast on a screen. If it is low, the first one takes nearly everything. If it is high, they get closer together, and the others have a chance too.

There is one trap in the code. `math.exp(1000)` is such a huge number that Python gives up. So you subtract the largest number from all of them first. The result stays exactly the same, and the numbers stay small.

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

The model has given each token a chance. Now we see which one really came. How good was the guess? You measure that by its **surprise**, and the formula is `-log(p)`. If the model gave the right token 95%, it is hardly surprised. If it gave it only 5%, it is very surprised.

If you take the average over a whole text, you get the **cross-entropy loss**. This is the number that training tries to make smaller.

There is a version that is easier to understand, called **perplexity**. A perplexity of 8 means that the model is as unsure as if it had to choose between 8 equally good words each time.

```python run Loss and perplexity by hand
import math
probs_given_to_the_right_token = [0.9, 0.6, 0.05, 0.8]
losses = [-math.log(p) for p in probs_given_to_the_right_token]
loss = sum(losses) / len(losses)
print([round(x, 2) for x in losses])
print("loss", round(loss, 3), " perplexity", round(math.exp(loss), 2))
```

See how this one token with `0.05` pushes up the whole average. That can be useful. If the model is very surprised at one place, something may be wrong there, such as a misread letter or a strange number on a bill.

The logarithm has another advantage. The chance of a whole text is hundreds of small numbers multiplied together. That soon gets so tiny that the computer makes `0.0` of it. With logarithms, you add instead of multiplying, and nothing gets lost.

## Slopes: how learning happens

The loss says how wrong a model is. The next question is what to change so that it becomes less wrong.

Training a neural network sounds mysterious until you see how simple the core step is. Imagine standing on a foggy hillside where your altitude is the loss and your coordinates are the model's weights. You cannot see the whole valley, but you can feel which way the ground slopes beneath your feet.

This slope is called the **gradient**. It tells you which way is down, and how steep it is. In training, one small step is repeated millions of times: `weight = weight - learning_rate * gradient`.

The `learning_rate` is the length of your steps. If they are too small, you will never arrive. If they are too big, you jump right over the valley to the other side. The next two chapters build on this.

## Statistics: is that better, or luck?

That was the mathematics inside a model. From here on, it is the mathematics of judging one.

Of all the maths here, you will need this part most often. Each week, you will change a prompt or a model and ask yourself, "Is it really better now? Or was I just lucky with my test questions?"

On a small test set, pass rates swing much further by pure chance than human intuition expects. Seeing 88% turn into 92% on 40 cases feels like a solid win, yet it is easily within random noise. Play with the interactive lab below to see how wide the uncertainty stays until your sample size grows.

```lab samples
```

```note contexttrace Where you will write these formulas yourself
Each formula in this chapter turns into a few lines of code in a project:

- softmax, and how surprised a model is: **A tiny language model**
- slopes, and learning from mistakes: **A neural network that learns**
- how sure you can be of a score: **An evaluation lab**
- the slowest 5% of answers: **Production monitoring**
```

## Interval by hand

The lab shows the uncertainty. You can also work it out on the back of an envelope.

You can estimate it in your head too. Say `n` is the number of questions and `p` is the share of right ones. Then the result can be off by about `± 2 × √(p(1 − p) / n)`. With 90% right out of 100 questions, that is `± 6` points. With 400 questions, it is `± 3`.

So remember: **to be twice as sure, you need four times as many questions.**

Near 0% and 100%, this formula doesn't work. Suppose you have asked 50 questions, and not one went wrong. Is your system perfect? No. There is an easy rule for that, the "rule of three": up to `3 / n` can still go wrong. With 50 questions, that is up to 6%.

```note production Don't do this maths by hand at work
Here you write the loops yourself, so that you see what happens. At work, you use NumPy. It compares 100,000 lists of numbers in a few milliseconds.

And if you compare two prompts, give both the same questions, and look at the cases in which they differ. Then you need far fewer questions to see which is better. The maths for it is ready to use in `scipy`.
```

## Averages lie about speed

Quality is one thing you measure, and speed is the other. Here a different mistake is common.

Somebody says, "Our assistant answers in 1.4 seconds on average." That doesn't tell you much. Most answers are fast, and a few take very long. The average lies somewhere in between, and hardly anybody really experiences it.

It is better to line up all the waiting times, from short to long. The one in the middle is called **p50**. That is how it feels to an ordinary user. **p95** is further back: 95 out of 100 are faster, and 5 are slower. In a busy app, those 5 are a lot of annoyed people.

It gets worse when one click starts several requests at once, as you will see now.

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

Count people instead of percentages, and it gets clear. There are about 2,100 alarms, and fewer than 100 of them are real. So more than 95% of the people who are blocked have done nothing. If something is rare, even a very good detector gives mostly false alarms. So don't block anybody at once. Let something or somebody take a second look.

## Expected value: deciding under doubt

You can now measure how often something goes wrong. The last idea turns that into a decision.

With AI, you can never be quite sure. So you have to weigh things up all the time. Is it worth asking again? Should a person look at it? You can argue about it, or you can work it out. This is called the **expected value**.

You multiply what something brings by how likely it is. An example: a second try costs $0.01, and repairs a mistake in 60% of cases. A mistake that gets through costs $0.50. So if there is a mistake, a second try saves you `0.6 × $0.50 = $0.30` on average.

So when is it worth it? As soon as more than `0.01 / 0.30` of the answers are wrong, which is about 3%. If a team is arguing about a limit, a sum like this often settles it in five minutes.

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
