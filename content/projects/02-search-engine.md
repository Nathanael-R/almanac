---
title: Search engine from scratch
level: Starter
time: about 1 week
summary: Build keyword, vector and hybrid search by hand, so no retrieval system can surprise you.
needs: embeddings, vector-databases, hybrid-and-reranking, retrieval-evaluation
book: 6:257-273
terms: retrieval term-based embedding-based hybrid search index
---
## What you are building

Search over 500 or more real pages, with a small page that shows keyword, vector and hybrid results side by side. ContextTrace's `scripts/fetch_handbook.py` can fetch GitLab's public handbook for you. Check its licence before publishing anything.

```flow
Pages -> Chunks with titles -> Inverted index and vectors -> Three searches -> Comparison page
```

## Stage 1: An inverted index

Map each word to the chunks that contain it, with counts. Use it to answer "which chunks contain all these words?" in milliseconds.

**Finished when** a query touches only the lists for its own words, not every chunk.

## Stage 2: BM25

Implement scoring from chapter 19 on top of your index. Try different `k1` and `b`.

**Finished when** you can explain, for one odd result, exactly which words earned the points.

## Stage 3: Vectors

Embed the chunks in batches, and save the results to disk with the model's name and each chunk's hash, so nothing is embedded twice. Search by exact cosine similarity with NumPy.

**Finished when** a second run makes no API calls.

## Stage 4: Questions and scores

Write 60 questions without looking at the search results: 20 that use the page's own words, 20 that use different words, 10 with exact names or codes, 10 with no answer. Label the correct passages by document and position.

**Finished when** you have a table of Recall@5 and MRR for each search type **and each question group**. The groups are where the insight is.

## Stage 5: Fuse, rerank, compare

Add RRF, then rerank the top 30. Then load the same vectors into pgvector with HNSW and measure recall against your exact search.

**Finished when** you can finish the sentence "Reranking added X points and Y milliseconds, so I would use it when…"

## Every part, and why it exists

| Part | Shape | Note |
|---|---|---|
| Documents | `id, title, text, url` | The source of truth. Both indexes can be rebuilt from it |
| Analyzer | text → list of terms | Must be the *same* for documents and questions |
| Postings | term → `[(doc, count), …]` | Why keyword search is fast: it only touches documents with the term |
| Statistics | document lengths, average length, document frequency | BM25 needs all three, and they change as documents are added |
| Vector matrix | one row per chunk, normalised | With length 1, the dot product *is* the cosine |
| Row map | matrix row → chunk → document | Lose this and you return the right text with the wrong title |
| Judgements | question → relevant document ids, with grades | The only part that tells you if a change helped |

## Follow one question

"how do I cancel my plan" enters the system.

1. **Analyze.** Lower case, split, drop the emptiest words. Left with: `cancel`, `plan`.
2. **Keyword side.** Read two posting lists, score the documents in them, keep the best 50. Pages that say "terminate your subscription" are not in either list. They are lost here.
3. **Vector side.** Embed the original question, not the analyzed one: the model learned from whole sentences. Multiply by the matrix and keep the best 50. "Terminate your subscription" comes back.
4. **Fuse.** Add `1 / (60 + rank)` from each list. A page that is good in both beats a page that is excellent in one.
5. **Rerank.** A cross-encoder reads the question beside each of the best 20 or so and reorders them.
6. **Collapse.** Several chunks of one page become one result, with the best chunk as its snippet.

If a good page is missing at the end, print its rank after each step. The step where it vanishes is the bug.

## Watch a document disappear

```python run Where did the right answer go?
import math
docs = {
    "refunds": "refund policy money back within 30 days",
    "terminate": "terminate your subscription from the billing page",
    "plans": "compare plan prices plan limits and plan features",
    "cancel-order": "cancel an order before it ships",
}
question = ["cancel", "plan"]
# Pretend vectors: closeness in meaning to "how do I cancel my plan"
closeness = {"terminate": 0.83, "cancel-order": 0.61, "plans": 0.58, "refunds": 0.40}

n = len(docs)
def keyword_score(text):
    words = text.split()
    total = 0
    for term in question:
        df = sum(term in t.split() for t in docs.values())
        if term in words:
            total += math.log(1 + (n - df + 0.5) / (df + 0.5)) * words.count(term)
    return total

keyword = sorted((d for d in docs if keyword_score(docs[d]) > 0), key=lambda d: -keyword_score(docs[d]))
vector = sorted(closeness, key=lambda d: -closeness[d])
fused = {}
for ranking in (keyword, vector):
    for rank, d in enumerate(ranking, 1):
        fused[d] = fused.get(d, 0) + 1 / (60 + rank)
final = sorted(fused, key=lambda d: -fused[d])

print("keyword:", keyword)
print("vector: ", vector)
print("fused:  ", final)
print("'terminate' is number", final.index("terminate") + 1, "of", len(final))
```

Fusion *lowered* the right answer here, because keyword search never found it. Fusion usually helps on a whole question set, and still hurts single questions. This is why stage 4 comes before stage 5, and why a reranker follows fusion.

## Decisions you will have to defend

| Question | Start with | Change when |
|---|---|---|
| Stem words (`cancelled` → `cancel`)? | A light stemmer | Names, codes or other languages get damaged |
| Exact or approximate vector search? | Exact | You measured that it is too slow at your size |
| How many candidates to rerank? | 20 to 50 | The right page is often just outside |
| Index whole pages or chunks? | Chunks, results grouped by page | Pages are already short |
| Update how? | Rebuild everything nightly | Fresh content matters within the hour |

## What breaks in production

| Failure | Why | Defence |
|---|---|---|
| New pages never appear | Indexing failed silently | Compare source and index counts, alert |
| Results slower each month | The index outgrew memory | Watch index size and buffer cache hits |
| "C++" finds nothing | The tokenizer removed "+" | Test with your domain's words |
| Same page five times | Many chunks from one document | Limit chunks per document |

## Dropped into a system like this at work

Ask: which embedding model, and is it stored with the vectors? Is there a labelled query set? What share of searches return nothing, or no click? How long after an edit does the index change?

```quiz
Q: Why report scores per question group?
+ An average hides that one method fails on a whole kind of question
- It looks more scientific
- To need fewer questions
> Vector search may score 90% overall and 20% on codes and names. Only the breakdown tells you what to fix.
```
