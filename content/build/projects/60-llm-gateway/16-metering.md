---
title: Meter a stream that may never end
stage: Fast and cheap
file: metering.py
gives: Every streamed answer is paid for once, also when the reader leaves
prod: If a user leaves halfway through, the provider may keep writing and keep charging you. It depends on the provider and on how you close the connection. Close it yourself, and compare your numbers with their invoice each month.
deep: cost-and-latency#Making it feel faster | python-and-services#Streaming to a browser
---
People wait ten seconds for a full answer, or half a second for the first word of a streamed one. So chat products stream, as [[sse|server-sent events]]: lines that start with `data:`, with an empty line after each.

For the gateway this turns the end of a request upside down. The usage only comes in the **last** piece. And there are now three ways to finish: the answer is complete, the provider breaks in the middle, or the reader closes the tab.

```build
=== task
`frames` turns pieces `("text", word)` and `("usage", input, output)` into SSE frames: `data: {"text": ...}\n\n` for each text, and `data: [DONE]\n\n` at the end. If the provider breaks (`ProviderFault`), send `data: {"error": {"code": "stream_broken"}}\n\n` and no `[DONE]`. In **every** case call `finish(spent, used)` exactly once. Without a usage piece, estimate: the size of the request going in, and the characters sent divided by 4, plus 1, coming out.
=== starter
import json
from messages import size
from prices import cost
from world import ProviderFault

def frame(data) -> str:
    return f"data: {json.dumps(data)}\n"

def frames(req, model: str, pieces, finish):
    for kind, *rest in pieces:
        if kind == "text":
            yield frame({"text": rest[0]})
        else:
            finish(cost(model, *rest), sum(rest))
    yield "data: [DONE]\n\n"
=== lines
return f"data: {json.dumps(data)}\n" :: One line break ends a line, two end an event. With only one, the browser collects everything and shows nothing until the end.
finish(cost(model, *rest), sum(rest)) :: Runs only if the last piece arrives. If the reader leaves, Python raises `GeneratorExit` at the `yield`, and everything after it is skipped. Only `finally` still runs.
=== check
Text arrives as events :: _all()[0] == 'data: {"text": "Hello "}\n\n'
The end is marked :: _all()[-1] == "data: [DONE]\n\n"
The real usage is booked :: _paid() == [(cost("alpha-large", 9, 7), 16)]
The reader leaves: the estimate is booked :: _paid(leave=1) == [(cost("alpha-large", 101, 2), 103)]
The provider breaks: the reader is told :: "stream_broken" in _all(_broken())[-1] and "[DONE]" not in "".join(_all(_broken()))
And it is booked once :: _paid(_broken()) == [(cost("alpha-large", 101, 2), 103)]
=== helpers
from messages import Request
_Q = Request("a", "smart", ({"role": "user", "content": "x" * 400},))
def _good(): yield ("text", "Hello "); yield ("text", "there"); yield ("usage", 9, 7)
def _broken(): yield ("text", "Hello "); raise ProviderFault(None, "lost")
def _all(p=None): return list(frames(_Q, "alpha-large", p or _good(), lambda *a: None))
def _paid(p=None, leave=None):
    got = []; g = frames(_Q, "alpha-large", p or _good(), lambda *a: got.append(a))
    if leave: next(g); g.close()
    else: list(g)
    return got
=== hint
Keep `sent = 0` (characters) and `usage = None`. Structure: `try:` the loop and `[DONE]`; `except ProviderFault:` the error frame; `finally:` work out `usage or (size(req), sent // 4 + 1)` and call `finish` there, and only there.
=== solution
import json
from messages import size
from prices import cost
from world import ProviderFault

def frame(data) -> str:
    return f"data: {json.dumps(data)}\n\n"

def frames(req, model: str, pieces, finish):
    sent, usage = 0, None
    try:
        for kind, *rest in pieces:
            if kind == "text":
                sent += len(rest[0])
                yield frame({"text": rest[0]})
            else:
                usage = tuple(rest)
        yield "data: [DONE]\n\n"
    except ProviderFault:
        yield frame({"error": {"code": "stream_broken"}})
    finally:
        input, output = usage or (size(req), sent // 4 + 1)
        finish(cost(model, input, output), input + output)
```

Why not send a status 502 when it breaks? The 200 went out with the first word. After that, the only way to report a problem is **inside** the stream. Clients that do not look for an `error` event will show half an answer as if it were complete.
