---
title: New versions, customer by customer
stage: The parts that do the work
file: stages.py
gives: Changes that reach the careful customers last
prod: Known as deployment **rings** at Microsoft and "progressive delivery" across the industry, staged rollouts protect risk-averse accounts while still letting you ship fast. Enterprise contracts often require it explicitly, sometimes with a two-week notice window or a temporary version pin before a model upgrade lands.
deep: deployment#Releasing | deployment#Rolling back, really | deployment#Canary, with numbers
---
A new model release can score higher on your overall benchmark and still break one big customer's workflow. Shipping to every tenant at once turns a localized quirk into an all-hands fire. Instead, platforms release in concentric **rings**: ring 0 for your own team, ring 1 for volunteers, ring 2 for most accounts, and ring 3 for cautious enterprises, while always respecting a customer's `pinned` version.

Moving from one ring to the next should depend on *evidence*, not the calendar. Stay on the current ring until at least `need` answers have been graded; if quality holds within `0.02` of the old baseline, advance to `ring + 1`, and if it dips further, return `-1` to halt and roll back automatically.

```build
=== task
`version_for` returns the new version if the customer's ring is at most `release["ring"]`, and the customer has no `pinned` version. `next_ring` returns the ring after this one if at least `need` answers were judged and quality is no more than 0.02 below the old one; `-1` (take it back) if it is lower than that; the same ring if there are too few answers.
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

```work Kofi, backend
"Acme wants to stay on the old model for ever. Can we pin them?"
- "Sure, one setting." >> The provider switches that model off next year. Then it is an emergency.
+ "We can pin them until the provider retires it. Let's offer to run their own test cases on the new one now." >> Pinning buys time, not eternity. Their fear is usually about one concrete case, and that you can test.
- "No, everybody gets the same." >> Then their legal department decides, not you.
```
