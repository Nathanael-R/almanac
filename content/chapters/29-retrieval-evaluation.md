---
title: Evaluating retrieval and RAG
part: Evaluation
minutes: 20
summary: Score the search and the answer separately, or you will fix the wrong one.
book: 4:200-208; 6:257-268
terms: retrieval evaluation context precision recall NDCG MRR faithfulness relevance
---
## Two systems, two scores

```flow
Question -> Retriever | did it find the evidence? -> Generator | did it use the evidence faithfully? -> Answer | did it help?
```

One end-to-end score tells you something is wrong but not where.

## Retrieval metrics

```lab ranking
```

| Metric | Question it answers | Use it when |
|---|---|---|
| Hit@k | Is at least one relevant result there? | One fact is enough |
| Recall@k | What share of the evidence did we find? | Answers need several facts |
| Precision@k | How much of what we sent was useful? | Context is costly or distracting |
| MRR | How high is the first good result? | People read from the top |
| nDCG@k | Is the whole order good? | Relevance has degrees |

```exercise Recall@k and MRR
`results` is a list of `(retrieved_ids, relevant_ids)`. Return the mean recall at `k` and the mean reciprocal rank over the full lists.
=== starter
def evaluate(results, k):
    return (0.0, 0.0)

runs = [(["a", "x", "b"], {"a", "b"}), (["x", "y", "c"], {"c"}), (["x", "y", "z"], {"d"})]
print(evaluate(runs, 2))
=== check
Recall at 2 :: abs(evaluate(runs, 2)[0] - (0.5 + 0 + 0) / 3) < 1e-9
Recall at 3 :: abs(evaluate(runs, 3)[0] - (1 + 1 + 0) / 3) < 1e-9
MRR :: abs(evaluate(runs, 2)[1] - (1 + 1/3 + 0) / 3) < 1e-9
=== hint
Recall is `len(set(retrieved[:k]) & relevant) / len(relevant)`. For the rank, use `next((1 / i for i, d in enumerate(retrieved, 1) if d in relevant), 0)`.
=== solution
def evaluate(results, k):
    recall = [len(set(got[:k]) & want) / len(want) for got, want in results]
    rr = [next((1 / i for i, d in enumerate(got, 1) if d in want), 0) for got, want in results]
    return (sum(recall) / len(recall), sum(rr) / len(rr))

runs = [(["a", "x", "b"], {"a", "b"}), (["x", "y", "c"], {"c"}), (["x", "y", "z"], {"d"})]
print(evaluate(runs, 2))
```

## Label by document, not by substring

```note contexttrace Why substring checks mislead retrieval evals
In a retrieval benchmark for **ContextTrace** or an **Eval lab** runner, the quickest grader to write checks whether an expected answer string appears verbatim inside a retrieved chunk. That breaks in both directions: rephrasing `"every Thursday"` as `"on Thursdays"` turns a true hit into a false miss, while an unrelated chunk mentioning `"14 days"` scores a false hit, the same trap that breaks brittle exact-string assertions in an **Invoice extractor** or **Prompt lab** harness. Label the source passage instead by storing the document ID and character span holding the answer; any chunk overlapping that span counts as relevant, so your labels survive chunking experiments intact.
```

## Answer metrics

- **Faithfulness**: is every claim supported by the retrieved text? Split the answer into claims and check each one.
- **Correctness**: does it agree with a reference answer?
- **Citation accuracy**: does the cited source say that?
- **Refusal**: on unanswerable questions, did it decline? On answerable ones, did it decline wrongly?

An answer can be faithful and wrong if the source is outdated, or correct and unfaithful if the model knew it anyway. Measure both.

## Read the combination

| Retrieval | Answer | Look at |
|---|---|---|
| Good | Good | Harder cases |
| Good | Bad | Prompt, order, conflicting sources, model |
| Bad | Good | Leakage from general knowledge. Risky |
| Bad | Bad | Chunking, hybrid search, query rewriting |

## Build labels in an hour

