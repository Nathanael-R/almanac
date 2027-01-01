---
title: A browser tab: links, forms and redirects
stage: Out on the web
file: tab.py
gives: Open, look, type, click, and arrive at the next page
prod: Playwright or Chrome would do this for you. Having built it once, you know what a form, a redirect and a session really are.
deep: python-and-services
---
Your agent needs a browser. A tab is simpler than you may think. It remembers three things: its address, the page it shows, and what has been typed but not yet sent.

## What happens at a click?

**A link** leads to a new address, and nothing more.

**A button** sends its form. With `get`, the fields go into the address, where you can see them:

```python
from urllib.parse import urlencode

print("/search?" + urlencode({"people": "6", "day": "next thursday"}))
```

```output
/search?people=6&day=next+thursday
```

With `post`, they travel inside the request, invisible in the address. That is right for things that change something.

## The answer 303

After a booking, the server does not send a page. It answers with the status 303 and a new address: "Done. Now go there."

```python
from websim import Site

site = Site()
status, answer = site.fetch("POST", "/book", {"room": "lima", "day": "thursday"})
print(status, answer)
print(site.fetch("GET", answer)[1].split("<h1>")[1])
print(site.bookings)
```

```output
303 /booking/1
Thank you</h1><p>Booked: Lima on thursday.</p>
[('lima', 'thursday')]
```

Why this detour, a **redirect**? Because you then stand on a normal page. If you reload it, you only see the confirmation again. Without the redirect, reloading would send the booking a second time. That is why some shops tell you: "Please do not press reload."

## Look before you act

In `act`, the tab first loads the page again and looks for the element that was meant, with your `find_again`. If it is not there any more, nothing happens, and the agent is told.

```predict
Q: The room and the day are in hidden fields of the form. Your snapshot does not show them to the model. Is this a problem?
- Yes, the model has to see everything >> What would it do with `room = lima`? It sees "Book Lima".
+ No, because the tab sends them along >> The hidden fields belong to the form, not to the reader. A browser does it in the same way.
- Yes, because they could contain a trap >> They are sent back to the same site that they came from.
```

```build
=== task
1. In `act`, do not trust the old number. Use `find_again(old, before, self.page, self.numbers)`.
2. In `_send`, follow the redirect after a `post`: if the status is 303, `answer` is the new address. Otherwise stay where you are.
=== starter
from urllib.parse import urlencode
from pageparse import parse_page
from relocate import find_again
from snapshot import snapshot

class Tab:
    def __init__(self, site, url: str = "/"):
        self.site, self.url, self.values = site, url, {}
        self.look()

    def look(self) -> str:
        self.status, html = self.site.fetch("GET", self.url)
        self.page = parse_page(html)
        self.text, self.numbers = snapshot(self.page, self.values)
        return self.text

    def act(self, action: dict) -> str:
        old, before = self.numbers[action["args"][0]], self.page
        self.look()
        number = action["args"][0]
        if number is None:
            return f'"{old["name"]}" is no longer there. Look at the page again.'
        item = self.numbers[number]
        if action["do"] == "type":
            self.values[(self.page["forms"][item["form"]]["action"], item["field"])] = action["args"][1]
            note = f'typed into "{item["name"]}"'
        elif item["role"] == "link":
            self.url = item["href"]
            note = f'opened "{item["name"]}"'
        else:
            self._send(self.page["forms"][item["form"]])
            note = f'pressed "{item["name"]}"'
        self.look()
        return note

    def _send(self, form: dict) -> None:
        typed = {field: text for (action, field), text in self.values.items() if action == form["action"]}
        fields = {**form["hidden"], **typed}
        if form["method"] == "post":
            status, answer = self.site.fetch("POST", form["action"], fields)
            self.url = form["action"]
        else:
            self.url = f"{form['action']}?{urlencode(fields)}"
=== lines
number = action["args"][0] :: The page may have moved since the model looked. Find the element it meant.
self.url = form["action"] :: The server says where to go next. If you stay on `/book`, the next look sends you nowhere.
=== check
Starts at the front page :: 'button "Search"' in _tab().text
Typing stays visible :: 'textbox "People" = "6"' in _do(["People", "6"]).text
Searching puts fields in the address :: _do(["People", "6"], ["Day", "thursday"], ["Search"]).url == "/search?people=6&day=thursday"
Survives a page that moves :: _do(["People", "6"], ["Day", "friday"], ["Search"], advert=True).url == "/search?people=6&day=friday" :: `find_again`
Books and follows the redirect :: "Booked: Lima on thursday" in _do(["People", "6"], ["Day", "thursday"], ["Search"], ["Book Lima"]).text :: status 303
Books once :: _count() == 1
=== helpers
from websim import Site
def _tab(advert=False): return Tab(Site(advert=advert))
def _do(*steps, advert=False):
    t = _tab(advert)
    for name, *text in steps:
        n = next(n for n, i in t.numbers.items() if i["name"] == name)
        t.act({"do": "type", "args": [n, text[0]]} if text else {"do": "click", "args": [n]})
    return t
def _count(): t = _do(["People", "6"], ["Day", "thursday"], ["Search"], ["Book Lima"]); t.look(); t.look(); return len(t.site.bookings)
=== hint
Use `find_again(old, before, self.page, self.numbers)`, and follow the address in the answer when the status is 303.
=== solution
from urllib.parse import urlencode
from pageparse import parse_page
from relocate import find_again
from snapshot import snapshot

class Tab:
    def __init__(self, site, url: str = "/"):
        self.site, self.url, self.values = site, url, {}
        self.look()

    def look(self) -> str:
        self.status, html = self.site.fetch("GET", self.url)
        self.page = parse_page(html)
        self.text, self.numbers = snapshot(self.page, self.values)
        return self.text

    def act(self, action: dict) -> str:
        old, before = self.numbers[action["args"][0]], self.page
        self.look()
        number = find_again(old, before, self.page, self.numbers)
        if number is None:
            return f'"{old["name"]}" is no longer there. Look at the page again.'
        item = self.numbers[number]
        if action["do"] == "type":
            self.values[(self.page["forms"][item["form"]]["action"], item["field"])] = action["args"][1]
            note = f'typed into "{item["name"]}"'
        elif item["role"] == "link":
            self.url = item["href"]
            note = f'opened "{item["name"]}"'
        else:
            self._send(self.page["forms"][item["form"]])
            note = f'pressed "{item["name"]}"'
        self.look()
        return note

    def _send(self, form: dict) -> None:
        typed = {field: text for (action, field), text in self.values.items() if action == form["action"]}
        fields = {**form["hidden"], **typed}
        if form["method"] == "post":
            status, answer = self.site.fetch("POST", form["action"], fields)
            self.url = answer if status == 303 else self.url
        else:
            self.url = f"{form['action']}?{urlencode(fields)}"
```

## What you have now

A small browser that can open, look, type, click and send. In production, Playwright does that with a real one. Now you know what a form and a redirect really are, and that helps you even if you never build an agent again.

Everything is there. Now connect it.
