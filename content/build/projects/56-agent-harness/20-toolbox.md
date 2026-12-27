---
title: Fifty tools, five on the table
stage: The parts that do the work
file: toolbox.py
gives: An agent that finds tools instead of carrying them all
prod: Major model providers now offer dynamic tool search as a built-in feature for the exact same reason: once dozens of tool schemas fill up the prompt, every turn gets slower and pricier, and the model starts mixing up similar names.
deep: tool-use#Many tools | harness#Tools on demand
---
Every tool you hand an agent comes with a name, description, and parameter schema that get resent on every single turn. Once you wire up fifty office tools, two problems hit at once: your prompt balloons in cost before the conversation even begins, and the model starts confusing look-alike actions such as `close_ticket` and `close_task`. That is [[tool-overload]].

The fix is to keep the desk uncluttered. Start the agent with only a handful of core tools (like `save_file` and `send_mail`) plus one discovery tool, `search_tools`. When a task needs weekly sales data, the agent searches the cupboard, pulls only the matching tools onto the end of its menu, and leaves the rest out of sight.

```build
=== task
`menu()` returns the names of the visible tools: the core ones first, then found ones **in the order they were found**. `search(words, k)` ranks the hidden tools by how many of the words appear in name and description, makes the best `k` with at least one hit visible, and returns their lines `name: description`, or `"No tool fits."`. `call` runs a visible tool. For others it raises `ValueError`: use `search_tools`.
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

```play Look for a tool
text words = who has holiday this week :: The model searches for
===
import view
from office import TOOLS
from toolbox import Toolbox
b = Toolbox(TOOLS, ["save_file", "send_mail"])
view.message("search_tools answers", b.search(words)); view.say(f"On the table now: {', '.join(b.menu())}. In the cupboard: {len(TOOLS) - len(b.menu())}.")
```
