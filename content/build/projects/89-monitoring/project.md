---
title: Know that it is broken before your users do
level: Expert
summary: An AI service can fail silently while every traditional server chart stays green: fast responses, HTTP 200s, and completely wrong answers. Build tail-latency tracking, drift detectors, burn-rate alerts, and binary search over changes to catch regressions before users do.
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

## Where you see this in real products

Traditional uptime monitoring catches crashes and slow pages, yet AI systems introduce silent quality regressions that demand a second layer of observability:

- **On-call alerting and reliability.** Teams track latency percentiles, error budgets, and multi-window burn rates in Grafana, Datadog, and PagerDuty so alerts fire only when user experience is truly degrading, and stay quiet during brief blips.
- **AI quality observability.** Platforms like Langfuse, Arize, and Braintrust monitor topic drift, abstention spikes, and online evaluation scores right alongside latency and HTTP error rates.
- **Enterprise commitments.** When a contract promises "99.9% availability" with financial credits attached, that promise is backed by a concrete [[slo]] and an error budget that tells the team when to pause feature launches and stabilize.

## What to look for on an engineering team

Ask to read the postmortems from the last three production incidents and focus on one line: **how did the team first find out something was broken?** If the answer is "an angry customer emailed support," you immediately know where monitoring has a blind spot. Next, scan the alert channel from the past week. If engineers have been muting or ignoring dozens of noisy low-signal pages, alert fatigue has already set in, and the next real outage will get ignored right along with them.

## Production stack, trade-offs, and what blows up

The pure-Python monitor you build here computes percentiles, PSI drift, and burn rates from local arrays; production teams emit traces via **OpenTelemetry** into **Datadog**, **Grafana/Prometheus**, and **PagerDuty** alongside AI observability tools (**Langfuse**, **Braintrust**, **Arize Phoenix**) that capture prompts, token spend, tool spans, and online evals. Pairing your APM with an LLM trace store keeps incident response unified across app and model layers, whereas HTTP metrics alone leave you blind to silent quality regressions.

- **Tracking only 5xx rates and median latency:** Averages hide p99 stalls, and a silent provider update or broken retrieval index can halve answer quality while server charts stay green.
- **Single-threshold alerts instead of multi-window burn rates:** Paging on every brief error blip causes alert fatigue until real multi-hour outages get ignored in a muted channel.
- **Logging raw prompts without PII scrubbing or sampling:** Sending unredacted customer chats at 100% volume to third-party trace stores blows up bills and violates SOC 2, HIPAA, or GDPR.
