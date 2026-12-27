---
title: Questions that need two facts
stage: Prove it works
file: evidence.py
node: evaluate
gives: Half an answer no longer counts as a whole one
prod: Multi-fact questions that span two or more passages are where basic RAG pipelines silently break down. Production teams track them as a dedicated evaluation slice so a high overall average never masks half-answered questions.
deep: evaluation#A case is a small contract | evaluation#Slices | retrieval-evaluation#Faithfulness, claim by claim
repo: retrieval_eval.py
probe: expected_facts :: This function reads `expected_facts`, but your cases are written with `expected_answer`. That is the `KeyError` you would hit.
---
Real users rarely ask neat, single-fact questions. Someone asks, "How much leave do I get, and how early must I ask?", a question that requires both `25 days` and `14 days`, often sitting in two different chunks. If your evaluator scores a hit whenever *any* relevant chunk turns up, that half-baked result looks like a win while the employee walks away missing half the answer.

To finish the `multi_fact_cases` check you started, we need two things: a loader that validates every test case up front (catching typos like `expected_answer` instead of `expected_facts` before they silently skew scores), and a `coverage` helper that checks every required fact across all retrieved chunks and tells you exactly which ones went missing.

```predict
Q: Your function reads `case["expected_facts"]`, your cases contain `expected_answer`. What is the best repair?
- Use `case.get("expected_facts", [])` >> The crash is gone, and now a case with no facts scores a perfect 1.0. A wrong number with no error is worse than a crash.
+ Check all cases when they are loaded, and name the broken one >> The mistake shows up at once, in the right place, once.
- Rename the key where it crashed >> It fixes today. The next spelling mistake brings you back here.
```

```build
=== task
`load_cases` raises `ValueError` naming the case number if a case lacks `question` or has no `expected_facts`. `coverage` returns the share of facts found in the texts, ignoring upper case and extra spaces, plus the list of missing ones.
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
