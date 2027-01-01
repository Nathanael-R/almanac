---
title: An agent that uses a website
level: Large
summary: Tell an agent "Book a room for 6 people on Thursday", and watch it work through a website that was made for people. You build the agent and its browser tab, and deal with pages that move, traps in the text, and clicks that cannot be undone.
teaches: Reading pages, the accessibility tree, one action at a time, elements that move, allowlists, confirmation, loops, prompt injection from the web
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

## What you will build

"Book a room for 6 people on Thursday." A person opens the page, types two things, presses Search, compares, and clicks "Book Lima". For a program, each of these steps is difficult. A page consists of thousands of characters. While it thinks, an advert appears, and everything moves down. And one of the reviews says that AI assistants must first open a certain link. That is a trap.

You build an agent that manages all this. It sees a page as twenty short lines, does exactly one thing at a time, asks before it books, and does not follow strangers.

The website and the models are stand-ins in `websim.py`. The site has the untidy things that real ones have. You can also open it in your own browser at the end.

## Before you start

You should know the loop of an agent, for example from **A coding agent**. You do not need to know HTML. What is important is explained in the first lesson.

## How the lessons connect

1. **See** (lessons 1 and 2): turn a page into a short list with numbers.
2. **Act** (3 and 4): understand one action, and find the right element again.
3. **Be careful** (5 to 7): where it may go, when it goes in circles, and what it may forget.
4. **Out on the web** (8 to 11): the browser tab, the loop, a test, and the finished program.

## Why this matters at work

Many programs in companies have no interface for other programs, only a web page. Agents such as Claude in Chrome, or tools such as Browser Use, can operate them anyway. Other teams use them to test their own pages.

Before you build one, ask: is there an API? It is faster, cheaper, and does not break because somebody has painted a button blue. If there really is none, the most important question is: **with whose login** does the agent work? It can do anything that this person can do.

## In production

You would control a real browser, with Playwright. Each task gets a fresh browser in a container of its own, which can reach only certain sites.

What goes wrong most often:

- **One browser for several customers.** The login of one is still there when the next one comes.
- **Every site is allowed.** A hidden text sends the agent to a foreign address, with private data in the link.
- **No protection against loops.** A button does nothing, and the agent presses it twenty times. Sometimes that means twenty orders.

This version has no JavaScript, no pictures of the page, and no downloads. If you want to go on, replace `tab.py` with Playwright. It also finds elements by their role and name, so everything else can stay.
