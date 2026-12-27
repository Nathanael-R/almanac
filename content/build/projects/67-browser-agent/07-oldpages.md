---
title: Forget old pages
stage: Eyes and hands
file: oldpages.py
gives: A history that stays small, however long the task
prod: In a long browser task, most of the cost is old pages that nobody needs any more. Dropping them can be the biggest saving you make, and the answers sometimes get better too.
deep: context-engineering#What a summary must keep | context-engineering#Order for caching
---
After 20 steps, the conversation contains 20 pages. 19 of them no longer exist. The model pays for them at each step, and worse, it may read an old number and click it.

Keep the newest page in full. Replace older ones with a short line. The **actions** stay, because they are the memory of what was tried.

```build
=== task
`forget_pages(messages, keep=1)` returns a new list. Page messages (those with `kind == "page"`), except the last `keep`, get the content `(an earlier page, N lines)`. Everything else stays, and the original list is not changed.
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
