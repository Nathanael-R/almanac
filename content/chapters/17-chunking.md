---
title: Ingestion and chunking
part: Retrieval
minutes: 14
summary: Most retrieval failures are decided here, before any model is involved.
book: 6:268-273
terms: chunking documents retrieval optimization overlap contextual
---
[An embedding](#/c/embeddings) turns a text into one point. Turn a whole handbook into one point, and it stands for everything and nothing. So you cut documents into pieces, called **chunks**, and search for those. It sounds like a chore for a rainy afternoon. In fact, more search systems fail here than anywhere else.

After this chapter you can:

- cut a document so that every piece makes sense on its own
- choose a size, or avoid choosing by searching small and reading large
- keep a collection up to date, without gaps and without duplicates
- compare two ways of cutting fairly

You need to know what an embedding is. The programs use regular expressions in a few places. You can skip those lines and look at the output.

## The pipeline nobody demos

When a RAG prototype gives vague or wrong answers, teams almost always rush to rewrite the prompt or swap in a bigger chat model. Yet in practice, most retrieval failures are decided way upstream during ingestion, long before a single user question or language model gets involved.

```flow From file to searchable
Fetch | who owns it, when it changed -> Parse | text, tables, headings -> Clean | menus, footers, duplicates -> Chunk | self-contained pieces -> Enrich | title, section, permissions -> Embed and store
```

No amount of clever prompting or reranking can rescue a chunk that was mangled by a bad PDF parser, drowned in repeated website navigation menus, or sliced cleanly through the middle of a sentence. Before you tune anything downstream, build one simple habit: print fifty random chunks from your database and actually read them out loud. If a smart human colleague cannot understand what a chunk means on its own, neither the embedder nor the chat model stands a chance.

## The same page, chunked badly and well

To make the stakes concrete, take a real policy page whose heading is `"Refunds > Digital goods"` and whose body says: *"Not refundable after download. Contact support within 14 days if the file is damaged."* Now watch what happens to a simple user question (`"Can I return an e-book?"`) under three chunking choices:

| Version | Chunk text | What happens to "Can I return an e-book?" |
|---|---|---|
| Fixed size | "…within 30 days. Not refundable after download. Con" | Finds something, reads the wrong rule |
| Paragraph | "Not refundable after download. Contact support…" | Rarely found: nothing says *what* is not refundable |
| With path | "Refunds > Digital goods: Not refundable after download…" | Found, and understood |

Look at how brutal the fixed-size failure is: it glues `"within 30 days"` from the previous physical-goods section straight onto the digital-goods rule, giving the LLM everything it needs to promise a refund that does not exist. Whenever you inspect chunks, hold a real user question in mind and ask: *would this chunk, standing completely alone, be recognised as the answer?* That single human sanity check replaces pages of abstract theory.

## How big?

The headings solved that example. The next question comes up in every project.

Choosing a chunk size is always a tug-of-war between two competing needs. Small chunks (a sentence or two) produce sharp, focused embeddings that match a narrow question with high precision, but they strip away the surrounding context, exceptions, and qualifications that make the fact true. Large chunks preserve the full story, but they pack three or four topics into one blurred vector and flood your prompt with irrelevant paragraphs.

Experiment with chunk boundaries in the lab below to see how the same document behaves under different cuts, then match your strategy to the actual shape of your content:

```lab chunking
```

| Strategy | Good for |
|---|---|
| Fixed size with overlap | A quick baseline on plain prose |
| Paragraph and sentence aware | Articles, policies, and plain prose |
| Structure aware | Handbooks, docs, and anything with headings |
| One record per chunk | FAQs, products, tickets |
| By function or class | Code |
| Small to search, large to read | Long documents: match a sentence, send its section |

```note contexttrace Headings belong with their body text
When building **ContextTrace** or a **Document pipeline** ingestion stage, a classic first-run failure is emitting a bare heading like `"ANNUAL LEAVE POLICY"` as its own orphan chunk, watching it rank in the top three while carrying zero answer text. Attaching each heading path to the paragraphs beneath it often lifts Hit@1 immediately without touching the embedding model. Just as important: stamp the chunking strategy name and version into your **Vector database** rows straight from the code that executed, never by hand in a config file, so your experiment audit trail always matches what actually ran.
```

Even when you start with a simple fixed-size baseline, adding a small overlap between neighbouring windows keeps a key fact from being sliced cleanly in two at a boundary. Write a clean sliding-window helper below, making sure not to emit a pointless trailing window that is already completely covered by the previous one.

```exercise Overlapping windows
Split a list of words into windows of `size`, each starting `size - overlap` after the last. Do not produce a final window that is entirely contained in the one before it.
=== starter
def windows(words, size, overlap):
    return [words]

print(windows(list("abcdefgh"), 4, 2))
=== check
Overlaps correctly :: windows(list("abcdefgh"), 4, 2) == [list("abcd"), list("cdef"), list("efgh")]
Keeps a short tail :: windows(list("abcdefg"), 4, 1) == [list("abcd"), list("defg")]
Short input :: windows(list("ab"), 4, 2) == [list("ab")]
=== hint
Step through with `range(0, len(words), size - overlap)`. After adding a window, stop if it already reached the end of the list.
=== solution
def windows(words, size, overlap):
    out = []
    for start in range(0, len(words), size - overlap):
        out.append(words[start:start + size])
        if start + size >= len(words):
            break
    return out

print(windows(list("abcdefgh"), 4, 2))
```

## Structure-aware splitting, step by step

A window of fixed size cuts wherever it happens to end. You can do better.

Good chunkers respect the author's structure instead of fighting it. As you walk through a Markdown or HTML document, maintain a live stack of the current heading hierarchy (`#` → `##` → `###`), split cleanly at paragraph breaks, and only fall back to sentence boundaries when a single paragraph exceeds your size limit. Run the implementation below to watch each chunk inherit its full breadcrumb path automatically.

```python run Headings travel with their text
import re
page = """# Refunds
Refunds go to the original payment method.
## Physical goods
Return within 30 days. The item must be unused.

Damaged items can be returned within 60 days.
## Digital goods
Not refundable after download. Contact support within 14 days if the file is damaged."""

def chunk(markdown, limit=14):
    path, out = [], []
    for block in re.split(r"\n\s*\n|\n(?=#)|(?<=\w)\n(?=[A-Z])", markdown):
        lines = block.strip().split("\n")
        if lines[0].startswith("#"):
            level = len(lines[0]) - len(lines[0].lstrip("#"))
            path = path[:level - 1] + [lines[0].lstrip("# ")]
            lines = lines[1:]
        text = " ".join(lines).strip()
        if not text: continue
        sentences, cur = re.split(r"(?<=\.) ", text), []
        for s in sentences:
            if cur and len(" ".join(cur + [s]).split()) > limit:
                out.append((" > ".join(path), " ".join(cur))); cur = []
            cur.append(s)
        out.append((" > ".join(path), " ".join(cur)))
    return out
for where, text in chunk(page): print(f"[{where}] {text}")
```

Notice the progression: the splitter always cuts at the strongest natural border that fits (section first, then paragraph, then sentence) and never tears a sentence in half just to hit an arbitrary character count.

## Give each chunk its context

Headings help when a document has good ones. Many do not.

Open any real corporate document and grab paragraph seven out of the middle. It will read something like: *"This increased 3% over the previous quarter, except for Tier 2 accounts."* On its own, that chunk is an orphan: neither the embedder nor the LLM knows which product, which year, or which metric "this" refers to.

Two techniques fix orphan chunks reliably. The cheap, high-leverage fix is prepending the structural path (`Q3 Revenue Report > Enterprise > Pricing`) to every chunk before embedding. When documents have weak headings or heavy cross-references, you can go a step further at ingestion time (contextual retrieval): hand a fast, cheap model the whole document and ask it to write one short situating sentence for each chunk, then embed that sentence together with the chunk. You pay a tiny one-time cost at ingestion and harvest better recall on every search afterwards.

## Search small, read large

What if your domain genuinely needs *both* razor-sharp search precision and rich surrounding context? You do not have to pick a single chunk size for both jobs. Store a two-level hierarchy: embed small child chunks (a sentence or short paragraph) for retrieval, and link each child to its larger parent section (the whole subsection or page). At query time, match against the small chunks, then hand the parent section to the language model.

Three practical details keep parent-document retrieval tidy: deduplicate parents whenever three matching child sentences come from the same section, put a hard token cap on parent size so one monster section cannot blow your context budget, and keep the citation anchored to the matched child span so users can jump straight to the exact line.

```note production Structure-aware defaults vs semantic and contextual chunking
Start with deterministic heading- and paragraph-aware splitting (300–600 tokens, 10–15% overlap, section breadcrumbs prepended): it runs in milliseconds, costs zero LLM calls, and solves ~80% of corpora cleanly. Reach for LLM-generated contextual prefixes or parent–child hierarchies only when evals show retrieval missing orphan pronouns or cross-referenced legal/financial clauses, and skip embedding-based "semantic splitters" unless head-to-head benchmarks on your own queries prove they beat simpler structural cuts.
```

## Tables, lists and code

So far every document was made of paragraphs.

Plain prose is the easy case. Real enterprise knowledge bases are packed with structured content that naive text splitters shred into nonsense:

- **Tables:** if a long table must be split, repeat the header row at the top of every chunk so numbers keep their column names. For wide tables, serialise each row into a self-contained sentence (`"Plan: Pro. Price: $20. Users: 5."`), and ask yourself whether a structured table actually belongs in SQL where it can be queried exactly instead of guessed via RAG.
- **Numbered steps:** keep procedures intact as a single unit. Retrieving steps 1 through 3 of a six-step safety or rollback checklist is often more dangerous than finding nothing at all.
- **Code:** parse syntax trees and split by function, method, or class, carrying the file path, module imports, and enclosing class signature at the top of every chunk.
- **Conversations and tickets:** chunk by complete exchange (question plus resolution) with a one-line header naming the topic, rather than cutting mid-thread.

## Keep metadata from the start

The text of a chunk is only half of what you should store.

Resist the temptation to store only `(chunk_text, embedding)` when you set up your ingestion table. Capture rich metadata on day one: the source document ID and URL, page or section heading, effective date, version, language, and, crucially, **who is allowed to read it**.

Every single one of those columns pays off quickly: citations need titles and page numbers, freshness rules need dates, updates and removals need stable source IDs, and access control needs permission scopes inside the database query. Realising you forgot `tenant_id` or `updated_at` six months later means re-ingesting and re-embedding your entire library from scratch.

## Deduplicate, or drown

With metadata you can also solve a problem that every real collection has.

Almost every company document store contains five slightly different copies of the same policy: `draft`, `final`, `final_v2`, an exported PDF, and a pasted wiki page. Left unchecked, retrieval dutifully fills all five of your top-5 slots with copies of the same paragraph, crowding out other relevant policies and feeding the LLM contradictory numbers from old versions.

Exact hashes catch identical files, while **shingling** (comparing overlapping word n-grams) catches near-duplicates where only a few words changed. Run the quick check below:

```python run Find near-duplicates
def shingles(text, n=3):
    w = text.lower().split()
    return {tuple(w[i:i + n]) for i in range(len(w) - n + 1)}
def overlap(a, b):
    A, B = shingles(a), shingles(b)
    return len(A & B) / len(A | B)
v1 = "employees receive 25 days of paid annual leave every year from the first of january"
v2 = "employees receive 28 days of paid annual leave every year from the first of january"
other = "employees may work remotely for up to three days every week with approval"
print("old and new version:", round(overlap(v1, v2), 2))
print("different policy:   ", round(overlap(v1, other), 2))
```

Notice what that high overlap score tells you, and what it does *not*. It flags that `v1` and `v2` are versions of the same text, but it cannot tell you which one is legally current, and here they directly contradict each other (`25` vs `28` days). Resolve duplicates using document metadata (effective date, approval status, canonical source), keep the authoritative version active, and mark superseded copies as archived. When your collection grows to millions of texts, **MinHash** approximates this exact overlap score without having to compare every pair of documents.

## Keep it current

Duplicates are old versions that nobody removed. Better not to let them arise.

A document store is never finished after the first bulk import. Policies get revised, products get deprecated, and files get deleted; if your index drifts out of sync with reality, users quickly learn they cannot trust your assistant's answers. Three habits keep an index honest over time:

- **Identify content by hash**, storing a `content_hash` on each document row so unchanged files are skipped cleanly on every sync.
- **Replace chunks atomically when a file changes.** Compute all new embeddings *first*, then delete the old chunks and insert the new ones inside a single database transaction. Getting that order right ensures that if the embedding API fails halfway through, the previous good version stays searchable.
- **Propagate deletions automatically.** When a source document is removed, its chunks must vanish immediately alongside it: an `ON DELETE CASCADE` foreign key guarantees no ghost chunks linger behind.

```note pitfall The status nobody sees
A subtle concurrency bug in ingestion workers happens when code sets `status = "processing"` in memory but does not commit until the entire indexing run finishes. Because Postgres isolates uncommitted changes, no other worker ever sees `"processing"`, so two workers happily index the exact same document at once. Always commit the claim first (ideally atomically with `UPDATE ... SET status='processing' WHERE id=... AND status='pending'`) and proceed only if exactly one row was updated.
```

## Measuring a chunking change

You have now met many decisions, and each could be made in another way. How do you find out which was right?

One subtle trap hits almost every team the first time they test a new chunking strategy: their evaluation set was labelled with chunk IDs (`"question 4 -> chunk 57"`). The instant you change chunk sizes or boundaries, every chunk ID changes and your entire evaluation set breaks.

Anchor your retrieval labels to things that survive re-chunking instead: the **document ID plus the exact quoted sentence** that answers the question. Count a retrieval as a hit whenever any returned chunk contains that span. And when comparing two strategies, always hold the **total retrieved token budget** equal, not the number of chunks. Comparing top-5 chunks of 500 words against top-5 chunks of 100 words just gives the larger chunker five times as much context to get lucky with; compare 25 small chunks against 5 large ones so the race is genuinely fair.

## What to remember

- Read fifty random chunks aloud. If a person cannot understand one, no model can.
- Cut at the borders that the author made, and put the headings in front of each piece.
- Small pieces are found better, large ones are understood better. You can have both.
- Store the source, date, version and permissions from the first day.
- Compare two methods with the same total amount of text, and label answers by quotation, not by chunk number.

You have a million good pieces, each with a vector. Comparing a question with all of them takes time. [The next chapter](#/c/vector-databases) shows how to search without looking at everything. To build this whole path, take [the document pipeline](#/b/document-pipeline).

```quiz
Q: Retrieval finds the right document but the wrong section of it. What do you inspect first?
+ The chunks themselves
- The language model
- The vector index settings
> Read the chunks around the answer. The fact may be split in two, or cut off from its heading.

Q: Why embed new chunks before deleting old ones?
- It is faster
+ If the embedding call fails, the old version still works
- The database requires it
> Do the slow, unreliable part first. Then swap in one short transaction.

Q: You compare chunks of 100 words with chunks of 500, both at top 5. Why is this unfair?
+ The second sends five times as much text
- Small chunks are always better
- The embeddings have different dimensions
> Compare at an equal token budget: 25 small chunks against 5 large ones.

Q: Search returns the same policy four times from different files. What do you fix?
- Raise top-k
+ Remove duplicates and mark old versions when importing
- Add a reranker
> A reranker would rank all four copies highly. The problem is in the collection.
```
