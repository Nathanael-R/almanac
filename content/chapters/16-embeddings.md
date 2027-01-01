---
title: Embeddings
part: Retrieval
minutes: 15
summary: Search by meaning. How vectors are made, compared, chosen, and why they sometimes miss the obvious.
book: 3:134-136; 6:257-268
terms: embedding semantic search vector retrieval similarity
---
A model knows nothing about your company. It has never read your handbook or your contracts. You could put them into the prompt, but which ones? If you have ten thousand pages, somebody first has to **find** the right three. That is what this part of the book is about. It begins with a search that understands "holiday" when the page says "annual leave".

After this chapter you can:

- explain what an embedding is, and how a model learned to make one
- choose an embedding model by testing it on your own questions
- say which searches it will get wrong, before your users find out
- handle a million vectors without wasting memory or money

You need vectors and cosine similarity from [the maths chapter](#/c/maths-you-use).

## What an embedding model does

An ordinary search compares letters. If the handbook says "paid annual leave" and somebody searches for "holiday entitlement", it finds nothing, although both mean the same.

An **embedding model** compares the meaning. It reads a text and turns it into a long list of numbers. You can think of this list as a place on a map. Texts that mean something similar are close together, even if they don't share a single word.

How did it learn that? It was shown millions of pairs that belong together, such as a question and its answer, or a photo and its caption. What belongs together was moved closer, and the rest was moved apart.

You don't have to do that yourself. A ready-made model such as OpenAI's `text-embedding-3-small` turns any text into 1,536 numbers. It only takes a few lines of Python:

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
- **It learns most from difficult pairs.** It is easy to tell holidays from a broken server. It is harder to tell *paid annual leave* from *unpaid leave*. Such pairs, which look alike and still don't belong together, are called **hard negatives**. If you ever train such a model, finding them is most of the work.

The short program below shows that. With easy pairs, the model learns almost nothing. With one difficult pair, it learns a lot:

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

If the wrong texts are far away already, there is nothing to correct. The model only learns where a wrong text nearly overtakes the right one.

## Cosine, dot product or distance?

You now have a point for each text. To search, you measure which points are near.

How do you measure how close two lists are? There are three common ways: the angle between them (cosine), the dot product, and the straight distance (L2). The good news is that if all the lists are equally long as arrows, with a length of 1, all three give the same order. Most models return them like that. Then take the dot product, because it is the quickest to work out.

If your model doesn't do that, read its description to see which one you should use. In Postgres with `pgvector`, each has its own sign: `<=>` is cosine, `<#>` is the dot product with a minus in front, and `<->` is the straight distance. Use the same one for your index and your search. If they don't match, Postgres ignores the index and reads the whole table.

## Where vectors fail

This works so well that it is easy to trust it too much.

Searching by meaning works so well that you easily overlook what it can't do. A whole paragraph is turned into one list of numbers. This list says what the text is **about**. Small, exact details get lost. Try it out in the lab:

```lab retrieval
```

Four failure modes show up in almost every production search app:

- **Exact strings:** order numbers (`INV-99214`), error codes (`ERR-4021`), SKUs, and uncommon surnames carry almost no semantic meaning for an embedder to latch onto.
- **Negation:** `"pets are allowed"` and `"pets are not allowed"` live in the exact same neighbourhood of meaning, so their vectors often score nearly identically.
- **Numbers:** `"14 days"` and `"41 days"` look almost indistinguishable in embedding space, even though mixing them up reverses a policy.
- **Very short questions.** Somebody types only `"leave"`. Do they mean holidays, a new baby, or quitting the job? The model can't know.

An ordinary word search is good at exactly these things. So [a later chapter](#/c/hybrid-and-reranking) puts both together.

## Distances are not confidence

Nearly everybody soon has this idea: "If the nearest text is further away than `0.5`, we say that we found nothing." That sounds sensible. But the distance isn't a percentage. It depends on how the question is asked, and on how many similar texts there are.

If you set the limit with easy questions, it will be wrong for the hard ones. Either it lets nonsense through, or it throws away the right answer. This is what that looks like:

```note contexttrace Why a fixed limit doesn't work
You try a few easy questions in **ContextTrace**. Good matches have a distance of 0.31 to 0.47, and bad ones start at 0.60. So you set the limit at 0.50, and it looks perfect.

Then come harder questions, asked in other words. Now good matches are at 0.70, and your limit throws them away. So test with hard questions too, and with some that have no answer at all. Check the limit again whenever you change the model.
```

## Choosing one

Now that you know what these models can and cannot do, you can choose one.

There are public rankings of embedding models. They help you to find a few good ones. But they don't know your documents. So take two or three, try them out with your own questions, and look at five things:

- **Retrieval quality on your own data.** Run them head to head on 50 to 100 real questions using the metrics from [the chapter on measuring retrieval](#/c/retrieval-evaluation). Nothing beats measuring on your own corpus.
- **Length of the list.** More numbers need more memory, and make the search slower. With some models, you can cut the list down to 512 or 256 numbers, and hardly lose anything.
- **Languages and subjects.** If it doesn't understand German or medical words well, the right text isn't found. Then even the best chat model can't help.
- **How much it can read.** If a text is too long, the end is simply cut off, or there is an error. Nobody will ever find what was at the end.
- **Question or document?** Some models want to know which of the two they are getting. If you forget to say so, there is no error, but the results get worse.

## Shorter vectors, smaller numbers

With ten thousand texts, memory doesn't matter. With a million, it does. You work it out like this: `numbers per text × 4 bytes × 1,000,000`. With 1,536 numbers, that is `6.1 GB`. And an index comes on top of that, which should fit into the computer's fast memory.

But you hardly ever need the numbers that exactly. There are four ways to save memory:

| Trick | Saves | Usual price |
|---|---|---|
| Shorten the vector (models trained "Matryoshka" style) | 1,536 → 512: a third of the size | Small. Normalise again after cutting |
| float32 → float16 (`halfvec` in pgvector) | Half | Practically none |
| → int8 | Three quarters | Small |
| → one bit per dimension | 31/32 | Large, unless you rescore the best few hundred with full vectors |

The last row looks crazy. Each number becomes just a `0` or a `1`, and you need only a thirty-second of the memory. On its own, that is too rough. But there is a trick. You use it to find the 200 best, and then compare only those with the exact numbers. Nearly everything that was lost comes back:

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

Remember this idea: **first look at everything quickly and roughly, and then look at a few closely**. You will meet it again and again, in searching, in sorting results, and in choosing a model.

## Embedding a million chunks without tears

Small vectors solve the storage. Filling the store is a task of its own.

Fifty texts are quickly done. With a million, a lot can go wrong, and it costs money. These five habits help:

1. **Batch requests sensibly:** most embedding APIs accept hundreds of texts per call, which slashes HTTP overhead. Just enforce both the per-item token limit and the total-request token limit before sending.
2. **Hash the text first:** store a content hash alongside the model name and skip chunks you have already embedded with that model. Re-running an ingestion job then costs almost nothing.
3. **Join by explicit index:** embedding APIs return an index with every item. Map vectors back to chunks using that index, never by assuming retries came back in the original order.
4. **Checkpoint as you go:** commit each completed batch to storage so a network outage or container restart at 80% only costs you the last batch, not six hours of work.
5. **Check before you save.** Is the list as long as it should be? Are there any empty texts? An empty text also gets a list of numbers, and then turns up in searches that it has nothing to do with.

## Changing models means starting again

Each model draws its own map. Even if two models both use 1,536 numbers, "annual leave" is in a completely different place on each. If you compare a question from one with documents from the other, you get nonsense. And the database doesn't complain.

So if you change the model, you have to convert **all** your texts again. Do it like moving house: set up the new one while you still live in the old one. Only when your tests say that the new one is better do you switch over:

```flow A safe switch
Add a second vector column -> Fill it in the background -> Compare both on your eval set -> Move reads over -> Drop the old column
```

Always write next to each list which model it came from. If two models are mixed up in one table, you won't see it by looking.

```note pitfall Two mistakes that nobody reports
**Different models.** The documents were turned into numbers by one model, and the questions by another. The lists are equally long, so there is no error. But the results are nonsense.

**A missing label.** Some models want to know if a text is a question or a document. If you forget that, they find far less.

So store the name of the model with each entry, and only compare entries from the same one. And when the program starts, let it ask one question to which you know the answer.
```

## Should you tune your own?

Before you train a model of your own, try three cheaper things. Cut the texts better, and keep the headings with them. Search for words as well as for meaning. And let a second model sort the best results. These three solve most problems.

If that isn't enough, your subject may have a language of its own, such as law, biology, or your company's abbreviations. Then it can help to train a small model with a few thousand real questions and answers. But remember: each time you train it again, you have to convert all your texts again.

```note production Rent or run it yourself?
Making embeddings through a provider costs a few cents for a million tokens, and takes five lines of code. For most teams, that is the right choice.

Run your own model only if you have a reason: the data must not leave the house, it has to be extremely fast, or you have trained a model for your own field.
```

## Other uses

You can use embeddings for more than searching. Once your texts are on the map, you can ask it other questions too. Which messages lie almost on top of each other? They say nearly the same, so one answer is enough for all of them. Embeddings also sort thousands of comments into topics. They send a message to the right department. And they are a good basis for a small model that learns to sort from a few hundred examples.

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
