---
title: An assistant that remembers you
level: Large
summary: A language model forgets everything after each conversation. Build a memory for it as real software. It stores facts, updates what has changed, recalls what matters today, and deletes on request.
teaches: Writing memories, updates and history, recall by relevance and age, protection against poisoned memories, the right to be forgotten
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

## What you will build

In January, Amara tells her assistant that she is allergic to peanuts. In March she asks for an idea for a snack, and gets: "How about a peanut bar?" The assistant is not careless. It has simply never heard of the allergy, because a language model remembers **nothing** between two conversations.

You build what is missing: a [[memory]]. At the end you have a small chat program that remembers across days and restarts. Its owner can look inside, ask where a fact comes from, and delete it.

The model that answers is a stand-in in `friend.py`, so everything runs in your browser. Like a real model, it can use only what is in its prompt.

## Before you start

You need dictionaries, classes and list comprehensions. In lesson 5 a small database is used. If you have done **ContextTrace**, you know it already. If not, everything you need is explained.

## How the lessons connect

1. **What to keep** (lesson 1): short facts, not whole conversations.
2. **What is true now** (lesson 2): people move house, and facts change.
3. **What to bring back** (lesson 3): the right three facts, not all three hundred.
4. **What must stay out** (lesson 4): poisoned and expired memories.
5. **The program** (lessons 5 to 7): a database, the conversation, and controls for the user.

## Why this matters at work

The assistants of the big providers remember people in this way. Agents that work on a task for days need the same thing, to know tomorrow what they found out today. There are finished products for it, such as Mem0, Zep and Letta. Inside, all of them do these steps: extract, store, choose.

If you join a team that has such a memory, ask to see the stored memories of **one** person as a table. If nobody can show them, nobody can say why the assistant claims something strange.

## In production

The facts are usually in a normal database such as PostgreSQL. If there are very many, a vector search helps to find the fitting ones.

What goes wrong most often:

- **Everything goes into the prompt.** It gets longer and longer, costs more and more, and the important things are lost in it.
- **Strangers write into the memory.** An instruction in an email is saved as if the user had said it, and it works in every conversation from then on.
- **Deleted only in one place.** The fact is gone from the table, but not from the search index and the backups.
