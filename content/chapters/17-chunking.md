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

If an assistant gives bad answers, most people change the prompt or take a bigger model first. But usually, the mistake happened much earlier: when the documents were read in and cut up. At that time, nobody had even asked a question.

```flow From file to searchable
Fetch | who owns it, when it changed -> Parse | text, tables, headings -> Clean | menus, footers, duplicates -> Chunk | self-contained pieces -> Enrich | title, section, permissions -> Embed and store
```

If a piece is garbled, full of menu items, or cut off in the middle of a sentence, nothing will help later. So get used to this: take fifty pieces at random and read them. If a clever colleague doesn't understand what a piece is about, the model won't either.

## The same page, chunked badly and well

To make the stakes concrete, take a real policy page whose heading is `"Refunds > Digital goods"` and whose body says: *"Not refundable after download. Contact support within 14 days if the file is damaged."* Now watch what happens to a simple user question (`"Can I return an e-book?"`) under three chunking choices:

| Version | Chunk text | What happens to "Can I return an e-book?" |
|---|---|---|
| Fixed size | "…within 30 days. Not refundable after download. Con" | Finds something, reads the wrong rule |
| Paragraph | "Not refundable after download. Contact support…" | Rarely found: nothing says *what* is not refundable |
| With path | "Refunds > Digital goods: Not refundable after download…" | Found, and understood |

Look at what happens when you cut after a fixed length. `"within 30 days"` belongs to the section before, but now it is right in front of the rule for digital goods. So the model will promise a refund that doesn't exist.

Whenever you look at a piece, think of a real question and ask, **"Would I recognise this piece as the answer, if I saw nothing else?"**

## How big?

The headings solved that example. The next question comes up in every project.

How long should a piece be? There is no perfect length, because you want two things at once. **Short** pieces are easy to find, because they are about one thing. But the exception in the next sentence is missing. **Long** pieces have everything in them. But they are about several things at once, so they are harder to find, and fill your prompt with things that don't matter.

Try it out in the lab. Then choose what fits your texts:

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

```note contexttrace A heading is not an answer
A common mistake in a first version: the heading "ANNUAL LEAVE POLICY" becomes a chunk of its own. The search finds it at once, because it fits so well. But it doesn't say anything. So always keep a heading together with the text below it.

One more tip for **ContextTrace**: let the program write down how it cut each text. Then you will know later what you are comparing.
```

If you cut after a fixed length, let the pieces overlap a little. Then a sentence on the border is complete in at least one of them. Write a function for that below. Take care that there isn't another piece at the end with nothing new in it.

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

The author has already divided up the text, with headings and paragraphs. Use that. Go through the document and remember which headings you are under. Cut between paragraphs. Only if a paragraph is too long do you cut between sentences. Run the program, and see how each piece gets its path of headings:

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

It always cuts at the strongest border that fits: first between sections, then between paragraphs, then between sentences. It never cuts through the middle of a sentence.

## Give each chunk its context

Headings help when a document has good ones. Many do not.

Open any real corporate document and grab paragraph seven out of the middle. It will read something like: *"This increased 3% over the previous quarter, except for Tier 2 accounts."* On its own, that chunk is an orphan: neither the embedder nor the LLM knows which product, which year, or which metric "this" refers to.

There are two ways to help pieces that make no sense on their own.

The cheap one is to put the path in front of each, such as `Q3 Revenue Report > Enterprise > Pricing`. That is often enough.

If there are no good headings, a small model can help. It gets the whole document, and writes one sentence for each piece that says what it is about. This is called **contextual retrieval**. You pay for it once, and each search afterwards gets better.

## Search small, read large

Small pieces are easy to find, but they often don't say enough. Large pieces say enough, but are hard to find. You can have both. Cut each section into small pieces, and remember for each piece which section it is from. Search with the small pieces. Then give the model the whole section.

Three tips for this. If three small pieces come from the same section, take the section only once. Set an upper limit for its length. And remember which sentence was found, so that you can show people the exact place.

```note production Start with the simple way
Cut at headings and paragraphs, make the pieces 300 to 600 tokens long, and put the heading in front of each. That takes milliseconds, costs nothing, and is good enough for most documents.

There are cleverer ways, for example letting a model write a sentence of explanation for each piece. Use them only if your tests show that something is missing. And check that they really are better with your own questions.
```

