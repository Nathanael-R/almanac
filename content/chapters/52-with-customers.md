---
title: Working with a customer
part: Production
minutes: 15
summary: From a vague wish to something in daily use. Discovery, scope, pilots, acceptance and handing over, as forward deployed engineers do it.
book: 1:28-34; 4:179-200
terms: planning AI applications use case evaluation milestones maintenance defensibility
---
## The other half of the job

A **forward deployed engineer** builds inside a customer's company, with their data and their people. The title is fashionable. The skill is needed in every job, because your own support department is a customer too.

Most AI projects that fail had working code. They solved the wrong problem, never reached the data, or were not used.

```flow A project that ends in daily use
Discover | watch the work -> Scope | one task, one number -> Pilot | 5 people, 3 weeks -> Accept | agreed test -> Hand over | somebody else runs it
```

## Discovery: watch before you ask

"We want a chatbot" is a solution. Look for the problem. Sit next to somebody for half a day and count.

Questions that work:

- "Show me the last one you did." Not "how do you usually do it?", because people describe the rule and not the exceptions.
- "What happens if this is wrong?" The answer decides how much checking you need.
- "What did you try before, and why did it stop?"
- "Who would be unhappy if this works?"

Then write it down on **one page** and send it round. Half of all misunderstandings end there.

```note tip The sentence to finish together
"Today, [who] spends [how long] on [what], and it goes wrong [how often]. In three months, [number] will be [number]." If they cannot fill it in, you are not ready to build.
```

## Is it worth it?

```python run The sum every manager makes
cases, minutes, wage = 4000, 9, 38            # a month, per case, per hour
for name, solved, check, run_cost in (("optimistic", .70, 1.0, 900), ("likely", .45, 2.0, 900), ("weak", .25, 3.0, 900)):
    saved = cases * (solved * minutes - check) / 60 * wage
    net = saved - run_cost
    build = 45000
    print(f"{name:10} saves {net:>8,.0f} a month   " + (f"pays back in {build / net:4.1f} months" if net > 0 else "never pays back"))
```

The numbers are examples. Note the column that is usually forgotten: **checking takes time too**. If checking an answer takes as long as writing it, you have saved nothing.

## Scope: one thing, first

- **One task, one group of people, one language.**
- **A list of what it will not do**, in the same document.
- **A stand-in for the hard part.** Let a person play the AI for a week. You learn what users really type, before you have written a line.
- **A date to stop.** "If fewer than 60% are right after three weeks, we end it." Agree on that while everybody is friendly.

When somebody asks for more, say neither yes nor no. Say what it replaces: "We can. Then this moves to February."

## Look at the data in week one

Not a sample somebody chose. The real folder.

| Question | What you often find |
|---|---|
| May we use it? | Nobody knows. Start asking today, it takes weeks |
| Where is the truth? | Three versions of the price list |
| How old is it? | The best page is from 2019 |
| Who may see what? | Permissions exist only in people's heads |
| Can we get it every day? | An export, by hand, by somebody who leaves in May |

```note pitfall Tuning on cherry-picked pilot data collapses at launch
Teams routinely spend a month building a 92%-accurate pilot on 50 tidy PDFs hand-picked by an eager sponsor, only to discover on launch week that real operational folders hold scanned tables, three conflicting policy versions, undocumented SharePoint permissions, and manual CSV exports. Accuracy drops to 55% on day one and executive sponsorship evaporates. Demand access to raw, uncurated production data and real access controls in week one before committing to any acceptance target.
```

## Fitting into what exists

