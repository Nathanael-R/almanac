---
title: A browser tab
stage: Out on the web
file: tab.py
gives: Open, look, type, click, and arrive at the next page
prod: This is what Playwright or a real Chrome does for you. After building it once, words such as form, redirect and session stop being magic.
deep: python-and-services
---
A tab remembers three things: its address, the page, and what was typed but not yet sent.

What happens at a click? A **link** leads to a new address. A **button** sends its form. With `get`, the fields go into the address: `/search?people=6&day=thursday`. With `post`, they travel in the body, and the server usually answers "303, go there". That **redirect** is why reloading the page does not book a second room.

```build
=== task
Complete `Tab`. `look()` loads the current address and refreshes `text` and `numbers`. `act(action)` looks at the page again, finds the element (`find_again`), performs the action and returns a short note. If the element is gone, change nothing and say so.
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
