---
title: Decode, and stream without broken characters
stage: The parts that do the work
file: decoder.py
gives: Numbers back into text, one piece at a time, with no � on screen
prod: Broken emoji and flickering non-Latin characters are a classic bug in hand-rolled streaming servers. Production libraries solve it with an incremental decoder (or detokenizer) that buffers incomplete UTF-8 byte sequences between chunks.
deep: tokens#Special tokens | ai-ux#Streaming, properly
---
Turning token numbers back into text sounds simple enough: every number maps to a small sequence of bytes, so you just look each one up and stitch them together. When you decode a whole reply at once, that is indeed all it takes.

The catch shows up the moment you [[streaming|stream]] tokens to a screen one by one. A single character like `👋` takes four UTF-8 bytes, and a tokenizer is under no obligation to keep all four inside one token. If token one delivers the first two bytes and you decode them straight away, the user sees a broken replacement character flash on screen. Your decoder has to hold incomplete bytes back until the rest of the character arrives.

```build
=== task
`build_vocab` gives the bytes for every number. `stream_text` yields text for each token, holding back bytes until they form complete characters.
=== starter
def build_vocab(rules: dict[tuple[int, int], int]) -> dict[int, bytes]:
    vocab = {i: bytes([i]) for i in range(256)}
    return vocab

def stream_text(ids, vocab):
    for i in ids:
        yield vocab[i].decode("utf-8", errors="replace")
=== lines
bytes([i]) :: Careful: `bytes(5)` means five zero bytes. `bytes([5])` is one byte with the value 5.
return vocab :: Go through the rules in order. The two halves of a rule are always known already, because every rule was built from earlier ones.
yield vocab[i] :: Keep a `waiting` buffer. Add the new bytes, try to decode strictly. If that raises `UnicodeDecodeError`, the character is incomplete: yield nothing and wait for the next token.
=== check
Rules become bytes :: build_vocab({(97, 98): 256, (256, 99): 257})[257] == b"abc"
Streams plain text :: "".join(stream_text([72, 105], build_vocab({}))) == "Hi"
Never shows half a character :: all("\ufffd" not in t for t in stream_text(list("👋".encode()), build_vocab({})))
The whole emoji arrives :: "".join(stream_text(list("ok 👋".encode()), build_vocab({}))) == "ok 👋"
=== hint
`for (a, b), new in rules.items(): vocab[new] = vocab[a] + vocab[b]`. In the stream: `waiting += vocab[i]`, then `try: text = waiting.decode()`, `except UnicodeDecodeError: continue`.
=== solution
def build_vocab(rules: dict[tuple[int, int], int]) -> dict[int, bytes]:
    vocab = {i: bytes([i]) for i in range(256)}
    for (a, b), new in rules.items():
        vocab[new] = vocab[a] + vocab[b]
    return vocab

def stream_text(ids, vocab):
    waiting = b""
    for i in ids:
        waiting += vocab[i]
        try:
            text = waiting.decode("utf-8")
        except UnicodeDecodeError:
            continue
        waiting = b""
        yield text
    if waiting:
        yield waiting.decode("utf-8", errors="replace")
```

```play Stream it
text words = Hi 👋 ça va? :: The answer to stream
===
from decoder import build_vocab, stream_text
import view
parts = list(stream_text(list(words.encode()), build_vocab({})))
view.tokens(parts, "What the reader sees, piece by piece")
view.say("A broken character reached the screen." if any("\ufffd" in p for p in parts) else "Every piece is whole.", "bad" if any("\ufffd" in p for p in parts) else "good")
```