You will meet a system from 2004 with no interface. In this order: is there an export? A database you may **read**? Mail or files that go in and out? Only then drive its screens with a [browser agent](#/b/browser-agent). Write to old systems through one small door with a log and an [[idempotency-key]], and make it possible to do by hand on the day it fails.

```note production Direct APIs and read replicas vs brittle UI automation
When connecting into legacy ERPs, CRMs, or ticketing systems, rank integration paths strictly by maintenance cost: official APIs and webhooks first, read-only database views or scheduled S3/SFTP exports second, and headless browser agents (`Playwright` or computer-use models) strictly last. UI automation demos fast, yet a single button rename or SSO MFA prompt silently breaks nightly workflows — whenever you must use it, gate writes behind idempotency keys and a manual fallback queue.
```

## People

| Person | Wants to know | Give them |
|---|---|---|
| The one who pays | Is it worth it, what are the risks? | One page, one number |
| The daily user | Does it make my day easier? | A say in the design, a fast way to complain |
| IT and security | Who has access, what breaks at night? | A diagram, a list of rights |
| The sceptic | That you have understood the hard cases | Ask for their ten worst ones: a free test set |

Report bad news early, with a plan. "It is wrong in 20% of refund cases. We will send those to people until it is fixed." People forgive errors. They do not forgive surprises.

## The demo, honestly

Show a real case that works, one it refuses, and one it gets wrong, and say what happens then. If you only show the good one, the first bad one in front of the director ends the project.

## Acceptance

**User acceptance testing** means that they check whether it does what was agreed. Agree on it before building:

- 100 real cases, chosen by them and not seen by you before.
- What counts as right, and who decides in doubt.
- The line: "85 of 100, and none of the ten critical ones wrong."

```python run Is 85 of 100 enough to be sure?
from math import sqrt
for right, n in ((85, 100), (17, 20), (850, 1000)):
    p = right / n; z = 1.96
    mid = (p + z*z/(2*n)) / (1 + z*z/n); half = z * sqrt(p*(1-p)/n + z*z/(4*n*n)) / (1 + z*z/n)
    print(f"{right}/{n}: true quality probably between {mid - half:.0%} and {mid + half:.0%}")
```

## From pilot to daily use

- **Shadow** first: it runs, and nobody sees the result but you.
- **Suggest**: people see it and decide.
- **Act**, for the easy cases only.

Train people with their own cases for half an hour, and not with slides. Name one person per team who is asked first. Then watch **use**, not logins: how many suggestions are taken without changes?

```note contexttrace Policy-bounded actions, staged rollouts, and day-two watch
Customer-facing launches stay trustworthy when boundaries live in code from day one. In **Support desk**, `refundrules.py` (`decide`) enforces refund caps deterministically, `promises.py` (`false_promises`) catches claims of unpaid refunds, and `handover.py` (`needs_person`, `summary`) escalates sensitive cases with a crisp brief so customers never repeat themselves. **Shipping** moves changes safely via `releasegate.py` (`may_release`) and `releasetrain.py` (`release`) across canary rings, while **Monitoring**'s `tail.py` (`percentile`), `burn.py` (`alarm`), and `watchman.py` (`Watchman`) track customer-visible slowdowns and regressions after handover.
```

## Day two

After launch, prices change, documents move, the model gets an update. Leave behind:

- A **runbook**: what to do when it is slow, wrong or down.
- **Who decides** about prompts, documents and money.
- The test set, and the command to run it.
- A date in three months to look at the numbers together.

You are finished when they can fix a normal problem without you.

## Writing

You will write more than you expect. Short rules: the answer in the first sentence, one idea per paragraph, numbers with their date, and the decision you need at the end with a name and a day. A **decision record** has four lines: what we decided, when, why, and what we rejected. In a year it is the most valuable page of the project.

```quiz
Q: The director wants "an AI assistant for everything". What is your first step?
- Build a general chat with all documents > Nobody can say whether it is good, so nobody will defend it.
+ Watch two teams work, then propose one task with one number > A small success with a number pays for the next one.
- Compare model providers > A question for later. Nothing is known about the task yet.
> Shrink the wish until you can measure it.

Q: In the pilot, 88% of the suggestions are right, but only 15% are used. What do you do?
- Raise the 88% > They do not refuse because of the 12% they have never seen.
+ Sit next to three people and see where it does not fit into their work > Perhaps it opens in another window, or it is slower than knowing it by heart.
- Make it compulsory > Then they click it and do the work the old way.
> Quality that nobody uses is worth nothing. Look at the desk, not at the model.
```
