---
title: Call a real model, and check how it ended
stage: Fit for a server
file: provider.py
gives: One function for all model calls, for the real API and for tests
prod: Most AI codebases have a file like this. When you switch models, or a limit changes, or the API adds a new way to stop, this should be the only file you touch.
deep: model-apis#The shape of a request | model-apis#Every way a reply can end
---
Until now, functions have pretended to be models. Here is the real call. The package `anthropic` gives you a client, and you tell it four things: which model, the rules ([[system-prompt]]), the messages, and how long the answer may be at most.

For this project, `FakeClient` has exactly the same shape. So look at what comes back:

```python
from world import FakeClient

reply = FakeClient().beta.messages.create(model="stand-in", max_tokens=100,
    system="Be brief.", messages=[{"role": "user", "content": "How do I ask for vacation?"}])
print("ended:", reply.stop_reason)
for block in reply.content:
    print(block.type, "|", getattr(block, "text", ""))
print("tokens:", reply.usage.input_tokens, "+", reply.usage.output_tokens)
```

```output
ended: end_turn
thinking |
text | Ask for vacation in the HR portal, two weeks ahead.
tokens: 14 + 12
```

An answer is not simply a text. It consists of **blocks**, and the first one here is not even a text, but the model's thinking. So never take `content[0]`. Collect all the blocks of type `text`.

## How did it end?

Even more important is the [[stop-reason]]:

| `stop_reason` | What it means |
|---|---|
| `end_turn` | finished |
| `max_tokens` | cut off, because the limit was reached |
| `refusal` | the model declined |

In all three cases, the server answers with 200, "everything all right". Only this field shows you whether you can use the text.

```predict
Q: `stop_reason` is `max_tokens`. What do you have in your hands?
- A complete answer that is a bit long >> Then it would say `end_turn`.
+ An answer that stops in the middle, perhaps of a sentence or a number >> Never store it as if it were complete. "The dose is 10" may have been "The dose is 100".
- An error, so there is no text >> There is text. That is what makes it dangerous.
```

## The client comes from outside

`Claude(client, ...)` does not create the client itself. You hand it over. So in a test it can be the stand-in, and in production the real one, and the class does not notice. This is called **dependency injection**, a big word for a parameter:

```python
class Greeter:
    def __init__(self, client):
        self.client = client
    def greet(self):
        return self.client("hello")

print(Greeter(str.upper).greet(), Greeter(str.title).greet())
```

```output
HELLO Hello
```

```build
=== task
In `ask`, two things are too trusting:

1. It takes the first block. Join the `text` of all blocks whose `type` is `"text"`.
2. It always says `"ok": True`. That is only right if `stop_reason` is `"end_turn"`.
=== starter
ENDED = {"end_turn": "", "max_tokens": "cut off", "refusal": "declined"}

class Claude:
    def __init__(self, client, model: str, max_tokens: int = 1024):
        self.client, self.model, self.max_tokens = client, model, max_tokens

    def ask(self, system: str, question: str) -> dict:
        reply = self.client.beta.messages.create(
            model=self.model,
            max_tokens=self.max_tokens,
            system=system,
            messages=[{"role": "user", "content": question}],
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        text = reply.content[0].text
        return {"ok": True, "text": text,
                "why": ENDED.get(reply.stop_reason, str(reply.stop_reason)),
                "tokens": reply.usage.input_tokens + reply.usage.output_tokens}

def make_client(config):
    """The real client, or the stand-in when no model is set."""
    if config.model == "stand-in":
        from world import FakeClient
        return FakeClient()
    import anthropic
    return anthropic.Anthropic(api_key=config.api_key, timeout=config.timeout, max_retries=2)
=== lines
text = reply.content[0].text :: The first block may be a thinking block, and after a refusal there may be none at all. Go through all blocks and take the texts.
"ok": True :: Status 200 only means that the server answered. Whether you can use it is in `stop_reason`.
=== check
Answers :: Claude(FakeClient(), "stand-in").ask("Be brief.", "How do I ask for vacation?")["text"].startswith("Ask for vacation") :: take only blocks with `type == "text"`
Sends the limit and the model :: _sent()["max_tokens"] == 300 and _sent()["model"] == "claude-opus-5-6"
The rules go into the system prompt :: _sent()["system"] == "Be brief." and _sent()["messages"] == [{"role": "user", "content": "Hi"}]
Cut off is not ok :: _end("max_tokens") == (False, "cut off")
Declined is not ok :: _end("refusal") == (False, "declined")
Counts tokens :: Claude(FakeClient(), "x").ask("", "vacation?")["tokens"] > 0
=== helpers
from world import FakeClient
def _sent(): c = FakeClient(); Claude(c, "claude-opus-5-6", 300).ask("Be brief.", "Hi"); return c.calls[0]
def _end(stop): r = Claude(FakeClient(stop), "x").ask("", "vacation?"); return r["ok"], r["why"]
=== hint
Join `block.text` for the blocks with `block.type == "text"`, and compare `reply.stop_reason` with `"end_turn"`.
=== solution
ENDED = {"end_turn": "", "max_tokens": "cut off", "refusal": "declined"}

class Claude:
    def __init__(self, client, model: str, max_tokens: int = 1024):
        self.client, self.model, self.max_tokens = client, model, max_tokens

    def ask(self, system: str, question: str) -> dict:
        reply = self.client.beta.messages.create(
            model=self.model,
            max_tokens=self.max_tokens,
            system=system,
            messages=[{"role": "user", "content": question}],
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        text = "".join(block.text for block in reply.content if block.type == "text")
        return {"ok": reply.stop_reason == "end_turn", "text": text,
                "why": ENDED.get(reply.stop_reason, str(reply.stop_reason)),
                "tokens": reply.usage.input_tokens + reply.usage.output_tokens}

def make_client(config):
    """The real client, or the stand-in when no model is set."""
    if config.model == "stand-in":
        from world import FakeClient
        return FakeClient()
    import anthropic
    return anthropic.Anthropic(api_key=config.api_key, timeout=config.timeout, max_retries=2)
```

## What you have now

A single place in your program that knows how to talk to a model. If you change the model or the provider, only this file changes.

Two lines in it need an explanation. `betas` and `fallbacks` belong together: if the model declines a request for safety reasons, another Claude model may answer instead. If that one declines too, you still get `refusal`, so keep the check.

And `max_retries=2` repeats requests that failed for a passing reason, with [[backoff]]. So do **not** build a second loop around it, or three times three makes nine calls.

The program can start and answer. Who looks after it when you are asleep?
