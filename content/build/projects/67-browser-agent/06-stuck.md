---
title: Notice when it goes in circles
stage: Eyes and hands
file: stuck.py
gives: An alarm before the money is burned
prod: With only a step limit, an agent can waste 50 steps clicking the same button. Teams also stop it when nothing is changing. They count how often that happens, because it shows which pages it can't handle.
deep: agent-loop#Limits every loop needs
---
An agent clicks on "Home". It lands on the start page, sees "Home" again, and clicks on it. If there is only a maximum number of steps, it does this fifty times, and each time you pay.

There are two kinds of circle:

- **Repeating**: click, nothing, click, nothing.
- **Swinging**: forward, back, forward, back.

## How do you recognise a circle?

If you look only at the action, you get false alarms. "Next" three times in a row can be real progress, if there is a new page each time. If you look only at the page, it is wrong as well, since you can do three different things on one page. What counts is **both together**:

```python
clicking_next = [("page 1", "click(9)"), ("page 2", "click(9)"), ("page 3", "click(9)")]
in_circles = [("home", "click(1)"), ("home", "click(1)"), ("home", "click(1)")]
for history in [clicking_next, in_circles]:
    actions = [action for _, action in history]
    print("action:", actions.count(actions[-1]), "| page and action:", history.count(history[-1]))
```

```output
action: 3 | page and action: 1
action: 3 | page and action: 3
```

The actions look the same in both cases. The pairs show the difference. `count` compares pairs as a whole.

## Only the recent past

What happened 30 steps ago does not matter any more. Perhaps it was right to go back to the start page. So look only at the last 8:

```python
history = ["a", "a"] + ["b"] * 8 + ["a"]
print(history.count("a"), history[-8:].count("a"))
```

```output
3 1
```

## Say it to the agent

The function returns a sentence, and not just true or false. It can be shown to the model: "You did this 3 times and nothing changed. Try something else."

```predict
Q: An agent swings between two pages: A, B, A, B, A. Does your method notice this?
- No, since no step is the same as the one before >> You are comparing only neighbours. What does `count` do?
+ Yes, because the pair for A occurs three times >> It does not matter what was in between.
- Only if it takes more than 50 steps >> It notices it at the fifth.
```

```build
=== task
Two things are wrong in `stuck`:

1. It compares only the actions. Count the whole pair of page and action, in the last 8 steps.
2. It sounds the alarm at once. Only report it from `times` on.
=== starter
def stuck(history: list[tuple], times: int = 3) -> str:
    if not history:
        return ""
    seen = [a for _, a in history[-8:]].count(history[-1][1])
    if seen >= 1:
        return f"You did {history[-1][1]} on this same page {seen} times and nothing changed. Try something else or finish."
    return ""
=== lines
seen = [a for _, a in history[-8:]].count(history[-1][1]) :: This only compares actions. Clicking "Next" through 3 different pages is fine. Compare the page as well.
if seen >= 1: :: Everything has happened at least once: just now.
=== check
Repeating :: stuck([("p", "click(1)")] * 3) != ""
Swinging :: stuck([("a", "x"), ("b", "y"), ("a", "x"), ("b", "y"), ("a", "x")]) != ""
Different pages are progress :: stuck([("p1", "click(9)"), ("p2", "click(9)"), ("p3", "click(9)")]) == "" :: compare the page as well
Once is nothing :: stuck([("p", "click(1)")]) == ""
Long ago does not count :: stuck([("a", "x")] * 2 + [(str(i), "y") for i in range(8)] + [("a", "x")]) == ""
An empty history :: stuck([]) == ""
=== helpers

=== hint
`history[-8:].count(history[-1])` counts equal pairs.
=== solution
def stuck(history: list[tuple], times: int = 3) -> str:
    if not history:
        return ""
    seen = history[-8:].count(history[-1])
    if seen >= times:
        return f"You did {history[-1][1]} on this same page {seen} times and nothing changed. Try something else or finish."
    return ""
```

## What you have now

An alarm that goes off before the money is burned. Write down how often it does. If it is always the same page, you know where your agent has problems.

With each step, the conversation gets longer. Does it have to keep everything?
