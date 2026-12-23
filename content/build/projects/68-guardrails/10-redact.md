---
title: Names out, answer back in
stage: The parts that do the work
file: redaction.py
gives: A model that helps without ever seeing who it is about
prod: Rules catch mail addresses, phone numbers and card numbers. For names you need a small model as well (Presidio does both). Keep the mapping on your side, never in the prompt or the log.
deep: privacy-and-governance#Reversible masking | privacy-and-governance#Collect less
---
Support mails are full of [[pii]]: personal data that identifies somebody. The model does not need it to write a polite answer. So replace each value with a label, send that, and put the values back at the end.

```build
=== task
`mask` replaces mail addresses, phone numbers and card numbers with `[EMAIL_1]`, `[PHONE_1]`, `[CARD_1]` and returns the text and a mapping from label to value. The same value gets the same label. `unmask` puts them back.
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
