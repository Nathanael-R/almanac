---
title: Chunking: cut a text into pieces
stage: Cut it into chunks
file: text_chunking.py
node: chunk
gives: No chunk is ever too long
prod: In LangChain or LlamaIndex this is one line, `RecursiveCharacterTextSplitter`, so a lot of teams never test the default size. If chunks are too small, a rule gets separated from its exceptions. If they're too big, search gets vaguer and you pay to send text you don't need.
deep: chunking#How big? | tokens#Text goes in as numbers | tokens#Where tokens bite in production
repo: text_chunking.py
probe: current_chunk = \[sentence\] :: Your version has the gap below: one very long sentence becomes one very long chunk.
---
Somebody asks how early they have to apply for leave. If your search returns the whole handbook, the model has to read 200 pages, and you pay for all of them. If it returns a single sentence, such as "This must be done 14 days before", nobody knows what "this" is. What you need lies in between: a paragraph. Such a piece is called a [[chunk]].

How you cut is one of the most important decisions in the whole system. Whatever is cut badly here cannot be repaired later by any model.

## Cut where the writer has already cut

An empty line means "a new thought begins". So first split the text at empty lines. The function that you get does this already, and it knows two sizes:

- `chunk_size`: the size to aim for
- `max_chunk_size`: a paragraph up to this size stays whole

Only a paragraph that is longer is cut at the ends of its sentences:

```python
import re

paragraph = "Leave is 25 days. Ask 14 days before. Your manager decides."
print(re.split(r"(?<=[.!?])\s+", paragraph))
```

```output
['Leave is 25 days.', 'Ask 14 days before.', 'Your manager decides.']
```

The pattern means: at a space, but only after a full stop, an exclamation mark or a question mark.

## The gap

What if a single sentence is longer than the maximum? Tables and lists from PDF files often have no full stop at all. For this program, they are one gigantic sentence. At the moment it becomes one gigantic chunk, and the maximum is not a maximum.

There is no good place to cut in this case. So cut after a fixed number of words:

```python
words = "w1 w2 w3 w4 w5 w6 w7".split()
most = 3
print([" ".join(words[i:i + most]) for i in range(0, len(words), most)])
```

```output
['w1 w2 w3', 'w4 w5 w6', 'w7']
```

`range(0, 7, 3)` gives 0, 3 and 6, the beginnings of the pieces. The last one may be shorter.

```predict
Q: Somebody sets the chunk size to 8 words, so that the search results are "nice and precise". What happens?
- The answers become more precise >> The pieces do. But what is in them?
+ Rules are separated from their conditions >> "Leave is 25 days" ends up in one piece, and "only for full-time employees" in another. The model sees only half of it.
- Nothing changes >> The size has a very strong influence, as you will see in the experiment.
```

