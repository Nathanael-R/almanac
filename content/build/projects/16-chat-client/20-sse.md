---
title: Stream the answer while it is being written
stage: The parts that do the work
file: sse.py
gives: Words on the screen after half a second instead of ten
prod: This format is called [[sse]], and the header is `text/event-stream`. If streaming works on your laptop but arrives all at once in production, a proxy in between is probably holding the text back.
deep: model-apis#Stream anything a person waits for | cost-and-latency#Making it feel faster
---
A model writes one token after another. A long answer may take ten seconds. If you wait for the end, the user stares at an empty screen for ten seconds. If you show each piece as it arrives, they begin to read after half a second. The total time is the same, but it feels completely different. This is [[streaming]], and the wait until the first word is called [[ttft|time to first token]].

## What arrives

The provider keeps the connection open and sends lines of text. This format is called [[sse|server-sent events]]:

```python
from fake_api import stream_lines

for line in stream_lines("Hello from the model"):
    print(repr(line))
```

```output
'event: message_start'
'data: {"type": "start"}'
''
'event: delta'
'data: {"type": "delta", "text": "Hello"}'
''
'event: delta'
'data: {"type": "delta", "text": " from"}'
''
'event: delta'
'data: {"type": "delta", "text": " the "}'
''
': keep-alive'
''
'event: delta'
'data: {"type": "delta", "text": "model"}'
''
'event: message_stop'
'data: {"type": "stop", "reason": "end_turn"}'
''
```

(`repr` shows a string with its quotes, so that you can see empty lines.)

- Lines that begin with `data: ` carry an **event**, written as JSON.
- An event of type `delta` contains the next piece of text.
- An event of type `stop` says that the answer is over, and why.
- Lines beginning with `:` are comments. They keep the connection alive, and you ignore them.

Skip whatever you do not recognise. Providers add new kinds of lines, and your program should not break because of that.

## Taking a line apart

```python
import json

line = 'data: {"type": "delta", "text": "Hello"}'
event = json.loads(line[6:])
print(event["type"], "|", event["text"])
```

```output
delta | Hello
```

`line[6:]` cuts off `data: `, which is six characters long including the space. `json.loads` turns the rest into a dictionary.

## How do you know that it is complete?

Two endings look alike on the screen, because the text simply stops:

- The connection broke, and the `stop` event never came.
- The event came, but its reason is `max_tokens`: the answer hit the length limit and is cut off.

In both cases the user has an incomplete answer. So the reader must check the end and report it with an error.

```predict
Q: The connection breaks after half of the answer. The loop over the lines ends normally. What tells you that something is missing?
- The text ends without a full stop >> Many complete answers do too, for example lists and code.
+ No `stop` event has arrived >> A complete stream says that it is complete. If that is missing, you do not have the whole answer.
- Python raises an error by itself >> From Python's point of view there are simply no more lines.
```

```build
=== task
`read_stream(lines)` yields each piece of text as soon as it arrives.

1. Skip every line that does not begin with `data: `.
2. For a `delta` event, yield its text. For a `stop` event, remember its `reason`.
3. After the loop: without any reason, raise `ConnectionError`. With the reason `max_tokens`, raise `ValueError`.
=== starter
import json

def read_stream(lines):
    for line in lines:
        event = json.loads(line)
        yield event["text"]
=== lines
json.loads(line) :: Only what comes after `data: ` is JSON. Skip all other lines first.
yield event["text"] :: Look at `event["type"]` before this. A stop event has no text.
=== check
Collects the text :: "".join(read_stream(stream_lines("Hello from the model"))) == "Hello from the model" :: `if not line.startswith("data: "): continue`
Notices a cut connection :: _raises(list(stream_lines("Hello there"))[:-3], ConnectionError) :: Remember whether you saw a `stop` event. After the loop, complain if not.
Notices a cut answer :: _raises(stream_lines("Hello", "max_tokens"), ValueError)
=== helpers
from fake_api import stream_lines
def _raises(lines, kind):
    try: list(read_stream(lines))
    except kind: return True
    return False
=== hint
Keep `reason = None`. On a stop event set it. After the loop: `if reason is None: raise ConnectionError(...)`.
=== solution
import json

def read_stream(lines):
    reason = None
    for line in lines:
        if not line.startswith("data: "):
            continue
        event = json.loads(line[6:])
        if event["type"] == "delta":
            yield event["text"]
        elif event["type"] == "stop":
            reason = event["reason"]
    if reason is None:
        raise ConnectionError("The stream ended early")
    if reason == "max_tokens":
        raise ValueError("The answer was cut off at the token limit")
```

## What you have now

Now the answer appears while it is being written, and your program notices if it isn't complete. Perhaps that works on your laptop, but on the real server everything arrives in one piece. Then look for another server in between that collects the text first.

A broken connection now raises an error. Next: what should your program do with errors?

```play What arrives, and what is shown
select ending = normal, connection lost, token limit :: How the stream ends
===
from sse import read_stream
from fake_api import stream_lines
import view
raw = list(stream_lines("Your order shipped on Monday.", "max_tokens" if ending == "token limit" else "end_turn"))
if ending == "connection lost": raw = raw[:-6]
view.chunks([l for l in raw if l][:7] + ["…"], "On the wire")
got = []
try:
    for t in read_stream(raw): got.append(t)
    view.message("On screen", "".join(got), "good")
except Exception as e:
    view.message("On screen", "".join(got) + " …"); view.say(f"{type(e).__name__}: {e}", "bad")
```
