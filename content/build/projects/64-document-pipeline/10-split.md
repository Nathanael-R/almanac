---
title: Where does one document end?
stage: The parts that do the work
file: splitting.py
gives: Separate documents, each with a kind
prod: In production mailrooms, a fast vision or text classifier labels every scanned page as "starts document type X," "continues previous," or `unknown`. Keeping that `unknown` escape hatch is crucial: without it, a random flyer or stray cover sheet gets forced through your invoice extractor.
deep: chunking | structured-output
---
Office scanners rarely hand you neat, one-file-per-document folders. More often, an entire morning's mail arrives as one thick six-page PDF: a two-page invoice, a one-page contract, two more invoices, and a stray note jammed at the back. If you feed page 2 of an invoice into an extractor by itself, it has no invoice number or vendor name and bounces straight to a human reviewer.

That is why every document pipeline starts by **splitting** the stream into whole documents and using [[classification|classify]] rules to label each one (`invoice`, `contract`, or `unknown`). Recognizing continuation pages like `"page 2"` keeps multi-page documents intact, while tagging stray or orphaned pages as `unknown` stops junk from corrupting downstream extraction.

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
