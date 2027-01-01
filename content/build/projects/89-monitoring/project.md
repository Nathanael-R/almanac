---
title: Know that it is broken before your users do
level: Expert
summary: An AI service can fail in silence. It answers quickly, reports no errors, and says the wrong thing. You build a watchman that measures what users feel, notices when the world changes, wakes somebody only if it matters, and finds the cause.
teaches: Percentiles, drift, error budgets, burn rate alerts, shadow tests, finding the change that broke it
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

## What you will build

Tuesday, ten o'clock. All the lights are green. The servers are running, every request gets an answer, and there are no errors. But for two hours, the assistant has been giving wrong answers to every fourth question. You find out at noon, from an angry mail.

With ordinary programs, something crashes when it breaks. With AI it goes on talking, politely and confidently. So you have to look for other signs.

You build a watchman. He looks at the last hour every few minutes, compares it with what is normal, and raises the alarm, once, and only when it is serious. Then he helps you find out which of the many small changes was to blame.

## Before you start

You need lists, dictionaries and functions. There is a little maths in it: percentages, a logarithm, and dividing by two. All of it is explained. The logs are made up by the program itself.

## How the lessons connect

1. **Measure** (lessons 1 and 2): what do the unlucky ones feel, and have the questions changed?
2. **Raise the alarm** (lesson 3): when do you wake somebody?
3. **Find out and prevent** (lessons 4 and 5): which change did it, and how do you test the next one without risk?
4. **The watchman** (lessons 6 to 8): from log lines to numbers, rounds with a memory, and one tool for the emergency.

## Why this matters at work

If you join a team, ask to read the reports on the last three failures, and look for one line in them: **how did we notice it?** If it says "a customer called", you know where something is missing.

Then look at the channel where the alarms arrive. If there are fifty a day and nobody reacts any more, the next real one will be overlooked too.

## In production

Services send their data to Grafana or Datadog, and PagerDuty wakes people. For the content of the answers there are additional tools, such as Langfuse, Braintrust or Arize.

What goes wrong most often:

- **Only errors and averages are measured.** The quality falls by half, and all the curves look healthy.
- **An alarm for every little thing.** After a month, everybody has switched it off.
- **Everything is written down.** Complete conversations with names and addresses are stored with another company, which is expensive and often forbidden.
