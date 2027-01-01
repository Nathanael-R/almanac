---
title: Forget old pages
stage: Eyes and hands
file: oldpages.py
gives: A history that stays small, however long the task
prod: In a long browser task, most of the cost is old pages that nobody needs any more. Dropping them can be the biggest saving you make, and the answers sometimes get better too.
deep: context-engineering#What a summary must keep | context-engineering#Order for caching
---
After 20 steps, there are 20 pages in the conversation. The model has to read all of them each time, and 19 no longer exist. That is expensive, and it is even harmful: it might read a number on an old page, and click it.

So keep only the newest page. For the others, a short line is enough: "(an earlier page, 12 lines)".

But the **actions** must stay. They are the memory: what have I tried already? And the goal must stay, of course, or the agent no longer knows what it wants.

## How do you distinguish them?

Page messages have a mark, `kind`. With `pages[:-1]` you get all but the last one:

```python
messages = [
    {"role": "user", "content": "Book a room"},
    {"role": "user", "kind": "page", "content": "old\npage"},
    {"role": "assistant", "content": "click(1)"},
    {"role": "user", "kind": "page", "content": "new page"},
]
pages = [i for i, m in enumerate(messages) if m.get("kind") == "page"]
print("pages at", pages, "-> shorten", pages[:-1])
```

```output
pages at [1, 3] -> shorten [1]
```

`m.get("kind")` returns `None` if there is no mark, and does not fail.

## Change a copy

The complete history remains, for the log. The model gets a shortened copy. `{**m, "content": "..."}` copies a dictionary and replaces one entry:

```python
m = {"role": "user", "kind": "page", "content": "old\npage"}
short = {**m, "content": f"(an earlier page, {len(m['content'].splitlines())} lines)"}
print(short)
print(m["content"] == "old\npage")
```

```output
{'role': 'user', 'kind': 'page', 'content': '(an earlier page, 2 lines)'}
True
```

The original has not changed, and the other fields are there.

```predict
Q: Why not simply delete the old page messages completely?
- That would be exactly the same >> Read the conversation as the model would.
+ Then the actions stand there without any connection >> "click(1), click(3), click(2)" - on what? The short line shows that there was a page in between, and costs almost nothing.
- Because the program would crash >> It would run.
```

```build
=== task
1. Shorten only messages with `kind == "page"`. At the moment, the goal and the actions disappear as well.
2. The shortened message has lost its `role`. Copy everything, and replace only the content.
=== starter
def forget_pages(messages: list[dict], keep: int = 1) -> list[dict]:
    pages = [i for i, m in enumerate(messages)]
    old = set(pages[:-keep])
    return [{"content": f"(an earlier page, {len(m['content'].splitlines())} lines)"} if i in old else m
            for i, m in enumerate(messages)]
=== lines
pages = [i for i, m in enumerate(messages)] :: This also throws away the goal and the actions. Then the agent no longer knows what it wants.
{"content": :: `{**m, …}` copies everything and changes one entry. Without it the role is gone, and no API accepts the message.
=== check
Keeps the newest page :: forget_pages(M)[-1]["content"] == "new\npage"
Shortens the older one :: forget_pages(M)[1]["content"] == "(an earlier page, 3 lines)"
Keeps goal and actions :: [m["content"] for m in forget_pages(M) if m.get("kind") != "page"] == ["Book", "click(1)"]
Roles stay :: [m["role"] for m in forget_pages(M)] == [m["role"] for m in M]
The original is untouched :: forget_pages(M) is not M and M[1]["content"] == "a\nb\nc"
=== helpers
M = [{"role": "user", "content": "Book"}, {"role": "user", "kind": "page", "content": "a\nb\nc"}, {"role": "assistant", "content": "click(1)"}, {"role": "user", "kind": "page", "content": "new\npage"}]
=== hint
Only messages with `kind == "page"`, and `{**m, "content": …}`.
=== solution
def forget_pages(messages: list[dict], keep: int = 1) -> list[dict]:
    pages = [i for i, m in enumerate(messages) if m.get("kind") == "page"]
    old = set(pages[:-keep])
    return [{**m, "content": f"(an earlier page, {len(m['content'].splitlines())} lines)"} if i in old else m
            for i, m in enumerate(messages)]
```

## What you have now

A conversation that stays small, however long the task takes. In long tasks this is often the largest saving of all, and the answers get better too, because there is less to confuse the model.

The eyes and the hands are ready. In the second stage, the agent goes out onto the web.
