---
title: An assistant that remembers you
level: Large
summary: Models forget everything after each request. Memory is something you build, and the difficult part is not storing. It is deciding what to keep, what is no longer true, and what to forget.
teaches: Memory writing, updates and history, recall by relevance and age, the right to be forgotten
milestones: The parts that do the work :: It keeps facts and knows which are old | The working program :: It remembers across restarts, and people can look inside
run: python run.py
---
```play Six weeks with one user
look :: Which facts change between the days? Which one should fade?
pick today = 25:Day 25, 1:Day 1, 40:Day 40 :: Today
text ask = Can you suggest a snack near me? :: They ask
===
from recording import facts_from
from memorystore import Memory
from recalling import recall, memory_note
from talk import TALK, find_facts
import view
m = Memory()
for day, text in TALK:
    if day <= today:
        for key, value in facts_from(text, find_facts): m.put("amara", key, value, day, text)
view.table(["Key", "Value", "Since day", "Before that"], [[f["key"], f["value"], f["day"], ", ".join(h["value"] for h in m.history("amara", f["key"])[:-1]) or "-"] for f in m.current("amara")])
view.message("Added to the prompt", memory_note(recall(m.current("amara"), ask, today)) or "(nothing)")
```

## Where you meet it

- **ChatGPT, Claude and Gemini** remember things between chats in this way.
- **Agents that work for days** keep notes in files or a table, because their context is emptied again and again.
- **Products**: Mem0, Zep, Letta. Under the hood: a table, a model that extracts, and a search.

## If you join a team that uses it

Ask to see *one user's* memory as a table. If nobody can show it to you, nobody can correct it, and the user cannot either. Then look for facts that contradict each other, and for facts that came from a document instead of from the person.
