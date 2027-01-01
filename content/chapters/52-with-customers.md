---
title: Working with a customer
part: Production
minutes: 13
summary: From a vague wish to something in daily use. Discovery, scope, pilots, acceptance and handing over, as forward deployed engineers do it.
book: 1:28-34; 4:179-200
terms: planning AI applications use case evaluation milestones maintenance defensibility
---
A customer says: "We want a chatbot." You build one, and it is excellent. Three months later nobody uses it. What happened? The people wanted to stop typing the same data into two systems, and somebody in a meeting called this "a chatbot". Most AI projects that fail had working code. This chapter is about everything else.

After this chapter you can:

- find the real problem behind a wish
- calculate whether solving it is worth the money
- agree on a small beginning, a test and an end
- hand over a system so that it works without you

You need no technical knowledge that you do not already have. This is about conversations, and they can be practised too.

## The other half of the job

A **forward deployed engineer** works inside the customer's company, with its data and its people, and builds there. The title is fashionable at the moment. The ability is needed in every job. If you build something for your own support department, then that department is your customer.

A project of this kind has five stages, and this chapter follows them:

```flow A project that ends in daily use
Discover | watch the work -> Scope | one task, one number -> Pilot | 5 people, 3 weeks -> Accept | agreed test -> Hand over | somebody else runs it
```

Look at how little of this is programming. The code belongs mainly to the third box. What stands before it decides whether you build the right thing. What stands after it decides whether anybody uses it.

## Discovery: watch before you ask

"We want a chatbot" is a solution. You are looking for the problem. The best way to find it: sit beside somebody for half a day, watch them work, and count.

If you ask, ask like this:

- **"Show me the last one you did."** Not "How do you usually do it?" People describe the rule and forget the exceptions, and the exceptions are your work.
- **"What happens if this is wrong?"** The answer tells you how much checking you will need.
- **"What have you tried before, and why did it stop?"**
- **"Who would be unhappy if this works?"** This person exists. It is better to meet them now.

Then write everything on *one* page and send it to everybody. Half of all misunderstandings come to light at that moment, when they still cost nothing.

```note tip The sentence to finish together
"Today, [who] spends [how long] on [what], and it goes wrong [how often]. In three months, [number] will be [number]." If they cannot fill it in, you are not ready to build.
```

## Is it worth it?

You know now what takes time and how often. So you can calculate whether a solution pays, before anybody builds it.

The example: 4,000 cases a month, 9 minutes each, $38 an hour. The program calculates three versions. They differ in how many cases the AI solves, and in how long it takes to *check* each answer. In the weak version, it still solves a quarter of all cases. Will that pay?

```python run The sum every manager makes
cases, minutes, wage = 4000, 9, 38            # a month, per case, per hour
for name, solved, check, run_cost in (("optimistic", .70, 1.0, 900), ("likely", .45, 2.0, 900), ("weak", .25, 3.0, 900)):
    saved = cases * (solved * minutes - check) / 60 * wage
    net = saved - run_cost
    build = 45000
    print(f"{name:10} saves {net:>8,.0f} a month   " + (f"pays back in {build / net:4.1f} months" if net > 0 else "never pays back"))
```

It never pays back. It loses $2,800 a month, although it solves 1,000 cases. The reason is the checking: three minutes for each of 4,000 cases eat up more than was gained.

This line is missing in most calculations. Put your own numbers in, and show the customer all three versions, not only the first. They will trust you more, and you will not be reminded of the optimistic one later.

## Scope: one thing, first

The sum looks good. Now everybody has ideas. Resist, and agree on something small:

- **One task, one group of people, one language.**
- **A list of what it will *not* do**, in the same document.
- **A person instead of the AI, for the first week.** Somebody sits behind the screen and answers by hand. So you see what people really type, before you have written a line of code.
- **An end.** "If fewer than 60% are right after three weeks, we stop." Agree on this now, while everybody is still friendly.

When somebody wants more, do not say yes and do not say no. Say what it replaces: "We can do that. Then this other thing moves to February." Usually it can wait.

## Look at the data in week one

Somebody will offer you a folder with fifty tidy examples. Thank them, and ask for the real one. What you find there decides whether your plan works:

| Question | What you often find |
|---|---|
| May we use it? | Nobody knows. Start asking today, it takes weeks |
| Where is the truth? | Three versions of the price list |
| How old is it? | The best page is from 2019 |
| Who may see what? | Permissions exist only in people's heads |
| Can we get it every day? | An export, by hand, by somebody who leaves in May |

Look at the first row. The question of whether you may use the data at all is not technical. But the answer can take weeks, because it has to pass through several departments. So ask on the first day. Many projects are not delayed by the programming, but by a signature.

```note pitfall Tuning on cherry-picked pilot data collapses at launch
Teams routinely spend a month building a 92%-accurate pilot on 50 tidy PDFs hand-picked by an eager sponsor, only to discover on launch week that real operational folders hold scanned tables, three conflicting policy versions, undocumented SharePoint permissions, and manual CSV exports. Accuracy drops to 55% on day one and executive sponsorship evaporates. Demand access to raw, uncurated production data and real access controls in week one before committing to any acceptance target.
```

## Fitting into what exists

The results have to end up somewhere, usually in a system from 2004 for which there is no documentation. Look for the way in, in this order:

