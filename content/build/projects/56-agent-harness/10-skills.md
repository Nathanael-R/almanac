---
title: Knowledge that waits until it is needed
stage: The parts that do the work
file: skills.py
gives: Folders of know-how that cost almost nothing until used
prod: This is the open **Agent Skills** format: a folder with a `SKILL.md`, plus scripts and notes if you need them. Many coding agents can read it, so you can write down how your company does something once and use it in several tools.
deep: harness#Skills: know-how in a folder | context-engineering#Just in time beats just in case
---
Your company has forty procedures. All of them in the system prompt would cost tokens on every call and blur what matters. So the agent sees only a list: name, and when to use it. It opens the full text when a task fits. This is [[progressive-disclosure]].

```predict
Q: A skill never gets used, although it is good. Where do you look first?
- In its instructions >> The model never got that far. It has not read them.
+ In its description >> That one line is all the model sees when it decides. Say what it does **and when to use it**.
- In the model's settings >> Possible, but rarely the reason.
```

```build
=== task
`parse_skill` splits a `SKILL.md` into `{"name", "description", "body"}`. The format's rules: the name has 1 to 64 characters, small letters, digits and single hyphens, no hyphen at the ends. The description has 1 to 1024 characters. Otherwise raise `ValueError`. `catalogue` gives one line per skill, `- name: description`. `open_skill` returns the body, or raises `ValueError` listing the known names.
=== starter
import re

def parse_skill(text: str) -> dict:
    halves = re.match(r"---\n(.*?)\n---\n(.*)", text, re.S)
    if not halves:
        raise ValueError("A skill starts with --- name and description ---")
    meta = {}
    for line in halves[1].split("\n"):
        key, _, value = line.partition(":")
        meta[key] = value
    name, description = meta.get("name", ""), meta.get("description", "")
    if not name:
        raise ValueError(f"Bad name: {name!r}. Use small letters, digits and single hyphens.")
    if not 1 <= len(description) <= 1024:
        raise ValueError("The description needs 1 to 1024 characters")
    return {"name": name, "description": description, "body": halves[2].strip()}

def catalogue(skills: dict) -> str:
    return "\n".join(f"- {s['name']}: {s['description']} {s['body']}" for s in skills.values())

def open_skill(skills: dict, name: str) -> str:
    if name not in skills:
        raise ValueError(f"No skill {name!r}. There are: {', '.join(skills)}")
    return skills[name]["body"]
=== lines
{s['description']} {s['body']}" for s :: Every body lands in every request. The whole point was to leave them out.
if not name: :: "Weekly Report!" works in your program and fails in every other one that reads the format.
key] = value :: The space after the colon stays in the name, and no lookup ever finds it.
=== check
Reads a skill :: parse_skill(SKILLS["expenses"])["name"] == "expenses" and parse_skill(SKILLS["expenses"])["body"].startswith("1. Read")
A colon in the description is fine :: parse_skill("---\nname: a\ndescription: Use for: b\n---\nx")["description"] == "Use for: b"
Refuses bad names :: all(_bad(n) for n in ["Weekly Report", "-a", "a--b", "a" * 65, ""])
Needs a description :: "description" in _why("---\nname: a\n---\nx")
The list stays short :: "Compare every line" not in catalogue(_all()) and catalogue(_all()).count("\n") == 1
Names what exists :: "weekly-report" in _open("weekly")
=== helpers
from office import SKILLS
def _why(t):
    try: parse_skill(t)
    except ValueError as e: return str(e)
    return ""
def _bad(n): return _why(f"---\nname: {n}\ndescription: d\n---\nx") != ""
def _all(): return {s["name"]: s for s in map(parse_skill, SKILLS.values())}
def _open(n):
    try: return open_skill(_all(), n)
    except ValueError as e: return str(e)
=== hint
`re.match(r"---\n(.*?)\n---\n(.*)", text, re.S)` gives you both halves. `line.partition(":")` cuts only at the first colon.
=== solution
import re

def parse_skill(text: str) -> dict:
    halves = re.match(r"---\n(.*?)\n---\n(.*)", text, re.S)
    if not halves:
        raise ValueError("A skill starts with --- name and description ---")
    meta = {}
    for line in halves[1].split("\n"):
        key, _, value = line.partition(":")
        meta[key.strip()] = value.strip()
    name, description = meta.get("name", ""), meta.get("description", "")
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", name) or len(name) > 64:
        raise ValueError(f"Bad name: {name!r}. Use small letters, digits and single hyphens.")
    if not 1 <= len(description) <= 1024:
        raise ValueError("The description needs 1 to 1024 characters")
    return {"name": name, "description": description, "body": halves[2].strip()}

def catalogue(skills: dict) -> str:
    return "\n".join(f"- {s['name']}: {s['description']}" for s in skills.values())

def open_skill(skills: dict, name: str) -> str:
    if name not in skills:
        raise ValueError(f"No skill {name!r}. There are: {', '.join(skills)}")
    return skills[name]["body"]
```

```play What do forty skills cost?
range count = 1 60 1 40 :: Skills in the company
range length = 200 5000 200 1500 :: Tokens in one skill
===
import view
view.figures([("All in the prompt", f"{count * length:,.0f} tokens per call", "bad" if count * length > 20000 else ""), ("Only the list", f"{count * 40:,.0f} tokens per call", "good"), ("List and one skill", f"{count * 40 + length:,.0f} tokens")])
view.say("Counted with 40 tokens for a name and a description.")
```
