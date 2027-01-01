---
title: Retrieval metrics: put a number on search
stage: Prove it works
file: retrieval_metrics.py
node: evaluate
gives: You can say whether a change made search better
prod: Run `recall@k` in CI on a set of labelled questions. When answers get worse, it tells you within a minute whether search is to blame.
deep: retrieval-evaluation#Retrieval metrics | retrieval-evaluation#Label by document, not by substring | evaluation#Why this decides everything
repo: retrieval_eval.py
probe: eval_cases :: `evaluate_retrieval` always runs `eval_cases`, whatever set you name. That is why your saved multi-fact run holds the easy questions.
---
You change the size of the chunks. Is the search better now? You try three questions, and it looks good. A colleague tries three others, and finds it worse. To end such discussions, you need a list of questions for which you know the right chunk, and a few numbers.

Why look at the search **alone**, and not at the finished answer? Because the model can use only what the search has found. If the right chunk is missing, no prompt will save the answer. So measure this part first.

## Three numbers

Each test case consists of the chunks that were found, in their order, and the set of right ones. The numbers answer three different questions:

- **Hit rate**: is at least one right chunk among the first k?
- **Recall**: how **many** of the right chunks are among the first k? This matters if a question needs two.
- **MRR**: how far up is the first right one? First place gives 1, second 1/2, third 1/3.

```python
ranked, right = ["x", "a", "y", "b"], {"a", "b"}
k = 3
top = ranked[:k]
print("hit:", any(i in right for i in top))
print("recall:", len(set(top) & right) / len(right))
print("rank:", next((1 / place for place, i in enumerate(ranked, start=1) if i in right), 0))
```

```output
hit: True
recall: 0.5
rank: 0.5
```

`next(..., 0)` takes the first value that is found, or 0 if there is none. For the whole test, take the average over all cases.

## When everything is 1.0

If your search gets 1.0 everywhere, that feels good, but it teaches you nothing. A test that everyone passes cannot tell a good change from a bad one. This is called a [[saturated-eval|saturated]] test. Then you need harder questions, above all those on which real users failed.

And always mention the number of questions. With twelve of them, each is worth 8 points:

```python
print(f"{10 / 12:.0%} -> {11 / 12:.0%}, and the difference is one question")
```

```output
83% -> 92%, and the difference is one question
```

```predict
Q: The hit rate stays at 1.0 after a change, but MRR falls from 0.9 to 0.5. What has happened?
- Nothing important, everything is still found >> It is found, but where?
+ The right chunks have moved down >> They used to be in first place, and now they are second or third. If the model gets fewer chunks one day, they will be lost.
- The test is broken >> Two numbers can very well move differently. That is why there are several.
```

```build
=== task
`evaluate(cases, k)` calculates only the hit rate so far. Each case is a pair `(ranked, right)`.

1. Add up the recall: the share of the right ones among the first `k`.
2. Add up 1 / place of the first right one in the **whole** list, or 0.
3. Make sure that an empty list of cases does not lead to a division by zero.
=== starter
def evaluate(cases: list[tuple[list[str], set[str]]], k: int = 3) -> dict[str, float]:
    hit = recall = mrr = 0.0
    for ranked, right in cases:
        top = ranked[:k]
        hit += any(i in right for i in top)
    n = len(cases)
    return {"hit_rate": hit / n, "recall": recall / n, "mrr": mrr / n}
=== lines
ranked, right in cases :: The labelled pairs are the **golden set**. Label with the document and place, not with a phrase to look for: rephrase the handbook and a phrase no longer matches, though the search was right.
hit += any :: **Hit rate at k**, also Hit@k. "Did the model have a chance?" If this fails, no prompt can save the answer.
recall / n :: **Recall at k**. It matters as soon as a question needs two chunks. Hit rate is satisfied with one of them.
mrr / n :: **Mean reciprocal rank**. First place gives 1, second 0.5, third 0.33. It still moves when hit rate has reached 1.0, so it tells you about order.
n = len(cases) :: Twelve questions means one question is worth 8 points. "Up from 83% to 92%" is *one question*. Say the count along with the percentage, always.
=== check
Hit rate :: evaluate([(["a", "b"], {"b"}), (["a", "b"], {"z"})], 2)["hit_rate"] == 0.5
Hit rate respects k :: evaluate([(["a", "b"], {"b"})], 1)["hit_rate"] == 0
Recall counts all the right ones :: evaluate([(["a", "x", "b"], {"a", "b"})], 2)["recall"] == 0.5 :: `len(set(top) & right) / len(right)`
MRR uses the first right place :: evaluate([(["x", "a", "b"], {"a", "b"})], 1)["mrr"] == 0.5 :: Use `next(... , 0)` over `enumerate(ranked, start=1)`.
No cases does not crash :: evaluate([], 3) == {"hit_rate": 0.0, "recall": 0.0, "mrr": 0.0}
=== hint
`mrr += next((1 / place for place, i in enumerate(ranked, start=1) if i in right), 0)`. And divide by `len(cases) or 1`.
=== solution
def evaluate(cases: list[tuple[list[str], set[str]]], k: int = 3) -> dict[str, float]:
    hit = recall = mrr = 0.0
    for ranked, right in cases:
        top = ranked[:k]
        hit += any(i in right for i in top)
        recall += len(set(top) & right) / len(right)
        mrr += next((1 / place for place, i in enumerate(ranked, start=1) if i in right), 0)
    n = len(cases) or 1
    return {"hit_rate": hit / n, "recall": recall / n, "mrr": mrr / n}
```

## What you have now

Three numbers for every version of your search. In the experiment, compare searching by words, by meaning, and by both. Perhaps the result will surprise you: here the combination is not better than meaning alone, because the questions rarely use the words of the handbook. That is why you measure.

This test asks whether a right chunk was found. But some questions need more than one fact.

```play Measure the real thing
look :: Which search finds the right passage first, and which only somewhere?
select search_by = words, meaning, both :: Search with
pick k = 1:Only the first, 3:First 3, 5:First 5 :: Look at
===
from retrieval_metrics import evaluate
from vector_search import search
from keyword_search import keyword_search
from fusion import fuse
from toolkit import chunks_of, embed, QUESTIONS
import view
cs = [c for c in chunks_of() if c["owner"] == "acme" and c["current"]]
def ids(q):
    a, b = [r["id"] for r in search(embed(q), cs, 8)], [r["id"] for r in keyword_search(q, cs, 8)]
    return a if search_by == "meaning" else b if search_by == "words" else [i for i, _ in fuse([a, b])]
cases = [(ids(q), {c["id"] for c in cs if all(f in c["content"] for f in facts)}) for q, facts, ok in QUESTIONS if ok]
m = evaluate(cases, k)
view.figures([(n, f"{v:.2f}") for n, v in m.items()])
view.table(["Question", "Right chunk at place"], [[q, next((i + 1 for i, x in enumerate(r) if x in want), "not found")] for (q, f, ok), (r, want) in zip([x for x in QUESTIONS if x[2]], cases)])
```

```work Amara, data
"Your [[hit-rate|Hit@3]] is 100%. Ship it?"
- "Yes, it can't get better." >> The test cannot get better. That says something about the test.
+ "It means the test is too easy. I'm adding questions from real users that failed." >> Twenty hard, real questions beat two hundred easy ones.
- "No, we need 100% on Hit@1 as well." >> Perhaps, but first the questions must be hard enough for any number to mean something.
```
