---
title: Metering a stream that may never end
stage: Fast and cheap
file: metering.py
gives: Every streamed answer is paid for once, also when the reader leaves
prod: If a user leaves halfway through, the provider may keep writing and keep charging you. It depends on the provider and on how you close the connection. Close it yourself, and compare your numbers with their invoice each month.
deep: cost-and-latency#Making it feel faster | python-and-services#Streaming to a browser
---
People do not like to wait ten seconds for an answer. But if the first word appears after half a second, they start reading. So chat products send the answer in pieces, as [[sse|server-sent events]]. Each event is a line that begins with `data:`, followed by an empty line:

```python
import json

def frame(data):
    return f"data: {json.dumps(data)}\n\n"

print(repr(frame({"text": "Hello"})))
```

```output
'data: {"text": "Hello"}\n\n'
```

The **two** line breaks are important. One ends the line, and the second ends the event. With only one, the browser collects everything and shows nothing until the end.

## Three ways to end

For the gateway, this turns the end of a request upside down. How many tokens were used is only in the **last** piece. And now there are three endings:

1. The answer is complete.
2. The provider breaks off in the middle.
3. The reader closes the page.

In all three cases it has to be paid for exactly once. The third is the surprising one. The function that sends the pieces is a **generator**, a function with `yield`. If nobody wants any more pieces, it simply stops at the `yield`, and the code after it never runs. Except for `finally`:

```python
def pieces():
    try:
        yield "Hello"
        yield "world"
        print("this line is never reached")
    finally:
        print("settle the bill")

g = pieces()
print(next(g))
g.close()
```

```output
Hello
settle the bill
```

`close()` is what happens when the reader leaves.

## If the numbers never came

Without the last piece, you have to estimate: the `size` of the request going in, and the characters sent so far divided by 4, plus 1, coming out.

```predict
Q: The provider breaks off after 200 words. Can you still send the status 502?
- Yes, as with every error >> The status goes out first, before the first word.
+ No, the 200 is long gone >> You can only report the problem **inside** the stream, as an event of its own. Clients that do not look for it take half an answer for a whole one.
- Yes, if you are quick >> What has been sent cannot be taken back.
```

```build
=== task
`pieces` gives `("text", word)`, and at the end `("usage", input, output)`. Complete `frames`:

1. `frame` ends with an empty line.
2. For each text, send `{"text": ...}`, and count the characters. Remember the usage.
3. At the end, send `data: [DONE]\n\n`.
4. After a `ProviderFault`, send `{"error": {"code": "stream_broken"}}`, and no `[DONE]`.
5. In **every** case, call `finish(cost, tokens)` exactly once, in `finally`. Without usage, estimate as described.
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

## What you have now

Every streamed answer is paid for once, even if the reader leaves. Note that the provider may go on writing, and charging, after a reader has left. Close the connection to it, and compare your numbers with its invoice every month.

What is still missing is the beginning of the stream: choosing the provider.
