---
title: Give each chunk its heading and origin
stage: Cut it into chunks
file: sections.py
node: chunk
gives: Every chunk knows its heading and where it came from
prod: This is known as contextual chunking. It's a cheap way to improve a RAG system, but you do have to re-index everything before you see the difference.
deep: chunking#Give each chunk its context | chunking#Keep metadata from the start | chunking#Search small, read large
repo: text_chunking.py
probe: def chunk_text_with_headings :: You already attach headings here. Your saved results show it worked: Hit@1 rose to 1.0.
---
"Requests must be submitted at least 14 days before the start date." Requests for what? In the handbook, the heading above says "ANNUAL LEAVE POLICY". In the chunk, this information is lost. Somebody who asks about vacation may never find this sentence, although it is the answer.

The solution is simple and works surprisingly well: write the heading in front of each chunk. Then it becomes part of the text that is searched. This is called **contextual chunking**.

## Recognise headings

In the handbook, headings are written in capitals. That is easy to check:

```python
from sections import is_heading

for line in ["ANNUAL LEAVE POLICY", "Employees receive 25 days.", "OK"]:
    print(is_heading(line), "|", line)
```

```output
True | ANNUAL LEAVE POLICY
False | Employees receive 25 days.
False | OK
```

Such a rule of thumb fits this handbook and not every document. Word and web pages say themselves what is a heading, so use that when you have it.

## A heading below a heading

Sometimes one heading follows directly after another: first "BENEFITS", then "ANNUAL LEAVE". If you simply remember the last one, the first is lost, and with it the information that leave is a benefit. So join them: `BENEFITS > ANNUAL LEAVE`.

How do you know that you are in this situation? There has been no text since the last heading:

```python
heading, body = "BENEFITS", []
line = "ANNUAL LEAVE"
if "".join(body).strip():
    heading = line
else:
    heading = f"{heading} > {line}" if heading else line
print(heading)
```

```output
BENEFITS > ANNUAL LEAVE
```

## Metadata: write it down now, or never

You will need more than the text later. Which document is this from? At which position? With which method was it cut? Such information about a text is called [[metadata]]. If you do not note it now, you will have to process all the documents again.

```predict
Q: Which chunk will be found for "How early must I ask for vacation?"
- "Requests must be submitted at least 14 days before the start date." >> It has the answer, but does not mention leave. For the search, it could be about anything.
+ "ANNUAL LEAVE POLICY. Requests must be submitted at least 14 days before the start date." >> The heading brings the subject into the chunk.
- "ANNUAL LEAVE POLICY" >> It fits the subject and answers nothing. It would take the place of a useful chunk.
```

```build
=== task
1. In `extract_sections`, keep a heading that is directly followed by another one, as `PARENT > CHILD`. A heading after some text starts afresh.
2. In `make_chunks`, return a dictionary for each chunk with `id` (`doc#position`), `doc`, `position` (from 0), `heading`, `strategy` (`"headings-v2"`) and `content`.
=== starter
from text_chunking import chunk_text

def is_heading(line: str) -> bool:
    line = line.strip()
    letters = [c for c in line if c.isalpha()]
    return len(letters) >= 4 and line.isupper() and len(line.split()) <= 8 and not line.endswith((".", "!", "?"))

def extract_sections(text: str) -> list[tuple]:
    sections, heading, body = [], None, []
    for line in text.splitlines():
        if is_heading(line):
            if "\n".join(body).strip():
                sections.append((heading, "\n".join(body).strip()))
            heading, body = line.strip(), []
        else:
            body.append(line)
    if "\n".join(body).strip():
        sections.append((heading, "\n".join(body).strip()))
    return sections

def make_chunks(doc_id: str, text: str, size: int = 30) -> list[dict]:
    out = []
    for heading, body in extract_sections(text):
        for piece in chunk_text(body, size, size):
            content = f"{heading}\n{piece}" if heading else piece
            out.append({"content": content})
    return out
