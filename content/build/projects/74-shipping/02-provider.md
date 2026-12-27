---
title: Talk to a real model
stage: Fit for a server
file: provider.py
gives: One function for all model calls, for the real API and for tests
prod: Most AI codebases have a file like this. When you switch models, or a limit changes, or the API adds a new way to stop, this should be the only file you touch.
deep: model-apis#The shape of a request | model-apis#Every way a reply can end
---
This is the real call. The `anthropic` package has a client object, and you give it a model, a [[system-prompt]], the messages and an upper limit for the answer.

Two habits separate production code from a demo:

- **The client comes from outside.** `Claude(client, …)` does not care whether it is the real one or a stand-in. So your tests need no internet and cost nothing. This is called **dependency injection**, a big word for a parameter.
- **Look at how the answer ended** before you use it. The [[stop-reason]] may say that it was cut off, or that the model declined. Both arrive as a perfectly normal reply with status 200.

```predict
Q: `stop_reason` is `max_tokens`. What do you have in your hands?
- A complete answer that is a bit long >> Then it would say `end_turn`.
+ An answer that stops in the middle, perhaps of a sentence or a number >> Never save it as if it were complete. "The dose is 10" may have been "The dose is 100".
- An error, so there is no text >> There is text. That is what makes it dangerous.
```

```build
=== task
`Claude.ask(system, question)` calls `client.beta.messages.create` and returns `{"ok", "text", "why", "tokens"}`. Join the text of all blocks of type `text`. `ok` is True only for `end_turn`. For `max_tokens`, `why` is `"cut off"`, and for `refusal` it is `"declined"`. `tokens` is input plus output.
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

## Two lines you may wonder about

`betas` and `fallbacks` belong together. If the model declines a request for safety reasons, the API may let another Claude model answer instead. If that one declines too, you still get `refusal`, so keep the check.

`max_retries=2` in the client repeats requests that failed for a passing reason, with [[backoff]]. So do **not** build a second loop around it. Three times three are nine calls.
