---
title: Know that it is broken before your users do
level: Expert
summary: An AI system can fail while every light is green: fast, no errors, and wrong. Build the measures that notice, the alarm that wakes the right person, and the method that finds the cause.
teaches: Percentiles, drift, error budgets, burn rate alerts, bisecting a regression
milestones: The parts that do the work :: You can measure what users feel | The working program :: It watches, wakes you once, and finds the cause
run: python run.py
---
```play The morning meeting
look :: An alarm says that. A shift says where. The search says why.
pick bad = 12:A slow leak, 0:Quiet, 60:A sudden jump :: The last hour
===
from burn import alarm
from drift import psi
from bisect_change import find_culprit
from history import OLD, NEW, CHANGES, quality
import view
a = alarm(bad / 1000, bad / 1000 * .6, 0.99)
view.figures([("Alarm", a or "none", "bad" if a == "wake someone" else "" if a else "good"), ("Questions have shifted", f"{psi(OLD, NEW):.2f}", "bad" if psi(OLD, NEW) > .2 else "good")])
c, runs = find_culprit(CHANGES, lambda active: quality(active) >= .85)
view.say(f"Five things changed last week. After {runs} test runs, the cause is: {c[0]} = {c[1]}.")
```

## Where you meet it

- **On call**: Grafana, Datadog and PagerDuty show and send what you build here.
- **LLM observability**: Langfuse, Arize, Braintrust watch quality beside speed and errors.
- **In contracts**: "99.9% available" is an [[slo]] with money attached.

## If you join a team that uses it

Ask for the last three incidents and how each was **noticed**. If the answer is "a customer told us", you know what to build. Then look at the alarms of the past week. If most were ignored, the team has learned to ignore the next one as well.
