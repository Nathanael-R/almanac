---
title: Twenty lines instead of four thousand
stage: Eyes and hands
file: snapshot.py
gives: The page as a short text with numbers the model can point at
prod: A shop page can be 200,000 tokens of HTML, but only 2,000 as a snapshot. The agent looks at a new page after every click, so you'd notice the difference on your bill.
deep: context-engineering#Tool results are context too
---
How does a model say *which* button? Coordinates on a screenshot work, but are easy to miss. A number is simple and exact:

`[3] button "Search"`

Only things you can click or fill in get a number. Text stays without one, so nobody clicks a heading. And what has been typed is shown: `[2] textbox "People" = "6"`. Otherwise the model does not know that it worked, and types it again and again.

```build
=== task
`snapshot(page, values, limit=80)` returns the text and a dictionary from number to item, counting from 1. `values` maps `(form action, field)` to typed text. Long names are cut to 100 characters. After `limit` lines, add a line that says how many are left out.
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
