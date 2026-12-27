---
title: Get the data out of the talk
stage: The parts that do the work
file: parsing.py
gives: Usable data, whatever the model wraps around it
prod: When [[structured-output]] is available, the provider constrains decoding so the reply is guaranteed valid JSON matching your schema. Always prefer it when supported, and keep a defensive parser like this for models or endpoints that do not offer it.
deep: structured-output#Four levels of certainty | structured-output#How constrained output works
---
You write a crystal-clear prompt asking the model to return plain JSON, and nothing else. Because chat models are trained to be helpful conversationalists, it replies with *"Sure! Here is the data you asked for:"*, wraps the object inside a Markdown code fence, and adds *"Let me know if you need anything else!"* at the bottom. Hand that string straight to `json.loads` and your pipeline crashes on the very first character.

Pulling the JSON out reliably takes a touch more care than slicing from the first `{` to the last `}`. A chatty preamble might mention `{curly}` braces, or a field value inside the JSON might contain a literal `}`. Walking through `{` positions with Python's `JSONDecoder.raw_decode` lets the real JSON parser find where the first valid object ends and ignore all the chatter around it.

```build
=== task
Return the first complete JSON object in the text as a dictionary. Raise `ValueError` if there is none.
=== starter
import json

def parse(reply: str) -> dict:
    return json.loads(reply)
=== lines
json.loads(reply) :: It wants the whole text to be JSON. `json.JSONDecoder().raw_decode(text, start)` reads one value from a position and ignores what follows. Counting braces by hand fails on `{"note": "use }"}`.
=== check
Plain JSON :: parse('{"a": 1}') == {"a": 1}
With talk and a fence :: parse('Sure!\n```json\n{"a": 1}\n```\nAnything else?') == {"a": 1}
A brace inside a text :: parse('x {"a": "}"} y') == {"a": "}"}
A stray brace before it :: parse('use {curly} like {"a": 1}') == {"a": 1} :: Try every `{` until one works.
Nothing there :: _raises("I cannot read this.")
Cut off in the middle :: _raises('{"a": 1, "b":')
=== helpers
def _raises(t):
    try: parse(t)
    except ValueError: return True
    return False
=== hint
Loop over the positions of `{`. In the loop, `try: value, _ = decoder.raw_decode(reply, i)`, `except json.JSONDecodeError: continue`.
=== solution
import json

def parse(reply: str) -> dict:
    decoder = json.JSONDecoder()
    for i, c in enumerate(reply):
        if c != "{":
            continue
        try:
            return decoder.raw_decode(reply, i)[0]
        except json.JSONDecodeError:
            continue
    raise ValueError("No JSON object in the reply")
```
