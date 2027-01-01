---
title: Work out cost and length before you send
stage: The parts that do the work
file: budget.py
gives: The price of a request, and only as much text as fits
prod: Your own count won't quite match the provider's, because they add tool schemas and images on top. Use your count for quick warnings and trimming. When the limit really matters, ask their token-counting endpoint.
deep: tokens#A token budget for one request | tokens#Price arithmetic you should do in your head
---
You can count tokens now. This lesson uses that for two questions that come up in every AI project: *what does this cost?* and *does it fit?*

## What does it cost?

Providers name prices per **million** tokens, and there are two of them. Reading (what you send) is cheaper than writing (what comes back), often by a factor of about five, because an answer is made one token at a time.

Take a price of 3 dollars for input and 15 dollars for output, and a request with 2,000 tokens in and 500 out:

```python
tokens_in, tokens_out = 2_000, 500
print(tokens_in * 3 / 1_000_000)
print(tokens_out * 15 / 1_000_000)
```

```output
0.006
0.0075
```

The answer is four times shorter than the request and still costs more. One such call is about a cent. At 100,000 calls a day it is more than a thousand dollars, which is why people do this sum early.

## Does it fit?

A model can only take in a limited number of tokens at once, its **[[context-window]]**. Many people miss one detail: the window has to hold your request **and** the answer. With a window of 4,000 tokens and an answer of up to 1,000, only 3,000 are left for what you send.

If your document is longer than that, some of it has to stay out. Do not cut at a character position. That leaves half a sentence, and the model may well complete it with an invention. Leave out whole paragraphs instead, and add them one by one until the next would be too much:

```python
kept, used, room = [], 0, 10
for word in ["alpha", "beta", "gamma"]:
    if used + len(word) > room:
        break
    kept.append(word)
    used += len(word)
print(kept, used)
```

```output
['alpha', 'beta'] 9
```

## Passing a function as a value

`fit` gets a parameter called `count`. It is not a number but a **function**, and `fit` calls it as `count(p)`. So the same code works with your tokenizer, with someone else's, or in a test with plain `len`.

```predict
Q: The window is 8,000 tokens, the request has 7,500, and you allow an answer of 1,000. What happens?
- It works, 7,500 is less than 8,000 >> The answer needs room in the same window.
+ It is too long by 500 tokens >> 7,500 + 1,000 = 8,500. Depending on the provider you get an error, or an answer that is cut off.
- The model shortens the request by itself >> Do not count on it. You decide what is left out.
```

```build
=== task
- `cost(tokens_in, tokens_out, price_in, price_out)` returns the price in dollars. The prices are given per million tokens.
- `fit(paragraphs, count, window, answer)` returns as many whole paragraphs as fit, starting from the first. Keep `answer` tokens free. Stop at the first paragraph that does not fit.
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

## What you have now

You can say in advance what a request costs and make sure it fits. Your count will differ a little from the provider's, because they add things such as tool descriptions. That is fine for warnings and planning. When the exact number matters, ask the provider's own token counter.

All the parts of a tokenizer exist now. The remaining three lessons make it fit for real use, beginning with its biggest weakness: training is far too slow.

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
