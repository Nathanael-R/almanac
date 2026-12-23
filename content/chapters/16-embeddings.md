---
title: Embeddings
part: Retrieval
minutes: 15
summary: Search by meaning. How vectors are made, compared, chosen, and why they sometimes miss the obvious.
book: 3:134-136; 6:257-268
terms: embedding semantic search vector retrieval similarity
---
## What an embedding model does

It reads text and returns one fixed-length vector. It was trained on pairs that belong together, such as a question and its answer, so that matching pairs land close and others land apart. ContextTrace uses `text-embedding-3-small`, which returns 1,536 numbers.

```python Embedding a batch
from openai import OpenAI
response = OpenAI().embeddings.create(
    model="text-embedding-3-small",
    input=["25 days of paid leave", "staff holiday entitlement"],
)
vectors = [item.embedding for item in response.data]
```

## Choosing one

- **Retrieval quality on your data.** Test two or three with the metrics in chapter 29.
- **Dimensions.** More numbers mean more storage and slower search. Some models let you shorten the vector with little loss.
- **Languages and domain.** A model weak in your users' language ruins everything after it.
- **Input limit.** Text past it is refused or cut.
- **Query and document modes.** Some models expect you to say which one you are embedding. Skipping that loses accuracy quietly.

## Where vectors fail

```lab retrieval
```

- **Exact strings**: order numbers, error codes, surnames.
- **Negation**: "allowed" and "not allowed" are close together.
- **Numbers**: 14 days and 41 days look alike.
- **Short, vague queries**: "leave" could be holiday or resignation.

That is why chapter 19 combines vectors with keyword search.

## Distances are not confidence

```note contexttrace A number worth looking at
In `baseline-v2.json`, correct chunks sit at cosine distances of 0.31 to 0.47 and wrong ones start at 0.60, so a cut-off at 0.5 looks perfect. In `challenging-baseline-v1.json`, with the same documents and harder questions, correct chunks go as far as 0.70 and wrong ones start at 0.70. That cut-off would now throw away right answers. Pick thresholds from labelled data, include questions the handbook cannot answer, and check again after every change.
```

## Changing models means starting again

Vectors from two models cannot be compared, even with equal dimensions. Switching means embedding everything again.

```flow A safe switch
Add a second vector column -> Fill it in the background -> Compare both on your eval set -> Move reads over -> Drop the old column
```

Store the embedding model's name with every vector. A table holding a mixture without labels gives bad results and no error.

## Other uses

Embeddings also find duplicates, group feedback into themes, route messages to the right prompt, and act as features for a small classifier.

## How it learned what "similar" means

Training shows the model pairs: a question and the passage that answers it. In a batch of, say, 1,000 pairs, each question should land nearest its own passage and far from the other 999. That is **contrastive learning**. Two consequences:

- "Similar" means *whatever the training pairs meant*. A model trained on questions and answers puts a question near its answer. One trained on paraphrases puts it near other questions. Read what a model was trained for before you choose it.
- The best training examples are **hard negatives**: passages that look right and are wrong. If you ever tune an embedder, collecting those is most of the work.

```python run The training signal in ten lines
import math
def loss(scores, right, temperature=0.05):
    """Push the right passage's score above all others in the batch."""
    e = [math.exp((s - max(scores)) / temperature) for s in scores]
    return -math.log(e[right] / sum(e))
print("easy, others far away: ", round(loss([0.82, 0.20, 0.15, 0.10], 0), 4))
print("a hard negative nearby:", round(loss([0.82, 0.80, 0.15, 0.10], 0), 4))
print("wrong passage in front:", round(loss([0.70, 0.80, 0.15, 0.10], 0), 4))
```

Easy examples teach nothing: their loss is already zero. Hard ones carry all the learning.

## Shorter vectors, smaller numbers

Storage per million chunks is `dimensions × bytes × 1,000,000`. At 1,536 dimensions in float32 that is 6.1 GB, before any index.

| Trick | Saves | Usual price |
|---|---|---|
| Shorten the vector (models trained "Matryoshka" style) | 1,536 → 512: a third of the size | Small. Normalise again after cutting |
| float32 → float16 (`halfvec` in pgvector) | Half | Practically none |
| → int8 | Three quarters | Small |
| → one bit per dimension | 31/32 | Large, unless you rescore the best few hundred with full vectors |

```python run One bit per dimension, then rescore
import numpy as np
rng = np.random.default_rng(0)
topics = rng.normal(size=(200, 256))
docs = topics[rng.integers(0, 200, 8000)] + rng.normal(scale=0.9, size=(8000, 256))
docs /= np.linalg.norm(docs, axis=1, keepdims=True)
bits = docs > 0
hits_bits = hits_rescored = 0
for i in range(100):
    q = docs[i] + rng.normal(scale=0.03, size=256)
    true = set(np.argsort(-(docs @ q))[:10])
    order = np.argsort((bits != (q > 0)).sum(axis=1), kind="stable")
    hits_bits += len(true & set(order[:10]))
    short = order[:200]
    hits_rescored += len(true & set(short[np.argsort(-(docs[short] @ q))[:10]]))
print(f"bits only:            {hits_bits / 10:.0f}% of the true top 10")
print(f"bits, then rescore 200: {hits_rescored / 10:.0f}%, with 1/32 of the memory in the fast index")
```

This pattern, *cheap and rough first, exact on the shortlist*, appears again in vector indexes, in reranking and in model routing. It is one of the most useful ideas in the whole field.

## Embedding a million chunks without tears

1. **Batch**: most APIs accept many texts per call. Mind the token limit for each text and for the whole call.
2. **Hash first**: skip text already embedded with this model. Re-indexing then costs almost nothing.
3. **Keep the order**: results come back by index. Join on it, never on "probably the same order" after a retry.
4. **Checkpoint**: save after each batch, so that a crash at 80% costs one batch.
5. **Check**: right number of dimensions, no zeros, no empty texts. An empty string gives a perfectly valid vector that matches strange things.

## Cosine, dot product or distance?

For vectors of length 1, all three give the same order. Many models already return length 1. Then the dot product is the cheapest. For models that do not, use what the documentation says, because length may carry meaning. In pgvector: `<=>` is cosine distance, `<#>` negative dot product, `<->` ordinary distance. The index must be built for the one you use.

## Should you tune your own?

Try first: better chunks, keyword search beside it, a reranker. If scores are still low because your field has its own language, tuning a small open embedder on a few thousand real question and passage pairs can help noticeably. Remember that every tuning means embedding everything again.

```quiz
Q: Users search for "ERR-4021" and vector search returns general error pages. Why?
+ Embeddings capture meaning, and an arbitrary code has little
- The index is broken
- There are too few dimensions
> Exact identifiers are a keyword problem. Use hybrid search.

Q: Half the table was embedded with a new model version. What happens?
- Search improves
+ Rankings become meaningless across the two halves
- The database raises an error
> The dimensions may match, so nothing fails loudly. Store the model name and never mix.

Q: Two embedding models have equal benchmark scores. One was trained on paraphrases, the other on question and passage pairs. Which suits a help centre search?
- Paraphrases
+ Question and passage pairs
- No difference
> Your users type questions and need passages. Use the model whose training pairs looked like that.

Q: You cut stored vectors to one bit per dimension and quality collapses. What is missing?
+ Rescoring a larger shortlist with the full vectors
- More dimensions
- A lower temperature
> Bits are good enough for finding candidates, not for the final order.
```
