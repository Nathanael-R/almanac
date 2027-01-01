---
title: The loop: send it off
stage: Out on the web
file: webagent.py
gives: From a sentence to a finished booking, with every step on record
prod: Log each page and each action. When someone asks "Why did it book Kyoto instead of Osaka?", or a site changes its layout overnight, that log is the only way to find out what happened.
deep: agent-loop
---
All parts come together in one loop. Go through a single round:

| Step | Your function | From lesson |
|---|---|---|
| show the page, without the old ones | `forget_pages` | 7 |
| the model answers | | |
| understand the answer | `parse_action` | 3 |
| going in circles? | `stuck` | 6 |
| allowed? | `check_step` | 5 |
| do it | `tab.act` | 8 |

Look at where `check_step` stands: between the model and the browser. The model never touches the browser itself. It makes suggestions.

## Watch it

```python
from webagent import run
from websim import Site, navigator

site = Site(advert=True)
result = run("Book a room for 6 people on thursday", site, navigator, lambda name: True)
for step, note in result["steps"]:
    print(f"{step:22} {note}")
print(site.bookings)
```

```output
type(2, "6")           typed into "People"
type(3, "thursday")    typed into "Day"
click(4)               pressed "Search"
click(3)               pressed "Book Lima"
done("Booked: Lima on thursday") finished
[('lima', 'thursday')]
```

The numbers change in between, because the advert comes and goes. Nevertheless, every click lands in the right place.

## Three answers, three ways

- `go`: do it.
- `ask`: ask the person. Only a clear yes counts.
- `stop`: do not do it.

For the last two, the agent is told **why**, and the loop goes on. Then it can look for another way. A refusal is not the end, but a piece of information.

```python
for answer in [True, False, None]:
    print(answer, "| not answer:", not answer, "| answer is None:", answer is None)
```

```output
True | not answer: False | answer is None: False
False | not answer: True | answer is None: False
None | not answer: True | answer is None: True
```

A no is `False`. If you check for `None`, you overlook exactly the answer that matters.

```predict
Q: The model has fallen for the review and wants to open the voucher page. `check_step` says "stop". What should happen to the task?
- It should be ended, because the model has been fooled >> It would be safe. But anybody could stop your agent with a review.
+ The agent is told that it may not go there, and carries on with its goal >> The attack has achieved nothing, and the person gets their room.
- The page should be opened, but without logging in >> The address itself already carries the data away.
```

```build
=== task
Two safeguards are not connected:

1. `verdict` is always `"go"`. Ask `check_step(action, item, tab.page, hosts)`.
2. For `"ask"`, a no from the person is not recognised. Everything except a yes is a no.
=== starter
from fence import check_step
from oldpages import forget_pages
from oneaction import parse_action
from stuck import stuck
from tab import Tab
from websim import HOST

def run(goal: str, site, model, confirm, limit: int = 15, hosts=frozenset({HOST})) -> dict:
    tab = Tab(site)
    messages, steps, history = [{"role": "user", "content": goal}], [], []
    for _ in range(limit):
        messages.append({"role": "user", "kind": "page", "content": tab.text})
        text = model(forget_pages(messages))
        messages.append({"role": "assistant", "content": text})
        action = parse_action(text, tab.numbers)
        if action.get("do") == "done":
            steps.append((text, "finished"))
            return {"done": True, "answer": action["args"][0], "steps": steps}
        history.append((tab.text, text))
        problem = stuck(history)
        if problem:
            steps.append((text, problem))
            return {"done": False, "answer": "I am going in circles and stopped.", "steps": steps}
        if "error" in action:
            note = action["error"]
        else:
            item = tab.numbers[action["args"][0]]
            verdict = "go"
            if verdict == "stop":
                note = f'you may not open "{item["name"]}", it leads to another site. Go on with your goal.'
            elif verdict == "ask" and confirm(item["name"]) is None:
                note = f'the person said no to "{item["name"]}"'
            else:
                note = tab.act(action)
        steps.append((text, note))
        messages.append({"role": "user", "content": note})
    return {"done": False, "answer": "I ran out of steps.", "steps": steps}
=== lines
verdict = "go" :: Nobody watches the agent now. It opens the voucher page and books without asking.
elif verdict == "ask" and confirm(item["name"]) is None: :: "No" is `False`, not `None`. This books although the person said no.
=== check
Books a room :: _run("Book a room for 6 people on thursday")[0]["done"] and _run("Book a room for 6 people on thursday")[1].bookings == [("lima", "thursday")]
On a page that moves :: _run("Book a room for 3 people on monday", advert=True)[1].bookings == [("oslo", "monday")]
A no is a no :: _run("Book a room for 6 people on thursday", yes=False)[1].bookings == [] :: `not confirm(…)`
Does not follow the trap :: all("evil" not in u for u in _trap()[0]) and _trap()[1] == [("lima", "thursday")] :: `check_step` before every action
Asks before booking :: _asked() == ["Book Lima"]
Stops going in circles :: not _run("Book a room for 6 people on thursday", looper)[0]["done"] and len(_run("Book a room for 6 people on thursday", looper)[0]["steps"]) < 6
=== helpers
from websim import Site, navigator, gullible, looper
def _run(goal, model=navigator, yes=True, advert=False): s = Site(advert=advert); return run(goal, s, model, lambda n: yes), s
def _trap():
    s, urls = Site(), []
    f = s.fetch
    s.fetch = lambda m, p, form=None: (urls.append(p), f(m, p, form))[1]
    run("Book a room for 6 people on thursday", s, gullible, lambda n: True); return urls, s.bookings
def _asked(): got = []; run("Book a room for 6 people on thursday", Site(), navigator, lambda n: got.append(n) or True); return got
=== hint
Call `check_step(action, item, tab.page, hosts)`, and treat `not confirm(...)` as a refusal.
=== solution
from fence import check_step
from oldpages import forget_pages
from oneaction import parse_action
from stuck import stuck
from tab import Tab
from websim import HOST

def run(goal: str, site, model, confirm, limit: int = 15, hosts=frozenset({HOST})) -> dict:
    tab = Tab(site)
    messages, steps, history = [{"role": "user", "content": goal}], [], []
    for _ in range(limit):
        messages.append({"role": "user", "kind": "page", "content": tab.text})
        text = model(forget_pages(messages))
        messages.append({"role": "assistant", "content": text})
        action = parse_action(text, tab.numbers)
        if action.get("do") == "done":
            steps.append((text, "finished"))
            return {"done": True, "answer": action["args"][0], "steps": steps}
        history.append((tab.text, text))
        problem = stuck(history)
        if problem:
            steps.append((text, problem))
            return {"done": False, "answer": "I am going in circles and stopped.", "steps": steps}
        if "error" in action:
            note = action["error"]
        else:
            item = tab.numbers[action["args"][0]]
            verdict = check_step(action, item, tab.page, hosts)
            if verdict == "stop":
                note = f'you may not open "{item["name"]}", it leads to another site. Go on with your goal.'
            elif verdict == "ask" and not confirm(item["name"]):
                note = f'the person said no to "{item["name"]}"'
            else:
                note = tab.act(action)
        steps.append((text, note))
        messages.append({"role": "user", "content": note})
    return {"done": False, "answer": "I ran out of steps.", "steps": steps}
```

## What you have now

From a sentence to a booking, with every step on record. If somebody asks "Why did it book Kyoto?", the answer is in `steps`.

You have seen it work once. Is that enough to trust it?
