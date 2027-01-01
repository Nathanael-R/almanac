---
title: Decode tokens, and stream them safely
stage: The parts that do the work
file: decoder.py
gives: Numbers back into text, piece by piece, without a � on the screen
prod: If you've seen a chat app flash a broken emoji for a moment, this is why. The server sent half a character. Good libraries hold on to the incomplete bytes until the rest arrives.
deep: tokens#Special tokens | ai-ux#Streaming, properly
---
The model's answer arrives as token numbers. To show it, you turn them back into text. That has an easy part and a surprising one.

## The easy part: what does each number stand for?

You build a table, the vocabulary, that gives the bytes for every number. The numbers 0 to 255 are single bytes. A merged number is the bytes of its two halves, one after the other:

```python
vocab = {97: b"a", 98: b"b", 99: b"c"}
vocab[256] = vocab[97] + vocab[98]
vocab[257] = vocab[256] + vocab[99]
print(vocab[257])
```

```output
b'abc'
```

The `b` in front of the quotes marks bytes instead of a string. If you go through the rules in the order they were learned, both halves are always known already.

One trap: `bytes([5])` is one byte with the value 5, but `bytes(5)` is five zero bytes.

## The surprising part: streaming

Chat apps show an answer while it is being written. This is called **[[streaming]]**: each token goes to the screen as soon as it arrives. But a token may contain only a part of a character. The 👋 has four bytes, and they can be spread over several tokens. If you decode each token on its own, the user sees `�` for a moment.

The cure is to wait. You keep bytes in a **buffer** until they form complete characters:

```python
waiting = b""
for new in [b"o", b"\xf0\x9f", b"\x91\x8b"]:
    waiting += new
    try:
        print("show:", waiting.decode("utf-8"))
        waiting = b""
    except UnicodeDecodeError:
        print("incomplete, keep waiting")
```

```output
show: o
incomplete, keep waiting
show: 👋
```

## yield hands out results one at a time

`return` ends a function. `yield` hands over one value, pauses, and continues at the same place when the next value is wanted. A function with `yield` is called a **generator**, and you use it in a `for` loop:

```python
def countdown(n):
    while n > 0:
        yield n
        n = n - 1

for number in countdown(3):
    print(number)
```

```output
3
2
1
```

This fits streaming exactly: you give out each piece of text as soon as it is ready.

```predict
Q: The answer ends, but the buffer still holds two bytes of an unfinished emoji. What should the program do?
- Drop them silently >> Then nobody notices that something was cut off, for example by a length limit.
+ Decode them with `errors="replace"`, so a � is shown at the very end >> Nothing more will come, so waiting is pointless. Here the sign is honest: a character really is missing.
- Keep waiting >> The stream is over. The program would wait for ever, or lose the bytes.
```

```build
=== task
- `build_vocab(rules)` returns the bytes for every number. The single bytes are there, the merged numbers are missing.
- `stream_text(ids, vocab)` yields text for the tokens one after another. Keep a buffer: add the bytes of each token, try to decode, and yield only when it works. If bytes are left at the end, yield them with `errors="replace"`.

In the loop, `continue` jumps straight to the next token.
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

## What you have now

The circle is closed: text → bytes → tokens → bytes → text, and it even works one token at a time. If you ever see a chat app flash a broken emoji, you know what its programmers forgot.

So far you have tokenized plain text. A chat is more than that, because the model must also know **who** said what.

```play Stream it
text words = Hi 👋 ça va? :: The answer to stream
===
from decoder import build_vocab, stream_text
import view
parts = list(stream_text(list(words.encode()), build_vocab({})))
view.tokens(parts, "What the reader sees, piece by piece")
view.say("A broken character reached the screen." if any("\ufffd" in p for p in parts) else "Every piece is whole.", "bad" if any("\ufffd" in p for p in parts) else "good")
```
