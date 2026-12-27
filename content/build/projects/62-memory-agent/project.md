---
title: An assistant that remembers you
level: Large
summary: Language models start every request with a blank slate. Build memory as real software: saving facts, updating stale ones, recalling what matters today, and deleting on request.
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

## Where you see this in real products

Persistent memory is what turns a one-off Q&A box into an assistant that actually feels like it knows your context over weeks and months:

- **Consumer assistants.** ChatGPT, Claude, and Gemini all remember your role, preferences, and ongoing projects across sessions using this exact pattern: extracting candidate facts from conversation, reconciling updates, and injecting the most relevant notes into future prompts.
- **Long-horizon agents.** Autonomous agents that run across days cannot keep every past message inside a single context window, so they maintain structured notes in files or tables and refresh their working memory as tasks evolve.
- **Dedicated memory layers.** Tools such as Mem0, Zep, and Letta package these mechanics into drop-in services, yet under the hood, every one of them comes down to a structured store, an extraction model, and a ranking function that balances relevance against recency.

## What to look for on an engineering team

Ask someone on the team to pull up **one real user's memory store as a readable table**. If nobody can inspect what the assistant "believes" about a user, engineers cannot debug weird personalization bugs, and users cannot correct mistakes or exercise their right to be forgotten. As you scan that table, watch out for two classic bugs: contradictory facts sitting side by side (like two different home cities) and untrusted text copied out of a pasted email or web page accidentally saved as the user's own preference.

## Production stack, trade-offs, and what blows up

The pure-Python memory table you build here runs locally with simple key-value history; production stacks combine **Postgres** (structured profile tables plus an audit log) and **`pgvector`** or **Qdrant** for episodic recall, or adopt specialized layers like **Mem0**, **Zep**, and **Letta**. Rolling your own schema gives you deterministic conflict resolution, strict retention policies, and cheap debugging, whereas managed memory services accelerate extraction and temporal graphs at the cost of opaque retrieval scoring and another vendor holding sensitive user profiles.

- **Unbounded memory injection:** Stuffing every recalled note into the system prompt silently crowds out task context, bloats token spend on every turn, and busts prefix prompt caching whenever memory order shifts.
- **Prompt-injected memory poisoning:** Saving facts extracted from untrusted emails or web pages without provenance checks lets an attacker plant persistent instructions that hijack the user's future sessions.
- **Incomplete deletion on GDPR/CCPA erasure:** Deleting the user's profile row while leaving extracted memories inside vector indexes, nightly evaluation snapshots, or LLM provider logs creates an immediate compliance violation.
