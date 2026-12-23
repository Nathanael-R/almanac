---
title: Ingestion and chunking
part: Retrieval
minutes: 19
summary: Most retrieval failures are decided here, before any model is involved.
book: 6:268-273
terms: chunking documents retrieval optimization overlap contextual
---
## The pipeline nobody demos

```flow From file to searchable
Fetch | who owns it, when it changed -> Parse | text, tables, headings -> Clean | menus, footers, duplicates -> Chunk | self-contained pieces -> Enrich | title, section, permissions -> Embed and store
```

Bad parsing cannot be repaired later. Print fifty chunks at random and read them. If you cannot understand a chunk alone, neither can the model.

## How big?

Small chunks match precisely but lose their surroundings. Large ones keep the surroundings but blur several topics into one vector.

```lab chunking
```

| Strategy | Good for |
|---|---|
| Fixed size with overlap | A quick baseline on plain prose |
| Paragraph and sentence aware | Articles, policies. Your `chunk_text` |
| Structure aware | Anything with headings. Your `chunk_text_with_headings` |
| One record per chunk | FAQs, products, tickets |
| By function or class | Code |
| Small to search, large to read | Long documents: match a sentence, send its section |

```note contexttrace You already proved the point
In `baseline-v1.json` a chunk containing only "ANNUAL LEAVE POLICY" took third place, and Hit@1 was 0.8. After you attached headings to their text, Hit@1 rose to 1.0. That is a real improvement from chunking alone, on five questions. The saved file still says `"chunking_strategy": "paragraph-aware-v1"` though, so your record of what caused the gain is wrong. Write that field from the code that ran, never by hand.
```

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

## Give each chunk its context

A chunk that says "This increased 3% over the previous quarter" is useless alone. Add the document title and section, or ask a cheap model to write one sentence placing the chunk in its document, and embed the two together.

## Keep metadata from the start

Source, page or section, date, version, language, and **who may read it**. You need all of these for citations, filtering, deletion and access control. Adding them later means ingesting everything again.

## Keep it current

- Identify content by hash, so unchanged files are skipped. You do this with `content_hash`.
- When a file changes, replace its chunks in one transaction. `reindex_document_with_headings` gets this right: it embeds first, then deletes and inserts together.
- When a file is deleted, its chunks must go too. Your `ondelete="CASCADE"` handles that.

```note pitfall The status nobody sees
`index_document` sets `status = "processing"` but does not commit until the end. Nobody else ever sees "processing", and two workers can index the same document at once. Commit the claim first, ideally with `UPDATE ... SET status='processing' WHERE id=... AND status='pending'`, and continue only if one row changed.
```

## The same page, chunked badly and well

A policy page has the heading "Refunds > Digital goods" and the text: "Not refundable after download. Contact support within 14 days if the file is damaged."

| Version | Chunk text | What happens to "Can I return an e-book?" |
|---|---|---|
| Fixed size | "…within 30 days. Not refundable after download. Con" | Finds something, reads the wrong rule |
| Paragraph | "Not refundable after download. Contact support…" | Rarely found: nothing says *what* is not refundable |
| With path | "Refunds > Digital goods: Not refundable after download…" | Found, and understood |

Write the question on paper and ask: would this chunk, alone, be recognised as the answer? That one test replaces much theory.

## Structure-aware splitting, step by step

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

It splits at the strongest border that fits: section, then paragraph, then sentence, and never in the middle of a sentence.

## Search small, read large

Precision wants small chunks, understanding wants large ones. So store both: search on sentences or short passages, then hand the model the *section* they came from. Three details matter. Remove duplicates when several hits share a parent. Cap the parent's size. And cite the small piece, since that is what matched.

## Tables, lists and code

- **Tables:** repeat the header row in each piece. For a wide table, turn each row into a sentence: "Plan: Pro. Price: $20. Users: 5." A table is often better in a database and queried there.
- **Numbered steps:** never split a procedure in two. Half of a safety procedure is worse than none.
- **Code:** split by function or class, with the file path and the class name on top.
- **Conversations:** by exchange, a question with its answer, plus a line about the subject.

## Deduplicate, or drown

Company collections hold the same policy five times: draft, final, "final v2", PDF and wiki. Search then returns five copies and leaves no room for anything else.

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

The high score tells you they are versions of one text, *not* which one is right. Here they contradict each other: 25 or 28 days? Keep the newest approved one, by date and status, and mark the others as replaced. For millions of texts, MinHash finds such pairs without comparing everything with everything.

## Measuring a chunking change

Changing chunks changes their ids, so labels such as "chunk 57 is right" die. Label by **document plus a quoted sentence** instead, and count a hit when a retrieved chunk contains that sentence. Then any two strategies can be compared fairly, at an equal number of *tokens* sent, not an equal number of chunks.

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
