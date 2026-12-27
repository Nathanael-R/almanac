---
title: Bring back the right three
stage: The parts that do the work
file: recalling.py
gives: A short note in the prompt, with what matters now
prod: Production memory systems rank stored facts by blending [[embedding|embedding]] similarity, recency, and importance, and prefixing the injected block with a "may be out of date" note encourages the model to verify stale details rather than state them as gospel.
deep: memory#Reading is half the work | context-engineering#Resolve conflicts before the model sees them
---
Once an assistant has learned dozens or hundreds of facts about a person, stuffing every single one into the system prompt wastes tokens and feels uncanny: nobody asking "What time is it?" wants the assistant chiming in about their six-year-old daughter. Selective recall chooses just the few facts that actually belong in *this* turn.

Good recall balances three signals. Safety-critical facts like `allergy` or `name` sit in an `ALWAYS` set so they never get missed by a weak keyword match; topic-specific facts like `city` surface only when the question mentions words like `"near"` or `"weather"`; and older memories gently decay with age so fresher context wins ties, formatted with a clear note that older memories may be out of date.

```build
=== task
Score a fact: 10 if its key is in `ALWAYS`, plus 2 for each `TOPICS[key]` word found in the question, minus `(today - seen) / 100`. Return the best `k` with a score above 0. `memory_note` writes one line per fact as `key: value (day N)` under a heading that says the notes may be out of date.
=== starter
ALWAYS = {"allergy", "name"}
TOPICS = {"city": ["near", "weather", "where", "local"], "allergy": ["food", "snack", "eat"], "daughter_age": ["child", "kid", "daughter", "present"]}

def recall(facts: list[dict], question: str, today: int, k: int = 3) -> list[dict]:
    return facts[:k]

def memory_note(facts: list[dict]) -> str:
    return "\n".join(f"{f['key']}: {f['value']}" for f in facts)
=== lines
ALWAYS = :: Missing an allergy can hurt somebody. Missing a favourite colour cannot. Such things must not depend on whether a search happens to find them.
return facts[:k] :: The oldest three, whatever the question. Irrelevant memories are not harmless: the model likes to use what it sees, and "How is your daughter?" in a question about taxes is creepy.
return "\n".join( :: If nothing was found, return an empty string. An empty heading makes models apologise for having no memory.
=== check
Always brings the allergy :: "allergy" in _keys("What time is it?")
City when it matters :: "city" in _keys("Any café near me?") and "city" not in _keys("What time is it?")
At most k :: len(recall(_f(), "near food kid", 30, 2)) == 2
The note warns :: "out of date" in memory_note(_f()) and "city: Accra (day 20)" in memory_note(_f())
Nothing means nothing :: memory_note([]) == ""
=== helpers
def _f(): return [{"key": k, "value": v, "seen": d} for k, v, d in [("city", "Accra", 20), ("allergy", "peanuts", 3), ("daughter_age", "six", 30)]]
def _keys(q): return [f["key"] for f in recall(_f(), q, 30)]
=== hint
`words = question.lower()`, `sum(2 for w in TOPICS.get(f["key"], []) if w in words)`.
=== solution
ALWAYS = {"allergy", "name"}
TOPICS = {"city": ["near", "weather", "where", "local"], "allergy": ["food", "snack", "eat"], "daughter_age": ["child", "kid", "daughter", "present"]}

def recall(facts: list[dict], question: str, today: int, k: int = 3) -> list[dict]:
    words = question.lower()
    def score(f):
        return 10 * (f["key"] in ALWAYS) + sum(2 for w in TOPICS.get(f["key"], []) if w in words) - (today - f["seen"]) / 100
    return sorted((f for f in facts if score(f) > 0), key=score, reverse=True)[:k]

def memory_note(facts: list[dict]) -> str:
    if not facts:
        return ""
    return "\n".join(["Notes from earlier chats. They may be out of date:"] + [f"{f['key']}: {f['value']} (day {f['seen']})" for f in facts])
```

```work Tobi, product
"Users say it's creepy that the assistant mentions their kids. Turn memory off?"
- "Yes, too risky." >> Then the allergy goes too, and that one is useful.
+ "Let me look at what we recall. We probably add facts that have nothing to do with the question." >> A rule for relevance solves most of it. A page where users see and delete their memories solves the rest.
- "Tell the model to be less creepy." >> It uses what you give it. Give it less.
```
