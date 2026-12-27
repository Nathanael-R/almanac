---
title: Turn scores into choices
stage: The parts that do the work
file: softmax.py
gives: The temperature dial, and what it really does
prod: Setting `temperature=0` asks for the single highest-scoring token at every step, making outputs far steadier, though not strictly identical across runs, because tiny floating-point rounding differences on shared GPUs can still flip a near tie.
deep: maths-you-use#Softmax: scores into probabilities | sampling#The controls | sampling#Why zero is not deterministic
---
Inside a language model, the last layer does not produce tidy percentages that add up to 100%. Instead it outputs a raw score for every token in the vocabulary, called a [[logits|logit]], which can be positive, negative, or huge. [[softmax]] turns that unruly list of scores into proper probabilities we can actually sample from.

Before softmax runs, we can divide every score by a dial called **[[temperature]]**. Imagine the model scores `"days"` at 4.0 and `"weeks"` at 3.1. A low temperature like 0.2 stretches that 0.9 gap into 4.5, so `"days"` wins almost every time. A high temperature like 2.0 shrinks the gap in half, giving `"weeks"` (and even sillier words) a much bigger chance.

```build
=== task
Return a probability for each score: `e` to the power of (score / temperature), divided by the sum of all of them. Temperature 0 puts everything on the highest score. Large scores must not overflow.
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
