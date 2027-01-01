---
title: Check the citations
stage: Answer, or say no
file: citations.py
node: check
gives: An answer with a false source never reaches a person
prod: People who use AI for legal, financial or medical work will check the sources. Some providers return citations for you, but check them in your own code too before you show the answer.
deep: rag#Check the citations | rag#Checking that a citation supports the claim | ai-ux#The interface is part of accuracy
---
"Full-time employees receive 30 days of leave [1]." The number in brackets makes this sentence look serious. But in source 1 it says 25. A [[citation]] is only something the model has written, like all the rest. Models get sources wrong, and they name some that do not exist.

You do not need a second model to find many of these mistakes. A few lines of code are enough for three questions:

1. Does each sentence have a source?
2. Does this source exist?
3. Is every **number** in the sentence also in the source?

## Take the sentence apart

```python
import re

sentence = "Employees receive 30 days of leave [1]."
source = "Full-time employees receive 25 days of paid annual leave."
number = r"\d[\d,.]*\d|\d"
print("cited:", re.findall(r"\[(\d+)\]", sentence))
claim = re.sub(r"\[\d+\]", "", sentence)
print("claims:", re.findall(number, claim), "| source has:", re.findall(number, source))
```

```output
cited: ['1']
claims: ['30'] | source has: ['25']
```

- The first pattern finds numbers in square brackets.
- `re.sub` removes the brackets, because the 1 in `[1]` is not a claim.
- `number` also recognises numbers such as 1,500, and leaves out the full stop at the end of a sentence.

30 is not among the numbers of the source, so there is a problem.

## Give reasons

The function returns a list of problems, and not just "right" or "wrong". An empty list means that everything is fine. The reasons help you later to find out why an answer was held back:

```python
problems = []
for n in [1, 7]:
    if not 1 <= n <= 2:
        problems.append(f"Source {n} does not exist")
print(problems, "| fine:", not problems)
```

```output
['Source 7 does not exist'] | fine: False
```

```predict
Q: Which wrong sentence does this check **not** notice? The source says: "Leave must be approved by a manager."
- "Leave must be approved by a manager [9]." >> Source 9 does not exist, so it is noticed.
+ "Leave need not be approved by a manager [1]." >> It has a source, the source exists, and there is no number in it. The meaning is reversed, and only somebody who reads it notices that.
- "Leave must be approved within 3 days [1]." >> The 3 is not in the source, so it is noticed.
```

```build
=== task
In `check_citations`, sentences without a source are reported already. After that:

1. Go on with the next sentence in this case (`continue`).
2. Report a cited number that does not exist.
3. Join the texts of all cited sources, and report every number of the sentence that does not appear there. Leave out the numbers in brackets first.
=== starter
import re

def check_citations(answer: str, sources: list[dict]) -> list[str]:
    problems = []
    for sentence in re.split(r"(?<=[.!?\]])\s+(?=[A-Z])", answer.strip()):
        cited = [int(n) for n in re.findall(r"\[(\d+)\]", sentence)]
        if not cited:
            problems.append(f"No source for: {sentence}")
    return problems
=== lines
re.split :: A **regular expression** describes a pattern in text. This one says: a gap after a full stop or a bracket, before a capital letter.
cited = :: `[7]` when there are three sources is a **hallucinated citation**. It costs one line to catch and it is embarrassing to miss.
if not cited :: A statement without a source is where a model fills gaps from memory. Often true, and never checkable.
return problems :: Return the reasons, not just True or False. They go into the trace, into the evaluation, and to you when you wonder why it refused. What this cannot catch is a sentence whose numbers match while its meaning is reversed. That needs a second model, called an **entailment** check.
=== check
A good answer passes :: check_citations("Leave is 25 days [1].", _s()) == []
Missing citation is reported :: len(check_citations("Leave is 25 days.", _s())) == 1
A source that does not exist is reported :: len(check_citations("Leave is 25 days [7].", _s())) >= 1 :: Valid numbers are 1 to `len(sources)`.
A wrong number is reported :: len(check_citations("Leave is 30 days [1].", _s())) == 1 :: Remove the brackets from the sentence first, then find the digits.
The right number in the wrong source is reported :: len(check_citations("Leave is 25 days [2].", _s())) == 1
Any cited source may support it :: check_citations("Leave is 25 days [1][2].", _s()) == []
=== helpers
def _s():
    return [{"content": "Employees receive 25 days of leave."}, {"content": "Report damage within 48 hours."}]
=== hint
`bad = [n for n in cited if not 1 <= n <= len(sources)]`. Then `text = " ".join(sources[n - 1]["content"] for n in cited)` and compare `re.findall(r"\d[\d,.]*\d|\d", claim)` with the numbers in `text`.
=== solution
import re

NUMBER = r"\d[\d,.]*\d|\d"

def check_citations(answer: str, sources: list[dict]) -> list[str]:
    problems = []
    for sentence in re.split(r"(?<=[.!?\]])\s+(?=[A-Z])", answer.strip()):
        cited = [int(n) for n in re.findall(r"\[(\d+)\]", sentence)]
        if not cited:
            problems.append(f"No source for: {sentence}")
            continue
        missing = [n for n in cited if not 1 <= n <= len(sources)]
        if missing:
            problems.append(f"Source {missing[0]} does not exist")
            continue
        text = " ".join(sources[n - 1]["content"] for n in cited)
        known = set(re.findall(NUMBER, text))
        for number in re.findall(NUMBER, re.sub(r"\[\d+\]", "", sentence)):
            if number not in known:
                problems.append(f"{number} is not in the cited source")
    return problems
```

## What you have now

A quick check that stops many invented answers, for free. For what it cannot see, there is the source next to the answer: people can read it with one click.

You have now relied on one thing: that the model's reply is complete. It is not always.

```play Try to fool the checker
text answer = Employees receive 30 days of leave [1]. :: What the model wrote
===
from citations import check_citations
import view
sources = [{"content": "Full-time employees receive 25 days of paid annual leave each year."}, {"content": "Emergency deployments require approval from the engineering lead."}]
view.chunks([s["content"] for s in sources], "Sources")
problems = check_citations(answer, sources)
for p in problems: view.say(p, "bad")
if not problems: view.say("Passed. Try [2], [7], no brackets, or another number of days.", "good")
```

```work Noor, legal
"If it shows a source, the answer is right?"
- "Yes, that's what the source is for." >> A source shows where to look. It does not prove the sentence matches it.
+ "We check that the source exists and the numbers match. Meaning can still be wrong, so the passage is one click away." >> Honest about the limit, and it gives Noor a way to check.
- "No, never trust it." >> Then why ship it? Say what you verify and what you do not.
```
