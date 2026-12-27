---
title: Send it off
stage: Out on the web
file: webagent.py
gives: From a sentence to a finished booking, with every step on record
prod: Always log every page-and-action step in a browser agent run: when a user asks "Why did it book Kyoto instead of Osaka?" or a site layout changes overnight, that step log is the only audit trail you have.
deep: agent-loop
---
Every browser agent runs the same tight loop: read the current page, ask the model for one next action, inspect that action, perform it, and look at the updated page. You have already built each safety piece: pruning old pages, parsing numbered controls, spotting loops with `stuck`, and checking destinations with `check_step`. Now you wire them into one clear sequence.

Pay close attention to *where* `check_step` sits: right between the model's output and `tab.act`. The model never touches the browser directly. If a hidden prompt on a travel page tries to lure the agent onto an external voucher site, `check_step` blocks it; and before a real action like `"Book Lima"`, the loop pauses for a true human `confirm`, treating `False` as a hard no.

```build
=== task
`run(goal, site, model, confirm, limit=15)` returns `{"done", "answer", "steps"}`. In each round: add the page, ask the model (with `forget_pages`), parse. Errors and refusals go back to the model as notes. `stop` is not performed. For `ask`, call `confirm(name)`, and perform only on True. If `stuck` speaks, end with `done` False.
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
