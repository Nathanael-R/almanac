---
title: Release in rings, the careful ones last
stage: The parts that do the work
file: stages.py
gives: Changes that reach the careful customers last
prod: Microsoft calls these **rings**, and you'll also hear "progressive delivery". Cautious customers get changes last. Some contracts even ask for two weeks' notice before you change the model, or the right to stay on the old one for a while.
deep: deployment#Releasing | deployment#Rolling back, really | deployment#Canary, with numbers
---
A new model is better on average. For one large customer, however, it changes the layout of their reports, and three hundred people cannot work. "Better on average" does not help them.

So a new version does not reach everybody at once. The customers stand in **rings**:

| Ring | Who |
|---|---|
| 0 | your own team |
| 1 | volunteers who like new things |
| 2 | most customers |
| 3 | the careful ones, such as banks |

A release has a number that says how far it has got:

```python
customers = {"we": 0, "beta": 1, "acme": 2, "bank": 3}
for reached in [0, 2, -1]:
    print(f"ring {reached}:", [c for c, ring in customers.items() if ring <= reached])
```

```output
ring 0: ['we']
ring 2: ['we', 'beta', 'acme']
ring -1: []
```

With -1 nobody has it. This is how you take it back: a single number, and everybody has the old version again.

## Some want to stay

Some contracts say: "The model may only change if we agree." Such customers are **pinned** to a version. This is stronger than any ring.

## When does it go on?

```predict
Q: The new version has been in ring 1 for a week. Ten answers were checked, and all of them were good. Does it go on to ring 2?
- Yes, a week is long enough >> The calendar does not know how good it is.
+ No, ten answers prove nothing >> What counts is evidence, and not time. In ring 1 there are few people, so it may take a while.
- Yes, 10 out of 10 is perfect >> With 10 coins, "heads" 8 times is not that rare either.
```

So there are three possible answers:

```python
from stages import next_ring

for answers, quality in [(50, 0.99), (500, 0.90), (500, 0.80)]:
    print(answers, "answers,", quality, "->", next_ring(1, answers, quality, old=0.91))
```

```output
50 answers, 0.99 -> 1
500 answers, 0.9 -> 2
500 answers, 0.8 -> -1
```

Too few answers: stay. About as good as before: go on. Clearly worse, by more than 0.02: -1, back.

```build
=== task
1. `version_for(customer, release)` gives everybody the new version. If the customer is `pinned`, that version applies. Otherwise they get the new one only if their `ring` is not above the ring of the release.
2. `next_ring` always goes on. With fewer than `need` answers it stays. If the quality is more than 0.02 below the old one, it returns -1. Otherwise it goes one ring further.
=== starter
def version_for(customer: dict, release: dict) -> str:
    return release["new"]

def next_ring(ring: int, answers: int, quality: float, old: float, need: int = 200) -> int:
    return ring + 1
=== lines
return release["new"] :: Everybody at once. If it goes wrong, it goes wrong for everybody.
return ring + 1 :: A calendar would do the same. The question is not how much **time** has passed, but how much **evidence** there is. Ten good answers prove nothing. Check the number first.
=== check
Early rings get it :: version_for({"ring": 0}, _R) == "v2" and version_for({"ring": 1}, _R) == "v2"
Later rings wait :: version_for({"ring": 2}, _R) == "v1"
A pinned customer stays :: version_for({"ring": 0, "pinned": "v0"}, _R) == "v0"
Goes on with evidence :: next_ring(1, 500, .90, .91) == 2
Waits without :: next_ring(1, 50, .50, .91) == 1
Takes it back :: next_ring(1, 500, .80, .91) == -1
=== helpers
_R = {"new": "v2", "old": "v1", "ring": 1}
=== hint
`if customer.get("pinned"): return customer["pinned"]`. With ring -1, nobody gets the new version, because every ring is larger.
=== solution
def version_for(customer: dict, release: dict) -> str:
    if customer.get("pinned"):
        return customer["pinned"]
    return release["new"] if customer["ring"] <= release["ring"] else release["old"]

def next_ring(ring: int, answers: int, quality: float, old: float, need: int = 200) -> int:
    if answers < need:
        return ring
    return -1 if quality < old - 0.02 else ring + 1
```

## What you have now

A way to change things without frightening anybody. Your own team notices mistakes first, and the bank last.

But do not promise anybody that they can stay on an old version for ever. The provider will switch it off one day.

You have all the rules. In the second stage, a product is made out of them.

```work Kofi, backend
"Acme wants to stay on the old model for ever. Can we pin them?"
- "Sure, one setting." >> The provider switches that model off next year. Then it is an emergency.
+ "We can pin them until the provider retires it. Let's offer to run their own test cases on the new one now." >> Pinning buys time, not eternity. Their fear is usually about one concrete case, and that you can test.
- "No, everybody gets the same." >> Then their legal department decides, not you.
```
