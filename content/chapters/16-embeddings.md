---
title: Embeddings
part: Retrieval
minutes: 15
summary: Search by meaning. How vectors are made, compared, chosen, and why they sometimes miss the obvious.
book: 3:134-136; 6:257-268
terms: embedding semantic search vector retrieval similarity
---
A model knows nothing about your company. It has never read your handbook, your contracts or yesterday's tickets. You could put them into the prompt, but which ones? With ten thousand pages, somebody first has to *find* the right three. That is what this part of the book is about, and it begins with a way of searching that understands "holiday" when the page says "annual leave".

After this chapter you can:

- explain what an embedding is, and how a model learned to make one
- choose an embedding model by testing it on your own questions
- say which searches it will get wrong, before your users find out
- handle a million vectors without wasting memory or money

You need vectors and cosine similarity from [the maths chapter](#/c/maths-you-use).

## What an embedding model does

Ordinary keyword search matches letters, not ideas: if your employee handbook talks about "paid annual leave" and a new starter searches for "holiday entitlement", plain text matching comes up empty. An **embedding model** solves that by reading a piece of text and mapping it to a fixed-length vector: a point in high-dimensional space where passages with similar meaning land close together, even when they share almost no words.

Under the hood, the model was trained on millions of pairs that belong together (such as a real user question and the paragraph that answers it, or a product photo and its caption), nudging matching pairs closer and unrelated ones apart. A typical RAG service like **ContextTrace** (or a semantic **Recommender**) can call a compact hosted model such as OpenAI's `text-embedding-3-small`, which turns any passage into a list of 1,536 numbers. Calling it in batches is just a few lines of Python:

```python Embedding a batch
from openai import OpenAI
response = OpenAI().embeddings.create(
    model="text-embedding-3-small",
    input=["25 days of paid leave", "staff holiday entitlement"],
)
vectors = [item.embedding for item in response.data]
```

## How it learned what "similar" means

Nobody told the model that "holiday" and "leave" belong together. So where does it get that from?

How does an embedding model learn where to place every sentence? Through **contrastive learning**. During training, the model sees a batch of, say, 1,000 paired items, each user question matched with the passage that answers it. The training objective pushes each question vector closer to its true passage while simultaneously pushing it away from the other 999 passages in the batch.

Two practical lessons follow directly from how these models are trained:

- **"Similar" means whatever the training pairs meant.** A model trained on question-and-answer pairs learns to place a question right next to its answer. A model trained on paraphrase pairs places a question next to *other questions*, which is great for FAQ deduplication and mediocre for searching long handbooks. Always check what kind of pairs a model was trained on before adopting it.
- **Hard negatives do the real teaching.** Distinguishing a leave policy from a server outage report is effortless; distinguishing *paid annual leave* from *unpaid sabbatical leave* is where quality is won. Those close-but-wrong passages are **hard negatives**, and if you ever fine-tune an embedder, gathering them is the bulk of the work.

Run the ten-line contrastive loss function below to see why easy batches teach almost nothing while a single nearby hard negative creates a strong learning signal:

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

When the wrong passages are already far away, the loss is effectively zero and the weights barely budge. All of the useful gradient comes from the hard cases where a wrong passage threatens to overtake the right one.

## Cosine, dot product or distance?

You now have a point for each text. To search, you measure which points are near.

In vector databases you usually see three similarity metrics: cosine similarity, inner (dot) product, and Euclidean (L2) distance. Here is the clean geometric shortcut: when all vectors are normalised to unit length (`norm == 1`), all three produce the exact same ranking order. Many modern embedding APIs already return unit-length vectors, which makes the dot product the fastest choice because it skips dividing by vector lengths.

If a model's vectors are *not* unit-length, follow its documentation: occasionally length carries useful information, and Euclidean distance or dot product will behave differently from cosine. In Postgres with `pgvector`, `<=>` is cosine distance, `<#>` is negative inner product, and `<->` is Euclidean distance. Whichever operator you query with, your index must be built with the matching operator class, or Postgres falls back to a full table scan.

## Where vectors fail

This works so well that it is easy to trust it too much.

Semantic search feels almost magical on paraphrased questions, which makes its blind spots easy to overlook until users start complaining. Vectors compress an entire paragraph into one smooth summary of its *topic*, so they tend to blur away sharp, exact details. Try probing those edges in the retrieval lab below:

```lab retrieval
```

Four failure modes show up in almost every production search app:

- **Exact strings:** order numbers (`INV-99214`), error codes (`ERR-4021`), SKUs, and uncommon surnames carry almost no semantic meaning for an embedder to latch onto.
- **Negation:** `"pets are allowed"` and `"pets are not allowed"` live in the exact same neighbourhood of meaning, so their vectors often score nearly identically.
- **Numbers:** `"14 days"` and `"41 days"` look almost indistinguishable in embedding space, even though mixing them up reverses a policy.
- **Short, vague queries:** a one-word search like `"leave"` could mean holiday allowance, parental leave, or resigning from the company, giving the vector very little to aim at.

Because these blind spots are the exact cases traditional keyword search handles well, [a later chapter](#/c/hybrid-and-reranking) puts the two side by side in hybrid search.

## Distances are not confidence

One of the first instincts teams have after shipping vector search is to add a distance cut-off: "if the nearest chunk is further than `0.5`, tell the user we have nothing." That feels tidy, yet raw cosine distance is not a calibrated probability and behaves very differently depending on how a question is phrased or how dense a topic is.

A single cut-off tuned on easy queries will either let irrelevant matches slip through on noisy topics or throw away genuinely right results the moment users ask harder, more indirect questions. Here is how that trap plays out in practice:

```note contexttrace Why a fixed distance cut-off breaks
When you benchmark a **ContextTrace** policy assistant or an **Image search** index on straightforward queries, true matches often cluster tightly (say, cosine distances of 0.31 to 0.47 while wrong hits start around 0.60), making a hard 0.50 cut-off look airtight. Run harder, paraphrased, or cross-modal queries over the exact same **Vector database**, and genuine matches routinely stretch out to 0.68–0.70, overlapping directly with misses. That "perfect" 0.50 threshold silently discards valid answers. Calibrate cut-offs on labelled data that includes both hard positives and unanswerable queries, and re-verify them after every model or chunking change.
```

## Choosing one

Now that you know what these models can and cannot do, you can choose one.

Public leaderboards are a handy way to narrow a shortlist, but they rarely predict which model wins on your own internal jargon and user queries. Pick between two or three strong candidates by checking five practical things:

- **Retrieval quality on your own data.** Run them head to head on 50 to 100 real questions using the metrics from [the chapter on measuring retrieval](#/c/retrieval-evaluation). Nothing beats measuring on your own corpus.
- **Dimensions.** More numbers mean bigger database tables, larger RAM requirements for indexes, and slower scans. Several modern models let you truncate vectors to 512 or 256 dimensions with barely any drop in accuracy.
- **Languages and domain.** An English-centric embedder that fumbles German, Japanese, or medical terminology drags down every downstream step, no matter how smart your chat model is.
- **Input token limit.** Any chunk longer than the embedder's maximum input is either rejected or silently chopped off, meaning the bottom half of a long section becomes completely invisible to search.
- **Query and document modes.** Some embedding models expect a prefix or parameter telling them whether you are embedding a short search query or a stored passage. Forgetting that flag does not throw an error; it just degrades your rankings without warning.

## Shorter vectors, smaller numbers

For ten thousand chunks, storage is a rounding error. Once you pass a million chunks, vector memory stops being free: raw storage is `dimensions × bytes × 1,000,000`. At 1,536 dimensions in standard `float32`, one million chunks already take `6.1 GB` *before* you add the overhead of an index, and fast vector indexes want to live in RAM.

Fortunately, full `float32` precision is almost always overkill for the first pass. Four compression tricks cut memory steeply:

| Trick | Saves | Usual price |
|---|---|---|
| Shorten the vector (models trained "Matryoshka" style) | 1,536 → 512: a third of the size | Small. Normalise again after cutting |
| float32 → float16 (`halfvec` in pgvector) | Half | Practically none |
| → int8 | Three quarters | Small |
| → one bit per dimension | 31/32 | Large, unless you rescore the best few hundred with full vectors |

That final row sounds too drastic to work: replacing every floating-point coordinate with a single `0` or `1` sign bit shrinks memory by 32×. On its own, ranking accuracy drops noticeably. Pair it with a quick exact rescore of the top 200 candidates using the full vectors stored on disk, and watch almost all of the lost recall snap straight back:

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

Notice the wider engineering pattern here: *cheap and rough across everything, expensive and exact on a small shortlist*. You will meet this exact two-stage idea again in vector indexes, in cross-encoder reranking, and in model routing. It is one of the highest-leverage patterns in AI systems.

## Embedding a million chunks without tears

Small vectors solve the storage. Filling the store is a task of its own.

Embedding fifty handbook paragraphs in a quick script is effortless. Backfilling a million production chunks without burning unnecessary API spend or ending up with misaligned vectors calls for five quiet operational habits:

1. **Batch requests sensibly:** most embedding APIs accept hundreds of texts per call, which slashes HTTP overhead. Just enforce both the per-item token limit and the total-request token limit before sending.
2. **Hash the text first:** store a content hash alongside the model name and skip chunks you have already embedded with that model. Re-running an ingestion job then costs almost nothing.
3. **Join by explicit index:** embedding APIs return an index with every item. Map vectors back to chunks using that index, never by assuming retries came back in the original order.
4. **Checkpoint as you go:** commit each completed batch to storage so a network outage or container restart at 80% only costs you the last batch, not six hours of work.
5. **Sanity-check before saving:** assert the expected dimension count, reject zero vectors, and filter out empty strings up front. An empty string returns a perfectly valid-looking vector that mysteriously shows up in completely unrelated searches.

## Changing models means starting again

Every embedding model invents its own private coordinate system. Even if two models both output 1,536-dimensional vectors, "annual leave" in model A's space sits nowhere near "annual leave" in model B's space. Comparing a query embedded by one model against documents embedded by another produces pure noise, and the database will happily return nonsense without raising an error.

That means upgrading an embedding model requires re-embedding your entire corpus. To do it cleanly without downtime or blind leaps of faith, run both versions in parallel until your evaluation set confirms the new model wins:

```flow A safe switch
Add a second vector column -> Fill it in the background -> Compare both on your eval set -> Move reads over -> Drop the old column
```

Make it a strict habit to store the embedding model name (and version) alongside every vector. A table containing an unlabelled mixture of two models is one of the hardest retrieval bugs to spot by eye.

```note pitfall Silent model mismatch or missing query prefix ruins recall
Swapping your query service from `text-embedding-3-small` to `text-embedding-3-large` truncated to 1,536 dimensions (or forgetting `input_type="search_query"` on Voyage, Cohere, or E5) raises zero errors because every vector still has the same shape. Yet retrieval Hit@5 silently collapses from 90% to under 15% overnight. Filter every query by `embedding_model = $model` explicitly, store the prefix mode in config, and run a canary retrieval check on service startup.
```

## Should you tune your own?

Before you spend weeks fine-tuning a custom embedding model, exhaust the cheaper, higher-leverage fixes first: cleaner chunk boundaries with headings attached, hybrid keyword search alongside vectors, and a cross-encoder reranker on the shortlist. Those three upgrades solve the vast majority of retrieval complaints without adding a custom model to host and maintain.

If recall is still stubbornly low because your domain speaks a dialect general models barely know (dense legal clauses, biotech nomenclature, or internal product acronyms), then fine-tuning a small open embedder on a few thousand real question-and-passage pairs can deliver a real leap. Just price in the ongoing commitment: every time you retrain the embedder, you have to re-embed and re-index your entire corpus.

```note production Hosted embedding APIs vs self-hosted open encoders
Hosted embedding endpoints (OpenAI `text-embedding-3`, Voyage, Cohere) cost pennies per million tokens, handle traffic spikes cleanly, and take five lines to ship. They are the right default up to tens of millions of chunks. Self-host an open encoder (BGE, E5, Nomic, or Qwen3-Embedding on Hugging Face TEI or vLLM) only when compliance forbids external APIs, query latency must stay under 15 ms inside your VPC, or you have fine-tuned a domain-specific embedder.
```

## Other uses

Once you have a clean embedding pipeline running, search is only the first payoff. Because embeddings turn unstructured text into geometry, the exact same vectors let you spot near-duplicate tickets or documents, cluster thousands of customer comments into emerging themes, route incoming messages to the right specialised prompt in a few milliseconds, or serve as ready-made input features for a fast, lightweight classifier trained on a few hundred labelled examples.

## What to remember

- An embedding turns a text into a point. Texts with a similar meaning lie close together.
- "Similar" means whatever the training pairs meant. Test a model on your own questions.
- Vectors are weak on codes, numbers, names and the word "not". Keywords are strong there.
- A distance is not a probability. Do not copy a cut-off from anywhere.
- Never mix vectors from two models. A new model means calculating everything again.

One thing was left open: what exactly do you turn into a vector? A whole handbook, a page, a sentence? That is [the next chapter](#/c/chunking), and it matters more than the choice of the model. To write a store for vectors, build [the vector database](#/b/vector-database).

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
