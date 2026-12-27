---
title: Ask a person, but only when needed
stage: The parts that do the work
file: review.py
gives: People who check the doubtful tenth, not everything
prod: The share of documents that needs nobody is the **straight-through rate**. Have someone check a random 2% of the confident ones as well, or you'll never find out when the model is sure and wrong.
deep: ai-ux#Calculate whether checking pays | privacy-and-governance#Oversight that is real
---
A model gives a value and, if you ask, how sure it is. That number is often too high. So use rules as well: a missing field, a very large amount, an unknown kind. Handing over to a person at the right moment is called [[human-in-the-loop]].

```build
=== task
Return `{"route", "reasons"}`. Route is `"person"` if there is any reason, else `"automatic"`. Reasons, in this order: `unknown kind`; `missing X` for each required field; `unsure about X` for a confidence below `bar`; `large amount` if the total is over 5,000.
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

```work Marta, finance
"Two people check every invoice the AI reads. So what did we save?"
- "Nothing yet, but the AI will improve." >> It improves only if somebody learns from the checks.
+ "Let's see which ones they actually changed. If clean invoices are never corrected, those can go through, and we sample a few." >> Look at the corrections by reason. You will probably find that one supplier's layout causes half of them.
- "Remove the checks, it's 97% accurate." >> 3% of 10,000 invoices is 300 wrong payments. Which ones?
```
