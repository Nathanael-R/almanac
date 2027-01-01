---
title: Evaluating retrieval and RAG
part: Evaluation
minutes: 12
summary: Score the search and the answer separately, or you will fix the wrong one.
book: 4:200-208; 6:257-268
terms: retrieval evaluation context precision recall NDCG MRR faithfulness relevance
---
Your [RAG system](#/c/rag) answers 70% of [your test questions](#/c/evaluation) correctly. What do you improve on Monday, the prompt or the search? If the search did not find the right page, the best prompt in the world cannot help. If it did, a better search changes nothing. One number for the whole system cannot tell you which it is. You need two.

After this chapter you can:

- measure the search and the answer separately
- choose the metric that fits how the results are used
- create labels in about an hour, without favouring your present system
- say at which step the right passage gets lost

You need the chapters on [RAG](#/c/rag) and [evaluation](#/c/evaluation).

## Two systems, two scores

Think of a student who takes an exam with open books. A wrong answer can have two reasons. The student opened the wrong page, or read the right page and misunderstood it. You would help them in two quite different ways.

In a RAG system, the **retriever** opens the page, and the **generator** reads it. Each has its own question:

```flow
Question -> Retriever | did it find the evidence? -> Generator | did it use the evidence faithfully? -> Answer | did it help?
```

So first we measure the search alone, without any model that writes. This is quick and costs almost nothing. Then we measure what the model makes of it.

## Retrieval metrics

The search returns a list. How good is it? In the lab you can move the relevant results up and down, and see how the numbers react:

```lab ranking
```

Each metric answers another question. The "@k" means that you look only at the first *k* results:

| Metric | Question it answers | Use it when |
|---|---|---|
| Hit@k | Is at least one relevant result there? | One fact is enough |
| Recall@k | What share of the evidence did we find? | Answers need several facts |
| Precision@k | How much of what we sent was useful? | Context is costly or distracting |
| MRR | How high is the first good result? | People read from the top |
| nDCG@k | Is the whole order good? | Relevance has degrees |

An example. A question needs two passages, and your search returns five results. The first of the two is in second place, and the other one is missing. Hit@5 is 1, because at least one is there. Recall@5 is 1/2, because half of what was needed was found. Precision@5 is 1/5. And the reciprocal rank is 1/2, because the first good result is in place 2. **MRR** is the average of this last number over all questions.

For a language model, recall is usually the most important. What it does not see, it cannot use. Now write two of them yourself:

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

## nDCG by hand

The last row of the table, nDCG, looks complicated, and is built from three simple ideas. A very good result counts more than a fairly good one. A result further down counts less. And the total is divided by the best that was possible, so that 1.00 means "perfect".

The program calculates it for three lists. The grades are 2 (answers it), 1 (helps) and 0 (no use). The second list found everything, but the best results come last. The third found only one good result, in first place. Which of those two gets the higher score?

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

"Best third" gets 0.63, and "one good, rest noise" gets 0.56. They are surprisingly close, although one found everything and the other a third of it. For a person who reads from the top, that is fair. For a model that receives all four passages anyway, it is not: for this, Recall@4 is the more honest number.

**So choose the metric according to how the results are used**, and not according to which sounds most scientific.

## Label by document, not by substring

All these metrics need to know which passages are the right ones. There is a tempting shortcut: call a passage right if the expected answer occurs in it. "14 days" is in the text, so it is a hit.

It goes wrong in both directions. A passage may say "two weeks" and be right. Another may say "14 days" about something completely different.

So note down *where* the answer is: which document, and which sentence. Then a chunk is right if it contains this place. This has a second advantage. If you [cut your documents](#/c/chunking) differently next month, all your labels remain valid.

```note contexttrace Why substring checks mislead retrieval evals
In a retrieval benchmark for **ContextTrace** or an **Eval lab** runner, the quickest grader to write checks whether an expected answer string appears verbatim inside a retrieved chunk. That breaks in both directions: rephrasing `"every Thursday"` as `"on Thursdays"` turns a true hit into a false miss, while an unrelated chunk mentioning `"14 days"` scores a false hit, the same trap that breaks brittle exact-string assertions in an **Invoice extractor** or **Prompt lab** harness. Label the source passage instead by storing the document ID and character span holding the answer; any chunk overlapping that span counts as relevant, so your labels survive chunking experiments intact.
```

## Build labels in an hour

Creating labels sounds like weeks of work. For a first set, an hour is enough:

1. **Take 40 real questions.** If you have none, ask three colleagues for some, *without letting them look at the documents*. Otherwise they use the words of the documents, and the search has an easy time.
2. **Search in several ways** for each question: by keyword, by vector, and by hand. Put all the results together. This is called **pooling**.
3. **Mark each passage**: 2 answers the question, 1 helps, 0 is no use.
4. **Write down** the document and the exact sentence.
5. **Keep the questions that have no answer** in your documents, and mark them as such.

Let two people mark the first ten questions, and compare. If they do not agree on what "relevant" means, your metric will not know either.

Why the trouble with several searches in step 2? If you mark only what your present system finds, everything else counts as wrong. A better search that finds something new would be punished for it:

```note pitfall Unpooled labels penalise better retrievers
If you judge only chunks returned by today's vector search and treat every unjudged passage as irrelevant, testing hybrid search or a stronger reranker will score *worse* precisely when it surfaces better evidence you never labelled. Teams routinely discard genuine 10–15% recall gains because stale, unpooled labels punish newly discovered passages. Re-pool top candidates from every system you compare, or judge unlabelled top-k hits before declaring a winner.
```

## From a metric to a decision

Your search probably has several stages: keywords and vectors, then [fusion, then a reranker](#/c/hybrid-and-reranking). If you know in which place the right passage was after each stage, you can see where it gets lost.

The program has six questions. Each line says where the first right passage stood at each stage, and `None` means that it was not there at all. Before you run it, look at question 3. At which stage was it lost?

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

After the fusion, 83% of the questions have their passage among the first 50. After the reranker, only 50% have it among the first five. So two questions are lost by the *ranking*, and only one by the *search*. This tells you what to do next: look at the reranker, and leave the embedding model alone.

Build this little report before you try the next clever idea.

```note production Fast IR checks vs full RAG eval suites
For search tuning (chunking, BM25 weights, embeddings, rerankers), lightweight offline scripts using `ranx` or `pytrec_eval` evaluate thousands of queries in seconds at zero token cost. Full RAG suites (Ragas, TruLens, DeepEval, Braintrust) add LLM-judged faithfulness and citation checks, trading speed and determinism for end-to-end coverage. Run fast deterministic retrieval recall checks on every PR, and schedule expensive LLM-judged faithfulness suites nightly or before major releases.
```

## Answer metrics

Now to the second half. The right passages are there. What does the model make of them? Four questions:

- **Faithfulness**: is every claim supported by the passages?
- **Correctness**: does the answer agree with the known right answer?
- **Citation accuracy**: does the cited source really say that?
- **Refusal**: does it decline when the documents have no answer, and *only* then?

The first two are easily confused. An answer can be faithful and wrong, if the source is out of date. It can also be correct and unfaithful, if the model knew it already and did not use your documents. The second case feels like a success. It is luck, and it will not last. So measure both.

## Faithfulness, claim by claim

How do you measure faithfulness? Not for the whole answer at once, because an answer is often half right. Take it apart into claims, and check each one.

"Part-timers get leave in proportion to hours, must request it 14 days ahead, and can carry over 5 days."

| Claim | Source says | Verdict |
|---|---|---|
| In proportion to hours | "pro rata to contracted hours" | Supported |
| 14 days ahead | "two weeks' notice" | Supported, in other words |
| Carry over 5 days | Nothing | **Not supported** |

Two of three are supported. The middle row shows why comparing words is not enough: "two weeks" and "14 days" are the same. The last row shows why reading the answer is not enough either. The invented claim sounds just as sure as the others.

Report two numbers: the share of supported *claims*, and the share of *answers* without any unsupported claim. The second is the one your users feel, because one invented sentence spoils the whole answer.

## Test the refusals

The fourth question needs two numbers of its own. Of the questions that *cannot* be answered, how many did the system decline? And of those that *can* be answered, how many did it decline for no reason?

You need both, because improving one usually harms the other. A system that always says "I don't know" gets full marks for the first.

Take care with the questions that have no answer. "Who won the football match?" is too easy. Use **near misses**: ask for the leave policy of a country for which you have no document. There are pages about leave, they look right, and the model is tempted to use them. Those are the questions that produce convincing nonsense.

## Read the combination

You now have a score for the search and one for the answer. Read them together, for each question:

| Retrieval | Answer | Look at |
|---|---|---|
| Good | Good | Harder cases |
| Good | Bad | Prompt, order, conflicting sources, model |
| Bad | Good | Leakage from general knowledge. Risky |
| Bad | Bad | Chunking, hybrid search, query rewriting |

The third row deserves attention, because it looks like good news. The search found nothing, and the answer was right all the same. The model took it from its general knowledge. Next time the general knowledge will not agree with your documents, and nobody will notice.

Return to the question from the beginning. "70% correct" gave you no direction. This table does.

## Keep it alive

A set like this gets old. In January, "When is the next company holiday?" has a new right answer, and your evaluation marks the correct reply as wrong.

So give each case a date on which somebody should look at it again. And let a small program run every week that checks whether the noted sentence is still in the document. If it is not, there are two possible reasons. Either the document has changed, or your import is broken. You want to know about both.

## What to remember

- Measure the search and the answer separately. Otherwise you may repair the wrong one.
- For a language model, recall is usually the metric that counts.
- Label the place in the document, and collect results from several searches before you mark them.
- Follow the right passage through all stages to see where it is lost.
- Check answers claim by claim, and test refusals with near misses.

Checking claims by hand is slow. [The next chapter](#/c/llm-judges) lets a model do it, and checks the model. To practise, build [the eval lab](#/b/eval-lab).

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
