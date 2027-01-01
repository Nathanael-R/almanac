---
title: Search engine from scratch
level: Starter
time: about 1 week
summary: Build keyword, vector and hybrid search by hand, so no retrieval system can surprise you.
needs: embeddings, vector-databases, hybrid-and-reranking, retrieval-evaluation
book: 6:257-273
terms: retrieval term-based embedding-based hybrid search index
---
Somebody types "how do I cancel my plan" into your help pages and finds nothing. The right page exists. It is called "Terminate your subscription". Another person searches for an error code, and gets five friendly pages about errors in general. Two opposite failures, and two opposite kinds of search would have prevented them.

When you have finished, you can:

- build search by words and search by meaning, and say what each one misses
- combine them, and show with numbers whether it helped
- follow one lost page through every step until you find where it disappeared

Build [A vector database from scratch](#/b/vector-database) in the app first. It explains search by meaning from the inside. Here you add search by words, real pages and a fair test. The theory is in [embeddings](#/c/embeddings), [vector databases](#/c/vector-databases), [hybrid search and reranking](#/c/hybrid-and-reranking) and [evaluating retrieval](#/c/retrieval-evaluation).

## What you are building

You are building search over 500 or more real pages, with one small web page that shows the results of three searches side by side: by words, by meaning, and both together.

```flow
Pages -> Chunks with titles -> Inverted index and vectors -> Three searches -> Comparison page
```

For the pages, use something public. The script `scripts/fetch_handbook.py` in the ContextTrace repository can fetch GitLab's handbook for you. Check its licence before you publish anything. If you do not have that repository, any documentation with a few hundred pages will do.

## Follow one question

What happens between the question and the results? Here is the finished system at work. Do not worry if a step is new to you, because every one of them has its own stage below.

"How do I cancel my plan" enters the system.

1. **Analyze.** Lower case, split into words, drop the emptiest ones. What is left: `cancel`, `plan`.
2. **Search by words.** Read the list of pages for each of the two words, score them, keep the best 50. Pages that say "terminate your subscription" are in neither list. They are lost here.
3. **Search by meaning.** Turn the *original* question into a vector, not the shortened one, because the model learned from whole sentences. Compare it with all pages and keep the best 50. "Terminate your subscription" comes back.
4. **Fuse.** Give each page `1 / (60 + rank)` points from each list, and add them. A page that is good in both lists beats a page that is excellent in one.
5. **Rerank.** A slower model reads the question beside each of the best 20 or so, and puts them in a better order.
6. **Collapse.** Several chunks of one page become one result, and the best chunk is shown as its text.

Remember this path. When a good page is missing at the end, print its rank after each step. The step where it vanishes is the bug.

## Every part, and why it exists

The path needs these parts. "Postings" is the usual name for the list that says which chunks contain a word. Two rows deserve a second look: the analyzer, because most odd results of a word search begin there, and the judgements, because nothing else can tell you if a change helped.

| Part | Shape | Note |
|---|---|---|
| Documents | `id, title, text, url` | The source of truth. Both indexes can be rebuilt from it |
| Analyzer | text → list of terms | Must be the *same* for documents and questions |
| Postings | term → `[(doc, count), …]` | Why keyword search is fast: it only touches documents with the term |
| Statistics | document lengths, average length, document frequency | BM25 needs all three, and they change as documents are added |
| Vector matrix | one row per chunk, normalised | With length 1, the dot product *is* the cosine |
| Row map | matrix row → chunk → document | Lose this and you return the right text with the wrong title |
| Judgements | question → relevant document ids, with grades | The only part that tells you if a change helped |

## How the stages connect

You build the two searches separately, test them, and only then combine them.

1. **An inverted index.** You find the chunks with a word at once.
2. **BM25.** You put them in a good order.
3. **Vectors.** You find pages that use different words.
4. **Questions and scores.** You learn which search fails on what.
5. **Fuse and rerank.** You combine them, and prove that it was worth it.

Stage 4 comes before stage 5 for a reason. If you combine first, you will never know which half did the work.

## Stage 1: An inverted index

Without an index, every question reads every page. That is fine for ten pages and hopeless for a million. An inverted index turns the work around: you read all pages once, in advance, and write down for each word where it occurs. The index at the back of a book does the same.

1. Cut the pages into chunks, and keep the title and address with each one.
2. Write an analyzer that turns text into a list of words. Use the *same* function for pages and for questions.
3. Map each word to the chunks that contain it, with the number of times.
4. Answer "which chunks contain all these words?" by combining the lists.

**Finished when** a query touches only the lists for its own words, not every chunk.

## Stage 2: BM25

You can now find the chunks with the right words. But there may be 200 of them, and the person looks at five. You need an order.

BM25 is the usual way to do that. A rare word counts for more than a common one. If a word is there ten times, that is hardly better than nine times. And a long page gets no advantage for being long. [Hybrid search and reranking](#/c/hybrid-and-reranking) explains the formula step by step.

1. Store what it needs: the length of each chunk, the average length, and in how many chunks each word occurs.
2. Implement the score on top of your index.
3. Try different values for `k1`, which controls repetition, and `b`, which controls length.

**Finished when** you can explain, for one odd result, exactly which words earned the points.

## Stage 3: Vectors

Your word search is good now, and it still cannot find "terminate" for "cancel". No setting will change that, since the word is simply not there. So you add a second search that compares meanings.

1. Embed the chunks in batches. Each becomes a list of numbers.
2. Save them to disk, with the name of the model and the hash of each chunk. Then you can see what is already done, and nothing is embedded twice.
3. Bring every vector to length 1. Then the cosine similarity is a simple multiplication.
4. Embed the question, and compare it with all chunks using NumPy.

Comparing with *all* of them is called exact search. For a few thousand chunks it is fast enough, and it never misses. You will need that in stage 5 as the truth to compare with.

**Finished when** a second run makes no API calls.

## Stage 4: Questions and scores

You have two searches. Which is better? If you try a few questions of your own, you will unconsciously choose ones that work. So write the test before you look at any results.

1. Write 60 questions: 20 that use the page's own words, 20 that use different words, 10 with exact names or codes, and 10 that have no answer in the pages.
2. Label the correct passages by document and position, not by a piece of text.
3. For each search, measure Recall@5 (is a right passage in the first five?) and MRR (how high is the first right one?). Both are explained in [evaluating retrieval](#/c/retrieval-evaluation).
4. Report the ten questions without an answer separately. There, no result is the right result.

**Finished when** you have a table for each search type **and each question group**. The groups are where the insight is: expect words to win on codes, and meaning to win on different wording.

## Watch a document disappear

Your table probably shows that each search saves questions the other one loses. So combining them must be better, or not? Try it on a small case first. Four pages, the question about cancelling a plan, and the right answer is `terminate`. Search by meaning puts it first, and search by words does not find it at all. Where will it be after combining?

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

Third of four. Combining *lowered* the right answer, because it got points from one list only, while two weaker pages got points from both. This is normal. Fusion usually helps over a whole set of questions, and still hurts single ones. That is why you built the question set first, and why a reranker follows: it reads the text again and can correct the order.

## Stage 5: Fuse, rerank, compare

Now you know what can go wrong, and you have the questions to measure it. Add one thing at a time and fill in one row of your table after each.

1. Combine the two lists with RRF, which is the `1 / (60 + rank)` from above.
2. Rerank the best 30. Note the score *and* the extra milliseconds.
3. Load the same vectors into pgvector with an HNSW index. This index is approximate: it is faster because it does not look everywhere. Compare it with your exact search, and count how many of the true first ten it finds.

**Finished when** you can finish the sentence "Reranking added X points and Y milliseconds, so I would use it when…"

## Decisions you will have to defend

With your table in hand, these questions have answers instead of opinions. Each row gives a sensible start and the measurement that should change your mind.

| Question | Start with | Change when |
|---|---|---|
| Stem words (`cancelled` → `cancel`)? | A light stemmer | Names, codes or other languages get damaged |
| Exact or approximate vector search? | Exact | You measured that it is too slow at your size |
| How many candidates to rerank? | 20 to 50 | The right page is often just outside |
| Index whole pages or chunks? | Chunks, results grouped by page | Pages are already short |
| Update how? | Rebuild everything nightly | Fresh content matters within the hour |

## What breaks in production

Search rarely fails with an error message. It just returns something a little worse, and nobody reports it. So each of these failures needs a check that looks for it.

| Failure | Why | Defence |
|---|---|---|
| New pages never appear | Indexing failed silently | Compare source and index counts, alert |
| Results slower each month | The index outgrew memory | Watch index size and buffer cache hits |
| "C++" finds nothing | The tokenizer removed "+" | Test with your domain's words |
| Same page five times | Many chunks from one document | Limit chunks per document |

## Dropped into a system like this at work

Suppose you take over a search that others built. Ask these questions before you change anything:

- Which embedding model is used, and is its name stored with the vectors?
- Is there a set of questions with labelled answers?
- What share of searches return nothing, or get no click?
- How long after an edit does the index change?

The second question decides the others. Without labelled questions, every improvement is a guess.

## What to remember

- Search by words finds names and codes. Search by meaning finds other wording. Each is blind where the other sees.
- The same analyzer must prepare the pages and the questions.
- Write the questions before you look at results, and report them in groups.
- Combining helps on average and can still hurt a single question.
- When a page is missing, print its rank after every step.

You can now find the right passage. The next step is to answer with it, and to show the source: [ContextTrace in your repo](#/p/contexttrace).

```quiz
Q: Why report scores per question group?
+ An average hides that one method fails on a whole kind of question
- It looks more scientific
- To need fewer questions
> Vector search may score 90% overall and 20% on codes and names. Only the breakdown tells you what to fix.
```
