---
title: Speak to both providers
stage: One door
file: adapters.py
gives: Code further in never learns whose model answered
prod: This is the **adapter pattern**. Plain chat is easy to translate. Tool calls, images, cached tokens and thinking differ a lot between providers, and a gateway that hides the differences can also hide the features. LiteLLM is mostly a much bigger version of this file.
deep: architecture#The gateway | model-apis
---
Alpha wants the system text as a separate field and answers with a list of parts. Beta wants it as the first message and answers with choices. If these differences spread through your code, changing provider takes months. So each provider gets one **adapter**: our `Request` in, our `Reply` out.

An adapter translates in **three** directions, and the third is often forgotten: the request, the reply, and the *failure*.

```build
=== task
Write both adapters. They take a `Request`, the provider's real model name and a timeout, and return a `Reply`. Both ways of saying "finished" become `"done"`; anything else stays as it is. A `ProviderFault` leaves as a `GatewayError`.
=== starter
from world import ProviderFault, alpha, beta
from errors import from_provider
from messages import Reply, Request

def call_alpha(req: Request, model: str, timeout: float) -> Reply:
    r = alpha({"model": model, "max_tokens": req.max_tokens, "system": req.system, "messages": list(req.messages)}, timeout)
    return Reply(r["content"][0]["text"], model, "alpha", r["usage"]["input_tokens"], r["usage"]["output_tokens"], r["stop_reason"])

def call_beta(req: Request, model: str, timeout: float) -> Reply:
    r = beta({"model": model, "max_tokens": req.max_tokens, "system": req.system, "messages": list(req.messages)}, timeout)
    return Reply(r["choices"][0]["message"]["content"], model, "beta", r["usage"]["prompt_tokens"], r["usage"]["completion_tokens"])

ADAPTERS = {"alpha": call_alpha, "beta": call_beta}
=== lines
r["content"][0]["text"] :: Takes only the first part. Longer replies can come in several. Join every part of type `text`.
r["stop_reason"]) :: Lets Alpha's word `end_turn` through. Now somebody further in writes `if stop == "end_turn"`, and it breaks the day Beta answers.
"system": req.system, "messages": list(req.messages)}, timeout) :: Beta refuses a `system` field. Put it first in the messages, with the role `system`, and only when there is one.
=== check
Alpha answers in our shape :: (lambda r: (r.text, r.provider, r.stop))(call_alpha(_r("hi"), "alpha-small", 9)) == ("[alpha-small] hi", "alpha", "done")
Beta answers in our shape :: (lambda r: (r.text, r.provider, r.stop))(call_beta(_r("hi"), "beta-small", 9)) == ("[beta-small] hi", "beta", "done")
Alpha's reply can have parts :: _parts() == "one two"
Cut off is not "done" :: _parts("max_tokens").stop == "max_tokens"
Beta sees the rules first :: _seen()[0] == {"role": "system", "content": "Be brief."}
No rules, no empty message :: len(_seen("")) == 1
Failures are translated :: _fault("alpha", call_alpha) == _fault("beta", call_beta) == "provider_error"
=== helpers
import world
def _r(t, system="Be brief."): return Request("t", "m", ({"role": "user", "content": t},), system)
def _parts(stop="end_turn"):
    g = call_alpha.__globals__
    keep, g["alpha"] = g["alpha"], lambda body, timeout: {"content": [{"type": "text", "text": "one "}, {"type": "text", "text": "two"}], "usage": {"input_tokens": 1, "output_tokens": 1}, "stop_reason": stop}
    try: r = call_alpha(_r("x"), "alpha-small", 9)
    finally: g["alpha"] = keep
    return r.text if stop == "end_turn" else r
def _seen(system="Be brief."):
    g = call_beta.__globals__
    got, keep = [], g["beta"]
    def spy(body, timeout): got.extend(body["messages"]); return keep(body, timeout)
    g["beta"] = spy
    try: call_beta(_r("x", system), "beta-small", 9)
    finally: g["beta"] = keep
    return got
def _fault(name, call):
    world.TROUBLE[name] = 529
    try: call(_r("x"), f"{name}-small", 9)
    except Exception as e: return getattr(e, "code", type(e).__name__)
    finally: world.calm()
=== hint
Put the provider call in `try`, and in `except ProviderFault as f: raise from_provider("alpha", f) from f`. For Beta: `rules = [{"role": "system", "content": req.system}] if req.system else []`.
=== solution
from world import ProviderFault, alpha, beta
from errors import from_provider
from messages import Reply, Request

def call_alpha(req: Request, model: str, timeout: float) -> Reply:
    try:
        r = alpha({"model": model, "max_tokens": req.max_tokens, "system": req.system, "messages": list(req.messages)}, timeout)
    except ProviderFault as f:
        raise from_provider("alpha", f) from f
    text = "".join(p["text"] for p in r["content"] if p["type"] == "text")
    stop = {"end_turn": "done"}.get(r["stop_reason"], r["stop_reason"])
    return Reply(text, model, "alpha", r["usage"]["input_tokens"], r["usage"]["output_tokens"], stop)

def call_beta(req: Request, model: str, timeout: float) -> Reply:
    rules = [{"role": "system", "content": req.system}] if req.system else []
    try:
        r = beta({"model": model, "max_tokens": req.max_tokens, "messages": rules + list(req.messages)}, timeout)
    except ProviderFault as f:
        raise from_provider("beta", f) from f
    c = r["choices"][0]
    stop = {"stop": "done"}.get(c["finish_reason"], c["finish_reason"])
    return Reply(c["message"]["content"], model, "beta", r["usage"]["prompt_tokens"], r["usage"]["completion_tokens"], stop)

ADAPTERS = {"alpha": call_alpha, "beta": call_beta}
```

`raise ... from f` keeps the original fault attached. The caller sees your clean error, and your log still shows what the provider really said.

```work Mobile team
"Can the gateway just pass the provider's raw JSON through? We only use Alpha anyway."
- "Sure, less work for me." >> Now their code depends on Alpha's format. The gateway can never send them to Beta, and that was the point of it.
+ "You get our shape, plus the provider's name. If you need something it leaves out, tell me and I'll add the field for everyone." >> The shape is a contract. It grows when somebody needs it, on purpose.
```
