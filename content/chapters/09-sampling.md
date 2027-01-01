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

When a model writes a good text, it looks as if it had a plan in its head. What really happens is much simpler. It gives every token a chance, picks one, adds it to the text, and begins again. An answer with 500 tokens is made by picking 500 times. And it can never go back and delete something.

How it picks makes a big difference. This is called **sampling**. If it always takes the most likely token, the text gets stiff and repeats itself. If it chooses too freely, strange words slip in. There are two common ways to adjust it:

- **Temperature** makes the likely tokens even more likely, or gives the others a better chance.
- **Top-p** cuts off the end of the list. It keeps the best tokens until they add up to, for example, 90%, and throws out the rest.

Move both in the lab, and watch the unlikely words:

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

Look at `temperature=1.8`. The word `"purple"` makes no sense here, and the model knows it. Still, it is picked 15 times out of 1,000, five times as often as with the default. If you are collecting ideas, that may be funny. If it is about medicine or money, it is dangerous.

And it gets worse, because **the model goes on from its own mistake**. Once there is a wrong number in the text, it writes a convincing explanation for it.

One practical discipline when tuning: adjust temperature **or** top-p, not both at once. Because they both tighten or loosen the tail of the distribution, moving two knobs together makes it impossible to tell which change actually helped.

```note contexttrace Where you will build this
In **Language model**, three small files do what you have just read. `softmax.py` turns points into percentages, and uses the temperature. `nucleus.py` throws out the unlikely words. `generate.py` picks one, adds it, and begins again, until the sentence is finished.
```

## The controls

You have now seen each step of the draw. The settings of an API change exactly these steps: temperature and top-p reshape the list, and the last two in the table decide when to stop. Read the third column first, because it tells you which setting to reach for:

Most providers give you a few settings for this. Some change the list before a token is picked. Others say when to stop. If you know what each one does, you don't have to copy them from somewhere without understanding them.

| Control | What it does | Use it for |
|---|---|---|
| Temperature | Flattens or sharpens all probabilities | Low for extraction, higher for ideas |
| Top-k | Keeps the k most likely tokens | Rarely needed today |
| Top-p | Keeps the likeliest tokens up to a total | Cutting off the strange tail |
| Max tokens | Hard stop | Controlling cost. Can cut an answer in half |
| Stop sequences | Stop when a string appears | Structured or multi-part text |

```note dated Not every model has these dials
Some newer models that think first no longer have `temperature` and `top_p`. If you send them anyway, you get an error. With those models, you say what you want in the prompt, and choose how much they should think. So check the page for your model before you copy settings from an old tutorial.
```

```note pitfall Two mistakes with these dials
**Old settings in a new model.** You have `temperature=0` in your code, and change to a model that doesn't know it. Suddenly, every request fails.

**Too much chance where you need exactness.** With `temperature=1.0`, a model that copies invoice numbers now and then picks a wrong digit. There is no error message. You have a wrong number in your books, perhaps in one case out of 100. So use 0 for such tasks.
```

## Same prompt, different answers

Many people are surprised by this: even with `temperature=0`, you don't always get the same answer. The model always takes the most likely token. But it shares its computer with others, and the tiny rounding in the calculations comes out a little differently each time. And now and then, the provider changes something without telling you.

Don't fight it. Build your system so that it doesn't matter:

- **Test several times**, or with many questions. One lucky try proves nothing.
- **Store the exact output you showed the user.** If a customer disputes an answer next week, you cannot reliably regenerate it from the same prompt.
- **Assert on meaning or structure, never exact wording.** Checking parsed JSON fields, citations, or rubric criteria survives harmless phrasing changes.

## Why zero is not deterministic

Do you want to know why? Computers round. So `(a + b) + c` isn't always **exactly** the same as `a + (b + c)`. To save time, the server works on your request together with others that arrive at the same moment. So the numbers are added in a different order each time, and the last digits come out differently.