1. Take 40 real questions. If you have none, ask three colleagues to write ten each *without looking at the documents*.
2. For each, run several different searches (keyword, vector, and a colleague's intuition) and put the results together. This is called **pooling**. Judging only what your current system returns means other systems can never look better.
3. Mark each passage: 2 = answers it, 1 = helps, 0 = no use.
4. Write down the document and the exact sentence that answers it.
5. Mark questions that the collection cannot answer. Keep them.

Two people should label the first ten and compare. If you disagree about what "relevant" means, so will your metric.

A model can do a first pass of the judging and you check the doubtful ones. It is quick and good enough for comparing versions, if you have validated it as in the next chapter.

```note pitfall Unpooled labels penalise better retrievers
If you judge only chunks returned by today's vector search and treat every unjudged passage as irrelevant, testing hybrid search or a stronger reranker will score *worse* precisely when it surfaces better evidence you never labelled. Teams routinely discard genuine 10–15% recall gains because stale, unpooled labels punish newly discovered passages. Re-pool top candidates from every system you compare, or judge unlabelled top-k hits before declaring a winner.
```

## nDCG by hand

nDCG rewards good results near the top and accepts degrees of relevance. Each result earns its grade, divided by a discount that grows with the position. Then divide by the best possible order.

```python run nDCG, step by step
import math
def dcg(grades): return sum((2 ** g - 1) / math.log2(i + 1) for i, g in enumerate(grades, 1))
def ndcg(grades, all_grades, k):
    ideal = dcg(sorted(all_grades, reverse=True)[:k])
    return dcg(grades[:k]) / ideal if ideal else 0.0
everything = [2, 2, 1, 0, 0, 0]                    # all judged passages for this question
for name, order in {"best first": [2, 2, 1, 0], "best third": [0, 1, 2, 2], "one good, rest noise": [2, 0, 0, 0]}.items():
    print(f"{name:21s} gains {[2 ** g - 1 for g in order]}  nDCG@4 {ndcg(order, everything, 4):.2f}")
```

"Best third" found everything and still scores lower. If you feed all four to a language model, the order matters less, and Recall@4 is the more honest metric. **Choose the metric from how the results are used.**

## From a metric to a decision

```python run Where is the evidence lost?
# rank of the first right passage at each stage; None = not there
questions = [
    {"keyword": 1, "vector": 7, "fused": 2, "reranked": 1}, {"keyword": None, "vector": 3, "fused": 6, "reranked": 1},
    {"keyword": 40, "vector": None, "fused": 47, "reranked": 9}, {"keyword": None, "vector": None, "fused": None, "reranked": None},
    {"keyword": 2, "vector": 18, "fused": 4, "reranked": 2}, {"keyword": None, "vector": 31, "fused": 38, "reranked": None},
]
def recall(stage, k): return sum(q[stage] is not None and q[stage] <= k for q in questions) / len(questions)
for stage, k in (("keyword", 50), ("vector", 50), ("fused", 50), ("reranked", 5)):
    print(f"{stage:9s} recall@{k:<2d} {recall(stage, k):.0%}")
for i, q in enumerate(questions, 1):
    if q["fused"] is None: print(f"question {i}: never found. Look at parsing, chunks and wording")
    elif q["reranked"] is None or q["reranked"] > 5: print(f"question {i}: found at {q['fused']}, lost in ranking. Look at the reranker and its input limit")
```

This little report names your next task. Build it before you try the next clever retrieval idea.

```note production Fast IR checks vs full RAG eval suites
For search tuning (chunking, BM25 weights, embeddings, rerankers), lightweight offline scripts using `ranx` or `pytrec_eval` evaluate thousands of queries in seconds at zero token cost. Full RAG suites (Ragas, TruLens, DeepEval, Braintrust) add LLM-judged faithfulness and citation checks, trading speed and determinism for end-to-end coverage. Run fast deterministic retrieval recall checks on every PR, and schedule expensive LLM-judged faithfulness suites nightly or before major releases.
```

## Faithfulness, claim by claim

Answer: "Part-timers get leave in proportion to hours, must request it 14 days ahead, and can carry over 5 days."

| Claim | Source says | Verdict |
|---|---|---|
| In proportion to hours | "pro rata to contracted hours" | Supported |
| 14 days ahead | "two weeks' notice" | Supported, in other words |
| Carry over 5 days | Nothing | **Not supported** |

Score: 2 of 3. The middle row is why text matching is not enough, and the last is why reading the answer is not enough: it sounds just as sure as the others. Report both the share of supported *claims* and the share of *answers* with no unsupported claim. The second is what the user feels.

## Test the refusals

You need two numbers. Of the unanswerable questions, how many were refused? Of the answerable ones, how many were refused wrongly? Improving one usually damages the other. Include **near misses**, such as asking for the policy of a country you do not cover, because those are the questions that produce convincing nonsense.

## Keep it alive

Collections change. A question about the holiday calendar has a new right answer in January. Give each case a "valid until" or re-check date, and run a weekly job that confirms the quoted sentence still exists in the document. When it does not, either the document changed or your import broke. Both are worth knowing.

```quiz
Q: A question needs two facts and only one was retrieved. Which metric hides this?
+ Hit@k
- Recall@k
- nDCG@k
> Hit rate is satisfied by one relevant result. Recall shows that half the evidence is missing.

Q: Retrieval was poor but the answer was correct. Should you be pleased?
- Yes, the user got the right answer
+ No, the model answered from memory
- Yes, retrieval is unnecessary
> It is ungrounded, cannot be cited, and will fail as soon as your policy differs from common knowledge.

Q: You label only passages that your current search returns. What is the danger?
+ A better search that finds other passages looks worse
- The labels take too long
- nDCG cannot be calculated
> Unjudged results count as wrong. Pool results from several methods before labelling.

Q: Recall@50 after fusion is 67%, and after reranking Recall@5 is 50%. The biggest loss is…
+ Before the reranker: a third is never found
- In the reranker
- In the language model
> 33 points are lost in finding, 17 in ranking. Start with chunks, wording and coverage.
```
