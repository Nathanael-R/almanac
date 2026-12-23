---
title: Guess ahead, then check
stage: The parts that do the work
file: speculative.py
gives: The same text, two to three times faster
prod: [[speculative-decoding]] is switched on with one setting in vLLM (`speculative_config`). It helps most with predictable text such as code, and least when the server is already full.
deep: inference#Speculative decoding, in numbers | inference#The other tricks
---
Writing is slow because each token needs one pass through the large model. But the large model can **check** five tokens in the time it takes to write one. So let a small, fast model guess the next few. The large one checks them all at once, keeps the correct beginning, and adds one of its own.

```build
=== task
`big(tokens)` and `small(tokens)` return the next token. Until `n` new tokens exist: let `small` guess `ahead` tokens, keep them as long as they equal what `big` would write, then add `big`'s own next token. Count one `pass` per round. Return `(new tokens, passes)`, at most `n` tokens.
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
