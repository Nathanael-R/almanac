---
title: Fingerprints: process each document once
stage: The parts that do the work
file: dedupe.py
gives: Files that arrive twice cost nothing the second time
prod: The same 80-page PDF can easily arrive three times under three names, because someone emailed it twice or a webhook retried. Hash the file (`SHA-256`) before you do anything expensive, and you won't pay to read it again or see it three times in search.
deep: reliability#Do it once | architecture#Data model
---
A supplier sends the same invoice by email twice, to be on the safe side. A colleague saves a file as `invoice_final_v2.pdf`, and puts it into the folder again. A server that got no reply sends the whole batch once more. Duplicates are not an exception. They are everyday life.

If you do not notice them, you pay for reading them twice. Or, much worse, you pay the invoice twice.

## The name says nothing

You cannot trust the name of a file. The same content comes under different names, and new content comes under the same one. So compare the **content**. A [[hash]] makes a short fingerprint from it, always the same for the same content:

```python
import hashlib

for name, data in [("invoice.pdf", b"total 120"), ("invoice_final_v2.pdf", b"total 120"), ("invoice.pdf", b"total 125")]:
    print(hashlib.sha256(data).hexdigest()[:12], name)
```

```output
48d0ea6bf25c invoice.pdf
48d0ea6bf25c invoice_final_v2.pdf
eaa9d4ad6766 invoice.pdf
```

The first two are the same document, although they have different names. The third has the name of the first, and is a different one.

Calculating a fingerprint takes a fraction of a second and costs nothing. So it comes **before** anything expensive.

## Remember the first one

A dictionary from fingerprint to document is enough. If a fingerprint is already there, return the **original** document, so that the sender gets a useful answer:

```python
seen = {}
for doc, mark in [("doc-1", "abc"), ("doc-2", "abc"), ("doc-3", "xyz")]:
    if mark in seen:
        print(doc, "is a duplicate of", seen[mark])
    else:
        seen[mark] = doc
        print(doc, "is new")
```

```output
doc-1 is new
doc-2 is a duplicate of doc-1
doc-3 is new
```

If an action can be repeated without changing the result, it is called idempotent, and the property [[idempotency]]. It is the reason why nobody here has to fear sending something again.

```predict
Q: A colleague suggests: "Let us simply ask the sender's system to send everything exactly once." Is that enough?
- Yes, then the problem is solved at its root >> The other system does not know whether its message arrived. If in doubt, it has to send again.
+ No, since no network can guarantee it >> The one who receives has to cope with repeats. With fingerprints that is easy.
- Yes, if it is in the contract >> A contract does not change the way networks behave.
```

```build
=== task
`DedupeIndex` treats everything as new. Complete it:

1. In `register`, check whether the fingerprint is known. If so, count the duplicate, and return `{"status": "duplicate", "doc_id": ..., "hash": ...}` with the **first** `doc_id`.
2. `stats()` returns how many different documents there were, and how many duplicates.
=== starter
import hashlib

def content_hash(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

class DedupeIndex:
    def __init__(self):
        self._seen = {}

    def register(self, doc_id: str, data: bytes) -> dict:
        h = content_hash(data)
        self._seen[h] = doc_id
        return {"status": "new", "doc_id": doc_id, "hash": h}

    def stats(self) -> dict:
        return {"unique": len(self._seen), "duplicates": 0}
=== lines
self._seen[h] = doc_id :: Overwriting unconditionally treats every duplicate as new and loses the original `doc_id`. Check `if h in self._seen` first, increment a duplicate counter, and return the existing `doc_id`.
=== check
First upload is new :: DedupeIndex().register("doc-1", b"hello") == {"status": "new", "doc_id": "doc-1", "hash": content_hash(b"hello")}
Renamed duplicate returns original id :: (idx := DedupeIndex(), idx.register("doc-1", b"same"), idx.register("doc-2", b"same"))[2] == {"status": "duplicate", "doc_id": "doc-1", "hash": content_hash(b"same")}
Edited content registers as new :: (idx := DedupeIndex(), idx.register("doc-1", b"v1"), idx.register("doc-2", b"v2"))[2]["status"] == "new"
Tracks unique and duplicate counts :: (idx := DedupeIndex(), idx.register("a", b"x"), idx.register("b", b"x"), idx.register("c", b"y"), idx.stats())[4] == {"unique": 2, "duplicates": 1}
=== helpers
=== hint
Store `self._seen = {}` and `self._dupes = 0` in `__init__`. In `register`, compute `h = content_hash(data)`. If `h in self._seen`, increment `self._dupes` and return `{"status": "duplicate", "doc_id": self._seen[h], "hash": h}`. Otherwise save `self._seen[h] = doc_id` and return `"new"`.
=== solution
import hashlib

def content_hash(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

class DedupeIndex:
    def __init__(self):
        self._seen = {}
        self._dupes = 0

    def register(self, doc_id: str, data: bytes) -> dict:
        h = content_hash(data)
        if h in self._seen:
            self._dupes += 1
            return {"status": "duplicate", "doc_id": self._seen[h], "hash": h}
        self._seen[h] = doc_id
        return {"status": "new", "doc_id": doc_id, "hash": h}

    def stats(self) -> dict:
        return {"unique": len(self._seen), "duplicates": self._dupes}
```

## What you have now

A pipeline that you can feed the same thing as often as you like. In search systems this also prevents the same paragraph from appearing three times among the results.

So each document is processed only once. If nothing crashes on the way.

```work Omar, data platform lead
"Our OCR bill spiked 3x last night because the webhook service re-delivered the same 4,000-file batch twice."
- "Tell the webhook team to guarantee exactly-once delivery." >> Distributed networks cannot promise exactly-once delivery; downstream pipelines must always be safe on retries.
+ "Fingerprint every file with SHA-256 before OCR and short-circuit duplicates against the store." >> Content-hash deduplication makes retries completely free and prevents duplicate chunks from skewing search results.
- "Skip any filename we have already processed." >> Users legitimately upload updated versions under the same filename (like `policy.pdf`), so filename checks miss real edits while failing on renamed duplicates.
```
