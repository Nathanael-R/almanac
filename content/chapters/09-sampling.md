---
title: How a model picks its next word
part: Foundations
minutes: 19
summary: Temperature, top-p, stopping and why the same prompt gives different answers.
book: 2:88-111
terms: sampling temperature top-k top-p logits probability inconsistency hallucination
---
## One token at a time

A model does not plan a paragraph and write it down. It scores every token in its vocabulary, one is chosen, that token joins the input, and the process repeats. A 500-token answer is 500 rounds.

```lab sampling
```

```exercise Nucleus sampling
Implement the filter behind top-p. Given a dict of token to probability, keep the most likely tokens until their total reaches `p` (include the one that crosses it), then rescale so they sum to 1.
=== starter
def top_p(probs, p):
    return probs

print(top_p({"due": 0.5, "paid": 0.3, "late": 0.15, "blue": 0.05}, 0.75))
=== check
Keeps the smallest set that reaches p :: set(top_p({"due": 0.5, "paid": 0.3, "late": 0.15, "blue": 0.05}, 0.75)) == {"due", "paid"}
Rescales to 1 :: abs(sum(top_p({"due": 0.5, "paid": 0.3, "late": 0.2}, 0.75).values()) - 1) < 1e-9
Always keeps at least one :: top_p({"due": 0.9, "paid": 0.1}, 0.01) == {"due": 1.0}
=== hint
Sort by probability, highest first. Add tokens while tracking the running total, and stop once the total is at least `p`.
=== solution
def top_p(probs, p):
    kept, total = {}, 0.0
    for token, q in sorted(probs.items(), key=lambda kv: -kv[1]):
        kept[token] = q
        total += q
        if total >= p:
            break
    return {t: q / total for t, q in kept.items()}

print(top_p({"due": 0.5, "paid": 0.3, "late": 0.15, "blue": 0.05}, 0.75))
```

## The controls

| Control | What it does | Use it for |
|---|---|---|
| Temperature | Flattens or sharpens all probabilities | Low for extraction, higher for ideas |
| Top-k | Keeps the k most likely tokens | Rarely needed today |
| Top-p | Keeps the likeliest tokens up to a total | Cutting off the strange tail |
| Max tokens | Hard stop | Controlling cost. Can cut an answer in half |
| Stop sequences | Stop when a string appears | Structured or multi-part text |

```note dated Not every model has these
Several current reasoning models have removed temperature, top-p and top-k and reject requests that send them. You steer those with instructions and an effort setting instead. Check the documentation of the exact model before copying a parameter from an old tutorial.
```

## Same prompt, different answers

Even at temperature zero, answers can vary. Requests share a batch with other people's, parallel arithmetic is not perfectly repeatable, and providers update their systems. Design for it:

- Test with several runs per case, not one.
- Store the output you showed the user. You cannot regenerate it.
- Compare meaning or structure, never exact wording.

## Why models make things up

Sampling always returns something. If the model does not know, some token still has the highest score. Nothing in the mechanism marks "guess" differently from "fact". That is why grounding, citations and permission to say "I don't know" matter so much later.

## From scores to a token, step by step

```python run One complete sampling step
import math, random
random.seed(4)
logits = {"due": 3.1, "paid": 2.6, "overdue": 2.2, "attached": 1.0, "purple": -2.0}

def distribution(logits, temperature=1.0, k=None, p=1.0):
    m = max(logits.values())
    e = {t: math.exp((x - m) / temperature) for t, x in logits.items()}
    probs = {t: v / sum(e.values()) for t, v in e.items()}
    ranked = sorted(probs.items(), key=lambda kv: -kv[1])[:k]
    kept, total = [], 0
    for t, q in ranked:
        kept.append((t, q)); total += q
        if total >= p: break
    return {t: q / total for t, q in kept}

for settings in ({}, {"temperature": 0.3}, {"temperature": 1.8}, {"p": 0.8}):
    d = distribution(logits, **settings)
    picks = random.choices(list(d), list(d.values()), k=1000)
    print(settings or "defaults", {t: picks.count(t) for t in d})
```

At high temperature "purple" gets a real chance. One such word in the middle of a sentence is harmless, unless it is in a dosage, and *every following token is conditioned on it*. The model then writes a fluent justification for its own accident. That is how small sampling mistakes turn into large wrong answers.

Settings interact. Change temperature **or** top-p, not both, or you will not know which one did what.

## Small chances, many rounds

If each of 500 tokens has a 0.1% chance of being a harmful pick, the chance that an answer has none is `0.999⁵⁰⁰`, about 61%. Longer outputs carry more risk. This is another reason to ask for short, structured answers when correctness matters.

## Log-probabilities as a signal

Some APIs return the log-probability of each chosen token. Uses that work in practice:

- **Classification:** ask for a one-word label and compare its probability with the runner-up. It is a better confidence than asking the model for one, though you still have to check calibration.
- **Extraction:** a low probability on a digit in an amount is a reason for review.
- **Finding weak spots:** sort answers by their least likely token and read the top twenty.

It fails as a truth detector. A model can be sure of a common misconception. The probability is about the *next token*, not about the world. And not every provider offers it.

## Several samples instead of one

- **Majority vote (self-consistency).** Ask five times and take the most common final answer. Helps with maths and classification. Costs five times as much, and one call with higher effort is often better value.
- **Best of n.** Generate several, let a checker or test choose. This works very well when checking is cheap and reliable, as with code that has tests.
- **Disagreement as a warning.** If five samples give three different totals, send it to a person. Agreement does not prove it is right, but disagreement is strong evidence of trouble.

```python run When does voting help?
from math import comb
def vote(p, n):    # chance that the majority of n independent tries is right
    return sum(comb(n, k) * p**k * (1 - p)**(n - k) for k in range(n // 2 + 1, n + 1))
for p in (0.4, 0.55, 0.7, 0.9):
    print(f"one try {p:.0%}  best of 5 {vote(p, 5):.0%}  best of 11 {vote(p, 11):.0%}")
```

Look at the first row: when single tries are mostly wrong, voting makes it *worse*. And real samples are not independent, since they share the same misunderstanding, so expect less gain than this table shows.

## Why zero is not deterministic

Adding floating-point numbers in a different order gives slightly different sums. GPUs add in parallel, and the order depends on which other requests share your batch. When two tokens are nearly tied, that tiny difference picks another one, and from there the texts part ways. A `seed` parameter, where offered, reduces variation but is usually described as best effort.

So for repeatable *systems*: store outputs, cache by input, and write tests that accept any correct answer.

```quiz
Q: You need the same JSON fields every time. Is a low temperature enough?
- Yes, zero is deterministic
+ No, constrain the format and validate it
- Yes, if top-p is also low
> Low temperature lowers variation but guarantees nothing. Chapter 13 covers schemas that are enforced.

Q: An answer stops mid-sentence. What do you check first?
+ Whether the reply hit the maximum token limit
- The temperature
- The system prompt
> The API tells you why generation stopped. Read that field on every response.

Q: Five samples of an extraction give 1,250 four times and 1,520 once. What is the sensible action?
- Accept 1,250, since the majority is always right
+ Treat it as a signal: check the source, or send it for review
- Lower the temperature and ignore it
> Agreement raises confidence, but the samples share the same blind spots. For money, use the disagreement as a cheap warning.

Q: Your classifier is right 40% of the time per sample on hard cases. What will a majority vote do there?
- Improve it
+ Make it worse
- Nothing
> Voting amplifies whatever is most common. Below 50%, that is the error.
```
