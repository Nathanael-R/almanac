"""Stands in for a model provider. Same shapes as a real one, no network, and it fails when told to."""
import json
class ApiError(Exception):
    def __init__(self, status, wait=None): super().__init__(f"HTTP {status}"); self.status, self.wait = status, wait
def answer(messages):
    text = " ".join(m["content"] for m in messages if m["role"] == "user").lower()
    last = messages[-1]["content"].lower()
    if "my name is " in last: return f"Nice to meet you, {messages[-1]['content'].split('is ')[-1].strip(' .!')}!"
    if "name" in last:
        for m in messages:
            if m["role"] == "user" and "my name is " in m["content"].lower(): return f"Your name is {m['content'].split('is ')[-1].strip(' .!')}."
        return "I don't know your name. You have not told me."
    return f"You asked: {messages[-1]['content']}"
def stream_lines(text, stop="end_turn"):
    """Server-sent events, the way providers send them."""
    yield "event: message_start"; yield 'data: {"type": "start"}'; yield ""
    for i in range(0, len(text), 5):
        yield "event: delta"; yield "data: " + json.dumps({"type": "delta", "text": text[i:i + 5]}); yield ""
        if i == 10: yield ": keep-alive"; yield ""
    yield "event: message_stop"; yield "data: " + json.dumps({"type": "stop", "reason": stop}); yield ""
