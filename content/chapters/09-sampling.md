---
title: How a model picks its next word
part: Foundations
minutes: 13
summary: Temperature, top-p, stopping and why the same prompt gives different answers.
book: 2:88-111
terms: sampling temperature top-k top-p logits probability inconsistency hallucination
---
You ask a model the same question twice and get two different answers. Nothing has changed: not the prompt, not the model, not the weights. That is not a fault. At the very end, after all the calculation from the last chapters, there is a roll of the dice. This chapter is about the dice, and how you load them.

After this chapter you can:

- follow the path from raw scores to one chosen token
- set temperature and top-p on purpose, and know when to leave them alone
- explain why models make things up, and why temperature 0 still varies
- decide when asking several times is worth the money

You need softmax from [the maths chapter](#/c/maths-you-use). The program there and the one here do the same thing.

## One token at a time

When you watch a language model write a smooth paragraph, it is easy to imagine it drafting an outline in its head and then typing it out. Mechanically, something much simpler is happening: on every single step, the model assigns a probability to every token in its vocabulary, picks one token from that list, appends it to the sequence, and runs the whole prediction again. A 500-token answer is 500 separate draws in a row, with no backspace key.

How you pick from that probability list (called **sampling**) has a huge effect on how the model behaves. Always grabbing the single highest-scoring token sounds sensible, yet it often produces stiff, repetitive prose; sampling too loosely lets bizarre words sneak in and derail the rest of the sentence. There are two common ways to steer it. **Temperature** makes the likely tokens still more likely, or gives the others a better chance. **Top-p** cuts off the tail: it keeps the most likely tokens until their chances add up to, say, 90%, and throws the rest away. Move both in the lab, and watch what happens to the unlikely words:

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

## From scores to a token, step by step

Putting all the pieces together makes the whole pipeline transparent: start from raw logits, divide by temperature, apply softmax, optionally trim with top-k and top-p, renormalise what remains, and roll the dice. The program below does this for five possible words after "The invoice is…", and draws a thousand times with each of four settings. Which setting will choose "purple" most often?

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

Notice what happens at `temperature=1.8`: `"purple"`, a token the model knew was absurd, gets picked 15 times out of a thousand, five times as often as with the default. In a brainstorming tool that might be amusing; in a medical or financial extraction it is dangerous, and the danger compounds, because *every following token is conditioned on that mistake*. Once the model emits a wrong number or invented fact, its next tokens dutifully write a polished, confident justification for its own accident.

One practical discipline when tuning: adjust temperature **or** top-p, not both at once. Because they both tighten or loosen the tail of the distribution, moving two knobs together makes it impossible to tell which change actually helped.

```note contexttrace Logits to sampled words in three small modules
In **Language model**, the full decoding pipeline lives across three tiny, testable files. `softmax.py` (`softmax`) subtracts the maximum logit for numerical stability, divides by `temperature` (switching to a one-hot argmax when `temperature == 0`), and normalises probabilities. `nucleus.py` (`top_p`) sorts candidates highest-first, keeps the smallest prefix reaching cumulative mass `p`, and rescales the survivors. `generate.py` (`write`) chains both steps inside a bounded token loop, drawing each next word from `rng.choices` until hitting `.` or `limit`.
```

## The controls

You have now seen each step of the draw. The settings of an API change exactly these steps: temperature and top-p reshape the list, and the last two in the table decide when to stop. Read the third column first, because it tells you which setting to reach for:

Most model APIs expose a small set of sampling parameters that reshape the token list before a token is drawn, or tell the server when to stop drawing altogether. Knowing which knob does what prevents a lot of Cargo-Cult parameter copying.

| Control | What it does | Use it for |
|---|---|---|
| Temperature | Flattens or sharpens all probabilities | Low for extraction, higher for ideas |
| Top-k | Keeps the k most likely tokens | Rarely needed today |
| Top-p | Keeps the likeliest tokens up to a total | Cutting off the strange tail |
| Max tokens | Hard stop | Controlling cost. Can cut an answer in half |
| Stop sequences | Stop when a string appears | Structured or multi-part text |

```note dated Not every model has these
Several current reasoning models have removed `temperature`, `top_p`, and `top_k` altogether and will reject API requests that send them. With those models, you steer behaviour through clear instructions and a reasoning effort setting instead. Always check the documentation for the exact model you are calling before copying parameters from an older tutorial.
```

```note pitfall Stale sampling flags break upgrades; high temperature corrupts IDs
Hardcoding `temperature=0, top_p=0.9` in a shared wrapper works until you swap in a reasoning model that rejects those parameters with HTTP `400`, breaking every caller on deploy. Going the other way is quieter and worse: leaving `temperature=1.0` on a structured extraction or SQL generator lets rare tail tokens slip into invoice numbers and filter values, silently corrupting downstream records at 0.5–2% of calls with zero parse errors.
```

## Same prompt, different answers

A common surprise for engineers coming from traditional backend work is discovering that `temperature=0` does not guarantee identical outputs across runs. Even when you ask the server to always pick the single top token, requests share GPU batches with other customers, parallel floating-point additions round slightly differently depending on batch shape, and providers silently roll out kernel and serving updates underneath the same model name.

Rather than fighting non-determinism, design your system to stay calm around it:

- **Evaluate across multiple runs**, or large enough test sets, instead of treating a single lucky pass as proof.
- **Store the exact output you showed the user.** If a customer disputes an answer next week, you cannot reliably regenerate it from the same prompt.
- **Assert on meaning or structure, never exact wording.** Checking parsed JSON fields, citations, or rubric criteria survives harmless phrasing changes.

## Why zero is not deterministic

If you have ever wondered *why* greedy decoding (`temperature=0`) can still drift, the culprit is humble floating-point arithmetic. In IEEE floating-point maths, `(a + b) + c` is not always bit-for-bit identical to `a + (b + c)`. Production inference servers pack your request into dynamic batches alongside whoever else called the API in the same millisecond, which changes the parallel reduction order inside GPU matrix multiplications.

Usually those tiny rounding differences vanish completely. Every so often, though, two candidate tokens sit nearly tied at the top of the logits, and a difference in the sixth decimal place tips the tie the other way. Once one token diverges, every subsequent token conditions on a different prefix and the two replies drift apart. Some APIs offer a `seed` parameter to cut down variation, yet providers explicitly describe it as best-effort rather than a strict guarantee.

The engineering takeaway is liberating: stop trying to force the model to be a pure function, and build repeatability at the *system* layer instead: cache by input when appropriate, persist every shown output, and write tests that check correctness rather than identical prose.

## Why models make things up

Rounding explains why answers vary. The dice also explain something more serious.

Hallucination is not a mysterious glitch bolted onto the side of language models; it is a direct consequence of how sampling works. At every step, softmax produces a valid probability distribution across the entire vocabulary, and sampling *must* pick something. Even when the model has no idea what your company's refund deadline is, some plausible-sounding number still ends up with the highest score.

Nothing inside the sampling loop tags one token as "verified fact" and another as "fluent guess." Worse, once a guessed word lands in the output, it looks identical to true context to every later step. That is why reducing fabrication is a systems job: grounding the prompt in real retrieved passages, requiring citations, and explicitly rewarding the model for saying "I don't know" when evidence is missing.

## Small chances, many rounds

Even when each individual token step looks super reliable, long generations compound risk. Suppose every token in a 500-token response has just a `0.1%` chance of being a harmful slip: a wrong digit, a broken link, or a subtle misstatement. The probability that all 500 draws come through spotless is `0.999⁵⁰⁰`, which is only about 61%.

Every extra paragraph you ask a model to write is another few hundred rolls of the dice. Whenever accuracy matters more than prose (classification, routing, extraction, or tool arguments), ask for short, crisp, structured outputs so you expose yourself to fewer rounds.

## Log-probabilities as a signal

Some providers let you request the **log-probability** of every chosen token alongside the text. That peeks inside the sampling step and shows you whether the model chose a token decisively (`0.98`) or flipped a coin between two options (`0.52` vs `0.48`). Three uses genuinely pay off in production:

- **Classification:** ask for a single-word label and compare the chosen label's probability against the runner-up. That gives a far cleaner confidence score than asking the model to rate its own confidence from 1 to 10, though you should still calibrate thresholds on labelled data.
- **Extraction:** a sudden dip in probability on a single digit inside an invoice amount or account number is an inexpensive trigger to flag the row for human review.
- **Finding weak spots:** sort a batch of production answers by their lowest-probability token and read the bottom twenty. Ambiguous rules and messy inputs jump straight to the top.

Do not mistake log-probabilities for a truth detector, though. A model can assign `0.99` probability to a widespread misconception or a fabricated date that fits a familiar pattern. Log-probability measures *how predictable the next token looks*, not whether a claim is true in the real world, and not every API exposes it.

## Several samples instead of one

A single answer may be unlucky. If that worries you, ask more than once.

Because sampling is random, you do not have to bet everything on a single roll. When a task has high stakes and latency permits, you can spend extra compute to draw several independent samples and combine them:

- **Majority vote (self-consistency).** Ask five times at a non-zero temperature and take the most frequent final answer. This helps noticeably on maths, logic, and tricky classification, though it costs five times as much. Often a single call to a stronger model or a higher reasoning effort is better value.
- **Best of n.** Generate several candidates and let a deterministic checker pick the winner. This shines whenever verification is cheap and exact, such as generating code and keeping the candidate that passes the unit test suite.
- **Disagreement as a warning.** If five samples of an invoice extraction return three different totals, do not guess. Route that document to a person. Agreement does not guarantee truth, but disagreement is a loud, reliable smoke alarm.

Before you build a majority vote, check whether it helps. The program calculates how often the majority is right, for models that are right 40%, 55%, 70% and 90% of the time. Does voting help in all four cases?

```python run When does voting help?
from math import comb
def vote(p, n):    # chance that the majority of n independent tries is right
    return sum(comb(n, k) * p**k * (1 - p)**(n - k) for k in range(n // 2 + 1, n + 1))
for p in (0.4, 0.55, 0.7, 0.9):
    print(f"one try {p:.0%}  best of 5 {vote(p, 5):.0%}  best of 11 {vote(p, 11):.0%}")
```

Look closely at that top row: when a single attempt is right less than half the time, majority voting actually makes accuracy *worse*, because it faithfully amplifies the model's favourite wrong answer. Remember too that real samples from the same model are never truly independent: they share the same training blind spots and prompt misunderstandings, so real-world gains are always smaller than the clean binomial table predicts.

```note production Multi-sample voting vs stronger models and verifiers
In production, running 5 parallel samples of a cheap model for majority vote rarely beats one call to a stronger model or a higher reasoning effort once you count tokens and tail latency. Save multi-sampling for two concrete niches: best-of-n when a deterministic verifier can pick the winner cheaply (unit tests, compilers, SQL syntax checks), and high-stakes extractions (invoices, medical codes) where disagreement across two or three samples cleanly routes the item to a human reviewer.
```

## What to remember

- A model writes one token at a time, drawn by chance from a list of probabilities.
- Low temperature for facts and formats, higher for ideas. Change temperature or top-p, not both.
- The dice always give an answer, also when the model knows nothing. That is why it makes things up.
- Temperature 0 is steadier, but no guarantee. Test for meaning, and store what you showed the user.
- Short answers have fewer chances to go wrong. Voting helps only if a single try is usually right.

This completes the foundations: you know what a model is, how it was made, and how it writes. From [the next chapter](#/c/model-apis) on, you use one. To write a sampler of your own, build [a tiny language model](#/b/language-model).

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
