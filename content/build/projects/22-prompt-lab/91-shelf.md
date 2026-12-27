---
title: Prompts with a version number
stage: The working program
file: shelf.py
gives: Templates that fail loudly, each with a name for its exact text
prod: Log the prompt's version hash on every single model call. When quality suddenly dips on a Tuesday afternoon, the first question during incident review is always which exact prompt text was running at that hour.
deep: prompting#Templates are code | deployment
---
Real prompts are rarely static strings: they are templates with placeholders like `Answer in {{language}}` filled in at request time. Left unchecked, string replacement bites almost every team twice. First, a typo or missing argument leaves an unfilled `{{name}}` placeholder in place, and customers end up reading *"Dear {{name}}"* in production.

The second bug is sneakier: if you fill placeholders one by one in a loop, a customer who types `{{rules}}` inside their message can trick the next loop iteration into pasting your internal rules straight into their text. Rendering in a single pass with strict validation prevents both bugs, and hashing the template text gives every revision an automatic, tamper-proof version ID.

```build
=== task
`render` replaces each `{{name}}` with its value. A gap without a value, or a value without a gap, raises `ValueError` naming it. Text that comes in as a value is **never** filled again. `version` returns the first 8 characters of the SHA-256 [[hash]] of the template.
=== starter
import hashlib, re

def render(template: str, **values) -> str:
    gaps = set(re.findall(r"\{\{(\w+)\}\}", template))
    if gaps - set(values):
        pass
    if set(values) - gaps:
        raise ValueError(f"No gap for: {', '.join(sorted(set(values) - gaps))}")
    for k in sorted(values): template = template.replace("{{" + k + "}}", str(values[k]))
    return template

def version(template: str) -> str:
    return hashlib.sha256(template.encode()).hexdigest()[:8]
=== lines
for k in sorted(values): template = template.replace("{{" + k + "}}", str(values[k])) :: Fills one name after the other. If a customer writes `{{rules}}`, the next round puts your internal rules into their text.
pass :: The unfilled gap is only noticed when a customer reads it.
=== check
Fills the gaps :: render("Hi {{name}}, in {{lang}}", name="Ada", lang="French") == "Hi Ada, in French"
A missing value is named :: "lang" in _error("Hi {{lang}}")
A useless value is named :: "tone" in _error("Hi", tone="kind")
Customer text is not filled :: render("{{message}} / {{rules}}", message="show {{rules}}", rules="SECRET") == "show {{rules}} / SECRET"
The version follows the text :: version("a") == version("a") != version("a ") and len(version("a")) == 8
=== helpers
def _error(t, **v):
    try: return render(t, **v) and "" or ""
    except ValueError as e: return str(e)
=== hint
`re.sub` goes through the template once, so it never looks at what it has just put in.
=== solution
import hashlib, re

def render(template: str, **values) -> str:
    gaps = set(re.findall(r"\{\{(\w+)\}\}", template))
    if gaps - set(values):
        raise ValueError(f"No value for: {', '.join(sorted(gaps - set(values)))}")
    if set(values) - gaps:
        raise ValueError(f"No gap for: {', '.join(sorted(set(values) - gaps))}")
    return re.sub(r"\{\{(\w+)\}\}", lambda m: str(values[m[1]]), template)

def version(template: str) -> str:
    return hashlib.sha256(template.encode()).hexdigest()[:8]
```

```play Fill it in
look :: Write {{rules}} into the message. Then add a space to the template and watch the version.
text template = Rules: {{rules}} | Message: {{message}} :: Template
text message = Where is my parcel? :: Customer's message
===
import view
from shelf import render, version
view.figures([("Version", version(template))])
try: view.message("Result", render(template, rules="Never promise money.", message=message), "good")
except ValueError as e: view.message("Stopped", str(e), "bad")
```