```build
=== task
In the loop over the sentences, handle one that is longer than `max_chunk_size`:

1. If something has been collected in `current`, save it as a chunk first, and empty `current` and `count`.
2. Cut the long sentence into pieces of at most `max_chunk_size` words, and add them to `chunks`.
3. Go on with the next sentence, using `continue`.
=== starter
import re

def chunk_text(text: str, chunk_size: int, max_chunk_size: int = 30) -> list[str]:
    if chunk_size <= 0:
        raise ValueError("Chunk size must be greater than 0")
    if max_chunk_size < chunk_size:
        raise ValueError("max_chunk_size must be >= chunk_size")

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text.strip()) if p.strip()]
    chunks = []
    for paragraph in paragraphs:
        if len(paragraph.split()) <= max_chunk_size:
            chunks.append(paragraph)
            continue
        current, count = [], 0
        for sentence in re.split(r"(?<=[.!?])\s+", paragraph):
            size = len(sentence.split())
            if count + size <= chunk_size:
                current.append(sentence)
                count += size
            else:
                if current:
                    chunks.append(" ".join(current))
                current, count = [sentence], size
        if current:
            chunks.append(" ".join(current))
    return chunks
=== lines
raise ValueError("Chunk size :: Checking arguments at the door is worth two lines. A `chunk_size` of 0 would otherwise fail deep in the loop, or never finish.
re.split(r"\n\s*\n" :: A blank line is the author telling you "new thought". Splitting where the writer did beats any fixed number of characters.
len(paragraph.split()) <= max_chunk_size :: Two limits, two jobs. `chunk_size` is what you aim for, `max_chunk_size` is what you tolerate to keep a paragraph whole. You count *words* here. The model counts **tokens**, about 1.3 per English word and far more for Yoruba, code or tables.
(?<=[.!?])\s+ :: "After a full stop, at the space." It also splits after "Dr." and "e.g.". Good enough to start with. Remember it when a chunk ends oddly.
current, count = [sentence], size :: Here is the gap. A sentence that did not fit becomes the new chunk *whatever its length*. Lists and tables pasted from PDFs have no full stops, so in real documents this happens every day.
return chunks :: No database, no network, no clock. The same input gives the same output, so you can test it in milliseconds. This is a **pure function**, and why moving it to its own file was a good decision.
=== check
Short paragraphs stay whole :: chunk_text("One two three.\n\nFour five.", 5, 10) == ["One two three.", "Four five."]
Nothing is longer than the maximum :: max(len(c.split()) for c in chunk_text(" ".join(["word"] * 95), 20, 30)) <= 30 :: Handle a sentence with `size > max_chunk_size` before the normal case.
No word is lost or repeated :: " ".join(chunk_text("Short one. " + " ".join(f"w{i}" for i in range(70)) + ". The end.", 10, 20)).split() == ("Short one. " + " ".join(f"w{i}" for i in range(70)) + ". The end.").split() :: Save what is in `current` first, or the order changes.
Your handbook still gives whole paragraphs :: len(chunk_text(__import__("toolkit").HANDBOOK, 30, 30)) == 10
=== hint
At the top of the sentence loop: if `size > max_chunk_size`, append `current` if it has anything, reset it, then append slices `words[i:i + max_chunk_size]` and `continue`.
=== solution
import re

def chunk_text(text: str, chunk_size: int, max_chunk_size: int = 30) -> list[str]:
    if chunk_size <= 0:
        raise ValueError("Chunk size must be greater than 0")
    if max_chunk_size < chunk_size:
        raise ValueError("max_chunk_size must be >= chunk_size")

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text.strip()) if p.strip()]
    chunks = []
    for paragraph in paragraphs:
        if len(paragraph.split()) <= max_chunk_size:
            chunks.append(paragraph)
            continue
        current, count = [], 0
        for sentence in re.split(r"(?<=[.!?])\s+", paragraph):
            words = sentence.split()
            size = len(words)
            if size > max_chunk_size:
                if current:
                    chunks.append(" ".join(current))
                current, count = [], 0
                chunks += [" ".join(words[i:i + max_chunk_size]) for i in range(0, size, max_chunk_size)]
                continue
            if count + size <= chunk_size:
                current.append(sentence)
                count += size
            else:
                if current:
                    chunks.append(" ".join(current))
                current, count = [sentence], size
        if current:
            chunks.append(" ".join(current))
    return chunks
```

## What you have now

A chunker that keeps its promise, even for tables without a full stop. In the experiment below, move the sizes and read the pieces aloud. Could you answer a question from a single one of them?

Some of them sound strange when they stand alone, because their heading is missing.

```play Move the sizes and watch your handbook split
look :: Read the pieces aloud. Could you answer a question from one of them alone?
pick target = 20:Medium, 8:Small, 40:Large :: Chunks
===
most = {20: 30, 8: 12, 40: 60}[target]
from text_chunking import chunk_text
from toolkit import HANDBOOK
import view
if most < target:
    view.say("The maximum must be at least the target.", "bad")
else:
    long = "All claims need a receipt and a reason and a date and a cost centre and the name of the manager who approved them before the money was spent or they are returned."
    cs = chunk_text(HANDBOOK + "\n\n" + long, target, most)
    over = [c for c in cs if len(c.split()) > most]
    view.figures([("Chunks", len(cs)), ("Longest", f"{max(len(c.split()) for c in cs)} words", "bad" if over else ""), ("Over the maximum", len(over), "bad" if over else "good")])
    view.chunks([{"text": c, "tag": f"{len(c.split())} words", "tone": "bad" if len(c.split()) > most else ""} for c in cs])
```

```work Amara, data
"What's your chunk size, and is it in words or [[token|tokens]]?"
- "30." >> 30 what? The embedding model and the price both count tokens. Without a unit the number means nothing.
+ "About 30 words target, roughly 40 tokens, with a hard maximum." >> Unit, target, limit. Amara can compare it with her own.
- "The library decides." >> Then you cannot explain why an answer was cut in half.
```
