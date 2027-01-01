---
title: Recall: bring back the right three
stage: The parts that do the work
file: recalling.py
gives: A short note in the prompt, with what matters now
prod: Real systems choose memories by how relevant they are (using [[embedding|embeddings]]), how recent and how important. It also helps to tell the model that they "may be out of date", so it checks before it states an old address as fact.
deep: memory#Reading is half the work | context-engineering#Resolve conflicts before the model sees them
---
Somebody asks: "What time is it?" The assistant knows 300 facts about this person. If it gets all of them in the prompt, three things happen. It costs money with every message. The important ones are lost among the others. And the assistant says: "It is four o'clock. How is your daughter?" Models like to use what they see, and people find that creepy.

So before each answer, choose a few facts. Three questions help.

## 1. Would it be dangerous to miss it?

If the assistant forgets a favourite colour, nothing happens. If it forgets an allergy, somebody may be harmed. Such facts are **always** included, and do not depend on whether a search happens to find them.

## 2. Does it fit the question?

Here a list of words for each fact is enough. (In production you would compare [[embedding|embeddings]], and so also recognise related words.)

```python
topics = {"city": ["near", "weather", "where"], "daughter_age": ["child", "present"]}
question = "What's the weather like?".lower()
for key, words in topics.items():
    print(key, sum(2 for w in words if w in question))
```

```output
city 2
daughter_age 0
```

## 3. How old is it?

A fact from last week is more reliable than one from two years ago. So subtract a little for its age. Together, this gives one number:

```python
today = 30
facts = [("allergy", True, 0, 3), ("city", False, 1, 20), ("daughter_age", False, 0, 30)]
for key, always, hits, seen in facts:
    print(key, round(10 * always + 2 * hits - (today - seen) / 100, 2))
```

```output
allergy 9.73
city 1.9
daughter_age 0.0
```

Notice `10 * always`: `True` counts as 1, and `False` as 0. The allergy is far ahead. The daughter gets nothing and stays out.

## Tell the model what this is

The chosen facts go into the prompt under a heading that says that they **may be out of date**. Then the model asks "Do you still live in Accra?", instead of stating it.

```predict
Q: Nothing fits the question. What should `memory_note` return?
- The heading, with nothing under it >> Then many models write: "Unfortunately I have no notes about you." Nobody asked for that.
+ An empty text >> No memories, no heading. The model does not even know that something could have been there.
- All facts, to be on the safe side >> That is what you wanted to avoid.
```

```build
=== task
1. `recall`: calculate for each fact 10 points if its key is in `ALWAYS`, plus 2 for each word from `TOPICS` that occurs in the question, minus `(today - seen) / 100`. Return the best `k` with more than 0 points.
2. `memory_note`: under the heading, write one line per fact, as `key: value (day N)`, with the day from `seen`. For an empty list, return `""`.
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

## What you have now

An assistant that remembers what matters now, and is silent about the rest. This is half of the work in any memory. Storing is easy, and choosing is the art.

Up to now you have assumed that everything in the memory was put there honestly.

```work Tobi, product
"Users say it's creepy that the assistant mentions their kids. Turn memory off?"
- "Yes, too risky." >> Then the allergy goes too, and that one is useful.
+ "Let me look at what we recall. We probably add facts that have nothing to do with the question." >> A rule for relevance solves most of it. A page where users see and delete their memories solves the rest.
- "Tell the model to be less creepy." >> It uses what you give it. Give it less.
```
