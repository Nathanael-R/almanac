---
title: Find the JSON in a model's reply
stage: The parts that do the work
file: parsing.py
gives: Usable data, whatever the model wraps around it
prod: If your provider has [[structured-output]], use it. It makes sure the reply is valid JSON that fits your schema. You'll still want a parser like this one for models that don't support it.
deep: structured-output#Four levels of certainty | structured-output#How constrained output works
---
You ask a model for the data of an invoice as JSON, and nothing else. Models like to be friendly, so this is what comes back:

```python
from invoices import INVOICES, model

document = INVOICES[0][0]
print(document)
print("-----")
for line in model(document).split("\n"):
    print(repr(line))
```

```output
Acme Ltd
Invoice 1042, 3 March 2026
2 x Desk lamp at 40.00
Shipping 12.50
Total 92.50 EUR
-----
'Here is the data you asked for:'
'```json'
'{"supplier": "Acme Ltd", "number": "1042", "date": "3 March 2026", "total": 92.5, "currency": "EUR"}'
'```'
```

(`repr` shows each line with its quotes.) The data is there, but a sentence and a code fence, the three backticks, surround it. `json.loads` expects a text that is JSON from the first character to the last, so it fails:

```python
import json

try:
    json.loads('Sure! {"total": 92.5}')
except json.JSONDecodeError as e:
    print("Error:", e)
```

```output
Error: Expecting value: line 1 column 1 (char 0)
```

## Why cutting at the brackets is not enough

You could take everything from the first `{` to the last `}`. That works until the text contains other brackets:

- `Use {curly} like this: {"a": 1}` has a bracket too early.
- `{"note": "a } inside"}` has one inside a value.

The JSON reader knows these rules already. Let it do the work. `raw_decode` starts at a position you choose, reads **one** complete value, and ignores what follows. It returns the value and the position where it ended:

```python
import json

text = 'Sure! {"note": "a } inside"} Anything else?'
start = text.index("{")
print(json.JSONDecoder().raw_decode(text, start))
```

```output
({'note': 'a } inside'}, 28)
```

If there is no valid JSON at that position, it raises a `JSONDecodeError`. Then you simply try the next `{`.

```predict
Q: The reply was cut off by the length limit: `{"supplier": "Acme", "total":`. What should your function do?
- Add what is missing and return the rest >> You do not know what is missing. Perhaps it was the total.
+ Raise an error, because no complete object was found >> An incomplete record must not look like a complete one. The caller can then ask again.
- Return an empty dictionary >> That would look like an invoice without any data.
```

```build
=== task
`parse(reply)` returns the first complete JSON object in the text as a dictionary.

1. Go through the text with `enumerate` and look for `{`.
2. At each one, try `raw_decode`. If it works, return the value. If it raises `json.JSONDecodeError`, go on to the next.
3. If none works, raise `ValueError`.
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

## What you have now

You get data out of nearly any reply. If your provider offers [[structured-output]], use it, because then the reply is always valid JSON. You will still need a function like this for models that do not have it.

You have a dictionary now. But is what it says true?
