---
title: Tool search: fifty tools, five on the table
stage: The parts that do the work
file: toolbox.py
gives: An agent that finds tools instead of carrying them all
prod: The big model providers now have tool search built in. With dozens of tools in the prompt, each turn costs more, and the model starts to mix up the ones with similar names.
deep: tool-use#Many tools | harness#Tools on demand
---
Every tool has a name, a description, and a list of arguments. All of this is sent again at each step. With five tools nobody notices. With fifty, two things go wrong: every step gets expensive, and the model mixes up `close_ticket` and `close_task`. This is called [[tool-overload]].

The solution is the same as for skills. The agent starts with a few tools on the table, the **core**. One more tool, `search_tools`, looks for others in the cupboard.

## Find a tool by its words

Split the question and the description into words, and count how many appear in both. With sets, that is one sign, `&`:

```python
import re

def words(text):
    return set(re.findall(r"\w+", text.lower()))

want = words("sales rows of the week")
for text in ["sales rows: all rows of one week", "book room: a meeting room", "list meetings: of a day"]:
    print(text, "->", sorted(want & words(text)))
```

```output
sales rows: all rows of one week -> ['of', 'rows', 'sales', 'week']
book room: a meeting room -> []
list meetings: of a day -> ['of']
```

The third one shows a problem: "of" is in both, and it says nothing. So such little words are removed first. The class does that already, in `score`.

If nothing fits, say so. A search that returns three tools by chance is worse than none, because the model will use one of them.

## New tools go to the end

You know from **Prompt lab** that a provider charges less if a request begins exactly as the last one did ([[prompt-cache]]). The list of tools stands right at the beginning. So where should a newly found tool go?

```python
before = ["save_file", "send_mail"]
appended = before + ["sales_rows"]
in_order = sorted(appended)
print(appended[:2] == before, appended)
print(in_order[:2] == before, in_order)
```

```output
True ['save_file', 'send_mail', 'sales_rows']
False ['sales_rows', 'save_file', 'send_mail']
```

Sorted by name it looks tidier, but the beginning has changed, and everything after it has to be paid in full.

```predict
Q: The model calls `start_payroll`, a tool that is not on the table. It has guessed the name. What should happen?
- Run it, since the tool exists >> It has never seen what the tool does. It starts the payroll because the name sounded right.
+ Refuse, and say that it should use `search_tools` >> Then it reads the description first, and can decide whether this is the right one.
- Stop the whole task >> A wrong guess is no disaster if the answer is helpful.
```

```build
=== task
Three things in `Toolbox` are wrong:

1. `search` should keep only tools with a score above 0.
2. Found tools go to the end of `self.visible`, without sorting.
3. `call` should raise a `ValueError` for a tool that is not visible, and mention `search_tools`.
=== starter
import re

class Toolbox:
    def __init__(self, tools: dict, core: list[str]):
        self.tools, self.visible = tools, list(core)

    def menu(self) -> list[str]:
        return list(self.visible)

    def score(self, name: str, words: str) -> int:
        text = f"{name.replace('_', ' ')} {self.tools[name]['description']}".lower()
        small = {"a", "the", "of", "in", "to", "and", "for", "with", "all", "one"}
        return len((set(re.findall(r"\w+", words.lower())) - small) & set(re.findall(r"\w+", text)))

    def search(self, words: str, k: int = 3) -> str:
        hidden = [name for name in self.tools if name not in self.visible]
        hits = [name for name in hidden if True]
        found = sorted(hits, key=lambda name: -self.score(name, words))[:k]
        self.visible = sorted(self.visible + found)
        return "\n".join(f"{name}: {self.tools[name]['description']}" for name in found) or "No tool fits."

    def call(self, name: str, args: dict) -> str:
        return str(self.tools[name]["run"](**args))
=== lines
def call(self, name: str, args: dict) -> str: :: Models guess names. This one now runs `start_payroll` because it sounded right.
if True :: Nothing fits, and three random tools appear on the table. The model will use one of them.
self.visible = sorted(self.visible + found) :: A new tool slips in the middle. The start of the request changes, and the [[prompt-cache]] is worth nothing.
=== check
Starts with the core :: _box().menu() == ["save_file", "send_mail"]
Finds what is needed :: "sales_rows" in _after("sales rows of the week").menu()
New ones go to the end :: _after("sales rows of the week").menu()[:2] == ["save_file", "send_mail"]
Says when nothing fits :: _box().search("submarine") == "No tool fits."
Does not run hidden tools :: "search_tools" in _try("start_payroll")
Runs visible ones :: _after("weekly sales rows").call("sales_rows", {"week": "50"}).endswith("orders")
=== helpers
from office import TOOLS
def _box(): return Toolbox(TOOLS, ["save_file", "send_mail"])
def _after(w): b = _box(); b.search(w); return b
def _try(n):
    try: return str(_box().call(n, {}))
    except ValueError as e: return str(e)
=== hint
Compare sets of words. Split the name at the underscore, so that `sales_rows` contains "sales" and "rows".
=== solution
import re

class Toolbox:
    def __init__(self, tools: dict, core: list[str]):
        self.tools, self.visible = tools, list(core)

    def menu(self) -> list[str]:
        return list(self.visible)

    def score(self, name: str, words: str) -> int:
        text = f"{name.replace('_', ' ')} {self.tools[name]['description']}".lower()
        small = {"a", "the", "of", "in", "to", "and", "for", "with", "all", "one"}
        return len((set(re.findall(r"\w+", words.lower())) - small) & set(re.findall(r"\w+", text)))

    def search(self, words: str, k: int = 3) -> str:
        hidden = [name for name in self.tools if name not in self.visible]
        hits = [name for name in hidden if self.score(name, words) > 0]
        found = sorted(hits, key=lambda name: -self.score(name, words))[:k]
        self.visible += found
        return "\n".join(f"{name}: {self.tools[name]['description']}" for name in found) or "No tool fits."

    def call(self, name: str, args: dict) -> str:
        if name not in self.visible:
            raise ValueError(f"{name} is not on the menu. Look for it with search_tools.")
        return str(self.tools[name]["run"](**args))
```

## What you have now

A tidy desk with a large cupboard behind it. The big providers have built this search into their own services by now.

The agent finds instructions and tools. Next comes the question of what it is allowed to do with them.

```play Look for a tool
text words = who has holiday this week :: The model searches for
===
import view
from office import TOOLS
from toolbox import Toolbox
b = Toolbox(TOOLS, ["save_file", "send_mail"])
view.message("search_tools answers", b.search(words)); view.say(f"On the table now: {', '.join(b.menu())}. In the cupboard: {len(TOOLS) - len(b.menu())}.")
```
