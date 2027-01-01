---
title: Rules in a file, and closed when in doubt
stage: The working program
file: policyfile.py
gives: Security can be reviewed and changed without touching code
prod: A security team would read this file and sign it off. "Fail closed" means that if the rules can't be read, nothing gets through.
deep: security | privacy-and-governance
---
Which sites may be linked? Which words are secret? For which tools must a person be asked? These rules change more often than the code, and other people are responsible for them. So they move into a file. Then the security department can read and approve them without knowing Python.

But a file can be broken. Somebody forgets a comma. What happens then?

```predict
Q: The file with the rules cannot be read. What should your program do?
- Start without rules, so that the service is available >> Then a missing comma opens every door, and nobody notices, because everything works.
+ Not start at all, and say why >> An error at the start is annoying, and noticed at once. A guard without rules is worse than none, because everybody relies on it. This is called [[fail-closed]].
- Use the rules from last week >> Better than none. But then somebody believes that their change is active, and it is not.
```

## Compare what is there with what should be there

A dictionary describes which rules there are, and of which type. With sets, you find out what is too much:

```python
shape = {"secrets": list, "mask_personal": bool}
data = {"secret": ["ZEBRA-7731"], "mask_personal": "no"}
print("unknown:", set(data) - set(shape))
print("missing:", [k for k in shape if k not in data])
print("wrong type:", [k for k in shape if k in data and type(data[k]) is not shape[k]])
```

```output
unknown: {'secret'}
missing: ['secrets']
wrong type: ['mask_personal']
```

There are three mistakes in one small file:

- `secret` instead of `secrets`. If you ignored it, the secret would be unprotected, and nobody would know.
- `"no"` is a text, and not `false`. In Python, every text that is not empty counts as true. The rule would do the opposite of what was meant.

## A rule can be too short

A secret with two characters, such as `a1`, would be found in half of all normal texts. So demand at least six letters or digits:

```python
for s in ["a1", "ZEBRA-7731"]:
    print(s, sum(c.isalnum() for c in s))
```

```output
a1 2
ZEBRA-7731 9
```

```build
=== task
Two things make this guard dangerous:

1. With invalid JSON, it returns empty rules. Raise a `ValueError` instead.
2. Unknown rules are accepted. Find all names that are not in `SHAPE`.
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

## What you have now

Rules that other people can read and change, and a program that would rather not start than run without protection.

Now the locks get a common place.