=== lines
line.isupper() :: A **heuristic**: a cheap rule that is usually right. It suits this handbook. Markdown, Word and PDF files say what is a heading, so read that instead when you have it.
heading, body = line.strip(), [] :: The old heading is overwritten here. If it had no text of its own ("BENEFITS", then "ANNUAL LEAVE"), it vanishes, and with it the fact that leave is a benefit.
f"{heading}\n{piece}" :: The heading is embedded *with* the text, so it changes the vector. That is the point. It also costs tokens in every chunk, so keep it to a few words.
out.append({"content": content}) :: Text alone is not enough. Later you must show the source, delete a document's chunks, filter by owner, and compare two ways of cutting. Each needs a field you can only fill in *now*.
=== check
Keeps a simple heading :: extract_sections("WAGES\nOn the 25th.") == [("WAGES", "On the 25th.")]
Keeps a parent heading :: extract_sections("BENEFITS\nANNUAL LEAVE\n25 days.")[0][0] == "BENEFITS > ANNUAL LEAVE" :: If the body is empty when a heading arrives, join the two with ` > `.
A new section starts clean :: extract_sections("BENEFITS\nANNUAL LEAVE\n25 days.\nTRAVEL\nBook early.")[1][0] == "TRAVEL"
Every chunk has an id, document, heading, position and strategy :: set(make_chunks("h", "WAGES\nOn the 25th.")[0]) >= {"id", "doc", "heading", "position", "strategy", "content"}
Ids are stable and unique :: [c["id"] for c in make_chunks("h", "WAGES\nOn the 25th.\n\nIn cash.")] == ["h#0", "h#1"] :: Build it from the document and the position: `f"{doc_id}#{position}"`.
=== hint
Track `has_body = "\n".join(body).strip()`. On a heading: if there is a body, save the section and replace the heading. If not and there is a heading already, join them. For ids use `len(out)`.
=== solution
from text_chunking import chunk_text

def is_heading(line: str) -> bool:
    line = line.strip()
    letters = [c for c in line if c.isalpha()]
    return len(letters) >= 4 and line.isupper() and len(line.split()) <= 8 and not line.endswith((".", "!", "?"))

def extract_sections(text: str) -> list[tuple]:
    sections, heading, body = [], None, []
    for line in text.splitlines():
        if is_heading(line):
            if "\n".join(body).strip():
                sections.append((heading, "\n".join(body).strip()))
                heading = line.strip()
            else:
                heading = f"{heading} > {line.strip()}" if heading else line.strip()
            body = []
        else:
            body.append(line)
    if "\n".join(body).strip():
        sections.append((heading, "\n".join(body).strip()))
    return sections

def make_chunks(doc_id: str, text: str, size: int = 30) -> list[dict]:
    out = []
    for heading, body in extract_sections(text):
        for piece in chunk_text(body, size, size):
            position = len(out)
            out.append({
                "id": f"{doc_id}#{position}", "doc": doc_id, "position": position,
                "heading": heading, "strategy": "headings-v2",
                "content": f"{heading}\n{piece}" if heading else piece,
            })
    return out
```

## What you have now

Chunks that can be understood on their own, and that know where they come from. The second stage is finished.

The pieces are good. The next stage is about finding the right one among thousands, and it begins with a question: how close are two texts in meaning?

```play Search with and without headings
text q = How early must I ask for vacation? :: Question
===
from sections import extract_sections
from text_chunking import chunk_text
from toolkit import embed
import view
DOC = """ANNUAL LEAVE
Requests must be submitted at least 14 days before the start date.
EXPENSE CLAIMS
Receipts must be submitted within 30 days after the date.
TRAINING
Places must be booked at least 7 days before the start date."""
def score(t): return sum(a * b for a, b in zip(embed(q), embed(t)))
for name, glue in (("Text only", False), ("Heading + text", True)):
    cs = [f"{h}: {s}" if glue else s for h, b in extract_sections(DOC) for s in chunk_text(b, 30, 30)]
    view.bars([(c, score(c), f"{score(c):.2f}", "good" if "Requests" in c else "") for c in sorted(cs, key=score, reverse=True)], name)
```

```work Ravi, search
"Do your chunks carry [[metadata]]? I need to filter by document."
- "The filename is in the text." >> Then he has to search text to filter, and misses chunks where the name is not written.
+ "Yes: document, heading, position, and the chunking strategy that made it." >> The last one lets old and new chunks live side by side while you compare them.
- "I can add it later." >> Later means reading and embedding every document again.
```
