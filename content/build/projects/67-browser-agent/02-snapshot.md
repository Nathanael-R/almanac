---
title: A snapshot: give each element a number
stage: Eyes and hands
file: snapshot.py
gives: The page as a short text with numbers the model can point at
prod: A shop page can be 200,000 tokens of HTML, but only 2,000 as a snapshot. The agent looks at a new page after every click, so you'd notice the difference on your bill.
deep: context-engineering#Tool results are context too
---
How does a model say **which** button it means? It could look at a picture of the page and give a position. This works, but it is easy to miss by a little. A number is simple and exact:

`[3] button "Search"`

So the model gets a text, in which everything it can use has a number. This text is called a **snapshot**:

```python
from pageparse import parse_page
from snapshot import snapshot
from websim import Site

page = parse_page(Site().fetch("GET", "/")[1])
text, numbers = snapshot(page, {("/search", "people"): "6"})
print(text)
print(numbers[4])
```

```output
[1] link "Home"
Book a room
People
[2] textbox "People" = "6"
Day
[3] textbox "Day"
[4] button "Search"
{'role': 'button', 'name': 'Search', 'form': 0}
```

Instead of 499 characters of HTML, there are a few short lines. A large shop has 200,000 tokens on one page, and perhaps 2,000 in the snapshot. As the agent looks at the page again after each step, this is a big part of the bill.

The function returns two things: the text for the model, and a dictionary for your code. If the model says "4", you look up what that was.

## Two decisions

**Only what can be used gets a number.** If the heading had one too, the model would click on it sooner or later.

**Show what has been typed.** Look at the line with `= "6"`. Without it, the model types 6, sees an empty box, and types 6 again. For an agent, only what is on the page exists.

## Counting only some of them

The number is one more than what is already in the dictionary:

```python
numbers = {}
for role, name in [("link", "Home"), ("text", "Book a room"), ("textbox", "People")]:
    if role != "text":
        numbers[len(numbers) + 1] = name
        print(f"[{len(numbers)}] {role} \"{name}\"")
    else:
        print(name)
```

```output
[1] link "Home"
Book a room
[2] textbox "People"
```

```predict
Q: A page has 500 lines, and you show only the first 80. What else should the model know?
- Nothing, it would only confuse it >> It believes that this is all there is. If the button is in line 90, it says "There is no such button".
+ That something was left out, and how much >> Then it can search or choose another way. Whatever you cut off, say so.
- The complete HTML, to be on the safe side >> Then all the work of making it shorter was for nothing.
```

```build
=== task
1. Give numbers only to items whose role is not `"text"`.
2. If something has been typed into a textbox, add it to the line, as ` = "6"`.
=== starter
def snapshot(page: dict, values: dict, limit: int = 80) -> tuple[str, dict]:
    lines, numbers = [], {}
    for item in page["items"]:
        name = item["name"][:100]
        if True:
            numbers[len(numbers) + 1] = item
            line = f'[{len(numbers)}] {item["role"]} "{name}"'
            if item["role"] == "textbox" and item["form"] is not None:
                typed = values.get((page["forms"][item["form"]]["action"], item["field"]))
                if typed:
                    pass
            lines.append(line)
        else:
            lines.append(name)
    if len(lines) > limit:
        lines = lines[:limit] + [f"({len(lines) - limit} more lines left out)"]
    return "\n".join(lines), numbers
=== lines
pass :: The model types "6", sees an empty box, and types "6" again. Show what is in the box.
if True: :: Now texts have numbers too, and the model will click on them. Number only what can be used.
=== check
Numbers what can be used :: snapshot(_p(), {})[0].splitlines()[0] == '[1] link "Home"' and "Book a room" in snapshot(_p(), {})[0].splitlines()
Three things on the start page have a role :: [i["role"] for i in snapshot(_p(), {})[1].values()] == ["link", "textbox", "textbox", "button"] :: texts get no number
Shows what was typed :: '[2] textbox "People" = "6"' in snapshot(_p(), {("/search", "people"): "6"})[0]
Says when it is cut :: snapshot(_p(), {}, limit=2)[0].endswith("more lines left out)")
Long names are cut :: len(snapshot({"items": [{"role": "text", "name": "x" * 5000}], "forms": []}, {})[0]) == 100
=== helpers
from pageparse import parse_page
from websim import Site
def _p(path="/"): return parse_page(Site().fetch("GET", path)[1])
=== hint
Number an item only if its role is not `"text"`, and add ` = "…"` when something was typed.
=== solution
def snapshot(page: dict, values: dict, limit: int = 80) -> tuple[str, dict]:
    lines, numbers = [], {}
    for item in page["items"]:
        name = item["name"][:100]
        if item["role"] != "text":
            numbers[len(numbers) + 1] = item
            line = f'[{len(numbers)}] {item["role"]} "{name}"'
            if item["role"] == "textbox" and item["form"] is not None:
                typed = values.get((page["forms"][item["form"]]["action"], item["field"]))
                if typed:
                    line += f' = "{typed}"'
            lines.append(line)
        else:
            lines.append(name)
    if len(lines) > limit:
        lines = lines[:limit] + [f"({len(lines) - limit} more lines left out)"]
    return "\n".join(lines), numbers
```

## What you have now

A page that fits into a few lines, and to which the model can point. In the experiment, compare the HTML with the snapshot.

Now the model answers with an action, and you have to understand it.

```play The same page, twice
pick page = /:Start page, /search?people=6&day=thursday:Results, /room/lima:Room with a review :: Page
===
import view, websim
from pageparse import parse_page
from snapshot import snapshot
html = websim.Site().fetch("GET", page)[1]
text, numbers = snapshot(parse_page(html), {})
view.figures([("HTML", f"{len(html)} characters"), ("Snapshot", f"{len(text)} characters", "good"), ("Can be clicked or filled", len(numbers))])
view.chunks([{"text": l, "tone": "good" if l.startswith("[") else ""} for l in text.splitlines()], "What the model sees")
```
