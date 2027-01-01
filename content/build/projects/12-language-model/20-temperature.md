---
title: Softmax and temperature: from scores to probabilities
stage: The parts that do the work
file: softmax.py
gives: The temperature setting, and what it really does
prod: With `temperature=0` the model picks the top-scoring token each time, so answers barely change between runs. They can still differ now and then, because tiny rounding differences on shared GPUs can flip a near tie.
deep: maths-you-use#Softmax: scores into probabilities | sampling#The controls | sampling#Why zero is not deterministic
---
Your counting model produces probabilities directly. A neural network does not. For every token it gives a **score**, which can be any number, positive or negative. These raw scores are called [[logits]]. Before anyone can choose a token, they have to become probabilities.

## Softmax

The function for this is [[softmax]]. It works in two steps:

1. Raise *e* (about 2.718) to the power of each score. This makes every number positive, and a score that is higher by 1 becomes 2.7 times as large.
2. Divide each by the sum, so that they add up to 1.

```python
import math

scores = [4.0, 3.0, 1.0]
powers = [math.exp(s) for s in scores]
print([round(p, 1) for p in powers])
print([round(p / sum(powers), 2) for p in powers])
```

```output
[54.6, 20.1, 2.7]
[0.71, 0.26, 0.04]
```

## Temperature changes how clear the winner is

Before softmax, you can divide all scores by a number called the **[[temperature]]**:

- **Below 1**, the differences grow, and the best token wins nearly always.
- **Above 1**, the differences shrink, and unlikely tokens get a real chance.

```python
import math

def shares(scores):
    powers = [math.exp(s) for s in scores]
    return [round(p / sum(powers), 2) for p in powers]

for t in [0.5, 1, 2]:
    print(t, shares([s / t for s in [4.0, 3.0, 1.0]]))
```

```output
0.5 [0.88, 0.12, 0.0]
1 [0.71, 0.26, 0.04]
2 [0.55, 0.33, 0.12]
```

The order never changes. The best token stays the best, only its lead differs.

## Two special cases

**Temperature 0.** You cannot divide by zero. By agreement, 0 means "always take the token with the highest score", so that token gets 1 and all others 0.

**Large scores.** `math.exp(1000)` is too large for the computer and raises an error. The way out: subtract the highest score from all of them first. Only the differences between scores matter, so the result is the same, and the largest power is now `exp(0)`, which is 1.

```predict
Q: The scores are 1000 and 1000. What should softmax give?
- An error, the numbers are too large >> That is what happens without the subtraction. The right answer is easy to state, so the code should find it.
+ 0.5 and 0.5 >> Equal scores mean equal chances. After subtracting the highest, both are 0, and `exp(0)` is 1.
- 1 and 0 >> There is no reason to prefer one of two equal scores.
```

```build
=== task
`softmax(scores, temperature)` returns a probability for each score. The basic version is there. Add what is missing:

1. Temperature 0 gives 1 to the highest score and 0 to all others.
2. Divide by the temperature before taking the power.
3. Subtract the highest score first, so that large scores do not cause an error.
=== starter
import math

def softmax(scores: list[float], temperature: float = 1.0) -> list[float]:
    powers = [math.exp(s) for s in scores]
    return [p / sum(powers) for p in powers]
=== lines
math.exp(s) :: `exp` makes everything positive and stretches differences: a score that is 1 higher becomes 2.7 times as likely. But `math.exp(1000)` overflows. Subtract the highest score from all of them first. The result is the same, because only differences matter.
return [p / sum(powers) :: Dividing by the sum makes them add up to 1. Below temperature 1 the winner takes more, above 1 the others catch up.
=== check
Adds up to one :: abs(sum(softmax([1.0, 2.0, 3.0])) - 1) < 1e-9
Cold is sure of itself :: softmax([1.0, 2.0], 0.1)[1] > 0.99 :: Divide each score by the temperature.
Hot is undecided :: softmax([1.0, 2.0], 100)[1] < 0.51
Zero takes the best :: softmax([1.0, 3.0, 2.0], 0) == [0, 1, 0] :: Handle 0 before you divide by it.
Huge scores survive :: softmax([1000.0, 1000.0]) == [0.5, 0.5]
=== hint
`if temperature == 0: best = scores.index(max(scores)); return [int(i == best) for i in range(len(scores))]`. Then `top = max(scores)` and `math.exp((s - top) / temperature)`.
=== solution
import math

def softmax(scores: list[float], temperature: float = 1.0) -> list[float]:
    if temperature == 0:
        best = scores.index(max(scores))
        return [int(i == best) for i in range(len(scores))]
    top = max(scores)
    powers = [math.exp((s - top) / temperature) for s in scores]
    total = sum(powers)
    return [p / total for p in powers]
```

## What you have now

You know what the most famous setting of language models does. It makes answers steadier or more varied. It does **not** make them more truthful: if the model is confidently wrong, temperature 0 gives you the same wrong answer every time.

There is still a problem. However low the chance of a silly word is, it is never zero. That is what the next lesson deals with.

```play Turn the dial
look :: Go to 0, then to 3. What happens to the unlikely words?
range temperature = 0 3 0.1 1 :: Temperature
===
from softmax import softmax
import view
words, scores = ["days", "weeks", "hours", "months", "bananas"], [4.0, 3.1, 2.0, 1.4, -2.0]
view.bars([(w, p, f"{p:.1%}") for w, p in zip(words, softmax(scores, temperature))], "“You get 25 …”")
```

```work Kofi, backend
"I set [[temperature]] to 0, so the model can't [[hallucination|hallucinate]] any more, right?"
- "Right, 0 means facts only." >> It means the *most likely* token. If the model is confidently wrong, you now get the same wrong answer every time.
+ "No. It makes answers steadier, not truer. For truth we need sources and checks." >> Temperature chooses among what the model believes. It does not change what it believes.
- "Better set it to 1 then." >> For extraction you do want it low. The mistake is expecting truth from it.
```
