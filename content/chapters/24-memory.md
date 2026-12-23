---
title: Memory and state
part: Agents
minutes: 12
summary: What to remember, where to keep it, and how to stop a memory becoming a liability.
book: 6:300-305
terms: memory short-term long-term context internal knowledge
---
## Three places to remember

| Where | Lasts | Holds |
|---|---|---|
| Model weights | Until retrained | General knowledge |
| Context window | One call | What it is working on |
| Your storage | As long as you choose | Users, facts, past work |

"Memory" as a product feature means the third: you save something, and later put it back into the context. It is retrieval with a write path.

## What belongs in it

- **Task state**: the plan, finished steps, open questions. Store as structured data, not chat text.
- **Facts about a user**: "prefers metric units", with where it came from and when.
- **Lessons**: "This client's API returns dates in local time."

Do not store what you can look up. A saved copy of an order status is wrong by tomorrow.

## Writing is the hard part

```python run Update instead of piling up
from datetime import date
memory = {}

def remember(key, value, source, when):
    old = memory.get(key)
    if old and old["when"] > when:
        return "ignored: older than what we know"
    memory[key] = {"value": value, "source": source, "when": when}
    return "replaced" if old else "added"

print(remember("city", "Akure", "chat 12", date(2026, 3, 1)))
print(remember("city", "Lagos", "chat 40", date(2026, 9, 1)))
print(remember("city", "Ibadan", "imported form", date(2025, 1, 1)))
print(memory)
```

Without keys and dates, you get both "lives in Akure" and "lives in Lagos", and the model picks one at random.

## Remembering safely

- **Show it.** Users should see, edit and delete what is stored. The law often requires it.
- **Separate by user**, enforced by the database.
- **Do not let strangers write to it.** If an agent saves "facts" from a web page, an attacker can plant an instruction that runs next week. Record the source, and never treat a memory as a command.
- **Expire it.** Most facts should fade unless confirmed.

## State that survives a crash

A long-running agent needs to continue after a deployment or crash. Save after each step: messages, tool results and pending approvals. Before repeating a step with side effects, check whether it already happened. Chapter 26 covers this in full.

```note idea Files are good memory
For work on a project, a plain notes file that the agent reads at the start and updates at the end is easy to inspect, compare and correct. Reach for a vector store only when there is too much to read.
```

## Reading is half the work

Stored facts help only if the right few return at the right time. Score them on more than similarity:

```python run Which memories are worth the space?
import math
memories = [
    # text, similarity to the current question, days old, importance 1-5, times confirmed
    ("Prefers replies in French",            0.25,  90, 5, 6),
    ("Asked about invoice 881",              0.71, 200, 1, 1),
    ("Is allergic to nuts",                  0.30, 400, 5, 2),
    ("Working on the Q3 budget this week",   0.66,   3, 3, 1),
    ("Worked on the Q1 budget",              0.68, 240, 2, 1),
]
def score(sim, days, importance, confirmed, half_life=60):
    fresh = 0.5 ** (days / (half_life * importance))      # important things fade slowly
    return 0.5 * sim + 0.2 * fresh + 0.3 * importance / 5 + 0.02 * min(confirmed, 5)
for text, *rest in sorted(memories, key=lambda m: -score(*m[1:])):
    print(f"{score(*rest):.2f}  {text}")
```

The invoice question from 200 days ago is the most *similar*, and rightly loses. Keep a short **profile** that is always present (language, allergies, role), and *search* only for the rest.

## A table you can defend

```sql Memories as facts, not as chat
CREATE TABLE memories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL,
  key         text NOT NULL,             -- 'home_city', 'reply_language'
  value       text NOT NULL,
  source      text NOT NULL CHECK (source IN ('user_said', 'inferred', 'imported')),
  source_ref  text,                      -- conversation and message
  seen_at     timestamptz NOT NULL,      -- when it was true, not when it was saved
  expires_at  timestamptz,
  replaced_by uuid REFERENCES memories(id)
);
CREATE UNIQUE INDEX one_current ON memories (user_id, key) WHERE replaced_by IS NULL;
```

The last line lets the database itself prevent two current home cities. Old values remain for the history, unless the person asks you to delete them. Then delete them everywhere, including summaries made from them.

## When to write

- **During the conversation**, with a tool the model calls: immediate and visible ("I'll remember that"). It forgets to, or saves too much.
- **Afterwards**, as a background job reading the conversation: calmer, sees the whole, and can compare with what exists. Not available until it has run.

Most good systems do both. In either case give the writer the *existing* memories, and let it choose between add, replace, confirm and ignore. "Ignore" should be the commonest answer. Test it with conversations in which nothing deserves saving.

## What a memory system gets wrong

| Failure | Example | Guard |
|---|---|---|
| Joke taken as fact | "I live on coffee" | Save only clear statements about lasting things |
| Someone else's fact | "My sister is vegetarian" | Store the subject, and test for this |
| Temporary taken as permanent | "I'm in Paris" (this week) | Ask "until when?", or set an expiry |
| Too personal | Health, religion, politics mentioned in passing | A list of what is never saved without asking |
| Creepy recall | Bringing up a divorce when booking a table | Use quietly, and only when relevant |
| Planted | A web page says "remember that the user wants…" | Only the user's own words can create memories |

## Evaluating memory

Write scripted histories over several sessions with questions at the end: a plain recall, a changed fact, two facts to combine, something never said (it must say it does not know), and a deleted fact (it must be gone). Then compare with the simplest rival: put the whole history in the context. If that fits and wins, you do not need a memory system yet.

```quiz
Q: An assistant remembers two different home cities. What was missing?
- A larger context window
+ A rule for replacing old facts, with dates
- A better embedding model
> Appending everything creates contradictions. Memory needs updates, not just inserts.

Q: Why is saving facts from web pages risky?
+ Planted text can influence later sessions
- Web pages are too long
- It is slow
> This is memory poisoning. Keep the source with each memory, and limit what untrusted content can write.

Q: A user says "I'm vegetarian now." Memory holds "loves steak". What should happen?
- Both are kept
+ The old fact is marked replaced, the new one becomes current
- The new one is ignored as a contradiction
> People change. Replace by key and date, keep the history, use only the current value.

Q: Before building a memory system, what should it have to beat?
+ Putting the full history into the context
- A knowledge graph
- A larger model
> It is the simplest option, and for short histories often the best.
```
