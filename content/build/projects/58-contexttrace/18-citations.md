---
title: Check every source it names
stage: Answer, or say no
file: citations.py
node: check
gives: An answer with a false source never reaches a person
prod: Legal, financial, and medical AI products live or die by verifiable citations. Even when a model provider returns structured citation tags natively, run your own deterministic checks before showing the answer to a user.
deep: rag#Check the citations | rag#Checking that a citation supports the claim | ai-ux#The interface is part of accuracy
---
Suppose the model replies, "Full-time employees receive 30 days of leave [1]." At a glance, that bracketed `[1]` makes the sentence look rock-solid, until someone clicks through and sees that Source 1 actually says 25 days. A [[citation]] is itself a claim that models routinely misremember, invent (`[7]` when only two sources exist), or attach to the wrong passage.

The good news is that plain, fast Python catches a surprising share of those mistakes before a user ever sees them. By checking every sentence for a bracketed reference, confirming each cited index exists, and verifying that every number in the claim actually appears in the cited source text, you turn subtle fabrications into concrete, loggable errors.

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

```build
=== task
Return a list of problems, empty if all is well. Each sentence needs a citation. Each cited number must exist. Every **number** in the sentence must appear in at least one source it cites.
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

```work Noor, legal
"If it shows a source, the answer is right?"
- "Yes, that's what the source is for." >> A source shows where to look. It does not prove the sentence matches it.
+ "We check that the source exists and the numbers match. Meaning can still be wrong, so the passage is one click away." >> Honest about the limit, and it gives Noor a way to check.
- "No, never trust it." >> Then why ship it? Say what you verify and what you do not.
```
