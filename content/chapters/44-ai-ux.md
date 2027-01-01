---
title: Designing for uncertainty
part: Production
minutes: 11
summary: Interfaces that show their sources, admit doubt, and make mistakes cheap to fix.
book: 10:474-492; 1:32-33
terms: user feedback design user experience expectations trust
---
Two companies use the same model for the same task. It is right in 92 of 100 cases. In one company, people love the feature. In the other, it was switched off after a month, because of a wrong contract. The model was not the difference. The difference was what the screen looked like when the model was wrong. This chapter is about the eight cases.

After this chapter you can:

- choose an interface that suits the risk of a mistake
- show doubt in a way that people can use
- calculate whether a feature saves any time at all
- design what is seen while an agent works, and when something fails

You need no particular knowledge. An idea of [streaming](#/c/model-apis) helps for one section.

## The interface is part of accuracy

Every model makes mistakes. What happens then depends on you. If the user notices a mistake at once and corrects it with a click, it is hardly worth mentioning. If nobody notices it for three months, it can be expensive.

So before you design anything, ask two questions. How bad is a mistake? And how easily does one see it?

| Risk of a mistake | Interface |
|---|---|
| Low, easy to see | Do it, offer undo |
| Medium | Suggest, let the person edit |
| High or hidden | Show sources, require confirmation |
| Severe | A person decides, the model assists |

A suggested title for a photo belongs in the first row. Just do it, and let people change it. The dose of a medicine belongs in the last. Many products fail because they use the first row for something that belongs in the third.

## One feature, three interfaces

Here is an example. The feature finds the notice period in a contract. The model is right in 92% of the cases. This is the same model three times:

**A.** "The notice period is 3 months." People copy it into their list. 8 of 100 are wrong, and nobody finds out until it matters.

**B.** The same sentence, and below it: "AI can make mistakes. Please check." The result is the same. After a week, nobody sees this line any more.

**C.** "3 months", and beside it the clause from the contract, with "three (3) months" highlighted. Below it are two buttons: *Use* and *Not right*. Checking takes four seconds. Most of the wrong ones are caught, and each click on *Not right* gives you a new test case.

The model has not become any better. But far fewer mistakes get out into the world.

## Calculate whether checking pays

Can this be put into numbers? Yes, and the result may surprise you. The program compares four ways: doing it by hand in six minutes, taking the answer without checking, searching for the place in the document oneself, and having the clause shown beside the answer.

It adds the time for checking, and the time for repairing what was found. Which of the four would you guess to be nearly as slow as doing it by hand?

```python run Does it save time, once checking is included?
def minutes(manual, check, fix, accuracy, notice):
    """notice: share of errors the person catches. Returns minutes per item and errors that slip through."""
    return check + (1 - accuracy) * notice * fix, (1 - accuracy) * (1 - notice)
print(f"{'by hand':32s} 6.0 min, 1.0% wrong")
for name, check, notice in (("answer only, no check", 0.1, 0.05), ("answer, must search the document", 5.0, 0.90), ("answer with clause beside it", 0.3, 0.90)):
    m, slip = minutes(6, check, 6, 0.92, notice)
    print(f"{name:32s} {m:.1f} min, {slip:.1%} wrong")
```

The third. If people have to search the document themselves, they need 5.4 minutes instead of 6. The feature saves almost nothing, however good the model is. With the clause beside the answer it is 0.7 minutes, with the same share of mistakes that slip through.

**So design for the speed of checking.** This often brings more than a better model.

## Patterns that earn trust

What does "easy to check" look like in practice? These patterns have proved themselves:

- **The source is beside the claim.** One click opens the exact place, highlighted. A list of links at the bottom of the page helps nobody.
- **Progress is shown honestly.** "Reading 3 policies" makes waiting easier. It also shows early if the wrong ones are being read.
- **There is a stop button**, and what has been written so far is kept.
- **Correcting is the easiest action.** People change the text directly, and you save the change.
- **Consequences are shown beforehand.** "This will email 340 people."
- **Limits are named** before somebody runs into them.

## Doubt

Sometimes the system itself has a reason to be unsure. It is tempting to show a number then: "87% confident". Do not do this. Models are bad at judging their own certainty, and people take a number for a fact.

Use signs that you can really measure. No source was found. Two sources contradict each other. A sum does not add up. And say *what* is unclear, in a sentence that people can do something with: "I found no rule for contractors. The rule below is for employees." Now the reader knows exactly what they have to ask.

```note pitfall Fake confidence badges breed dangerous automation bias
Displaying a model-invented "94% confident" score or burying citations at the bottom of a long reply teaches users to stop reading critically. When a plausible hallucination slips into a contract summary, billing note, or clinical draft, reviewers wave it straight through until a customer or auditor catches it, destroying product trust overnight. Replace uncalibrated percentages with fast verification cues: inline highlighted quotes, explicit "no source found" notices, and pre-action previews.
```

## Chat is one option among many

Many people think of a chat window when they hear "AI". But an empty box puts the work on the user. They have to guess what it can do, and describe their wish in words.

Often a button in the right place is better: "Summarise this thread", right above the thread. Or a form that is already filled in. Or a suggestion while somebody is writing. The user does not have to learn anything, and you know exactly what is wanted, which makes the answers better as well.

Use a chat when the wish is open and several questions follow each other. Planning a journey is like that. Finding a notice period is not.

## Streaming, properly

If text appears while it is being written, waiting feels shorter. But some details decide whether this is pleasant or annoying:

- **The page must not jump.** Scroll along only if the reader is already at the bottom.
- **Hide what is half finished**, such as tables, links and code, until it is complete.
- **Show the stage** before the first word arrives: "Reading 3 policies".
- **For screen readers**, announce the finished answer, and not every single word.
- **"Stop" must really stop**, and not only on the screen. Otherwise you go on paying.
- **For forms**, show the fields as they fill, and not raw text in curly brackets.

```note production Streaming UI toolkits vs raw SSE plumbing
Building SSE parsers, incremental Markdown renderers, abort-signal cancellation, and live tool-status cards by hand takes weeks and routinely leaks orphaned model streams when users close a tab. Production web teams typically pair typed streaming libraries (`Vercel AI SDK`, `Assistant UI`, `AG-UI`) with server-side stream persistence (Redis streams or Postgres) so refreshes resume cleanly, cancel buttons genuinely halt token generation, and structured agent receipts render properly.
```

## When it fails

Designers like to draw the case where everything works. Draw the others as well: nothing was found, it takes too long, the request was refused, the provider is down, the answer breaks off in the middle. Each needs its own screen.

Two rules apply to all of them. Never throw away what the person has typed. And offer a next step: "I found nothing about this. Search all documents instead?" "Something went wrong" is not a next step.

And when nothing fails, there is still the mistake that nobody notices. You can test how well your screen reveals it:

```note idea The two-minute test
Give someone an output with one planted error and watch. If they do not find it within two minutes, your interface hides mistakes.
```

## Agents: long work, seen from outside

An [agent](#/c/agent-loop) may work for ten minutes. During this time, people have five questions. What is it doing? How far is it? Can I go away? Can I correct it? What has it changed?

So show the plan as a list with ticks, and the present step in plain words. Let people leave, and send a message at the end. Accept corrections in between, such as "leave out the French ones".

At the end there should be a **receipt**: what was done, what was *not* done and why, what the person still has to do, and how everything can be undone. Put the unfinished things at the top. If an agent hides a failure in the fourth paragraph, it has lied, even if every sentence is true.

## Asking for permission well

Before serious steps, the agent should ask. But if it asks about everything, people get used to saying yes. So ask rarely, and precisely.

"Send this message to 3 people outside the company?", with the names and the text, is a question that somebody can answer. "Allow use of tool?" only teaches them to click.

Offer something between "never" and "always": this once, for this task, or always for this person. And show somewhere what has been allowed, so that it can be taken back.

```note contexttrace Barge-in, tool approvals, and human escalation in code
Real AI interfaces encode uncertainty and control directly in Python. **Voice agent**'s `sentences.py` (`sentences`) speaks the first complete sentence as tokens stream while `bargein.py` (`Speaker.interrupted`) halts audio and trims unspoken words the moment a caller cuts in. **Coding agent**'s `permissions.py` (`guard`) wraps risky tools behind an explicit approval callback so reads run freely while edits ask first. And **Document pipeline**'s `review.py` (`decide`) routes low-confidence, missing-field, or high-value records straight to a human queue instead of guessing silently.
```

## First use

Somebody opens your product for the first time and sees an empty box. It is like a test, and most people fail it. They type "hello", and learn nothing about what it can do.

So show three examples that work well, with *their own* data if possible. Say clearly what it cannot do. See to it that they succeed within the first minute. Use what is already on the screen, instead of asking for it.

Then sit down behind five people, one after the other, and watch them without helping. It is hard to keep quiet. You will change more after that hour than after a month of discussion.

## Trust goes both ways

At the end it is all about trust, and more is not always better. People who trust too little do everything a second time by hand. People who trust too much stop looking. You want the trust that the quality deserves.

You can steer this. Show evidence. Let the reliable and the less reliable features *look* different. Do not decorate a guess with an exact number. Admit mistakes visibly: "I have corrected the figure above." And never let the assistant pretend to be a person. Whoever finds out does not believe anything else either.

## What to remember

- What counts is not how often the model is wrong, but how many mistakes get past the reader.
- Put the evidence beside the claim, so that checking takes seconds.
- Name what is unclear, and do not invent percentages.
- Design the failures too: nothing found, too slow, broken off.
- Ask for permission rarely, and show exactly what will happen.

In spite of everything, one day something will go badly wrong. [The next chapter](#/c/incidents) prepares you for it. To practise, build [the chat client](#/b/chat-client) or [the voice agent](#/b/voice-agent).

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
