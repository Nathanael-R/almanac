---
title: Where does one document end?
stage: The parts that do the work
file: splitting.py
gives: Separate documents, each with a kind
prod: In real life a small model labels each page as "first page of X" or "continues". The kind `unknown` is essential. Without it, the photo of a cat becomes an invoice.
deep: chunking | structured-output
---
The scanner makes one long file. Six pages, but how many documents? And reading an invoice needs other questions than reading a contract. So first **split**, then [[classification|classify]].

```build
=== task
A page starting with `INVOICE` or `CONTRACT` begins a new document. A page containing "page 2", "page 3" and so on continues the one before. Anything else is its own document of kind `unknown`. Return `{"kind", "pages"}` with page positions.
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
