---
title: Turn text into bytes
stage: The parts that do the work
file: textbytes.py
gives: Any text in any language, as numbers from 0 to 255
prod: GPT, Llama and most open models start from bytes, so they can read any text you give them. Older models like BERT had a fixed word list. Anything too unusual was replaced with `[UNK]`, and the model never found out what you had typed.
deep: tokens#Text goes in as numbers
---
A language model is a very large calculation. It can add and multiply numbers, but it cannot do anything with the letter "a". So something has to stand in front of the model and turn text into numbers, and turn the model's numbers back into text. That program is the **[[tokenizer]]**, and you will build one.

## Characters already have numbers

Computers store everything as numbers, text included. The most common way to do it is [[utf-8]]. It writes each character as one to four **bytes**, and a byte is a number from 0 to 255.

```python
print(list("Hi".encode("utf-8")))
print(list("é".encode("utf-8")))
print(len("👋"), "character,", len("👋".encode("utf-8")), "bytes")
```

```output
[72, 105]
[195, 169]
1 character, 4 bytes
```

- `.encode("utf-8")` turns a string into bytes, and `list(...)` shows them as numbers.
- `H` is 72 and `i` is 105. Plain English letters need one byte each.
- `é` needs two and the emoji needs four. One character is not always one byte.

Bytes make a good starting alphabet for a model. There are only 256 of them, and together they can write any text in any language, so nothing is ever "unknown".

## The way back can fail

`.decode("utf-8")` turns bytes into text again. That works only if all bytes of a character are there:

```python
wave = "👋".encode("utf-8")
print(wave.decode("utf-8"))
try:
    wave[:2].decode("utf-8")
except UnicodeDecodeError:
    print("half an emoji cannot be decoded")
print(wave[:2].decode("utf-8", errors="replace"))
```

```output
👋
half an emoji cannot be decoded
�
```

With `errors="replace"` Python puts the sign `�` where it cannot read the bytes, and goes on. This matters because a model writes its answer in small pieces, and a piece may well end in the middle of a character.

```predict
Q: How many bytes are `é` and 👋 in UTF-8?
- 1 and 1 >> Only the 128 characters of plain English fit in one byte.
+ 2 and 4 >> This is one reason why the same text can cost more in some languages than in English.
- 1 and 2 >> `len("é")` counts characters. The computer stores bytes.
```

```build
=== task
Write both directions.

- `to_bytes(text)` returns the bytes of the text as a list of numbers. The code uses `ord`, which gives a different kind of number.
- `from_bytes(ids)` turns such a list back into text. It must never crash, not even when a character was cut in half.
=== starter
def to_bytes(text: str) -> list[int]:
    return [ord(c) for c in text]

def from_bytes(ids: list[int]) -> str:
    return bytes(ids).decode("utf-8")
=== lines
ord(c) :: `ord` gives a character's number in Unicode, which goes up to 1,114,111. A model with that many inputs would be mostly unused. `text.encode("utf-8")` never leaves 0 to 255.
.decode("utf-8") :: A model produces one token at a time, and a token may end in the middle of an emoji. `errors="replace"` shows � instead of crashing. You have seen that symbol in chat apps while an answer was streaming.
=== check
Plain letters :: to_bytes("Hi") == [72, 105]
An accent takes two :: len(to_bytes("é")) == 2 :: `list(text.encode("utf-8"))`
There and back :: from_bytes(to_bytes("naïve 👋")) == "naïve 👋"
Half an emoji does not crash :: "\ufffd" in from_bytes(to_bytes("👋")[:2]) :: `.decode("utf-8", errors="replace")`
=== hint
`"text".encode("utf-8")` gives a `bytes` object, and `list()` of that gives the numbers.
=== solution
def to_bytes(text: str) -> list[int]:
    return list(text.encode("utf-8"))

def from_bytes(ids: list[int]) -> str:
    return bytes(ids).decode("utf-8", errors="replace")
```

## What you have now

You can turn any text into numbers from 0 to 255 and back. A model could work with this directly. The drawback is length: a page of 3,000 letters becomes at least 3,000 numbers, and every number costs time and money. The next lesson makes the list shorter.

```play See the bytes
text words = Café 👋 :: Your text
===
from textbytes import to_bytes
import view
view.tokens(to_bytes(words))
view.figures([("Characters", len(words)), ("Bytes", len(to_bytes(words)))])
```
