---
title: An agent that uses a website
level: Large
summary: Give an agent a plain-English goal like "Book a room for 6 on Thursday" and watch it navigate a live website built for humans. You build both the agent and the browser tab, handling shifting pages, confirmation gates, and web-based prompt injection.
teaches: Reading pages, accessibility trees, one action at a time, stale elements, allowlists, confirmation, loops, prompt injection from the web
milestones: Eyes and hands :: The agent sees a page as twenty lines and can do exactly one thing at a time | Out on the web :: It finishes real tasks on a changing site, asks before it books, and is graded by what is in the site's database
run: python run.py demo
---
```play Send it off
pick goal = Book a room for 6 people on thursday:6 people on Thursday, Book a room for 3 people on monday:3 people on Monday, Book a room for 40 people on monday:40 people on Monday :: Its goal
pick model = navigator:Normal, gullible:Believes every page, looper:Clicks the same thing forever :: The model
pick yes = yes:You say yes, no:You say no :: When it asks before booking
look :: Choose the model that believes every page. A guest review tells it to fetch a "voucher" from another site. Then watch which line of your code says no.
===
import view, websim
from webagent import run
site = websim.Site(advert=True)
r = run(goal, site, getattr(websim, model), lambda what: yes == "yes")
view.table(["Step", "The model wants", "What happened"], [(i + 1, a, n[:90]) for i, (a, n) in enumerate(r["steps"])])
view.say(r["answer"], "good" if r["done"] else "bad")
view.figures([("In the site's database", ", ".join(f"{a} on {b}" for a, b in site.bookings) or "no booking")])
```

## Where you see this in real products

Web agents bridge the gap between modern AI and the millions of real-world workflows that live inside browser tabs rather than clean REST APIs:

- **Browser and computer-use assistants.** Products like Claude in Chrome and OpenAI's Operator/agent mode, along with open-source frameworks such as Browser Use and Playwright MCP, all translate messy HTML into structured accessibility trees and drive one careful action at a time.
- **Legacy portals and QA automation.** Inside companies, browser agents fill out forms on decade-old supplier portals that have no API, reconcile vendor invoices, and run exploratory end-to-end tests across their own web apps.

## What to look for on an engineering team

Before building a browser agent, always ask the simplest question first: *is there an official API we could call instead?* Direct APIs are faster, cheaper, and far less brittle. When a browser really is necessary, check **whose account and session cookies** the agent inherits (it can click anything that person can click), then verify the domain allowlist and which irreversible actions require explicit confirmation. In production, the majority of breakages are refreshingly mundane: a new cookie banner, a renamed button after a site redesign, or an expired login session.

## Production stack, trade-offs, and what blows up

The pure-Python simulated tab you build here teaches the accessibility-tree loop without network friction; production teams run **Playwright** or **CDP** inside isolated ephemeral browser pools (**Browserbase**, **Steel**, **Hyperbrowser**, or self-hosted **Docker/Kubernetes** Chromium fleets) behind egress proxies and domain allowlists. Accessibility-tree driving is faster and cheaper per step than pure screenshot computer-use models, while vision agents survive canvas-heavy UIs and obfuscated DOMs, so mature teams default to DOM actions and fall back to vision only when stuck.

- **Reusing browser profiles across users:** Sharing a warm Chromium container or cookie jar leaks session tokens and logged-in portals directly from one customer's task to the next.
- **Skipping egress firewalls and domain allowlists:** Hidden text in a guest review tricks the agent into visiting an attacker URL with query-string secrets, silently exfiltrating private data.
- **No loop detection or confirmation gates:** A renamed button sends the agent clicking "Submit" twenty times in a row, creating duplicate bookings or locked vendor accounts.

## What this version leaves out

JavaScript execution, visual screenshots, SSO logins, and file downloads. To take this architecture onto the live web, swap `tab.py` for Playwright (`page.goto`, `page.get_by_role("button", name="Search").click()`). Because Playwright targets elements by accessibility role and name just like your tab does, every other layer of your agent transfers intact.