Usually, nobody notices. But sometimes two tokens are almost equally likely. Then the last digit decides, and the other one wins. From there on, the two answers go different ways, because each new token depends on the ones before. Some providers have a setting called `seed`. It helps a little, but nobody promises that it always works.

So don't try to get exactly the same answer each time. Do this instead: if you need an answer again, save it. Save everything that you have shown to somebody. And in your tests, check if an answer is **right**, and not if it is worded in the same way.

## Why models make things up

Rounding explains why answers vary. The dice also explain something more serious.

Sometimes a model makes something up. This is called a **hallucination**. It isn't a strange defect. It follows from how the model works. At each step, it **has to** pick a token. Even if it has no idea when your company's deadline is, some date is still the most likely one. So it writes that down.

There is no mark that says "I know this" or "I am guessing". And once the guess is in the text, the model treats it as if it were true. So you have to help from the outside. Give it real texts to read. Ask where each statement comes from. And tell it clearly that "I don't know" is a good answer.

## Small chances, many rounds

Even when each individual token step looks super reliable, long generations compound risk. Suppose every token in a 500-token response has just a `0.1%` chance of being a harmful slip: a wrong digit, a broken link, or a subtle misstatement. The probability that all 500 draws come through spotless is `0.999⁵⁰⁰`, which is only about 61%.

Each further paragraph means a few hundred more picks, and each can go wrong. So if it is about being exact, ask for short, clear answers.

## Log-probabilities as a signal

With some providers, you can see how likely each chosen token was. This is called a **log-probability**. So you can see if the model was sure (`0.98`), or if it nearly tossed a coin (`0.52` against `0.48`). That is useful in three cases:

- **Sorting.** Ask for a single word, and compare its chance with that of the second best. That tells you much more than asking the model, "How sure are you, from 1 to 10?" But try out with your own examples from which number on you can trust it.
- **Reading something off.** If the model was unsure about one digit in an amount, let a person look at it.
- **Finding weak spots:** sort a batch of production answers by their lowest-probability token and read the bottom twenty. Ambiguous rules and messy inputs jump straight to the top.

But be careful. This number doesn't say that something is **true**. It only says that the word fits well. Many people believe the same wrong thing, and then the model is 99% sure of it as well. And not every provider shows you these numbers.

## Several samples instead of one

A single answer may be unlucky. If that worries you, ask more than once.

If the answer depends on chance, you can also ask several times. That costs more, but it can be worth it if it is important and there is time:

- **Let them vote.** Ask five times, and take the most common answer. It helps with maths and logic puzzles, and costs five times as much. Often it is better to ask a stronger model once.
- **Take the best.** Let it make several suggestions, and let a program check which one works. This is great for code: you keep the one that passes the tests.
- **Disagreement as a warning.** If five samples of an invoice extraction return three different totals, do not guess. Route that document to a person. Agreement does not guarantee truth, but disagreement is a loud, reliable smoke alarm.

Before you build a majority vote, check whether it helps. The program calculates how often the majority is right, for models that are right 40%, 55%, 70% and 90% of the time. Does voting help in all four cases?

```python run When does voting help?
from math import comb
def vote(p, n):    # chance that the majority of n independent tries is right
    return sum(comb(n, k) * p**k * (1 - p)**(n - k) for k in range(n // 2 + 1, n + 1))
for p in (0.4, 0.55, 0.7, 0.9):
    print(f"one try {p:.0%}  best of 5 {vote(p, 5):.0%}  best of 11 {vote(p, 11):.0%}")
```

Look at the top row. If a single answer is right less than half the time, voting makes it **worse**, because then the most common answer is the wrong one. And in real life, it helps less than in this table. The answers all come from the same model, so they often share the same mistakes.

```note production Asking five times is rarely the best way
You could ask a cheap model five times and take the most common answer. But one question to a better model is usually cheaper, and faster too. Asking several times is worth it in two cases:

- You can check at once which answer works. With code, for example, you just run the tests.
- It is very important. If two answers differ, a person should have a look.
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
> A low temperature makes the answers more alike, but guarantees nothing. To be sure of the form, use [structured output](#/c/structured-output).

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
