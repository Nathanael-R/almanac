"""The outside world: a clock you control, a model catalogue, and two make-believe providers that can fail.
To use a real provider, replace the body of alpha() or beta() with its HTTP call. The formats are the ones they use."""
import sqlite3, time

class Clock:
    def __init__(self, now=1_000_000.0): self.now = now
    def __call__(self): return self.now
    def sleep(self, seconds): self.now += seconds
class RealClock:
    def __call__(self): return time.time()
    def sleep(self, seconds): time.sleep(seconds)
clock = Clock()

# Dollars per million tokens, going in and coming out.
MODELS = {
    "alpha-large": {"provider": "alpha", "context": 200_000, "in": 4.00, "out": 20.00},
    "alpha-small": {"provider": "alpha", "context": 100_000, "in": 0.10, "out": 0.50},
    "beta-large": {"provider": "beta", "context": 128_000, "in": 3.00, "out": 15.00},
    "beta-small": {"provider": "beta", "context": 32_000, "in": 0.15, "out": 0.60},
}

class ProviderFault(Exception):
    """What comes back when a provider does not answer. status None means no reply before the timeout."""
    def __init__(self, status, text="", retry_after=None):
        super().__init__(f"{status}: {text}"); self.status, self.text, self.retry_after = status, text, retry_after

TROUBLE = {}                                # "alpha" -> a status, "slow", or a function of the clock that returns one of them
LATENCY = {"alpha": 0.8, "beta": 1.2}
CALLS = []                                  # every request that reached a provider

def _answer(name, body, timeout):
    CALLS.append((name, body["model"], clock()))
    t = TROUBLE.get(name)
    t = t(clock()) if callable(t) else t
    if t == "slow":
        clock.sleep(timeout); raise ProviderFault(None, "timed out")
    if t:
        clock.sleep(0.05); raise ProviderFault(t, {429: "slow down", 529: "overloaded"}.get(t, "error"), 2.0 if t == 429 else None)
    if MODELS.get(body["model"], {}).get("provider") != name: raise ProviderFault(400, f"unknown model {body['model']}")
    clock.sleep(LATENCY[name])
    said = " ".join(m["content"] for m in body["messages"])
    text = f"[{body['model']}] {body['messages'][-1]['content'][:60]}"
    return text, len(said + body.get("system", "")) // 4 + 1, min(body["max_tokens"], len(text) // 4 + 1)

def alpha(body, timeout=30.0):
    """Wants the system text apart. Replies with a list of content parts."""
    if any(m["role"] == "system" for m in body["messages"]): raise ProviderFault(400, "system is not a message")
    text, i, o = _answer("alpha", body, timeout)
    return {"content": [{"type": "text", "text": text}], "usage": {"input_tokens": i, "output_tokens": o}, "stop_reason": "end_turn"}

def beta(body, timeout=30.0):
    """Wants the system text as the first message. Replies with choices."""
    if "system" in body: raise ProviderFault(400, "unknown field: system")
    text, i, o = _answer("beta", body, timeout)
    return {"choices": [{"message": {"content": text}, "finish_reason": "stop"}], "usage": {"prompt_tokens": i, "completion_tokens": o}}

def pieces(model, req, timeout=30.0):
    """The streaming call: text in small pieces, then the usage. Can fail before the first piece, or in the middle."""
    name = MODELS[model]["provider"]
    CALLS.append((name, model, clock()))
    t = TROUBLE.get(name)
    t = t(clock()) if callable(t) else t
    if t and t != "cut": raise ProviderFault(None if t == "slow" else t, "no stream")
    words = f"[{model}] Here is a longer answer that arrives one word at a time .".split()
    for i, w in enumerate(words):
        if t == "cut" and i == 6: raise ProviderFault(None, "connection lost")
        clock.sleep(0.1); yield ("text", w + " ")
    yield ("usage", sum(len(m["content"]) for m in req.messages) // 4 + 1, len(words) + 4)

def open_db(path=":memory:"):
    return sqlite3.connect(path, check_same_thread=False)

def calm():
    """Back to a quiet day. Used between tests."""
    TROUBLE.clear(); CALLS.clear(); LATENCY.update(alpha=0.8, beta=1.2); clock.now = 1_000_000.0
