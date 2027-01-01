---
title: Split the pile: where does one document end?
stage: The parts that do the work
file: splitting.py
gives: Separate documents, each with a kind
prod: In a real mailroom, a small classifier looks at each page and says whether it starts a new document or continues the last one. Let it answer `unknown` too. Otherwise a stray flyer gets treated as an invoice.
deep: chunking | structured-output
---
The scanner has made one file out of the whole pile. If you treat each page as a document, the second page of an invoice stands alone. It has no number, no sender and no total, so the program sends it to a person, every single time.

So the first step is to find the beginnings. For each page there is one question: does something new begin here, or does it go on?

## Signs of a beginning

In this pile, an invoice begins with `INVOICE`, and a contract with `CONTRACT`. `re.match` looks only at the beginning of a text, and gives `None` if it does not fit:

```python
import re
from mailroom import PAGES

for text in PAGES:
    m = re.match(r"(INVOICE|CONTRACT)", text)
    print(m.group(1) if m else None, "|", text[:32].replace("\n", " / "))
```

```output
INVOICE | INVOICE 1001 / From: Ada Ltd / Total
None | page 2 of invoice, terms and con
CONTRACT | CONTRACT / Between Acme and Bayo / S
INVOICE | INVOICE 1002 / From: Chen AS / Total
INVOICE | INVOICE 1003 / From: ??? / Total: 55
None | photo of a cat
```

Two pages have no beginning, but for different reasons. One is a continuation, and says so: "page 2". The other is a photo of a cat.

## The way out: unknown

What should happen to the cat? If your program knows only invoices and contracts, it has to choose one of the two. A cat then becomes an invoice. This is a general problem of [[classification]]: a list of possibilities always needs one that says "none of these". Here it is `unknown`, and such documents go to a person.

## Add to the last one

For a continuation, you need the last document of the list. If there is none yet, this would raise an error, so check first:

```python
docs = []
for page, goes_on in [(0, False), (1, True), (2, False)]:
    if goes_on and docs:
        docs[-1]["pages"].append(page)
    else:
        docs.append({"pages": [page]})
print(docs)
```

```output
[{'pages': [0, 1]}, {'pages': [2]}]
```

An empty list counts as false. So a lost second page at the very top of the pile becomes a document of its own.

```predict
Q: Somebody asks a language model: "Is this page an invoice or a contract?" and shows it the cat. What is the likely answer?
- "Neither" >> Some models do this. But the question did not offer it.
+ "Invoice" or "contract", with a good reason >> Models like to choose from what they are given. So offer them "unknown", and mean it.
- An error >> A model always writes something.
```

```build
=== task
`split_documents(pages)` treats every page as an invoice. Return a list of `{"kind", "pages"}`, with the positions of the pages:

1. A page that begins with `INVOICE` or `CONTRACT` starts a new document of this kind (in lower case).
2. A page that contains "page 2" to "page 9" continues the document before it, if there is one.
3. Everything else is a document of its own, of the kind `unknown`.
=== starter
import re

def split_documents(pages: list[str]) -> list[dict]:
    return [{"kind": "invoice", "pages": [i]} for i in range(len(pages))]
=== lines
"kind": "invoice" :: Everything is an invoice, says a program that knows only invoices. A model does the same if your list of kinds has no way out.
"pages": [i] :: The second page has no number and no total. Alone it would be sent to a person, every time.
=== check
Finds the documents :: [d["pages"] for d in split_documents(PAGES)] == [[0, 1], [2], [3], [4], [5]]
Knows the kinds :: [d["kind"] for d in split_documents(PAGES)] == ["invoice", "contract", "invoice", "invoice", "unknown"]
A lost second page does not crash :: split_documents(["page 2 of something"]) == [{"kind": "unknown", "pages": [0]}]
=== helpers
from mailroom import PAGES
=== hint
`re.match(r"(INVOICE|CONTRACT)", text)` and `re.search(r"\bpage [2-9]", text)`. For a continuation: `docs[-1]["pages"].append(i)`, if there is one.
=== solution
import re

def split_documents(pages: list[str]) -> list[dict]:
    docs = []
    for i, text in enumerate(pages):
        start = re.match(r"(INVOICE|CONTRACT)", text)
        if not start and docs and re.search(r"\bpage [2-9]", text):
            docs[-1]["pages"].append(i)
        else:
            docs.append({"kind": start.group(1).lower() if start else "unknown", "pages": [i]})
    return docs
```

## What you have now

A pile of pages has turned into separate documents, each with a kind. In a real mailroom, a small model looks at the pages. The logic around it stays the same.

Before you read these documents, which costs money, ask yourself: have I had this one before?
