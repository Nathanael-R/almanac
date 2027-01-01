---
title: Mask personal data before the model sees it
stage: The parts that do the work
file: redaction.py
gives: A model that helps without ever seeing who it is about
prod: Patterns work well for emails, phone numbers and credit cards. Names are harder, so tools like Microsoft Presidio add a small language model for them. Keep the lookup table on your server, and don't log it or send it to the model.
deep: privacy-and-governance#Reversible masking | privacy-and-governance#Collect less
---
A customer writes: "I am ada@example.com, my card is 4111 1111 1111 1111, please refund me." A model should write a friendly answer. Does it need the card number for that? No. But as soon as you send the text, the number is with another company, and perhaps in its logs.

Data that identifies a person is called [[pii]]. The best protection is not to give it away in the first place.

## Replace, and put back

So before sending, each value is replaced by a label. The model works with the labels. In its answer, you put the real values back:

```python
from redaction import mask, unmask

text, found = mask("I am ada@example.com. Please write to ada@example.com or call +47 912 34 567.")
print(text)
print(found)
print(unmask("I have written to [EMAIL_1].", found))
```

```output
I am [EMAIL_1]. Please write to [EMAIL_1] or call [PHONE_1].
{'[EMAIL_1]': 'ada@example.com', '[PHONE_1]': '+47 912 34 567'}
I have written to ada@example.com.
```

The table `found` stays on your server. The model never sees it.

## Why the numbers?

If two people occur in a text, both would be `[EMAIL]`. The model could not tell them apart, and you would not know which one to put back. So each different value gets its own number, and the same value always the same one.

`re.sub` can do this, because it accepts a function instead of a fixed text. It is called for each match, and returns the replacement:

```python
import re

labels = {}
def swap(m):
    if m.group() not in labels:
        labels[m.group()] = f"[NUM_{len(labels) + 1}]"
    return labels[m.group()]

print(re.sub(r"\d+", swap, "7 and 12 and 7"))
print(labels)
```

```output
[NUM_1] and [NUM_2] and [NUM_1]
{'7': '[NUM_1]', '12': '[NUM_2]'}
```

```predict
Q: A card number is a long row of digits. So is a phone number. In which order do you look for them?
- It does not matter >> The first one takes what it finds. What is left for the second?
+ The card first, because its pattern is more special >> Otherwise a part of the card number is taken for a phone number. In general: the more exact pattern goes first.
- The phone first, because it is more frequent >> How often something occurs is not important here.
```

```build
=== task
`mask` replaces everything with the same label at the moment, and forgets the values.

1. Use a function in `re.sub` that gives each different value a number of its own, counted separately for each kind: `[EMAIL_1]`, `[EMAIL_2]`, `[CARD_1]`.
2. Return the text and a dictionary from label to value.
3. `unmask` puts the values back.
=== starter
import re

KINDS = [("EMAIL", r"[\w.+-]+@[\w-]+\.[\w.-]*\w"), ("CARD", r"(?<!\+)\b\d(?:[ -]?\d){12,15}\b"), ("PHONE", r"\+?\d(?:[ -]?\d){7,12}\b")]

def mask(text: str) -> tuple[str, dict[str, str]]:
    for kind, pattern in KINDS:
        text = re.sub(pattern, f"[{kind}]", text)
    return text, {}

def unmask(text: str, found: dict[str, str]) -> str:
    return text
=== lines
KINDS = :: Order matters: a card number also looks like a long phone number. Test the more special pattern first. `(?<!\+)` means "no plus before it", because a plus says phone.
f"[{kind}]" :: Ada's and Bayo's addresses both become `[EMAIL]`. The model can no longer tell them apart, and neither can you when putting them back. `re.sub` also takes a function, called for each match, which can give out numbers.
=== check
Hides the values :: "ada@example.com" not in mask(_T)[0] and "4111" not in mask(_T)[0]
Numbers them :: mask(_T)[0] == "Mail [EMAIL_1] or [EMAIL_2], card [CARD_1], call [PHONE_1]. Again: [EMAIL_1]"
There and back :: unmask(*mask(_T)) == _T
More than nine work :: unmask("[EMAIL_1] [EMAIL_10]", {"[EMAIL_1]": "a", "[EMAIL_10]": "b"}) == "a b"
Leaves normal numbers :: mask("Order 1234 from 2026")[0] == "Order 1234 from 2026"
=== helpers
_T = "Mail ada@example.com or bo@x.org, card 4111 1111 1111 1111, call +234 801 234 5678. Again: ada@example.com"
=== hint
Keep `labels = {}` from value to label. In the function: `labels.setdefault(value, f"[{kind}_{n}]")`, where `n` counts the labels of this kind so far, plus 1.
=== solution
import re

KINDS = [("EMAIL", r"[\w.+-]+@[\w-]+\.[\w.-]*\w"), ("CARD", r"(?<!\+)\b\d(?:[ -]?\d){12,15}\b"), ("PHONE", r"\+?\d(?:[ -]?\d){7,12}\b")]

def mask(text: str) -> tuple[str, dict[str, str]]:
    labels = {}
    for kind, pattern in KINDS:
        def swap(m, kind=kind):
            if m.group() not in labels:
                n = sum(l.startswith(f"[{kind}_") for l in labels.values()) + 1
                labels[m.group()] = f"[{kind}_{n}]"
            return labels[m.group()]
        text = re.sub(pattern, swap, text)
    return text, {label: value for value, label in labels.items()}

def unmask(text: str, found: dict[str, str]) -> str:
    for label, value in found.items():
        text = text.replace(label, value)
    return text
```

## What you have now

A model that can help without knowing whom. Patterns work well for things with a fixed form. Names are more difficult, and for them there are special small models.

What goes in is clean. Now look at what comes out.

```play Try your own text
text text = Hi, I'm Ada (ada@example.com, +234 801 234 5678). My card 4111 1111 1111 1111 was charged twice. :: A support mail
===
from redaction import mask
import view
t, found = mask(text)
view.message("What the model sees", t)
view.table(["Label", "Value, kept by you"], [[a, b] for a, b in found.items()])
view.say("Still visible: the name. Rules cannot know that Ada is a person.")
```
