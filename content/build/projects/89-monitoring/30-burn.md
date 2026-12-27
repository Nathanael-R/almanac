---
title: Wake someone, or write a ticket?
stage: The parts that do the work
file: burn.py
gives: Alarms that people still believe after a year
prod: This is the **multi-window burn rate** alert from Google's SRE books. People really do say things like "we're burning at 14x". You'll find typical numbers below.
deep: observability#Alerts worth waking up for | reliability#Promise something, then spend it
---
You promise 99% good answers: that is an [[slo]]. So 1% may be bad, the [[error-budget]]. "Alarm at 1% bad" would ring all day. Ask instead: **how fast** are we using up the budget? At burn rate 1 it lasts exactly the month. At 14, two days.

```build
=== task
`burn_rate` is the bad share divided by the allowed share. `alarm` looks at a short window (last minutes) and a long one (last hour): both at least 14 → `"wake someone"`; both at least 3 → `"ticket"`; else `None`. `days_left` = 30 / burn rate, `None` if nothing burns.
=== starter
def burn_rate(bad: float, slo: float) -> float:
    return bad / slo

def alarm(short: float, long: float, slo: float) -> str | None:
    return "wake someone" if burn_rate(short, slo) > 1 else None

def days_left(bad: float, slo: float) -> float | None:
    return 30 / burn_rate(bad, slo)
=== lines
return bad / slo :: Divide by what is **allowed** to be bad, `1 - slo`. With a promise of 99.9% the same trouble burns ten times as fast as with 99%.
burn_rate(short, slo) > 1 :: A bad minute wakes a person at 3 am. The long window proves that it matters. The short one proves that it is **still happening**, so the alarm ends when the trouble ends.
=== check
Burning evenly :: abs(burn_rate(0.01, 0.99) - 1) < 1e-9
A stricter promise burns faster :: abs(burn_rate(0.01, 0.999) - 10) < 1e-6
A real fire :: alarm(0.2, 0.15, 0.99) == "wake someone"
One bad minute :: alarm(0.5, 0.005, 0.99) is None
Already over :: alarm(0.0, 0.2, 0.99) is None
Slow leak :: alarm(0.05, 0.04, 0.99) == "ticket"
Days left :: round(days_left(0.02, 0.99)) == 15 and days_left(0, 0.99) is None
=== hint
`slow = min(burn_rate(short, slo), burn_rate(long, slo))` makes "both" easy.
=== solution
def burn_rate(bad: float, slo: float) -> float:
    return bad / (1 - slo)

def alarm(short: float, long: float, slo: float) -> str | None:
    slow = min(burn_rate(short, slo), burn_rate(long, slo))
    return "wake someone" if slow >= 14 else "ticket" if slow >= 3 else None

def days_left(bad: float, slo: float) -> float | None:
    rate = burn_rate(bad, slo)
    return 30 / rate if rate > 0 else None
```

```play Tune the alarm
look :: Would you want to be woken for this one?
pick case = bad:A bad release, blip:Bad for five minutes, slow:A slow leak, over:It was bad but is over :: What happened
select promise = 99, 99.5, 99.9, 95 :: We promise this many good answers, percent
===
now, hour = {"bad": (20, 16), "blip": (40, 1), "slow": (2, 2), "over": (0, 16)}[case]
from burn import alarm, burn_rate, days_left
import view
s = float(promise) / 100; a = alarm(now / 100, hour / 100, s); d = days_left(hour / 100, s)
view.figures([("Burn rate, last hour", f"{burn_rate(hour / 100, s):.0f}x"), ("Month's budget gone in", f"{d:.1f} days" if d else "never"), ("Alarm", a or "none", "bad" if a else "good")])
```
