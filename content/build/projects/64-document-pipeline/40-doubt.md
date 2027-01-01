---
title: When in doubt, ask a person
stage: The parts that do the work
file: review.py
gives: People who check the doubtful tenth, not everything
prod: The share of documents that needs nobody is the **straight-through rate**. Have someone check a random 2% of the confident ones as well, or you'll never find out when the model is sure and wrong.
deep: ai-ux#Calculate whether checking pays | privacy-and-governance#Oversight that is real
---
An invoice for 120 € from a supplier you know, clearly readable: nobody needs to look at it. An invoice for 9,800 €, or one whose sender is a smudge: somebody should. If people check **everything**, you save nothing. If nobody checks anything, mistakes get into the books. The skill is in telling the two apart. This is called [[human-in-the-loop]].

## The model says how sure it is

For each field, the reader returns two things: the value, and a number from 0 to 1.

```python
from mailroom import PAGES, read_fields

print(read_fields("invoice", PAGES[0]))
print(read_fields("invoice", PAGES[4]))
```

```output
{'from': ('Ada Ltd', 0.97), 'total': ('120.00', 0.97)}
{'from': ('???', 0.3), 'total': ('55.00', 0.97)}
```

In the second, the sender is unreadable, and the confidence is low. But do not rely on it alone, because models are often too sure of themselves. So add rules that do not depend on it: a field is missing, the amount is large, the kind is unknown.

## Give reasons

"Please check" makes a person read the whole document. "Unsure about the sender" takes five seconds. So collect reasons in a list. If it is empty, everything is clear:

```python
fields = {"from": ("???", 0.3)}
reasons = [f"missing {f}" for f in ["from", "total"] if f not in fields]
reasons += [f"unsure about {f}" for f, (value, sure) in fields.items() if sure < 0.8]
print(reasons, "->", "person" if reasons else "automatic")
```

```output
['missing total', 'unsure about from'] -> person
```

## What happens with nothing?

This question belongs to every check. The starter takes the lowest confidence of all fields. With no fields at all, that is:

```python
print(min([], default=1.0))
```

```output
1.0
```

"Completely sure", says the program about a photo of a cat, and pays.

```predict
Q: The model reads "about ten" as the total of an invoice, with a confidence of 0.97. What should happen?
- Go through, since it is very sure >> Sure of what? This is not an amount.
+ To a person, because it cannot be turned into a number >> A wrong value with high confidence is the most dangerous kind. Checks in code find at least the obvious ones.
- Crash, because `float` fails >> Then the night is over because of one invoice.
```

```build
=== task
`decide(kind, fields, bar)` returns `{"route", "reasons"}`. Collect the reasons in this order:

1. `unknown kind`, if the kind is not in `REQUIRED`.
2. `missing X` for each required field that is not there.
3. `unsure about X` for each field whose confidence is below `bar`.
4. `large amount` if the `total` is above 5,000. Remove commas first. If it is not a number, add `unsure about total`, unless that is already there.

The route is `"person"` if there is a reason, and otherwise `"automatic"`.
=== starter
REQUIRED = {"invoice": ["from", "total"], "contract": ["start"]}

def decide(kind: str, fields: dict[str, tuple[str, float]], bar: float = 0.8) -> dict:
    sure = min((c for _, c in fields.values()), default=1.0)
    return {"route": "automatic" if sure >= bar else "person", "reasons": []}
=== lines
default=1.0 :: No fields at all counts as perfectly sure. The cat photo is paid automatically. Look out for what happens with **nothing**, in every check you write.
"reasons": [] :: "Please check" makes a person read everything. "Unsure about the sender" takes five seconds. The reasons are also your list of what to improve first.
=== check
A clean one goes through :: decide("invoice", {"from": ("Ada", .97), "total": ("120.00", .97)}) == {"route": "automatic", "reasons": []}
Unknown goes to a person :: decide("unknown", {}) == {"route": "person", "reasons": ["unknown kind"]}
Names what is missing :: decide("invoice", {"from": ("Ada", .97)})["reasons"] == ["missing total"]
Names what is unsure :: decide("invoice", {"from": ("???", .3), "total": ("55.00", .97)})["reasons"] == ["unsure about from"]
Large amounts :: decide("invoice", {"from": ("Chen", .97), "total": ("9,800.00", .97)})["reasons"] == ["large amount"]
A strange total does not crash :: decide("invoice", {"from": ("Chen", .97), "total": ("about ten", .97)})["route"] == "person" :: Not a number? Then `unsure about total`.
=== hint
Convert the total with `float(value.replace(",", ""))` in `try`. On `ValueError`, add `unsure about total` if it is not there yet.
=== solution
REQUIRED = {"invoice": ["from", "total"], "contract": ["start"]}

def decide(kind: str, fields: dict[str, tuple[str, float]], bar: float = 0.8) -> dict:
    reasons = [] if kind in REQUIRED else ["unknown kind"]
    reasons += [f"missing {f}" for f in REQUIRED.get(kind, []) if f not in fields]
    reasons += [f"unsure about {f}" for f, (_, c) in fields.items() if c < bar]
    if "total" in fields:
        try:
            if float(fields["total"][0].replace(",", "")) > 5000:
                reasons.append("large amount")
        except ValueError:
            if "unsure about total" not in reasons:
                reasons.append("unsure about total")
    return {"route": "person" if reasons else "automatic", "reasons": reasons}
```

## What you have now

People see the doubtful tenth, and with a reason. The rest goes through. But have a random 2% of the clear ones checked as well. Otherwise you will never learn when the model is sure **and** wrong.

These are all the parts of the night shift. In the second stage, they become a program.

```work Marta, finance
"Two people check every invoice the AI reads. So what did we save?"
- "Nothing yet, but the AI will improve." >> It improves only if somebody learns from the checks.
+ "Let's see which ones they actually changed. If clean invoices are never corrected, those can go through, and we sample a few." >> Look at the corrections by reason. You will probably find that one supplier's layout causes half of them.
- "Remove the checks, it's 97% accurate." >> 3% of 10,000 invoices is 300 wrong payments. Which ones?
```