## Tables, lists and code

So far every document was made of paragraphs.

Plain prose is the easy case. Real enterprise knowledge bases are packed with structured content that naive text splitters shred into nonsense:

- **Tables.** If you have to divide a table, repeat the header row in each piece. Otherwise, nobody knows what the numbers mean. You can also make a sentence of each row: `"Plan: Pro. Price: $20. Users: 5."` And ask yourself if the table shouldn't be in a database, where you can ask it exact questions.
- **Numbered steps:** keep procedures intact as a single unit. Retrieving steps 1 through 3 of a six-step safety or rollback checklist is often more dangerous than finding nothing at all.
- **Code.** Cut between functions or classes, never through the middle of one. Write the name of the file and the class at the top of each piece.
- **Conversations.** Keep question and answer together, and write above them what they are about.

## Keep metadata from the start

The text of a chunk is only half of what you should store.

It is tempting to save only the text and its embedding. Save more from the very first day: which document it is from, the page or heading, the date, the version and the language. And most important of all, save **who is allowed to read it**.

You will soon need each of these columns. Titles and page numbers are for showing the source. Dates tell you what is out of date. Fixed numbers help you to replace and delete things. And the rights decide who may see what. If you notice after six months that `tenant_id` is missing, you have to read in everything again.

## Deduplicate, or drown

This extra information also helps with a problem that everybody has sooner or later.

In nearly every company, there are five versions of the same document: `draft`, `final`, `final_v2`, a PDF, and a copy in the wiki. If you search, you get all five, and there is no room for anything else. Worse, the old ones have old numbers in them, and the model doesn't know which ones are right.

If two files are exactly the same, a fingerprint (a **hash**) will tell you. If they are only **nearly** the same, you need something else. You cut both into small groups of words, and see how many they share. This is called **shingling**:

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

A high number tells you that both are versions of the same text. But it doesn't tell you which one is right. Here, one says `25` days and the other `28`. You need other information for that: from when is it valid, and who approved it? Keep the valid one, and mark the others as out of date.

With millions of texts, you can't compare each with each. There is a quick estimate for that, called **MinHash**.

## Keep it current

Duplicates are old versions that nobody removed. Better not to let them arise.

You are never finished with your documents. Rules change, and files are deleted. If your search still finds old things, people soon stop trusting it. Three habits help:

- **Take a fingerprint of each file**, and save it as `content_hash`. If it is the same the next time, you can skip the file.
- **Swap everything in one go.** First prepare all the new pieces. Only then delete the old ones and put in the new ones, in a single step. If something goes wrong in between, the old version is still there.
- **Delete the pieces too.** If a document is deleted, all its pieces have to go at once. With `ON DELETE CASCADE`, the database does that by itself.

```note pitfall The note that nobody sees
Two workers should never do the same document. So each one writes "I am on it" into the database. But in many programs, this only becomes visible when **everything** is finished. Until then, the other worker sees nothing, and starts too.

So save the note first, and only then begin. In one step, you say, "Change this from `pending` to `processing`." Whoever succeeded does the work, and the other one looks for something else.
```

## Measuring a chunking change

You have now met many decisions, and each could be made in another way. How do you find out which was right?

One subtle trap hits almost every team the first time they test a new chunking strategy: their evaluation set was labelled with chunk IDs (`"question 4 -> chunk 57"`). The instant you change chunk sizes or boundaries, every chunk ID changes and your entire evaluation set breaks.

So don't write down the number of the piece. Write down **the document and the exact sentence** that has the answer. Then any piece that contains this sentence counts, however you cut.

And compare fairly. Five pieces of 500 words are much more text than five pieces of 100 words. Of course the first finds more. So compare the same **amount of text**: 5 long ones with 25 short ones.

## What to remember

- Read fifty random chunks aloud. If a person cannot understand one, no model can.
- Cut at the borders that the author made, and put the headings in front of each piece.
- Small pieces are found better, large ones are understood better. You can have both.
- Store the source, date, version and permissions from the first day.
- Give both methods the same amount of text when you compare them. Mark answers by their sentence, not by the number of the piece.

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
