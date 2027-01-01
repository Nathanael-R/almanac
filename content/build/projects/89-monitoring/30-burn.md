---
title: Error budgets: wake someone, or write a ticket?
stage: The parts that do the work
file: burn.py
gives: Alarms that people still believe after a year
prod: This is the **multi-window burn rate** alert from Google's SRE books. People really do say things like "we're burning at 14x". You'll find typical numbers below.
deep: observability#Alerts worth waking up for | reliability#Promise something, then spend it
---
Your service promises that 99% of its answers are good. Such a promise is called an [[slo]]. This means that 1% may be bad. Nobody promises 100%, because nobody can keep it.

So when should an alarm go off? "If more than 1% are bad" sounds logical. But then it goes off every other hour, for a minute, and after a week nobody looks any more.

## A budget

Look at the 1% as a [[error-budget|budget]] for the month. You may spend it. The question is only **how fast**:

```python
allowed = 1 - 0.99
for bad in [0.01, 0.05, 0.14]:
    rate = bad / allowed
    print(f"{bad:.0%} bad: burning {rate:.0f} times as fast, budget lasts {30 / rate:.0f} days")
```

```output
1% bad: burning 1 times as fast, budget lasts 30 days
5% bad: burning 5 times as fast, budget lasts 6 days
14% bad: burning 14 times as fast, budget lasts 2 days
```

This is the **burn rate**. At 1, the budget lasts exactly a month. At 14, it is used up in two days, and somebody should get up. At 3 to 14, a note for tomorrow is enough.

## Two windows

How do you tell a bad minute from a real fire? Look at a long time **and** a short one:

| Last hour | Last minutes | Meaning |
|---|---|---|
| bad | bad | it is burning: alarm |
| fine | bad | a hiccup |
| bad | fine | it is already over |

Both have to be bad. In code this is easy, if you take the smaller of the two:

```python
for short, long in [(20, 15), (50, 0.5), (0, 20), (5, 4)]:
    slow = min(short, long)
    print(short, long, "->", "wake someone" if slow >= 14 else "ticket" if slow >= 3 else None)
```

```output
20 15 -> wake someone
50 0.5 -> None
0 20 -> None
5 4 -> ticket
```

If the smaller one is above the limit, both are.

```predict
Q: The promise is raised from 99% to 99.9%. The service remains exactly as it is, with 1% bad answers. What happens to the burn rate?
- It stays the same, as nothing has changed >> The promise is in the calculation.
+ It becomes ten times as high >> Only a tenth is allowed now. A stricter promise costs sleep. So never give one that is stricter than your users need.
- It gets smaller, because the service is better now >> The service is the same. Only the claim has changed.
```

```build
=== task
1. `burn_rate` divides by the promise. Divide by what is **allowed** to be bad.
2. `alarm` looks only at the short window. Demand both, with 14 for `"wake someone"` and 3 for `"ticket"`.
3. `days_left` is 30 divided by the burn rate, and `None` if nothing burns.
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

## What you have now

Alarms that people still believe after a year. This method comes from Google, and you will find it in nearly every large monitoring system.

The phone rings at three in the morning. You open the computer. Now what?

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
