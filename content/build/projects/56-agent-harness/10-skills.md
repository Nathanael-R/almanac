---
title: Skills: instructions that wait until they are needed
stage: The parts that do the work
file: skills.py
gives: Folders of know-how that cost almost nothing until used
prod: This is the open **Agent Skills** format: a folder with a `SKILL.md`, plus scripts and notes if you need them. Many coding agents can read it, so you can write down how your company does something once and use it in several tools.
deep: harness#Skills: know-how in a folder | context-engineering#Just in time beats just in case
---
Your company has forty procedures: how to write the weekly report, how to check travel expenses, and so on. An agent should know all of them. If you put all forty into the system prompt, every single call pays for them, and the one that matters disappears among 39 others.

People solve this with a table of contents. You read a list of titles, and open only the page you need. The same idea for agents is called [[progressive-disclosure]]: the agent sees one line for each procedure, and opens the full text when a task fits.

## A skill is a text file

At the top, between two lines of `---`, stand a name and a description. Below are the instructions:

```python
from office import SKILLS

print(SKILLS["expenses"])
```

```output
---
name: expenses
description: Checks expense claims against the travel policy. Use for receipts, claims and travel costs.
---
1. Read the claim.
2. Compare every line with the policy.
```

This format is open and is called **Agent Skills**. Many tools can read it, so its rules matter. For example, a name consists of small letters, digits and single hyphens.

## Take the file apart

A regular expression separates the top from the rest. Then you split each line at the colon. `partition` cuts only at the **first** one, so a description may contain more of them:

```python
line = "description: Use for: receipts"
key, _, value = line.partition(":")
print(repr(key), repr(value), repr(value.strip()))
```

```output
'description' ' Use for: receipts' 'Use for: receipts'
```

Notice the space at the beginning of the value. Without `strip`, it would be part of the name, and no search would ever find the skill.

To check the name, `re.fullmatch` requires that the **whole** text fits the pattern:

```python
import re

for name in ["weekly-report", "Weekly Report", "a--b", "-a"]:
    print(name, bool(re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", name)))
```

```output
weekly-report True
Weekly Report False
a--b False
-a False
```

```predict
Q: One of your skills is good, but the agent never uses it. Where do you look first?
- In its instructions >> The agent never got that far. It has not read them.
+ In its description >> This one line is all the model sees when it decides. It has to say what the skill does **and when to use it**.
- In the settings of the model >> Possible, but rarely the reason.
```

```build
=== task
1. In `parse_skill`, remove the spaces around the key and the value.
2. Check the name with the pattern above, and refuse one with more than 64 characters.
3. `catalogue` should show only name and description of each skill, and not the instructions.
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

## What you have now

Know-how that costs one line until it is needed. In the experiment you can see how much forty skills save. A company can write down once how it works, and use this in several tools.

Instructions are not the only thing that fills up the desk. Tools do it too.

```play What do forty skills cost?
range count = 1 60 1 40 :: Skills in the company
range length = 200 5000 200 1500 :: Tokens in one skill
===
import view
view.figures([("All in the prompt", f"{count * length:,.0f} tokens per call", "bad" if count * length > 20000 else ""), ("Only the list", f"{count * 40:,.0f} tokens per call", "good"), ("List and one skill", f"{count * 40 + length:,.0f} tokens")])
view.say("Counted with 40 tokens for a name and a description.")
```
