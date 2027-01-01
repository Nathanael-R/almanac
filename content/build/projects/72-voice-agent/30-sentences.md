---
title: Speak after the first sentence
stage: The parts that do the work
file: sentences.py
gives: Speech that starts early and still sounds natural
prod: A [[text-to-speech|TTS]] engine needs a whole phrase to sound natural. One word at a time sounds robotic, but waiting for the full reply leaves a long silence. Many apps speak a short first phrase quickly, then carry on sentence by sentence.
deep: model-apis#Stream anything a person waits for | ai-ux#Streaming, properly
---
A language model writes its answer in small pieces: `"Your"`, `" appoint"`, `"ment is"`. When should the voice begin?

- **At every piece**: "Your appoint" sounds chopped. A voice needs a whole sentence to know how to stress it.
- **At the end**: it sounds good, but the caller waits for seconds.

In between is the solution: collect pieces until a **sentence** is complete, speak it, and go on collecting.

## Give away something before you are finished

A normal function returns its result when everything is ready. With `yield`, it hands over one result, pauses, and goes on when the next one is wanted. This is called a **generator**:

```python
def cook():
    for dish in ["soup", "rice"]:
        print("  cooking", dish)
        yield dish

for dish in cook():
    print("eating", dish)
```

```output
  cooking soup
eating soup
  cooking rice
eating rice
```

The soup is eaten before the rice is cooked. That is just what you need here: the first sentence is spoken while the model is still writing the second.

## Where does a sentence end?

At a full stop? Look at this:

```python
import re

text = "It costs 3.50 euros. OK?"
print(text.split("."))
print(re.split(r"(?<=[.!?])\s", text))
```

```output
['It costs 3', '50 euros', ' OK?']
['It costs 3.50 euros.', 'OK?']
```

The price has a dot too. So a sentence ends only where a **space** follows. The pattern `(?<=[.!?])\s` means: a space with one of these signs in front of it.

This has a consequence. After "It costs 3." you do not know yet whether the sentence is finished. You have to wait for the next piece.

```predict
Q: The model has written "Your table is booked." and nothing comes after it. When does your generator hand over this sentence?
- At once, since there is a full stop >> The rule says that a space must follow. There is none.
+ At the end, when it is certain that nothing else comes >> So after the loop, hand over what is left in the buffer. If you forget it, the last sentence is never spoken.
- Never >> Only if you forget the rest after the loop.
```

```build
=== task
`sentences` waits for the whole text, and then cuts at every dot. Rewrite it:

1. Keep a `buffer`, and add each piece to it.
2. As long as there is a finished sentence in it (a `.`, `!` or `?`, followed by a space), hand it over with `yield`, and remove it from the buffer.
3. After the loop, hand over what is left, unless it is empty.
=== starter
import re

def sentences(pieces):
    text = "".join(pieces)
    for s in text.split("."):
        yield s
=== lines
"".join(pieces) :: Waits for the entire answer, which is exactly what we want to avoid. Keep a `buffer`, add a piece, look for a finished sentence, give it away.
text.split(".") :: "It costs 3.50 euros" becomes "It costs 3" and "50 euros". A full stop ends a sentence only if a space follows. That is why you must wait for the **next** character.
=== check
Whole sentences :: list(sentences(["Hel", "lo. How are", " you? Fine"])) == ["Hello.", "How are you?", "Fine"]
Prices stay whole :: list(sentences(["It costs 3", ".", "50 euros. ", "OK"])) == ["It costs 3.50 euros.", "OK"]
Does not wait for the end :: _early() == 2
Nothing gives nothing :: list(sentences([])) == [] and list(sentences([" "])) == []
=== helpers
def _early():
    n = [0]
    def src():
        for p in ["Hello.", " How", " are", " you?"]: n[0] += 1; yield p
    next(sentences(src())); return n[0]
=== hint
`while m := re.search(r"(?<=[.!?])\s", buffer): yield buffer[:m.start()].strip()`, then `buffer = buffer[m.end():]`.
=== solution
import re

def sentences(pieces):
    buffer = ""
    for p in pieces:
        buffer += p
        while m := re.search(r"(?<=[.!?])\s", buffer):
            if buffer[:m.start()].strip():
                yield buffer[:m.start()].strip()
            buffer = buffer[m.end():]
    if buffer.strip():
        yield buffer.strip()
```

## What you have now

A voice that begins after the first sentence, and leaves prices whole. The same few lines are useful wherever something should be processed while it is still being created.

The agent is speaking now. And the caller says: "No, wait!"
