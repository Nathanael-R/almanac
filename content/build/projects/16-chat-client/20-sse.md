---
title: Read a stream
stage: The parts that do the work
file: sse.py
gives: Words on screen after half a second instead of ten
prod: This format is called [[sse]], and the header is `text/event-stream`. If streaming works on your laptop but arrives all at once in production, a proxy in between is probably holding the text back.
deep: model-apis#Stream anything a person waits for | cost-and-latency#Making it feel faster
---
A long answer takes ten seconds to write. [[streaming]] shows it while it is being written. The total time is the same. The [[ttft|time to first token]] is what people feel.

On the wire it is plain text. Lines starting with `data:` carry JSON, lines starting with `:` are comments that keep the connection open.

```build
=== task
Yield each piece of text as it arrives. If the stream ends without a `stop` event, raise `ConnectionError`. If it stopped because of `max_tokens`, raise `ValueError` at the end.
=== starter
import json

def read_stream(lines):
    for line in lines:
        event = json.loads(line)
        yield event["text"]
=== lines
json.loads(line) :: Only lines that begin with `data: ` contain JSON. Skip the rest. A provider may add new line types at any time, so ignore what you do not know instead of crashing.
yield event["text"] :: `yield` hands over one piece and pauses here. The caller can show it before the next one exists. Look at `event["type"]` first: a stop event has no text.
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
