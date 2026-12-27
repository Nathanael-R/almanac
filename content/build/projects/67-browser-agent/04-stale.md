---
title: The page moved
stage: Eyes and hands
file: relocate.py
gives: The same button found again after the page has changed
prod: If you've automated a browser before, you've probably seen "stale element". It's also behind a lot of tests that fail once a week for no clear reason.
deep: reliability#Assume failure
---
The model sees `[4] button "Search"`. While it thinks, an advert appears on top. Now number 4 is the "Day" box, and Search is number 5. Clicking 4 would be wrong. On a bad day, 4 is "Delete".

So do not trust the number. Take the element it **meant**, look at the page again, and find the one with the same role and name in the same form. If there is none, or there are two, do not guess.

```build
=== task
`find_again(old, old_page, new_page, numbers)` returns the new number of the same element or `None`. The same means equal role, name and form action (`None` without a form). If several match, return `None`.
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