1. Does it have an official interface or an export?
2. Is there a database that you are allowed to *read*?
3. Does it accept files or emails?
4. Only if none of this exists, let a program operate its screens, with [a browser agent](#/b/browser-agent).

The last way is impressive in a demonstration, and breaks as soon as somebody renames a button.

If you *write* into the old system, do it in one single place, with a record and an [[idempotency-key]]. And make sure that people can still do it by hand on the day when your part fails.

```note production Direct APIs and read replicas vs brittle UI automation
When connecting into legacy ERPs, CRMs, or ticketing systems, rank integration paths strictly by maintenance cost: official APIs and webhooks first, read-only database views or scheduled S3/SFTP exports second, and headless browser agents (`Playwright` or computer-use models) strictly last. UI automation demos fast, yet a single button rename or SSO MFA prompt silently breaks nightly workflows. Whenever you must use it, gate writes behind idempotency keys and a manual fallback queue.
```

## People

A project has many readers, and each asks a different question. If you give all of them the same presentation, three out of four go home without an answer:

| Person | Wants to know | Give them |
|---|---|---|
| The one who pays | Is it worth it, what are the risks? | One page, one number |
| The daily user | Does it make my day easier? | A say in the design, a fast way to complain |
| IT and security | Who has access, what breaks at night? | A diagram, a list of rights |
| The sceptic | That you have understood the hard cases | Ask for their ten worst ones: a free test set |

The last row deserves your attention. Many people avoid the sceptic. Visit them first. Ask for their ten worst cases, the ones on which every system has failed so far. You get an excellent test set for nothing. And whoever contributed the test often becomes your best supporter when it is passed.

Tell bad news early, together with a plan: "In refund cases it is wrong in 20%. Until this is repaired, a person will handle them." People forgive mistakes. They do not forgive surprises.

## The demo, honestly

At some point you show it to the management. It is tempting to choose the three most beautiful cases. Choose these three instead:

- a real case that works,
- one that the system *refuses*, because it lacks the information,
- one that it gets *wrong*, and you show what happens then: who notices it, and how it is corrected.

It takes some courage. But think of the other way. You show only the good ones, everybody is delighted, and a week later the director tries it and gets nonsense. After that, no explanation will help. Those who have seen a mistake and how it is caught are not shocked by the next one.

## Acceptance

When is the work finished? If this is not agreed beforehand, the answer will be "never". In **user acceptance testing**, the customer checks whether the system does what was agreed. So write down before you build:

- 100 real cases, chosen by the customer, which you have not seen.
- What counts as right, and who decides in case of doubt.
- The line, for example: "85 of 100, and none of the ten critical ones wrong."

Why 100, and not 20? Suppose the system gets 85% right in both cases. How sure can you be that it is really about 85%? The program calculates in which range the true quality probably lies:

```python run Is 85 of 100 enough to be sure?
from math import sqrt
for right, n in ((85, 100), (17, 20), (850, 1000)):
    p = right / n; z = 1.96
    mid = (p + z*z/(2*n)) / (1 + z*z/n); half = z * sqrt(p*(1-p)/n + z*z/(4*n*n)) / (1 + z*z/n)
    print(f"{right}/{n}: true quality probably between {mid - half:.0%} and {mid + half:.0%}")
```

With 100 cases, it is somewhere between 77% and 91%. With 20 cases, it could be anything from 64% to 95%, which says almost nothing. With 1,000 it becomes exact. 100 is a compromise that a customer can still manage by hand.

## From pilot to daily use

The test is passed. Do not switch it on for everybody on Monday. Go in three steps:

1. **In the shadow:** it runs along, and only you see the results.
2. **As a suggestion:** people see it and decide themselves.
3. **On its own**, but only for the easy cases.

Show people how it works with *their own* cases, in half an hour, and without slides. In each team, name one person whom the others can ask.

And then measure whether it is *used*. That somebody has logged in means nothing. How many suggestions are taken over without a change? If the number falls, go there and watch. You are back at the first stage, and that is all right.

```note contexttrace Policy-bounded actions, staged rollouts, and day-two watch
Customer-facing launches stay trustworthy when boundaries live in code from day one. In **Support desk**, `refundrules.py` (`decide`) enforces refund caps deterministically, `promises.py` (`false_promises`) catches claims of unpaid refunds, and `handover.py` (`needs_person`, `summary`) escalates sensitive cases with a crisp brief so customers never repeat themselves. **Shipping** moves changes safely via `releasegate.py` (`may_release`) and `releasetrain.py` (`release`) across canary rings, while **Monitoring**'s `tail.py` (`percentile`), `burn.py` (`alarm`), and `watchman.py` (`Watchman`) track customer-visible slowdowns and regressions after handover.
```

## Day two

You go home, and the world goes on turning. Prices change, documents move, the model gets an update. If you are the only one who knows what to do then, you have not finished. Leave behind:

- **Instructions for bad days:** what to do when it is slow, wrong or down.
- **Names:** who decides about prompts, documents and money?
- **The test set**, and the command that runs it.
- **A date** in three months, on which you look at the numbers together.

There is a simple test for whether the handover was successful. Let them solve an ordinary problem while you sit next to them and say nothing.

## Writing

You will write more than you expect: plans, reports, answers to anxious questions. Four rules make most of it better:

- The answer is in the first sentence.
- One paragraph, one thought.
- Every number has a date.
- At the end is the decision you need, with a name and a day.

The most valuable thing you will write is also the shortest. A **decision record** has four lines: what we decided, when, why, and what we decided against. It takes three minutes. In a year, when nobody remembers why there is no French version, it will be the most important page of the project.

## What to remember

- Look for the problem behind the wish. Watch before you ask.
- Calculate the time for checking too. It decides whether something pays.
- Begin with one task, and agree on the test and on an end beforehand.
- Look at the real data in the first week, and visit the sceptic first.
- You are finished when they can solve an ordinary problem without you.

There is one more person to convince: the one who hires you. That is [the final chapter](#/c/career). To practise with a whole case, build [the support desk](#/b/support-desk).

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
