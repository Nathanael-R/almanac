---
title: The gate before the release
stage: Fit for a server
file: releasegate.py
gives: A yes or no, with reasons, that no tired person can wave through
prod: AI teams check two things before a release: the ordinary tests and an evaluation. The second makes people nervous, because the score moves a little even when nothing has changed.
deep: deployment#A build that tests AI | evaluation
---
A test says yes or no. An [[eval]] says "91%", and yesterday it said "92%". Is that worse, or just luck?

With 200 questions, two points up or down are normal. If you block each time, people start to ignore the gate. So the gate has two lines: an absolute **floor** that must hold, and a **tolerance** against the version that runs now. And one case may never fail, whatever the average says: the dangerous ones.

```build
=== task
`may_release(tests_failed, new, old, floor=0.85, slack=0.02)`: `new` and `old` map case names to True/False. Return `(ok, reasons)`. Reasons: failed tests, score below `floor`, score more than `slack` below the old one, and each case whose name begins with `must:` that fails.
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
