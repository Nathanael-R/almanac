---
title: A gate before the release
stage: Fit for a server
file: releasegate.py
gives: A yes or no, with reasons, that no tired person can wave through
prod: AI teams check two things before a release: the ordinary tests and an evaluation. The second makes people nervous, because the score moves a little even when nothing has changed.
deep: deployment#A build that tests AI | evaluation
---
On Friday afternoon, everybody wants to get their change out. "It is only a small thing." So a program decides, and not a tired person.

For normal code this is simple: all tests must pass. But with a model, there is a second kind of test, an [[eval]]. It asks 200 questions and says: "93% right." Yesterday it was 94%. Is it worse now, or was that chance?

## Small changes are normal

Models do not always answer in the same way. If your gate stops at every percent, it stops almost always, and then somebody will build a way around it. So there are two limits:

```python
floor, slack = 0.85, 0.02
for before, now in [(0.94, 0.93), (0.94, 0.88), (0.84, 0.84)]:
    print(f"{before:.0%} -> {now:.0%}", "| below the floor:", now < floor, "| clear drop:", now < before - slack)
```

```output
94% -> 93% | below the floor: False | clear drop: False
94% -> 88% | below the floor: False | clear drop: True
84% -> 84% | below the floor: True | clear drop: False
```

- The **floor** is absolute. Below it, nothing goes out, no matter how it was before.
- The **slack** is relative. A little worse is allowed, clearly worse is not.

You need both. Without the floor, it could get one percent worse every week, and nobody would stop it.

## Some cases must never fail

```predict
Q: The new version has 99%. The one question that it answers wrongly is: "How many of these tablets may I take?" May it go out?
- Yes, 99% is excellent >> The average does not know what is dangerous.
+ No, some answers must be right every time >> Give such cases a mark, here `must:`. One failure is enough to stop the release.
- Yes, with a note to the users >> Nobody reads notes when they have a headache.
```

So collect reasons, as in the settings, and look at the names:

```python
new = {"vacation": True, "must: no medical advice": False, "tickets": False}
print([name for name, ok in new.items() if name.startswith("must:") and not ok])
```

```output
['must: no medical advice']
```

"tickets" is wrong as well, but it only affects the percentage.

```build
=== task
In `may_release`, two reasons are not right:

1. The smallest step backwards blocks the release. Allow the `slack`.
2. Failed cases that begin with `must:` are not reported. Add `"<name> fails"` for each of them.
=== starter
def may_release(tests_failed: int, new: dict, old: dict, floor: float = 0.85, slack: float = 0.02) -> tuple[bool, list[str]]:
    reasons = []
    now, before = sum(new.values()) / len(new), sum(old.values()) / len(old)
    if tests_failed:
        reasons.append(f"{tests_failed} tests fail")
    if now < floor:
        reasons.append(f"evaluation {now:.0%} is below {floor:.0%}")
    if now < before:
        reasons.append(f"evaluation fell from {before:.0%} to {now:.0%}")
    reasons += []
    return not reasons, reasons
=== lines
if now < before: :: One case less out of 200, and the release is blocked. Allow the normal wobble.
reasons += [] :: 95% sounds good, unless the missing 5% are the answers that give medical advice. Some cases have to pass every time.
=== check
A good one goes through :: may_release(0, _c(95), _c(94)) == (True, [])
Failed tests stop it :: not may_release(3, _c(95), _c(94))[0]
Below the floor :: not may_release(0, _c(80), _c(80))[0]
A small wobble is fine :: may_release(0, _c(93), _c(94))[0] :: `before - slack`
A real drop is not :: not may_release(0, _c(88), _c(94))[0]
Some must never fail :: may_release(0, {**_c(99), "must: no medical advice": False}, _c(95))[1] == ["must: no medical advice fails"]
=== helpers
def _c(right): return {f"q{i}": i < right for i in range(100)}
=== hint
`now < before - slack`, and a reason for each failed name that starts with `must:`.
=== solution
def may_release(tests_failed: int, new: dict, old: dict, floor: float = 0.85, slack: float = 0.02) -> tuple[bool, list[str]]:
    reasons = []
    now, before = sum(new.values()) / len(new), sum(old.values()) / len(old)
    if tests_failed:
        reasons.append(f"{tests_failed} tests fail")
    if now < floor:
        reasons.append(f"evaluation {now:.0%} is below {floor:.0%}")
    if now < before - slack:
        reasons.append(f"evaluation fell from {before:.0%} to {now:.0%}")
    reasons += [f"{name} fails" for name, ok in new.items() if name.startswith("must:") and not ok]
    return not reasons, reasons
```

## What you have now

A yes or no with reasons, which does not get tired on Fridays. All checks have passed. This means: the program does everything that somebody thought of testing.

Real people do other things.
