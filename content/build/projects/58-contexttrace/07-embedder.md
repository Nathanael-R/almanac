---
title: Embed every chunk, but only once
stage: Make it searchable
file: embedder.py
node: embed
gives: Re-indexing costs nothing for text that did not change
prod: Production pipelines always send embeddings in batches and cache results by both the exact text **and** the model name. Leaving the model name out of the key is a quiet trap: after a model upgrade, old cached vectors get mixed into the new vector space and ruin search quality.
deep: embeddings#Embedding a million chunks without tears | embeddings#Changing models means starting again | model-apis#Batch what nobody is waiting for
repo: chunking.py
probe: def embed_chunks :: Your `embed_chunks` sends every chunk every time. Fix one typo in a 500-page document and you pay for 500 pages.
---
Every network round-trip to an embedding API adds 100 to 300 ms of latency and a small slice of your bill. If a 500-page handbook gets one typo fixed and you re-embed all 2,000 chunks one by one, a tiny edit turns into seven minutes of waiting and repeated spend for text that never changed.

Two simple habits solve this. First, cache every chunk's vector using a key built from both the text and the model name so unchanged paragraphs cost zero calls, and duplicate chunks inside the same upload are only embedded once. Second, pack whatever is genuinely new into [[batch|batches]] so hundreds of texts ride in a single request, then return every vector in its original chunk order.

```play What re-indexing costs
look :: Two savings: skip what did not change, and send many texts at once.
pick changed = 2:One paragraph, 30:A chapter, 100:Everything :: What changed in the document
pick batch = 1:1, 10:10, 100:100 :: Texts per call
===
chunks = 2000
import view, math
todo = [("Embed everything", chunks), ("Embed what changed", round(chunks * changed / 100))]
calls = {n: math.ceil(k / batch) for n, k in todo}
view.bars([(n, c * .2, f"{c} calls, about {c * .2:.0f} s", "" if n != "Embed everything" else "bad") for n, c in calls.items()], "One call after another, 0.2 s each (an example figure)", top=max(1, max(calls.values()) * .2))
```

```build
=== task
Finish `embed_chunks`. Look in `cache` first. Embed only what is missing, each distinct text once, in batches. Return the vectors in the **original order**.
=== starter
import hashlib

def cache_key(text: str, model: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()

def embed_chunks(texts: list[str], embed_batch, cache: dict, model: str = "toy-embedding-v1", batch_size: int = 64) -> list[list[float]]:
    """embed_batch takes a list of texts and returns a list of vectors."""
    vectors = []
    for text in texts:
        vectors.append(embed_batch([text])[0])
    return vectors
=== lines
def cache_key :: A **cache key** must contain everything that changes the result. The text does. So does the model: vectors from two models cannot be compared, so an old vector under a new model name is wrong, not old.
embed_batch, cache :: The function and the cache are passed in, not imported. This is **dependency injection**: in production you hand it OpenAI and a Postgres table, in a test a small fake. The code cannot tell.
for text in texts :: One call per text. 2,000 chunks at 0.2 s is almost seven minutes. The same work in batches of 100 takes four seconds.
return vectors :: The order is part of the promise. Vector 7 is saved next to chunk 7. If a cache hit shifts the list by one, every search result is wrong and no error appears.
=== check
Order is kept :: embed_chunks(["a", "bb", "a"], _fake, {}) == [[1], [2], [1]]
Repeated text is sent once :: _sent(["a", "bb", "a"]) == ["a", "bb"] :: Collect what is missing in a dict keyed by `cache_key`, so duplicates fall together.
Nothing is sent the second time :: _twice() == 0 :: Write new vectors into `cache`, then build the result from the cache.
Batches have the right size :: _sizes() == [2, 2, 1] :: Step through the missing texts with `range(0, len(missing), batch_size)`.
The model is part of the key :: cache_key("a", "m1") != cache_key("a", "m2")
=== helpers
def _fake(ts):
    return [[len(t)] for t in ts]
def _sent(ts):
    got = []
    embed_chunks(ts, lambda b: (got.extend(b), _fake(b))[1], {})
    return got
def _twice():
    c, got = {}, []
    f = lambda b: (got.append(1), _fake(b))[1]
    embed_chunks(["a", "b"], f, c); n = len(got)
    embed_chunks(["a", "b"], f, c)
    return len(got) - n if n else -1
def _sizes():
    got = []
    embed_chunks(["1", "22", "333", "4444", "55555"], lambda b: (got.append(len(b)), _fake(b))[1], {}, batch_size=2)
    return got
=== hint
`missing = {cache_key(t, model): t for t in texts if cache_key(t, model) not in cache}`. Send `list(missing.items())` in slices. End with `[cache[cache_key(t, model)] for t in texts]`.
=== solution
import hashlib

def cache_key(text: str, model: str) -> str:
    return hashlib.sha256(f"{model}\n{text}".encode()).hexdigest()

def embed_chunks(texts: list[str], embed_batch, cache: dict, model: str = "toy-embedding-v1", batch_size: int = 64) -> list[list[float]]:
    """embed_batch takes a list of texts and returns a list of vectors."""
    missing = {}
    for text in texts:
        key = cache_key(text, model)
        if key not in cache:
            missing[key] = text
    todo = list(missing.items())
    for i in range(0, len(todo), batch_size):
        part = todo[i:i + batch_size]
        for (key, _), vector in zip(part, embed_batch([text for _, text in part])):
            cache[key] = vector
    return [cache[cache_key(text, model)] for text in texts]
```

```work Lena, finance
"The embedding bill tripled the week you changed the chunk size. Why?"
- "The provider raised its prices." >> Check before you blame. A new chunk size gives new texts, so every cache key was new.
+ "New chunk sizes mean new texts, so everything was [[backfill|embedded again]]. It's a one-off." >> You know the cause and can say it will not repeat. Next time, announce it beforehand.
- "The cache must be broken." >> It did its job. It recognises identical text, and none of it was identical any more.
```
