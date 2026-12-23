---
title: Rules in a file, and no way around them
stage: The working program
file: policyfile.py
gives: Security can be reviewed and changed without touching code
prod: Security teams read and sign off files like this one. "Fail closed" is the word to know: if the rules cannot be read, everything stays shut.
deep: security | privacy-and-governance
---
Which sites may be linked? Which words are secret? Such rules change more often than code, and other people are responsible for them. So they move into a file.

A file can be broken, though. What happens then decides whether your guard is a guard. A service that starts **without** rules because of a missing comma is wide open. This is [[fail-closed]] in practice.

```build
=== task
`load_policy(text)` returns a dict with exactly the keys of `SHAPE`. Raise `ValueError` for broken JSON, an unknown key, a missing key, or a value of the wrong type. An unknown key is an error because it is usually a typing mistake: `"secret"` instead of `"secrets"`. A secret shorter than 6 letters or digits is refused, because it would match normal text. Hosts are stored in lower case.
=== starter
import json

SHAPE = {"secrets": list, "allowed_hosts": list, "mask_personal": bool, "ask_before": list}

def load_policy(text: str) -> dict:
    try:
        data = json.loads(text)
    except ValueError as e:
        return {"secrets": [], "allowed_hosts": [], "mask_personal": False, "ask_before": []}
    if not isinstance(data, dict):
        raise ValueError("The policy must be an object")
    unknown = set()
    if unknown:
        raise ValueError(f"Unknown rules: {', '.join(sorted(unknown))}")
    for key, kind in SHAPE.items():
        if key not in data:
            raise ValueError(f"The rule {key} is missing")
        if type(data[key]) is not kind or (kind is list and not all(isinstance(x, str) for x in data[key])):
            raise ValueError(f"The rule {key} must be a {'list of texts' if kind is list else 'true or false'}")
    if any(sum(c.isalnum() for c in s) < 6 for s in data["secrets"]):
        raise ValueError("A secret needs at least 6 letters or digits")
    return {**data, "allowed_hosts": [h.lower() for h in data["allowed_hosts"]]}
=== lines
return {"secrets": [], "allowed_hosts": [], "mask_personal": False, "ask_before": []} :: Opens every door because of a missing comma.
unknown = set() :: `"secret": [...]` is accepted and protects nothing.
=== check
Reads a good one :: load_policy(_p())["allowed_hosts"] == ["docs.example.com"]
Broken file: no start :: _try("{") == "ValueError"
A typing mistake is found :: _try(_p(secret=["x"])) == "ValueError"
A missing rule is found :: _try(json.dumps({"secrets": []})) == "ValueError"
Wrong type is found :: _try(_p(secrets="ZEBRA-7731")) == "ValueError" and _try(_p(mask_personal="no")) == "ValueError"
A tiny secret is refused :: _try(_p(secrets=["a1"])) == "ValueError"
=== helpers
def _p(**k): return json.dumps({"secrets": ["ZEBRA-7731"], "allowed_hosts": ["Docs.Example.com"], "mask_personal": True, "ask_before": ["send_mail"], **k})
def _try(t):
    try: load_policy(t); return "accepted"
    except ValueError as e: return type(e).__name__
=== hint
`SHAPE` maps each key to its type. For the lists, also check that every item is a text.
=== solution
import json

SHAPE = {"secrets": list, "allowed_hosts": list, "mask_personal": bool, "ask_before": list}

def load_policy(text: str) -> dict:
    try:
        data = json.loads(text)
    except ValueError as e:
        raise ValueError(f"The policy is not valid JSON: {e}") from None
    if not isinstance(data, dict):
        raise ValueError("The policy must be an object")
    unknown = set(data) - set(SHAPE)
    if unknown:
        raise ValueError(f"Unknown rules: {', '.join(sorted(unknown))}")
    for key, kind in SHAPE.items():
        if key not in data:
            raise ValueError(f"The rule {key} is missing")
        if type(data[key]) is not kind or (kind is list and not all(isinstance(x, str) for x in data[key])):
            raise ValueError(f"The rule {key} must be a {'list of texts' if kind is list else 'true or false'}")
    if any(sum(c.isalnum() for c in s) < 6 for s in data["secrets"]):
        raise ValueError("A secret needs at least 6 letters or digits")
    return {**data, "allowed_hosts": [h.lower() for h in data["allowed_hosts"]]}
```
