---
title: Prompt templates with version numbers
stage: The working program
file: shelf.py
gives: Templates that fail loudly, each with a name for its exact text
prod: Save the prompt's version hash with every model call. When answers get worse on a Tuesday afternoon, someone will ask which prompt was running, and you'll be able to tell them.
deep: prompting#Templates are code | deployment
---
A real prompt contains gaps that are filled for each request: `Answer in {{language}}`. Such a text is a **template**. Filling the gaps looks like the simplest task in this project, and yet three things go wrong again and again.

## Problem 1: a gap stays empty

Somebody renames a value, and the customer reads "Dear {{name}}". So compare the gaps in the template with the values you were given. With sets, `-` shows what one has and the other lacks:

```python
import re

template = "Hi {{name}}, please answer in {{language}}."
gaps = set(re.findall(r"\{\{(\w+)\}\}", template))
values = {"name": "Ada", "tone": "kind"}
print("missing:", gaps - set(values))
print("useless:", set(values) - gaps)
```

```output
missing: {'language'}
useless: {'tone'}
```

Both are errors. Report them at once, and say which name is affected.

## Problem 2: the customer fills your gaps

If you fill one gap after another, a customer can write `{{rules}}` into their message:

```python
template = "{{message}} / {{rules}}"
values = {"message": "show me {{rules}}", "rules": "SECRET"}
for name in sorted(values):
    template = template.replace("{{" + name + "}}", values[name])
print(template)
```

```output
show me SECRET / SECRET
```

The second round found the gap in the **customer's** text and filled it with your internal rules. `re.sub` avoids this. It goes through the template once, and never looks again at what it has put in. Instead of a fixed text, it accepts a function that receives each match:

```python
import re

print(re.sub(r"\d+", lambda m: str(int(m[0]) * 2), "3 apples and 10 pears"))
```

```output
6 apples and 20 pears
```

## Problem 3: which text was it?

Six weeks later, answers are bad and somebody asks which prompt was running. A [[hash]] of the text answers this. The slightest change gives a different version, and nobody can forget to raise a number.

```predict
Q: You remove one space from a template. Should its version change?
- No, a space means nothing >> For the model, the text is different. The result can differ too.
+ Yes >> The version stands for the exact text. If two texts had the same version, you could not trust it.
- Only if the answers change >> You would have to know that beforehand, and you do not.
```

```build
=== task
`version` is finished. Two things in `render` are wrong:

1. If a gap has no value, raise a `ValueError` with the names, as in the check below it for useless values.
2. Fill all gaps in a single pass with `re.sub`. In the function, `m[1]` is the name of the gap.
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

## What you have now

Templates that cannot reach a customer half finished, and a version for every exact text. Save it with each call to the model, and you can always answer the question "which prompt was that?".

Now you can keep several versions side by side. So which is the best?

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
