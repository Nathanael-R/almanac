---
title: Designing for uncertainty
part: Production
minutes: 9
summary: Interfaces that show their sources, admit doubt, and make mistakes cheap to fix.
book: 10:474-492; 1:32-33
terms: user feedback design user experience expectations trust
---
## The interface is part of accuracy

A model that is right 90% of the time can be a great product or a dangerous one. The difference is how easily people notice the other 10%.

| Risk of a mistake | Interface |
|---|---|
| Low, easy to see | Do it, offer undo |
| Medium | Suggest, let the person edit |
| High or hidden | Show sources, require confirmation |
| Severe | A person decides, the model assists |

## Patterns that earn trust

- **Sources beside claims.** One click opens the exact passage, highlighted. A list of links at the bottom does not help anyone check.
- **Show progress honestly.** "Searching 214 pages", "Reading 3 policies". It makes waiting easier and reveals wrong turns early.
- **Offer a stop button**, and keep what was already written.
- **Make correction the easiest action.** Edit in place, and capture the edit.
- **Preview consequences.** "This will email 340 people."
- **Say what it cannot do**, before someone asks for it.

## Doubt

Do not print "87% confident". Models judge their own certainty badly, and people read numbers as facts. Use signals you can measure: no source found, sources disagree, a value failed its check. Say what is uncertain: "I could not find a rule for contractors. The policy below covers employees."

```note pitfall Fake confidence badges breed dangerous automation bias
Displaying a model-invented "94% confident" score or burying citations at the bottom of a long reply teaches users to stop reading critically. When a plausible hallucination slips into a contract summary, billing note, or clinical draft, reviewers wave it straight through until a customer or auditor catches it — destroying product trust overnight. Replace uncalibrated percentages with fast verification cues: inline highlighted quotes, explicit "no source found" notices, and pre-action previews.
```

## Chat is one option among many

A blank text box asks people to invent uses. Often a button in the right place is better: "Summarise this thread", a filled-in form, a suggestion while typing. Use chat when the request is open and takes several turns.

## When it fails

Each of these needs a designed state: nothing found, too slow, refused, provider down, cut off half-way. Keep what the person typed. Offer a next step. "Something went wrong" is not one.

```note idea The two-minute test
Give someone an output with one planted error and watch. If they do not find it within two minutes, your interface hides mistakes.
```

## One feature, three interfaces

The feature: find the notice period in a contract. The model is right 92% of the time.

**A. "The notice period is 3 months."** Users copy it. 8 in 100 are wrong, and nobody finds out until it matters.

**B. The same, with "AI can make mistakes. Please check."** Same result. After a week no one sees the sentence any more.

**C. "3 months" with the clause beside it, "three (3) months" highlighted, and buttons *Use* and *Not right*.** Checking takes four seconds. Most wrong ones are caught, and each *Not right* becomes a test case.

The model did not change. The error rate that reaches the world did.

## Calculate whether checking pays

```python run Does it save time, once checking is included?
def minutes(manual, check, fix, accuracy, notice):
    """notice: share of errors the person catches. Returns minutes per item and errors that slip through."""
    return check + (1 - accuracy) * notice * fix, (1 - accuracy) * (1 - notice)
print(f"{'by hand':32s} 6.0 min, 1.0% wrong")
for name, check, notice in (("answer only, no check", 0.1, 0.05), ("answer, must search the document", 5.0, 0.90), ("answer with clause beside it", 0.3, 0.90)):
    m, slip = minutes(6, check, 6, 0.92, notice)
    print(f"{name:32s} {m:.1f} min, {slip:.1%} wrong")
```

The middle row is the trap. If checking takes as long as doing, the feature saves nothing, however good the model is. **Design for the speed of checking.**

## Streaming, properly

- Do not let the page jump. Reserve space, and scroll along only if the reader is already at the bottom.
- Hide half-finished tables, links and code until each is complete.
- Show the *stage* before the first word: "Reading 3 policies".
- For screen readers, announce the finished answer, not every word.
- Stopping must keep what is there, and really stop the bill.
- For structured results, show the form with fields filling in, not raw text.

```note production Streaming UI toolkits vs raw SSE plumbing
Building SSE parsers, incremental Markdown renderers, abort-signal cancellation, and live tool-status cards by hand takes weeks and routinely leaks orphaned model streams when users close a tab. Production web teams typically pair typed streaming libraries (`Vercel AI SDK`, `Assistant UI`, `AG-UI`) with server-side stream persistence (Redis streams or Postgres) so refreshes resume cleanly, cancel buttons genuinely halt token generation, and structured agent receipts render properly.
```

## Agents: long work, seen from outside

People need to answer five questions at a glance: What is it doing? How far is it? Can I leave? Can I correct it? What did it change?

So show a plan with ticks and the current step in plain words. Let people leave, and tell them when it is done. Accept corrections in the middle ("skip the French ones"). At the end give a **receipt**: what was done, what was not and why, what needs you, and how to undo it. Put the unfinished things *first*. An agent that hides a failure in paragraph four has lied.

## Asking for permission well

Ask rarely and precisely. "Send this message to 3 people outside the company?" with the names and the text is a question a person can answer. "Allow tool use?" teaches them to press yes. Offer steps between always and never: once, for this task, always for this person. Show what was allowed, and let them take it back.

```note contexttrace Barge-in, tool approvals, and human escalation in code
Real AI interfaces encode uncertainty and control directly in Python. **Voice agent**'s `sentences.py` (`sentences`) speaks the first complete sentence as tokens stream while `bargein.py` (`Speaker.interrupted`) halts audio and trims unspoken words the moment a caller cuts in. **Coding agent**'s `permissions.py` (`guard`) wraps risky tools behind an explicit approval callback so reads run freely while edits ask first. And **Document pipeline**'s `review.py` (`decide`) routes low-confidence, missing-field, or high-value records straight to a human queue instead of guessing silently.
```

## First use

An empty text box is a test that people fail. Show three real examples that *work well with their own data*, state clearly what it cannot do, and let the first success come within a minute. Prefill, suggest, use what is on the screen. Then watch five people use it without helping them. You will change more after that hour than after a month of discussion.

## Trust goes both ways

Too little trust: people do everything twice. Too much: they stop looking. You want trust that matches the real quality. So show evidence, let reliable and unreliable features *look* different, do not decorate guesses with precise numbers, admit errors visibly ("I corrected the figure above"), and never let the assistant pretend to be a person.

```quiz
Q: What helps users catch wrong answers most?
- A warning that AI can make mistakes
+ The supporting passage shown next to the claim
- A confidence percentage
> A permanent warning is soon ignored, and percentages are unreliable. Evidence next to the claim makes checking quick.

Q: Retrieval found nothing. What should the user see?
- The model's best guess
+ That nothing was found, where it looked, and a next step
- An empty box
> Being honest about a gap keeps trust and shows the user how to continue.

Q: Checking an answer takes as long as doing the task by hand. What should you improve first?
- The model's accuracy from 92 to 94%
+ How quickly a person can check it
- The colour of the button
> Time saved is decided by the cost of checking. Put the evidence beside the answer.

Q: An agent finished 47 of 50 items. How should its report begin?
- "Done! Everything is complete."
+ With the three that need attention, then what was done
- With a full log
> The reader has to act on what failed. Hiding it at the end destroys trust.
```
