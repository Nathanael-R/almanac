---
title: Questions that need two facts
stage: Prove it works
file: evidence.py
node: evaluate
gives: Half an answer no longer counts as a whole one
prod: Some questions need facts from two different passages, and simple RAG often finds just one of them. Score those questions separately, or a good average will hide the half-answered ones.
deep: evaluation#A case is a small contract | evaluation#Slices | retrieval-evaluation#Faithfulness, claim by claim
repo: retrieval_eval.py
probe: expected_facts :: This function reads `expected_facts`, but your cases are written with `expected_answer`. That is the `KeyError` you would hit.
---
"How much leave do I get, and how early must I ask?" People like to ask two things at once. The answer needs two facts, "25 days" and "14 days", and they may be in two different chunks. If your test is satisfied as soon as **one** right chunk is found, this question counts as solved, while the person got only half an answer.

So write down for each question which facts are needed, and check every one of them.

## Compare the facts

The facts may be spread over several chunks, so join all the texts first. Capitals and line breaks should make no difference:

```python
def clean(text):
    return " ".join(text.lower().split())

texts = ["You get 25  Days.", "Tell your manager."]
joined = clean(" ".join(texts))
facts = ["25 days", "14 days"]
missing = [f for f in facts if clean(f) not in joined]
print(joined)
print("missing:", missing, "| covered:", 1 - len(missing) / len(facts))
```

```output
you get 25 days. tell your manager.
missing: ['14 days'] | covered: 0.5
```

Return what is missing, too, and not only the number. "0.5, missing: 14 days" leads you directly to the problem.

## Test data has mistakes too

A colleague adds a question, and by mistake calls the field `expected_answer` instead of `expected_facts`. What happens? That depends on how you read it:

```python
case = {"question": "How early must I ask?", "expected_answer": "14 days"}
facts = case.get("expected_facts", [])
missing = [f for f in facts if f not in "nothing useful at all"]
print("facts:", facts, "| missing:", missing, "| looks perfect:", not missing)
```

```output
facts: [] | missing: [] | looks perfect: True
```

There is no error, and a test case that checks nothing counts as passed. So check **all** cases when they are loaded, before a single one is used, and name the broken one.

```predict
Q: Reading `case["expected_facts"]` fails with a `KeyError`. A colleague replaces it with `case.get("expected_facts", [])`, and the error is gone. Is that good?
- Yes, the test runs again >> It runs, but what does it say about this question?
+ No, a case without facts now always passes >> A wrong number without an error is worse than a crash. The mistake is in the data, so it has to be reported there.
- Yes, if somebody writes it down >> Nobody will read the note when the score is discussed.
```

```build
=== task
1. `load_cases(cases)` should raise a `ValueError` with the number of the case (counted from 1) if `question` or `expected_facts` is missing or empty.
2. `coverage(facts, texts)` should ignore capitals and extra spaces. It returns the share of facts that were found, and the list of those missing.
=== starter
def load_cases(cases: list[dict]) -> list[dict]:
    return cases

def coverage(facts: list[str], texts: list[str]) -> tuple[float, list[str]]:
    joined = " ".join(texts)
    missing = [f for f in facts if f not in joined]
    return 1 - len(missing) / len(facts), missing
=== lines
def load_cases :: Test data is code too. It has bugs, needs review and lives in version control. A broken case gives a wrong score, and a wrong score gives a wrong decision.
joined = :: The facts may sit in different chunks, so join first. Then "found in any of them" is one check.
f not in joined :: `in` compares letters. "25 Days" or a line break in the middle and it says no. That is fine for facts such as numbers and names. For "the manager must agree" you need a **judge**, in step 23.
return 1 - :: Return what is missing, not only the score. "0.5, missing: 14 days" sends you straight to the chunk. "0.5" sends you looking.
=== check
All facts found :: coverage(["25 days", "14 days"], ["You get 25 days.", "Ask 14 days before."]) == (1.0, [])
Half of them :: coverage(["25 days", "14 days"], ["You get 25 days."]) == (0.5, ["14 days"])
Capitals and spaces do not matter :: coverage(["every Thursday"], ["Deployed every\n  thursday."])[0] == 1.0 :: `" ".join(text.lower().split())` on both sides.
A good case loads :: len(load_cases([{"question": "q", "expected_facts": ["f"]}])) == 1
A broken case is named :: "2" in _error([{"question": "q", "expected_facts": ["f"]}, {"question": "q", "expected_answer": "f"}]) :: Use `enumerate(cases, start=1)` and raise `ValueError(f"Case {n}: …")`.
Empty facts are refused :: _error([{"question": "q", "expected_facts": []}]) != ""
=== helpers
def _error(cases):
    try:
        load_cases(cases); return ""
    except ValueError as e:
        return str(e)
=== hint
A small `clean(text)` function helps twice. In `load_cases`, `if not case.get("question") or not case.get("expected_facts")` covers missing and empty.
=== solution
def clean(text: str) -> str:
    return " ".join(text.lower().split())

def load_cases(cases: list[dict]) -> list[dict]:
    for n, case in enumerate(cases, start=1):
        if not case.get("question") or not case.get("expected_facts"):
            raise ValueError(f"Case {n} needs a question and expected_facts, but has {sorted(case)}")
    return cases

def coverage(facts: list[str], texts: list[str]) -> tuple[float, list[str]]:
    joined = clean(" ".join(texts))
    missing = [f for f in facts if clean(f) not in joined]
    return 1 - len(missing) / len(facts), missing
```

## What you have now

A fair test for questions with several parts. Look at them separately from the simple ones. Such a group is called a [[slice]], and an average over everything hides what is going on in it.

Now you have numbers before and after a change. If the new one is higher, is the new version better?

```play How many chunks does a two-fact question need?
look :: Find the smallest number that covers both facts.
select q = laptop and leave, leave and training, deploy and hotfix :: Question about
pick k = 1:1, 2:2, 4:4, 6:6 :: Chunks sent to the model
===
from evidence import coverage
from fusion import fuse
from vector_search import search
from keyword_search import keyword_search
from toolkit import chunks_of, embed
import view
text, facts = {"laptop and leave": ("How soon must I report a broken laptop, and how many vacation days do I get?", ["48 hours", "25 days"]), "leave and training": ("How early must I ask for vacation, and what is the training budget?", ["14 days", "$1,500"]), "deploy and hotfix": ("When are deployments, and who approves a hotfix?", ["every Thursday", "engineering lead"])}[q]
cs = [c for c in chunks_of() if c["owner"] == "acme" and c["current"]]
by = {c["id"]: c for c in cs}
got = [by[i] for i, _ in fuse([[r["id"] for r in search(embed(text), cs, 8)], [r["id"] for r in keyword_search(text, cs, 8)]])][:k]
score, missing = coverage(facts, [c["content"] for c in got])
view.figures([("Facts found", f"{score:.0%}", "good" if score == 1 else "bad"), ("Missing", ", ".join(missing) or "none")])
view.chunks([c["content"].replace("\n", ": ") for c in got], text)
```

```work Sade, product
"The dashboard says 92% but a customer says half their answers are incomplete. Who's right?"
- "The dashboard. It's measured." >> It measures what somebody wrote down once. It can be measured and still beside the point.
+ "Maybe both. The 92% counts a hit if one fact is found. Let me look at multi-part questions separately." >> Splitting a score by type of question is called [[slice|slicing]]. Averages hide exactly this.
- "The customer is exaggerating." >> Possible. Read ten of their conversations before you say so.
```
