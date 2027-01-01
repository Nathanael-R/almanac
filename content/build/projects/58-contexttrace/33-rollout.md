---
title: Canary release: a few people first
stage: Ship it and keep it healthy
file: rollout.py
node: release
gives: A bad release reaches 5% of people, and ends in seconds
prod: Teams do this with feature flags, from LaunchDarkly or Unleash or just a config table. Hashing the user ID keeps each person on the same version. If the numbers look bad, the rollout stops by itself.
deep: deployment#Canary, with numbers | deployment#Rolling back, really | agents-and-experiments#A/B tests, in practice | incidents#Bisecting an AI regression
---
Your change has passed all the tests. Tomorrow morning, 10,000 people will use it, and they ask things that are in no test. If something goes wrong, it should not go wrong for all of them.

So at first, only 5% get the new version. If the numbers look good, you go on to 20%, 50%, and then everyone. This is a [[canary]], named after the birds that miners once took along to warn them of gas. If the numbers are bad, you turn it back to 0, and it is over within seconds.

## Who belongs to the 5%?

If you throw dice for each request, the same person gets the old version now, the new one a minute later, and then the old one again. That is confusing, and you cannot measure anything.

Each person needs a **fixed place** from 0 to 100, that does not have to be stored anywhere. A hash can do it. It looks random, but always gives the same value for the same input:

```python
import hashlib

def place(user, flag):
    return int(hashlib.sha256(f"{flag}:{user}".encode()).hexdigest(), 16) % 10_000 / 100

for user in ["ada", "bayo", "ada"]:
    print(user, place(user, "answers-v2"), place(user, "new-colours"))
```

```output
ada 85.31 29.11
bayo 29.16 80.57
ada 85.31 29.11
```

Whoever has a place below the percentage gets the new version. If it goes up from 10 to 20, people are added, and nobody goes back. The name of the change is part of the input. Otherwise the same people would have to test everything.

## When to turn back?

Compare **shares** and not counts. The old version has far more requests, and so more errors too:

```python
old, new = (95, 9500), (25, 500)
print("counts:", old[0], new[0])
print(f"shares: {old[0] / old[1]:.1%} {new[0] / new[1]:.1%}")
```

```output
counts: 95 25
shares: 1.0% 5.0%
```

And wait until there are enough requests. One error in three is 33%, and means nothing.

```predict
Q: The new version has fewer errors, but answers "I could not find that" more often. Do you go on to 20%?
- Yes, the errors have gone down >> A refusal is not an error in your log. For the person asking, it can still be one.
+ Stay at 5%, and read twenty of these refusals >> Maybe the old version used to invent these answers. Maybe the new one is too strict. Only reading tells you, and waiting costs nothing.
- No, back to 0 at once >> You could, but then you would never find out which of the two it is.
```

```build
=== task
1. `in_rollout(user_id, flag, percent)` should use a fixed place for each user, as in the example, and return whether it is below `percent`.
2. `should_roll_back(old, new, least, factor)` gets pairs of (errors, requests). It is true only if the new version has at least `least` requests, its error rate is more than `factor` times the old one, **and** at least 0.01 higher.
=== starter
import hashlib, random

def in_rollout(user_id: str, flag: str, percent: float) -> bool:
    return random.random() * 100 < percent

def should_roll_back(old: tuple[int, int], new: tuple[int, int], least: int = 200, factor: float = 2) -> bool:
    """old and new are (errors, requests)."""
    return new[0] > old[0]
=== lines
random.random() :: A new roll for each request. The same person gets the old version, the new one, then the old one again, within one conversation. Confusing for them, and useless as a measurement.
import hashlib :: The fingerprint from step 1 again. Same input, same place, on every server, with nothing to store. Do not use Python's `hash()`: for text it differs each time the program starts.
flag: str :: Without the flag's name in the hash, the same unlucky 5% would test every new thing you ever release.
return new[0] > old[0] :: Counts instead of rates. The old version has 95% of the traffic, so it has more errors even when the new one is ten times worse.
least: int = 200 :: One error in three requests is 33%, and means nothing. Wait for enough requests. A rule written down beforehand can act at 3 a.m. without you.
=== check
Always the same for one person :: len({in_rollout("ada", "f", 50) for _ in range(50)}) == 1 :: `int(sha256(...).hexdigest(), 16) % 10_000 / 100`
0 is nobody, 100 is everybody :: not any(in_rollout(str(i), "f", 0) for i in range(200)) and all(in_rollout(str(i), "f", 100) for i in range(200))
About the right share :: 170 < sum(in_rollout(str(i), "f", 20) for i in range(1000)) < 230
More percent only adds people :: all(in_rollout(str(i), "f", 30) for i in range(500) if in_rollout(str(i), "f", 10))
Another flag picks other people :: {i for i in range(200) if in_rollout(str(i), "f", 20)} != {i for i in range(200) if in_rollout(str(i), "g", 20)}
Rolls back on a much higher rate :: should_roll_back((95, 9500), (25, 500)) is True :: Compare 1% with 5%.
Waits for enough requests :: should_roll_back((95, 9500), (2, 10)) is False
Ignores a tiny difference :: should_roll_back((1, 10000), (1, 1000)) is False
=== hint
`place = int(hashlib.sha256(f"{flag}:{user_id}".encode()).hexdigest(), 16) % 10_000 / 100`. Rates are errors divided by requests, with `max(1, …)` below.
=== solution
import hashlib

def in_rollout(user_id: str, flag: str, percent: float) -> bool:
    place = int(hashlib.sha256(f"{flag}:{user_id}".encode()).hexdigest(), 16) % 10_000 / 100
    return place < percent

def should_roll_back(old: tuple[int, int], new: tuple[int, int], least: int = 200, factor: float = 2) -> bool:
    """old and new are (errors, requests)."""
    if new[1] < least:
        return False
    old_rate, new_rate = old[0] / max(1, old[1]), new[0] / new[1]
    return new_rate > factor * old_rate and new_rate - old_rate >= 0.01
```

## What you have now

A way to release something without holding your breath. The rule for going back is written down, so it also works at three in the morning, when nobody is awake.

The new version runs. And yet every day some people press the thumb down. What do you improve first?

```play Turn the dial
look :: Drag up and down again. Does anybody switch back and forth?
range percent = 0 100 5 10 :: People on the new version
===
from rollout import in_rollout
import view
people = [f"user-{i}" for i in range(400)]
on = [p for p in people if in_rollout(p, "answers-v2", percent)]
before = [p for p in people if in_rollout(p, "answers-v2", max(0, percent - 5))]
view.figures([("Really on it", f"{len(on) / 4:.0f}%"), ("Changed sides since the last notch", sum(p not in on for p in before), "good" if set(before) <= set(on) else "bad")])
view.bars([(f"user-{i}", 1 if f"user-{i}" in on else 0, "new" if f"user-{i}" in on else "old") for i in range(8)])
view.say("Each person stays on one version. Going from 10% to 20% adds people and moves nobody back.")
```

```work Dele, platform
"The [[canary]] shows more refusals but fewer errors. Continue?"
- "Yes, errors went down." >> An answer that says "I could not find that" is not an error in your logs. It can still be a failure for the person.
+ "Hold at 5%. I'll read twenty of those refusals before we go on." >> For AI, quality signals count as much as crashes. Holding costs nothing.
- "Roll back at once." >> Defensible if the rise is large. But maybe the old version was making those answers up.
```
