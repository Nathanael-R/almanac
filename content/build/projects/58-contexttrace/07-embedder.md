---
title: Embed every chunk only once
stage: Make it searchable
file: embedder.py
node: embed
gives: Re-indexing costs nothing for text that did not change
prod: Send texts to the embedding model in batches and cache the results. Put the model name in the cache key as well as the text. Otherwise, after you upgrade the model, old and new vectors get mixed together and search gets worse without any error.
deep: embeddings#Embedding a million chunks without tears | embeddings#Changing models means starting again | model-apis#Batch what nobody is waiting for
repo: chunking.py
probe: def embed_chunks :: Your `embed_chunks` sends every chunk every time. Fix one typo in a 500-page document and you pay for 500 pages.
---
A handbook of 500 pages gives 2,000 chunks. Somebody corrects a typing mistake and uploads it again. If your program now asks the embedding service for all 2,000 vectors, one by one, it takes seven minutes and costs the full price, although 1,999 of them are the same as before.

Two habits solve this: do not ask twice for the same thing, and ask for many at once.

## 1. Remember what you know

Store each vector in a dictionary, a [[cache]]. The key must contain **everything** that changes the result. That is the text, and also the name of the model. Vectors of different models cannot be compared with each other, so an old vector must not be found under a new model:

```python
from embedder import cache_key

print(cache_key("25 days", "model-1")[:12])
print(cache_key("25 days", "model-1")[:12])
print(cache_key("25 days", "model-2")[:12])
```

```output
79d37866d6b2
79d37866d6b2
8131e4e2d7fd
```

## 2. Ask in batches

Each call takes some time for the way there and back, no matter whether you send one text or a hundred. So send many together, in a [[batch]]:

```python
todo = ["a", "b", "c", "d", "e"]
batch_size = 2
print([todo[i:i + batch_size] for i in range(0, len(todo), batch_size)])
```

```output
[['a', 'b'], ['c', 'd'], ['e']]
```

## The order must be right

Now the vectors arrive in a different order from your chunks: some come from the cache, some from the service, and duplicates were sent only once. But vector 7 has to belong to chunk 7. If the list is shifted by one place, **every** search result is wrong, and no error appears.

The trick is simple. First put everything into the cache. Then go through the original list and take each vector out of the cache.

```predict
Q: The embedding model is replaced by a better one, but the cache key contains only the text. What happens?
- The new model is used for everything >> The cache answers first, with the old vectors.
+ Old and new vectors are mixed, and the search gets worse without an error >> Old texts keep their old vectors, and new texts get new ones. Comparing them makes no sense.
- The program stops with an error >> Only if the lengths differ. If both have the same length, nobody notices.
```

```build
=== task
1. In `cache_key`, include the name of the model.
2. In `embed_chunks`, collect all texts that are not yet in the cache, each one only once.
3. Send them in groups of at most `batch_size` to `embed_batch`, and store the vectors in the cache.
4. Return the vectors in the order of `texts`.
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

## What you have now

After a small correction, one vector is calculated and not 2,000. In the experiment, compare how much each of the two habits saves.

Notice that `embed_batch` and `cache` are passed to the function. In a test you hand over a small fake, and in production the real service. The code in between stays the same.

All chunks have vectors. Now you can search.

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

```work Lena, finance
"The embedding bill tripled the week you changed the chunk size. Why?"
- "The provider raised its prices." >> Check before you blame. A new chunk size gives new texts, so every cache key was new.
+ "New chunk sizes mean new texts, so everything was [[backfill|embedded again]]. It's a one-off." >> You know the cause and can say it will not repeat. Next time, announce it beforehand.
- "The cache must be broken." >> It did its job. It recognises identical text, and none of it was identical any more.
```
