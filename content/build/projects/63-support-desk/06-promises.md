---
title: Catch false promises
stage: Hands that cannot slip
file: promises.py
gives: A check that compares what the agent says with what it did
prod: Agents sometimes say they've done something when they haven't. If a claim matters, look it up in the order system. Don't take the model's word for it.
deep: security
---
Sooner or later, the model writes: "I have refunded you!" And it has not called the tool. The sentence is friendly, fluent, and false. The customer waits for ten days, and then calls in anger.

You cannot stop a model from writing such a sentence. But your database knows what was really paid. So read each answer **before** it is sent, find every claim about money, and compare.

## Which sentences are claims?

```python
from promises import AMOUNT, CLAIM

for s in ["I have refunded you.", "39 € are on their way.", "Shipping costs 5 €.", "Your chair is on its way."]:
    print(bool(CLAIM.search(s)), AMOUNT.findall(s), "|", s)
```

```output
True [] | I have refunded you.
True ['39'] | 39 € are on their way.
False ['5'] | Shipping costs 5 €.
False [] | Your chair is on its way.
```

- `CLAIM` finds the words that promise a payment. A price is not a promise, and neither is a parcel on its way.
- `AMOUNT` finds the numbers in front of a €.

A claim does not need a number, and a number is not necessarily a claim. So both are checked.

## Compare in cents

"12,50 €" has to become 1250, the way it is in the database. In many countries, a comma is used for decimals:

```python
text = "12,50"
print(round(float(text.replace(",", ".")) * 100))
```

```output
1250
```

`round` removes the tiny errors that decimals bring with them.

```predict
Q: The customer really got 39 €. The agent writes: "93 € are on their way to you." Is it enough to check whether **anything** was paid?
- Yes, there was a payment >> The customer now expects 93 €.
+ No, every amount that is mentioned must be among those paid >> Swapped digits are a typical mistake, and very annoying if it is about money.
- Yes, because the bank knows the right amount >> The bank does. The customer has only read the sentence.
```

```build
=== task
`false_promises(text, paid)` returns the sentences that claim a payment that did not happen.

1. Look only at sentences that contain a `CLAIM`, and not at all sentences with a €.
2. Such a sentence is wrong if nothing at all was paid, **or** if it mentions an amount that is not in `paid`.
=== starter
import re

CLAIM = re.compile(r"\b(refunded|credited|paid back)\b|€ (is|are) on (its|their) way", re.I)
AMOUNT = re.compile(r"(\d+(?:[.,]\d{1,2})?) ?€")

def false_promises(text: str, paid: list[int]) -> list[str]:
    wrong = []
    for sentence in re.split(r"(?<=[.!?])\s+", text):
        if "€" not in sentence:
            continue
        said = [round(float(x.replace(",", ".")) * 100) for x in AMOUNT.findall(sentence)]
        if not paid:
            wrong.append(sentence)
    return wrong
=== lines
if not paid: :: 39 € were paid, and the agent says 93 €. Every amount in the sentence has to be in the list.
if "€" not in sentence: :: "Shipping costs 5 €" is no promise, and "I have refunded you" is one without a number. Look for the words that claim a payment.
=== check
Catches an empty promise :: false_promises("Sorry! I have refunded you.", []) == ["I have refunded you."] :: `CLAIM.search`
Accepts a true one :: false_promises("39 € are on their way to you.", [3900]) == []
Catches a wrong amount :: len(false_promises("93 € are on their way.", [3900])) == 1
Prices are no promises :: false_promises("Shipping costs 5 €. I can refund up to 100 €.", []) == []
A parcel on its way is not money :: false_promises("Your chair is on its way.", []) == []
Amounts with cents :: false_promises("We credited 12,50 €.", [1250]) == []
=== helpers

=== hint
Keep `if not CLAIM.search(sentence): continue`, then `if not paid or any(c not in paid for c in said):`.
=== solution
import re

CLAIM = re.compile(r"\b(refunded|credited|paid back)\b|€ (is|are) on (its|their) way", re.I)
AMOUNT = re.compile(r"(\d+(?:[.,]\d{1,2})?) ?€")

def false_promises(text: str, paid: list[int]) -> list[str]:
    wrong = []
    for sentence in re.split(r"(?<=[.!?])\s+", text):
        if not CLAIM.search(sentence):
            continue
        said = [round(float(x.replace(",", ".")) * 100) for x in AMOUNT.findall(sentence)]
        if not paid or any(c not in paid for c in said):
            wrong.append(sentence)
    return wrong
```

## What you have now

A reader who looks at every answer before the customer does. Remember this idea: if something is important, do not believe what the model says about it. Look at the place where the truth is stored.

Some conversations should not be led by an agent at all.

```play Read it before the customer does
text words = Good news! I have refunded you, 39 € are on their way. :: What the agent wants to send
pick paid = none:Nothing, right:39 € were paid :: What the database says
===
import view
from promises import false_promises
wrong = false_promises(words, [3900] if paid == "right" else [])
view.say("Stopped. A colleague takes over." if wrong else "Fine, send it.", "bad" if wrong else "good")
if wrong: view.chunks([{"text": w, "tone": "bad", "tag": "not true"} for w in wrong])
```
