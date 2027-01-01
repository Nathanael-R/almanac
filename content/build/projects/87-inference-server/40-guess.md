---
title: Speculative decoding: guess, then check
stage: The parts that do the work
file: speculative.py
gives: The same text, two to three times faster
prod: In vLLM you turn on [[speculative-decoding]] with `speculative_config`. It helps most with text that's easy to predict, like code. It helps least when the server is already busy.
deep: inference#Speculative decoding, in numbers | inference#The other tricks
---
A model writes one token after the other. For each one, it goes through all its billions of numbers. This cannot be done in parallel, because the third word depends on the second.

But there is something odd about it: **checking** is faster than writing. If you show the model five finished tokens, it can say in a single pass whether it would have written the same. It does not have to wait for the one before, because it is already there.

So let a small, fast model guess the next few tokens. The large one checks them all at once, and keeps the beginning that is right. This is called [[speculative-decoding]].

## One round

```python
sentence = "the cat sat on the mat and slept".split()
big = lambda tokens: sentence[len(tokens)]
draft = ["the", "cat", "lay", "on"]

tokens = []
for guess in draft:
    if big(tokens) != guess:
        print("wrong guess:", guess)
        break
    tokens.append(guess)
tokens.append(big(tokens))
print(tokens)
```

```output
wrong guess: lay
['the', 'cat', 'sat']
```

Two guesses were right. At the third, the large model disagreed, and everything after that is worthless, since it was built on a mistake. The large one adds the right word itself. Result: three tokens in one pass, instead of three passes.

## The quality stays the same

```predict
Q: The small model is quite bad. Will the text be worse as a result?
- Yes, because it writes part of it >> It only suggests. Who decides?
+ No, the text is exactly the one the large model would have written >> Every token has been approved by it. Bad guesses cost time, and never quality.
- Only sometimes >> It is always the same text.
```

How much faster it becomes depends on how often the guess is right:

```python
from speculative import speculate

big = lambda t: "abcdefghijkl"[len(t)] if len(t) < 12 else "."
half = lambda t: big(t) if len(t) % 2 == 0 else "?"
for name, small in [("perfect", big), ("half right", half), ("useless", lambda t: "?")]:
    print(name, "->", speculate(big, small, [], 10)[1], "passes for 10 tokens")
```

```output
perfect -> 2 passes for 10 tokens
half right -> 5 passes for 10 tokens
useless -> 10 passes for 10 tokens
```

Even in the worst case, there is one token per pass, as without guessing.

```build
=== task
`speculate` writes one token per pass. In each round, do this before:

1. Let `small` guess `ahead` tokens. Each guess builds on those before, so call `small(tokens + draft)`.
2. Keep the guesses as long as they are the same as what `big(tokens)` says. Stop at the first wrong one.
3. Return at most `n` tokens, since the last round may have produced too many.
=== starter
def speculate(big, small, start: list[str], n: int, ahead: int = 4) -> tuple[list[str], int]:
    tokens, passes = list(start), 0
    while len(tokens) < len(start) + n:
        tokens.append(big(tokens))
        passes += 1
    return tokens[len(start):], passes
=== lines
tokens.append(big(tokens)) :: One pass, one token. First collect guesses from `small`, each built on the one before.
passes += 1 :: The real check of all guesses is a single pass. Here you may call `big` several times and still count one. And notice: the result is **exactly** what `big` alone would have written. Bad guesses cost time, never quality.
=== check
The text is the same :: speculate(_big, _small, [], 12)[0] == [_big([None] * i) for i in range(12)]
Fewer passes :: speculate(_big, _small, [], 12)[1] <= 6
A perfect guesser :: speculate(_big, _big, [], 10, 4)[1] == 2
A useless guesser is no slower :: speculate(_big, lambda t: "?", [], 6) == ([_big([None] * i) for i in range(6)], 6)
=== helpers
_T = "the cat sat on the mat and the dog sat on the rug".split()
def _big(t): return _T[len(t) % len(_T)]
def _small(t): return "a" if len(t) % 4 == 3 else _big(t)
=== hint
`draft = []`, `for _ in range(ahead): draft.append(small(tokens + draft))`. Then `for g in draft: if big(tokens) != g: break; tokens.append(g)`, then `tokens.append(big(tokens))`.
=== solution
def speculate(big, small, start: list[str], n: int, ahead: int = 4) -> tuple[list[str], int]:
    tokens, passes = list(start), 0
    while len(tokens) < len(start) + n:
        draft = []
        for _ in range(ahead):
            draft.append(small(tokens + draft))
        for guess in draft:
            if big(tokens) != guess:
                break
            tokens.append(guess)
        tokens.append(big(tokens))
        passes += 1
    return tokens[len(start):len(start) + n], passes
```

## What you have now

The same text, two to three times faster. In the experiment you can see how good the small model has to be. For text that is easy to predict, such as code, it helps a lot. If the server is full anyway, it helps less, because there is no spare power for guessing.

So far, each prompt was read completely. But many of them begin in the same way.

```play How good must the guesser be?
look :: When the guesser is bad, guessing further ahead makes it worse.
pick right = 70:Good, 30:Poor, 95:Excellent :: The small model is
range ahead = 1 10 1 4 :: Tokens guessed ahead
===
import view
p = right / 100
made = sum(p ** i for i in range(ahead + 1)); cost = 1 + ahead * 0.08
view.bars([("Normal", 1, "1.0 times"), ("With guessing", made / cost, f"{made / cost:.1f} times", "good" if made / cost > 1 else "bad")], "Speed", top=max(4, made / cost))
view.say("Assumes the small model costs 8% of the large one per token.")
```

```work Ravi, platform
"We could host our own model for a third of the API price. Do it?"
- "Yes, a third is a third." >> That third assumes a card that is busy day and night.
+ "What's our traffic at night? If the card is used 20% of the time, one token costs five times that. And who gets up when it's down?" >> [[utilization]] decides the price. Self-hosting is right for steady volume, private data or special models.
- "No, never host yourself." >> For millions of steady requests a day it can be clearly right.
```
