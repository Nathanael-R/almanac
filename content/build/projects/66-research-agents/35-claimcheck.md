---
title: Does the source really say that?
stage: The parts that do the work
file: claimcheck.py
gives: A check that finds invented sources and wrong numbers
prod: A helper agent summarises a page and leaves out a caveat. Then the writer puts `[2]` after a number that source 2 never mentions. Have your code check that each source was really fetched, and that the key numbers appear in the passage it cites.
deep: rag#Check the citations | rag#Checking that a citation supports the claim
---
On its way through a team, a finding passes through several hands. One worker reads a page and writes a summary. Another one writes the report from it. As in the children's game where a sentence is whispered from ear to ear, something changes on the way. In the end it says "grew by 38% [1]", and in source 1 it says 18%.

This is particularly nasty, because the link makes the wrong number look serious. It is called **citation laundering**.

```predict
Q: An agent writes: "Cloud spend rose 38% in Q4 [1]". Source 1 says: "Cloud spend rose 18% in Q4." Does it help to check whether source 1 exists?
- Yes, then the number has been checked too >> The source exists. The number is wrong anyway.
+ No, the numbers must be compared with the text of the source >> This is easy to do in code, and finds the most expensive kind of mistake.
- Only if the model works without randomness >> It can also misread something reliably.
```

## Compare numbers as numbers

At first it seems simple: is "8" in the text of the source?

```python
import re

source = "Spend rose 18% in Q4."
print("8" in source)
print(re.findall(r"\d+(?:\.\d+)?", source))
print("8" in re.findall(r"\d+(?:\.\d+)?", source))
```

```output
True
['18', '4']
False
```

The 8 is a part of 18, so the first check says yes. So first take **whole** numbers out of both texts, and compare those. The pattern means: some digits, and perhaps a dot with more digits. (The 4 from "Q4" is also found. That does no harm, if it is in both.)

## Three questions, in this order

1. Is there any source at all?
2. Do all the cited sources exist?
3. Is every number of the claim in the text of the cited sources?

As soon as one fails, note the reason and go on with the next claim. If a claim cites two sources, join their texts:

```python
sources = {1: "Spend rose 18%.", 2: "There are 3 large firms."}
cites = [1, 2]
print(all(i in sources for i in cites))
print(" ".join(sources[i] for i in cites))
```

```output
True
Spend rose 18%. There are 3 large firms.
```

```build
=== task
`verify_claims(claims, sources)` checks only whether there is a source. Add the reasons:

1. `"missing_source"`: a cited number is not in `sources`.
2. `"unsupported_number"`: a number of the claim is not among those of the cited texts.

Only one problem is noted for each claim, the first one. The result says whether everything is `ok`, how many claims are `supported`, and which `problems` there were.
=== starter
import re

def verify_claims(claims: list[dict], sources: dict[int, str]) -> dict:
    problems = []
    for c in claims:
        if not c["cites"]:
            problems.append({"claim": c["text"], "reason": "no_citation"})
    return {"ok": not problems, "supported": len(claims) - len(problems), "problems": problems}
=== lines
if not c["cites"] :: Checking only for empty citations misses invented source IDs (`[9]`) and invented numbers (`38%` when source 1 says `18%`). Check missing IDs next, then verify every `\d+(?:\.\d+)?` in `c["text"]` appears in the joined cited source texts.
=== check
Accepts grounded claim :: verify_claims([{"text": "Spend rose 18% in Q4.", "cites": [1]}], {1: "Q4 spend rose 18% year on year."}) == {"ok": True, "supported": 1, "problems": []}
Catches missing source id :: verify_claims([{"text": "Growth hit 10%.", "cites": [3]}], {1: "Growth hit 10%."})["problems"] == [{"claim": "Growth hit 10%.", "reason": "missing_source"}]
Catches fabricated number :: verify_claims([{"text": "Spend rose 38% in Q4.", "cites": [1]}], {1: "Q4 spend rose 18% year on year."})["problems"] == [{"claim": "Spend rose 38% in Q4.", "reason": "unsupported_number"}]
Catches uncited claim :: verify_claims([{"text": "Revenue doubled.", "cites": []}], {1: "Revenue doubled."})["problems"] == [{"claim": "Revenue doubled.", "reason": "no_citation"}]
=== helpers
=== hint
Use `re.findall(r"\d+(?:\.\d+)?", c["text"])` for numbers in the claim, and compare against `set(re.findall(r"\d+(?:\.\d+)?", joined_sources))` so `"8"` does not falsely match inside `"18"`.
=== solution
import re

def verify_claims(claims: list[dict], sources: dict[int, str]) -> dict:
    problems = []
    for c in claims:
        cites = c["cites"]
        if not cites:
            problems.append({"claim": c["text"], "reason": "no_citation"})
            continue
        if any(i not in sources for i in cites):
            problems.append({"claim": c["text"], "reason": "missing_source"})
            continue
        cited_text = " ".join(sources[i] for i in cites)
        src_nums = set(re.findall(r"\d+(?:\.\d+)?", cited_text))
        claim_nums = re.findall(r"\d+(?:\.\d+)?", c["text"])
        if any(n not in src_nums for n in claim_nums):
            problems.append({"claim": c["text"], "reason": "unsupported_number"})
    return {"ok": not problems, "supported": len(claims) - len(problems), "problems": problems}
```

## What you have now

A quick check without a single call of a model. It does not find everything. "Sales rose" instead of "sales fell" contains no number. For that you can use a second model as a judge ([[llm-judge]]), for the few claims that really matter.

You know how to plan, explain and check. Only one question is left: when does this end?

```work Chloe, research PM
"Every bullet in the agent's competitive brief has a clickable link now, so we don't need extra verification, right?"
- "Right. Clickable links mean the model grounded every claim." >> Models routinely attach real links from the search results to numbers they misread or blended from another snippet.
+ "Links prove a source existed, not that the numbers match. Let's keep deterministic number checks and strip or flag unsupported claims." >> Catching misquoted figures automatically protects credibility before reports ever reach stakeholders.
- "Ask the writer agent at the end: 'Are all your citations accurate?'" >> Asking the same model to self-certify its own citations rarely catches subtle numeric swaps.
```
