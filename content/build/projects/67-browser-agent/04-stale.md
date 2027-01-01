---
title: Stale elements: the page has moved
stage: Eyes and hands
file: relocate.py
gives: The same button found again after the page has changed
prod: If you've automated a browser before, you've probably seen "stale element". It's also behind a lot of tests that fail once a week for no clear reason.
deep: reliability#Assume failure
---
The model sees `[4] button "Search"`. It thinks for two seconds. In the meantime, an advert appears at the top of the page. Now there is one more element, and number 4 is something else:

```python
from pageparse import parse_page
from snapshot import snapshot
from websim import Site

site = Site(advert=True)
for look in ["before", "after"]:
    text, numbers = snapshot(parse_page(site.fetch("GET", "/")[1]), {})
    print(look, "->", [f"{n} {i['name']}" for n, i in numbers.items()])
```

```output
before -> ['1 Home', '2 People', '3 Day', '4 Search']
after -> ['1 Win a coffee machine', '2 Home', '3 People', '4 Day', '5 Search']
```

Whoever clicks on 4 now is in the wrong place. Here it is a textbox. On a bad day, it is "Delete".

## Do not remember the number, remember the thing

So look at the page again right before the click, and look for what the model **meant**: the same role, the same name. The number can be a different one.

Two forms on one page may both have a button "Send". So the form is part of the comparison. It is recognised by its `action`, the address it sends to.

## Only if it is certain

```python
for found in [[5], [], [3, 7]]:
    print(found, "->", found[0] if len(found) == 1 else None)
```

```output
[5] -> 5
[] -> None
[3, 7] -> None
```

- **One**: that is it.
- **None**: it has disappeared.
- **Two**: it is not clear which one was meant.

In the last two cases, do nothing, and let the model look again. This costs a step. A wrong click may cost a lot more.

```predict
Q: There are two buttons called "Book" on the page, one for each room. The program simply takes the first. How often is this right?
- Always, since the first is usually meant >> Who says so?
+ In half of the cases, and nobody notices the other half >> The booking goes through, only for the wrong room. If it is not clear, looking again is always cheaper.
- Never >> Sometimes it is right by chance, and that makes the mistake hard to find.
```

```build
=== task
1. The comparison leaves out the form. The element must also belong to a form with the same address. `_action(page, item)` gives you this address.
2. Return a number only if there is **exactly one** match.
=== starter
def _action(page: dict, item: dict):
    form = item.get("form")
    return None if form is None else page["forms"][form]["action"]

def find_again(old: dict, old_page: dict, new_page: dict, numbers: dict):
    same = [n for n, item in numbers.items()
            if item["role"] == old["role"] and item["name"] == old["name"]
            and True]
    return same[0] if same else None
=== lines
return same[0] if same else None :: Two buttons called "Book"? This takes the first, which may be the wrong room. When it is not clear, look again.
and True :: Two forms can both have a "Send" button. The form they belong to tells them apart.
=== check
Finds the moved button :: _moved("Search") == 5
Gone is gone :: find_again({"role": "button", "name": "Pay"}, P, P, N) is None
Two of a kind is unclear :: find_again({"role": "link", "name": "More"}, T, T, {1: T["items"][0], 2: T["items"][1]}) is None :: only if there is exactly one
The form counts :: find_again(F["items"][1], F, F, {1: F["items"][0], 2: F["items"][1]}) == 2 :: compare the forms' actions
=== helpers
from pageparse import parse_page
from snapshot import snapshot
from websim import Site
_s = Site(advert=True)
P = parse_page(_s.fetch("GET", "/")[1]); Q = parse_page(_s.fetch("GET", "/")[1])
N = snapshot(P, {})[1]
def _moved(name): return find_again(next(i for i in P["items"] if i["name"] == name), P, Q, snapshot(Q, {})[1])
T = {"items": [{"role": "link", "name": "More", "href": "/a"}, {"role": "link", "name": "More", "href": "/b"}], "forms": []}
F = {"items": [{"role": "button", "name": "Send", "form": 0}, {"role": "button", "name": "Send", "form": 1}], "forms": [{"action": "/news"}, {"action": "/mail"}]}
=== hint
Compare `_action(...)` of both, and return a number only if `len(same) == 1`.
=== solution
def _action(page: dict, item: dict):
    form = item.get("form")
    return None if form is None else page["forms"][form]["action"]

def find_again(old: dict, old_page: dict, new_page: dict, numbers: dict):
    same = [n for n, item in numbers.items()
            if item["role"] == old["role"] and item["name"] == old["name"]
            and _action(new_page, item) == _action(old_page, old)]
    return same[0] if len(same) == 1 else None
```

## What you have now

An agent that does not miss when the page moves. If you ever automate a browser yourself, you will meet the message "stale element". Now you know what is behind it, and why some tests fail once a week for no visible reason.

It hits what it aims at. But is it allowed to?
