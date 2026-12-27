---
title: Accept a file once
stage: Take in a document
file: uploads.py
node: upload
gives: Uploading the same file twice is harmless
prod: Payment APIs, webhooks and message queues all do this. In an existing codebase, look for an `Idempotency-Key` header or a unique constraint on a hash column.
deep: python-and-services#Validate at the edges | python-and-services#One failure among many
repo: main.py
probe: status_code=409 :: Your endpoint answers a repeat with `409`. That works, but every client now needs a special case for it.
---
A phone on a train uploads the handbook. The upload works, the reply gets lost, so the app sends it again. Your `main.py` already handles this better than most: it takes a [[hash]] of the bytes and looks for it first.

```predict
Q: Your endpoint sees the same bytes again and returns 409 Conflict. What does the person on the train see?
- The handbook, as normal >> That is what we want, but an app treats any 4xx status as a failure unless someone wrote a special case.
+ An error, although their upload worked >> Exactly. The first try succeeded and nobody told them. The server is right and the person is confused.
- Two copies of the handbook >> No, your hash check prevents that. The data is fine. The message is wrong.
```

Make the endpoint [[idempotency|idempotent]]: doing it twice has the same effect, and gives the same good news, as doing it once.

```build
=== task
Finish `accept_upload`. New content returns `201`. Known content returns `200` with the **same** document. A name that is not `.txt` returns `415`, and bytes that are not [[utf-8]] return `422`.
=== starter
import hashlib

def fingerprint(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()

def accept_upload(store: dict, filename: str, content: bytes):
    """store maps fingerprint -> document. Returns (status code, body)."""
    if not filename.lower().endswith(".txt"):
        return 415, {"detail": "Only .txt files are supported"}
    # 1. refuse bytes that are not UTF-8
    key = fingerprint(content)
    # 2. seen before? hand back the same document
    store[key] = {"id": len(store) + 1, "filename": filename, "status": "pending"}
    return 201, store[key]
=== lines
hashlib.sha256 :: **SHA-256** turns any bytes into 64 characters. Same bytes, same characters, always. Change one comma and everything changes. So the *content* becomes the name, and `handbook.txt` renamed to `final_v2.txt` is still recognised.
.endswith(".txt") :: Checking the name is a courtesy, not security. Anyone can rename a file. The real check is trying to read the bytes, which is number 1 below.
return 415 :: **Status codes** are a contract. 4xx says "you must change something", 5xx says "we failed, try again". Clients, retries and alerts all act on that first digit.
store[key] = :: In your repo this is a row in Postgres with `unique=True` on `content_hash`. That matters: two requests can both look, both find nothing, and both insert. Only the **unique constraint** stops the second one. The lookup is for good manners, the constraint is for safety.
"status": "pending" :: Accepting a file and processing it are separate jobs. You say yes in milliseconds and do the slow work later. A later stage builds the part that picks up `pending`.
=== check
A new file is created :: accept_upload({}, "a.txt", b"hello")[0] == 201
The same bytes return 200 :: (lambda s: (accept_upload(s, "a.txt", b"hi"), accept_upload(s, "b.txt", b"hi"))[1][0])({}) == 200 :: Look for the key in `store` before you write to it.
It is the same document, not a copy :: (lambda s: accept_upload(s, "a.txt", b"hi")[1]["id"] == accept_upload(s, "b.txt", b"hi")[1]["id"] and len(s) == 1)({}) :: Return the stored document. Do not build a new one.
Unreadable bytes return 422 :: accept_upload({}, "a.txt", b"\xff\xfe\x00")[0] == 422 :: `content.decode("utf-8")` raises `UnicodeDecodeError`. Catch it.
=== hint
Wrap `content.decode("utf-8")` in `try` / `except UnicodeDecodeError`. Then `if key in store: return 200, store[key]`.
=== solution
import hashlib

def fingerprint(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()

def accept_upload(store: dict, filename: str, content: bytes):
    """store maps fingerprint -> document. Returns (status code, body)."""
    if not filename.lower().endswith(".txt"):
        return 415, {"detail": "Only .txt files are supported"}
    try:
        content.decode("utf-8")
    except UnicodeDecodeError:
        return 422, {"detail": "The file is not UTF-8 text"}
    key = fingerprint(content)
    if key in store:
        return 200, store[key]
    store[key] = {"id": len(store) + 1, "filename": filename, "status": "pending"}
    return 201, store[key]
```

```play Upload it yourself
text a = 25 days of leave :: First upload
text b = 25 days of leave :: Second upload
===
from uploads import accept_upload, fingerprint
import view
store = {}
for who, text in (("First", a), ("Second", b)):
    code, body = accept_upload(store, "handbook.txt", text.encode())
    view.message(f"{who} upload", f"{code}  document {body.get('id', '-')}  fingerprint {fingerprint(text.encode())[:12]}…", "good" if code < 300 else "bad")
view.say(f"{len(store)} document{'s' if len(store) != 1 else ''} stored. " + ("Same bytes, same fingerprint." if a == b else "One character is enough to make it a new document."))
```

```work Tomi, mobile
"Is upload [[idempotency|idempotent]]? I want to turn on automatic retries."
- "Yes, it never fails." >> Idempotent does not mean reliable. It means repeating is safe, even when something did fail.
+ "Yes. Same file, same document back, 200 instead of 201." >> That is all Tomi needs: retry freely, and treat both codes as success.
- "Only if you send the same filename." >> The name plays no part. The key is the content.
```
