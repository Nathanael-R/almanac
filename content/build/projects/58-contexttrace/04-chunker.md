---
title: Cut text into chunks
stage: Cut it into chunks
file: text_chunking.py
node: chunk
gives: No chunk is ever too long
prod: In LangChain and LlamaIndex this is one line (`RecursiveCharacterTextSplitter`), which means most teams ship untested default chunk sizes. Cut chunks too small and you strip out the caveats that change a policy's meaning; cut them too large and you dilute embeddings and pay to stuff noise into every prompt.
deep: chunking#How big? | tokens#Text goes in as numbers | tokens#Where tokens bite in production
repo: text_chunking.py
probe: current_chunk = \[sentence\] :: Your version has the gap below: one very long sentence becomes one very long chunk.
---
A whole handbook is a poor search result, and one sentence often is too. A [[chunk]] is the piece in between. You wrote this function and it is good: it keeps paragraphs whole and splits only where it must. It breaks one promise.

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

```build
=== task
Make the maximum a real maximum. When one sentence alone is longer than `max_chunk_size`, cut it into pieces of at most that many words.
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

Scroll back up and run the demo again: "Over the maximum" should now be 0.

```work Amara, data
"What's your chunk size, and is it in words or [[token|tokens]]?"
- "30." >> 30 what? The embedding model and the price both count tokens. Without a unit the number means nothing.
+ "About 30 words target, roughly 40 tokens, with a hard maximum." >> Unit, target, limit. Amara can compare it with her own.
- "The library decides." >> Then you cannot explain why an answer was cut in half.
```
