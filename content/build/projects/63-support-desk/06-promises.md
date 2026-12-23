---
title: Catch false promises
stage: Hands that cannot slip
file: promises.py
gives: A check that compares what the agent says with what it did
prod: Agents report success that never happened, in support as in coding. Compare every claim that matters with the system of record, never with the model's own words.
deep: security
---
Sooner or later the model writes *"I have refunded you!"* without having called the tool. The sentence is fluent, friendly and false. The customer waits ten days, then calls in anger.

You cannot stop a model from writing it. But your database knows what was paid. So read the answer before it is sent, find every claim about money, and compare.

```build
=== task
`false_promises(text, paid)` returns the sentences that claim a payment which did not happen. `paid` is the list of amounts in cents that were really paid to this customer. A claim without an amount is fine if anything was paid at all.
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
