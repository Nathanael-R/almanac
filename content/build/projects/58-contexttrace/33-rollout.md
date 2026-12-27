---
title: Release to a few people first
stage: Ship it and keep it healthy
file: rollout.py
node: release
gives: A bad release reaches 5% of people, and ends in seconds
prod: Production teams pair feature flags (LaunchDarkly, Unleash, or a simple config table) with staged canary rollouts, hashing user IDs so each person stays consistently on one version while automated guardrails halt a bad release within minutes.
deep: deployment#Canary, with numbers | deployment#Rolling back, really | agents-and-experiments#A/B tests, in practice | incidents#Bisecting an AI regression
---
Even a thorough 200-question evaluation suite cannot anticipate everything 10,000 real employees will type tomorrow morning. Instead of flipping every user onto a new prompt or model at once, you release it to a small slice first: a [[canary]]. A [[feature-flag]] controls that slice without redeploying code, so turning the dial back to zero gives you an instant [[rollback]].

Two quiet details make a rollout trustworthy. First, assign users deterministically by hashing the flag name with the user ID, so nobody flips back and forth between versions mid-conversation and raising the dial from 10% to 20% only adds users. Second, compare error *rates* (not raw counts) and wait for enough traffic before auto-rolling back, so one unlucky error in three requests does not trigger a false alarm.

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

```build
=== task
`in_rollout` puts each user in a fixed place from 0 to 99.99 by hashing the flag name with the user id. `should_roll_back` returns True when the new version has at least `least` requests and its error rate is more than `factor` times the old one's **and** at least one point higher.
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

```work Dele, platform
"The [[canary]] shows more refusals but fewer errors. Continue?"
- "Yes, errors went down." >> An answer that says "I could not find that" is not an error in your logs. It can still be a failure for the person.
+ "Hold at 5%. I'll read twenty of those refusals before we go on." >> For AI, quality signals count as much as crashes. Holding costs nothing.
- "Roll back at once." >> Defensible if the rise is large. But maybe the old version was making those answers up.
```
