---
title: Verify every cited claim before shipping the report
stage: The parts that do the work
file: claimcheck.py
gives: A deterministic citation verifier that catches invented URLs and unsupported numbers
prod: Multi-agent research pipelines are notorious for "citation laundering": a sub-agent summarises a page, drops a caveat, and the lead writer attaches a real-looking citation `[2]` to a number that never appeared in source 2. Production research tools verify in code that every cited source exists in the fetched set and that key numbers in each claim appear verbatim in the cited passage.
deep: rag#Check the citations | rag#Checking that a citation supports the claim
---
In a multi-agent research workflow, sub-agents gather notes from several sources and hand them up to a synthesiser that writes the final report. That handoff is where **citation laundering** sneaks in: the writer cites `[3]` when only two sources were opened, or cites a real source `[1]` next to a percentage (`"revenue grew 42%"`) that it misread or invented from pre-training memory.

Before handing a report to an executive or customer, a fast deterministic verifier checks every claim against the raw source passages. It flags any claim referencing a non-existent source ID, and checks that every number mentioned in the claim actually appears in at least one of its cited passages, catching fabricated statistics with zero extra LLM calls.

```predict
Q: A research agent writes: "Cloud spend rose 38% in Q4 [1]" where source `[1]` says "Cloud spend rose 18% in Q4." Will checking that source `[1]` exists catch this error?
- Yes, because `[1]` is verified >> Source `[1]` exists, so an ID-only check marks it green while shipping a wrong number.
+ No. You must also check that the claim's numbers actually appear in the cited passage >> Verifying both the citation ID and numeric grounding catches the highest-risk factual hallucinations deterministically.
- Only if the writer uses temperature 0 >> Even at temperature 0, synthesisers misquote or blend numbers across multiple sources.
```

```build
=== task
Write `verify_claims(claims: list[dict], sources: dict[int, str]) -> dict`. Each claim has `text` (str) and `cites` (list of ints). For each claim: fail with `"no_citation"` if `cites` is empty; fail with `"missing_source"` if any cited ID is not in `sources`; otherwise extract all numbers (`\d+(?:\.\d+)?`) from `text` and fail with `"unsupported_number"` if any number does not appear in the combined text of its cited sources. Return `{"ok": bool, "supported": int, "problems": list[dict]}` where each problem is `{"claim": text, "reason": str}`.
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

```work Chloe, research PM
"Every bullet in the agent's competitive brief has a clickable link now, so we don't need extra verification, right?"
- "Right. Clickable links mean the model grounded every claim." >> Models routinely attach real links from the search results to numbers they misread or blended from another snippet.
+ "Links prove a source existed, not that the numbers match. Let's keep deterministic number checks and strip or flag unsupported claims." >> Catching misquoted figures automatically protects credibility before reports ever reach stakeholders.
- "Ask the writer agent at the end: 'Are all your citations accurate?'" >> Asking the same model to self-certify its own citations rarely catches subtle numeric swaps.
```
