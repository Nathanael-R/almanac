---
title: Start speaking after the first sentence
stage: The parts that do the work
file: sentences.py
gives: Speech that starts early and still sounds natural
prod: A [[text-to-speech|TTS]] engine needs whole clauses or sentences to get pitch and rhythm right, so streaming word by word sounds robotic while waiting for the full reply feels painfully slow. Production voice apps often flush a short first clause quickly to cut dead air, then stream full sentences after.
deep: model-apis#Stream anything a person waits for | ai-ux#Streaming, properly
---
When a language model streams a reply, tokens trickle out in ragged fragments like `"Your"`, `" appoint"`, `"ment is"`. Handing tiny fragments straight to a voice synthesizer produces choppy, unnatural speech, yet waiting until the entire paragraph finishes before speaking leaves the caller staring at dead silence for seconds.

The sweet spot is a streaming sentence buffer. As chunks arrive, you accumulate them and yield each complete sentence the moment you see `.`, `!`, or `?` followed by whitespace, never waiting for the stream to end. Waiting for that trailing space also avoids a classic audio glitch: splitting `"It costs 3.50 euros."` right on the decimal point into `"It costs 3"` and `"50 euros."`.

```build
=== task
Read pieces of text and yield whole sentences as soon as they are complete: they end with `.`, `!` or `?` **followed by a space**. Yield what is left at the end. Never yield empty text.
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
