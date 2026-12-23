---
title: An agent that uses a website
level: Large
summary: An agent that gets one sentence, such as "Book a room for 6 on Thursday", and does it on a website made for people. You build the browser tab too. The page moves under its feet, and one page tries to talk it into something else.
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

## Where you meet it

- **Computer-use agents**: Claude in Chrome, OpenAI's agent mode, and libraries such as Browser Use and Playwright MCP.
- **In companies** for the supplier portal from 2009 that has no API, for filling in forms, and for testing their own websites.

## If you join a team that uses it

Ask first whether there is an API after all. Then ask **whose login** the agent uses, because it can do everything that person can. Look at which sites it may open, and what it must ask about. Most failures are boring: a cookie banner, a redesign, a session that ran out.

## What this one leaves out

Running JavaScript, screenshots, logins and downloads. For those, replace `tab.py` with Playwright: `page.goto`, `page.get_by_role("button", name="Search").click()`. Notice that Playwright also finds elements by role and name, as yours does. Everything else stays.
