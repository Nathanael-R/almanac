---
title: Notice when it goes in circles
stage: Eyes and hands
file: stuck.py
gives: An alarm before the money is burned
prod: With only a step limit, an agent can waste 50 steps clicking the same button. Teams also stop it when nothing is changing. They count how often that happens, because it shows which pages it can't handle.
deep: agent-loop#Limits every loop needs
---
Agents get stuck in two ways. They repeat the same step: click, nothing, click, nothing. Or they swing: forward, back, forward, back.

Both have the same sign: **the same page and the same action, again**. Page alone is not enough, since you may do three different things on one page. Action alone is not either: "Next" three times in a row may be real progress.

```build
=== task
`stuck(history, times=3)`: `history` is a list of `(page text, action text)`. Return a sentence for the model if the latest pair has occurred at least `times` times in the last 8 steps, otherwise `""`.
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
