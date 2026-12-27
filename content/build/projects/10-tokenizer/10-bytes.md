---
title: Turn text into numbers
stage: The parts that do the work
file: textbytes.py
gives: Any text in any language, as numbers from 0 to 255
prod: GPT, Llama and most open models start from bytes, so they can read any text you give them. Older models like BERT had a fixed word list. Anything too unusual was replaced with `[UNK]`, and the model never found out what you had typed.
deep: tokens#Text goes in as numbers
---
**What is a [[tokenizer]]?** The program that stands in front of a language model. The model can only do arithmetic, so something has to turn your text into numbers, and turn the model's numbers back into text.

Computers already store text as numbers. [[utf-8]] writes every character as one to four **bytes**, each from 0 to 255. That is our starting alphabet.

```predict
Q: How many bytes is `é`? And 👋?
- 1 and 1 >> Only the 128 characters of plain English fit in one byte.
+ 2 and 4 >> That is one reason why text in some languages costs more than the same text in English.
- 1 and 2 >> `len("é")` counts characters. The computer stores bytes.
```

```build
=== task
Write both directions. `to_bytes` gives a list of numbers. `from_bytes` gives the text back, and must never crash, even when a character was cut in half.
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

```play See the bytes
text words = Café 👋 :: Your text
===
from textbytes import to_bytes
import view
view.tokens(to_bytes(words))
view.figures([("Characters", len(words)), ("Bytes", len(to_bytes(words)))])
```
