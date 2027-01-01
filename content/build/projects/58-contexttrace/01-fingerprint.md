---
title: Accept a file only once
stage: Take in a document
file: uploads.py
node: upload
gives: Uploading the same file twice is harmless
prod: Payment APIs, webhooks and message queues all do this. In an existing codebase, look for an `Idempotency-Key` header or a unique constraint on a hash column.
deep: python-and-services#Validate at the edges | python-and-services#One failure among many
repo: main.py
probe: status_code=409 :: Your endpoint answers a repeat with `409`. That works, but every client now needs a special case for it.
---
Somebody on a train uploads the handbook with their phone. The upload works, but in a tunnel the reply gets lost. The app does not know that it worked, so it sends the file again. What should your server do?

If it stores the file a second time, every search will find each paragraph twice. If it reports an error, the person sees "Upload failed", although everything is fine. The best answer is: "Thank you, I have it," the same as the first time.

An action you may repeat without changing the result is called [[idempotency|idempotent]]. You will need this idea again and again in this project, because networks lose replies every day.

## How do you recognise the same file?

Not by its name. `handbook.txt` can be called `final_v2.txt` tomorrow. The content decides. A [[hash]] turns any content into a short fingerprint. The same content always gives the same one, and the smallest change gives a completely different one:

```python
import hashlib

for content in [b"25 days of leave", b"25 days of leave", b"26 days of leave"]:
    print(hashlib.sha256(content).hexdigest()[:20])
```

```output
0f3d461acaaa938c1579
0f3d461acaaa938c1579
c97a0e737d5aa9cd739b
```

So the server keeps a dictionary from fingerprint to document, and looks there first.

## What the numbers in the reply mean

A web server answers with a [[status-code]]. Programs act according to it, so it has to be right:

| Code | Meaning | Here |
|---|---|---|
| 200 | fine, nothing new | we already have this file |
| 201 | fine, something was created | a new file |
| 415 | I cannot work with this type | not a `.txt` file |
| 422 | the type is right, the content is not | the text cannot be read |

To find out whether bytes are readable text, try it. [[utf-8]] is the usual way to store text:

```python
for content in [b"hello", b"\xff\xfe\x00"]:
    try:
        print(content.decode("utf-8"))
    except UnicodeDecodeError:
        print("not readable text")
```

```output
hello
not readable text
```

```predict
Q: The server recognises the file and replies "409 Conflict: already exists". What does the person on the train see?
- The handbook, as normal >> A code that begins with 4 means "your request was wrong", and the app treats it that way.
+ An error, although the upload worked >> The first attempt succeeded, and nobody told them. The server is right, and the person is confused.
- Two copies of the handbook >> No, the file was recognised. The data is fine, only the message is wrong.
```

```build
=== task
`accept_upload` returns a pair: the status code and the document. The check of the file name is finished. Add what is missing:

1. If the bytes are not readable UTF-8 text, return `422`.
2. If the fingerprint is already in `store`, return `200` and **the same** document.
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

## What you have now

A front door that you can knock on twice. Payment services work in exactly the same way, so that nobody is charged twice.

Notice the status `pending`: the file has been accepted, but not processed yet. That will happen in the background, in lesson 12. First, there is a problem with storing it.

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
