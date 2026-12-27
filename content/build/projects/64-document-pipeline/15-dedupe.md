---
title: Process every document once, even when batches repeat
stage: The parts that do the work
file: dedupe.py
gives: Content-hash deduplication so retried or re-uploaded files never double-bill OCR and embeddings
prod: Real document pipelines ingest from messy S3 buckets, email attachments, and retried webhook deliveries where the exact same 80-page PDF arrives three times under different filenames. Hashing normalized file bytes (`SHA-256`) before OCR, vision parsing, or embedding turns duplicate uploads into instant cache hits instead of wasted GPU bills and duplicate search results.
deep: reliability#Do it once | architecture#Data model
---
A nightly document factory rarely receives a tidy list of brand-new files. Users re-upload the same PDF twice, an email attachment arrives with a renamed filename (`invoice_final_v2.pdf`), or a crashed job retries the whole folder from scratch. If your pipeline keys off the filename alone, you pay for OCR, vision calls, and [[embedding|embeddings]] all over again, and pollute your downstream index with duplicate copies of the same document.

The production fix is [[idempotency]] via **content hashing**: compute a deterministic `SHA-256` fingerprint of the document bytes before expensive work begins. If that fingerprint already exists in your index, skip processing and return the existing document ID; only genuinely new or edited content enters the pipeline.

```predict
Q: A user uploads `handbook.pdf`, renames the exact same file to `handbook_2026.pdf`, and uploads it again. How should your document pipeline tell they are identical?
- Compare the filename and file size >> Renaming breaks filename checks, and two different edits can share the exact same byte count.
+ Hash the file bytes (`SHA-256`) and look up the fingerprint before running OCR or embeddings >> A cryptographic hash identifies identical content regardless of filename, preventing both duplicate billing and duplicate chunks.
- Embed both files and compare cosine similarity >> Paying to OCR and embed a duplicate file just to discover it is a duplicate wastes the exact cost you wanted to avoid.
```

```build
=== task
Write `content_hash(data: bytes) -> str` returning the lowercase hex SHA-256 digest, and class `DedupeIndex` with `register(doc_id: str, data: bytes) -> dict`. If the content hash has not been seen, store `hash -> doc_id` and return `{"status": "new", "doc_id": doc_id, "hash": h}`. If it has been seen before, keep the original ID and return `{"status": "duplicate", "doc_id": existing_id, "hash": h}`. Also add `stats() -> dict` returning `{"unique": int, "duplicates": int}`.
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

```work Omar, data platform lead
"Our OCR bill spiked 3x last night because the webhook service re-delivered the same 4,000-file batch twice."
- "Tell the webhook team to guarantee exactly-once delivery." >> Distributed networks cannot promise exactly-once delivery; downstream pipelines must always be safe on retries.
+ "Fingerprint every file with SHA-256 before OCR and short-circuit duplicates against the store." >> Content-hash deduplication makes retries completely free and prevents duplicate chunks from skewing search results.
- "Skip any filename we have already processed." >> Users legitimately upload updated versions under the same filename (like `policy.pdf`), so filename checks miss real edits while failing on renamed duplicates.
```
