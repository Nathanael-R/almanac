---
title: Count before you send
stage: The parts that do the work
file: budget.py
gives: No surprise bills, and no "context length exceeded" at 5 p.m.
prod: Providers offer a counting endpoint, because only they know the exact number, tools and images included. A local estimate is good enough for a warning, not for a limit.
deep: tokens#A token budget for one request | tokens#Price arithmetic you should do in your head
---
Now use it for what it is used for at work: knowing the size and price of a request **before** it leaves. The [[context-window]] holds the question *and* the answer, so you must leave room.

```build
=== task
`cost` returns dollars, with prices per million tokens. `fit` keeps as many whole paragraphs, from the start, as fit in the window after reserving room for the answer.
=== starter
def cost(tokens_in: int, tokens_out: int, price_in: float, price_out: float) -> float:
    return tokens_in * price_in + tokens_out * price_out

def fit(paragraphs: list[str], count, window: int, answer: int) -> list[str]:
    return paragraphs
=== lines
price_in :: Prices are quoted per **million** tokens. Output usually costs about five times as much as input, because it is made one token at a time.
return paragraphs :: Cutting at a character position leaves half a sentence, and the model will happily finish it with an invention. Drop whole paragraphs. `count` is a function, so the same code works with any tokenizer.
=== check
Prices are per million :: abs(cost(1_000_000, 0, 3, 15) - 3) < 1e-9 :: Divide by 1,000,000.
Output costs extra :: abs(cost(1000, 1000, 3, 15) - 0.018) < 1e-9
Leaves room for the answer :: fit(["aaaa", "bbbb", "cccc"], len, 12, 4) == ["aaaa", "bbbb"]
Stops at the first that does not fit :: fit(["aa", "bbbbbbbbbb", "c"], len, 8, 2) == ["aa"] :: Skipping one paragraph and keeping a later one leaves a hole in the text.
=== hint
Keep a running total. `if used + count(p) > window - answer: break`.
=== solution
def cost(tokens_in: int, tokens_out: int, price_in: float, price_out: float) -> float:
    return (tokens_in * price_in + tokens_out * price_out) / 1_000_000

def fit(paragraphs: list[str], count, window: int, answer: int) -> list[str]:
    kept, used = [], 0
    for p in paragraphs:
        if used + count(p) > window - answer:
            break
        kept.append(p)
        used += count(p)
    return kept
```

```play What does this feature cost?
look :: Look at which bar is longer. That is the side worth making smaller.
pick case = chat:Small helper bot, docs:Questions about long documents, writer:Writes long articles :: The feature
pick people = 500:500 a day, 20000:20 000 a day :: Requests
===
pages, words = {"chat": (1, 80), "docs": (30, 200), "writer": (2, 1500)}[case]
from budget import cost
import view
tin, tout = pages * 650, round(words * 1.33)
one = cost(tin, tout, 3, 15)
view.figures([("One request", f"${one:.4f}"), ("Per month", f"${one * people * 30:,.0f}")])
i = cost(tin, 0, 3, 15)
view.bars([("Input", i, f"${i:.4f}"), ("Output", one - i, f"${one - i:.4f}")], "Where the money goes (example prices: $3 in, $15 out)", top=one or 1)
```

```work Sade, product
"The [[context-window]] is 200,000 [[token|tokens]]. Can we just send all 180,000 of the manual, every time?"
- "Sure, it fits." >> It fits. At $3 per million that is 54 cents per question, before the answer.
+ "It fits, but it costs about 50 cents a question. Let me send the relevant pages, or cache the manual." >> You did the arithmetic in your head, which is exactly the skill. Search and prompt caching are the two usual answers.
- "No, the limit is about words." >> It is about tokens. 180,000 tokens is roughly 135,000 English words.
```
