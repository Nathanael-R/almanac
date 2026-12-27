---
title: Read the reply before you use it
stage: Answer, or say no
file: replies.py
node: model
gives: A cut-off or refused reply is never shown as an answer
prod: Every LLM API returns a stop reason alongside the generated text, yet teams routinely ignore it. Half-finished answers saved to a database or rendered to customers as complete are one of the most common bugs in production AI apps.
deep: model-apis#Every way a reply can end | structured-output#Valid is not correct | sampling#The controls | how-models-are-made#What each stage explains
---
Seeing `200 OK` from a model API only tells you the HTTP request reached the server, not that you got a usable answer back. The reply might be sliced off mid-word because it hit your token limit (`{"answer": "You get 25 days of le`), politely declined by a safety filter, or wrapped in chatty prose and markdown code fences instead of clean JSON.

That is why every reply carries a [[stop-reason]]. Checking it before you touch `json.loads` tells your code *why* a reply failed so you can react smartly: raise the token budget on truncation, stop retrying on a refusal, and ask for a retry only when the model slipped up on formatting or omitted a required field.

```predict
Q: You ask for JSON. The reply is `{"answer": "You get 25 days of le`. What went wrong?
- The model does not know JSON >> It knows it well. It was not allowed to finish.
+ The output limit was reached >> The stop reason says so. Raise the limit or ask for less. Asking again unchanged fails again.
- The network dropped the end >> Then you would have an error, not a complete response.
```

```build
=== task
`read_reply` returns `{"ok": True, "data": …}` or `{"ok": False, "why": …}`. Reasons: `truncated`, `refused`, `not_json`, `missing:<field>`. `reply` is a dictionary with `text` and `stop_reason`.
=== starter
import json

NEEDED = ["answer", "sources"]

def read_reply(reply: dict) -> dict:
    data = json.loads(reply["text"])
    return {"ok": True, "data": data}
=== lines
NEEDED = :: The start of a **schema**: a written promise about the shape of data. In your repo use Pydantic, which checks types too. Many providers can also force the output to match a schema, which is called **structured output**.
json.loads :: Fails on a cut-off reply, with an error about a missing quote at character 38. True and useless. Check the stop reason first and the log says what happened.
return {"ok": True :: Expected failures are returned, unexpected ones are raised. A truncated reply is Tuesday, not an exception. And a valid shape is still not a *true* answer: that was the last step.
=== check
A good reply :: read_reply(_r('{"answer": "25 days", "sources": [1]}'))["data"]["answer"] == "25 days"
Cut off :: read_reply(_r('{"answer": "25', "max_tokens")) == {"ok": False, "why": "truncated"} :: Look at `stop_reason` before you parse.
Declined :: read_reply(_r("I can't help with that.", "refusal"))["why"] == "refused"
Not JSON :: read_reply(_r("Sure! The answer is 25."))["why"] == "not_json" :: Catch `json.JSONDecodeError`.
A field is missing :: read_reply(_r('{"answer": "25"}'))["why"] == "missing:sources"
JSON inside a code fence is accepted :: read_reply(_r('```json\n{"answer": "a", "sources": []}\n```'))["ok"] :: Cut from the first `{` to the last `}`.
A list is not an object :: read_reply(_r("[1, 2]"))["ok"] is False
=== helpers
def _r(text, stop="end_turn"):
    return {"text": text, "stop_reason": stop}
=== hint
In this order: `max_tokens`, `refusal`, find the braces, parse in `try`, then look for missing fields.
=== solution
import json

NEEDED = ["answer", "sources"]

def read_reply(reply: dict) -> dict:
    stop = reply.get("stop_reason")
    if stop == "max_tokens":
        return {"ok": False, "why": "truncated"}
    if stop == "refusal":
        return {"ok": False, "why": "refused"}
    text = reply["text"]
    start, end = text.find("{"), text.rfind("}")
    try:
        data = json.loads(text[start:end + 1]) if start >= 0 else None
    except json.JSONDecodeError:
        data = None
    if not isinstance(data, dict):
        return {"ok": False, "why": "not_json"}
    for field in NEEDED:
        if field not in data:
            return {"ok": False, "why": f"missing:{field}"}
    return {"ok": True, "data": data}
```

```play Feed it replies
select kind = good, cut off, declined, chatty, field missing :: The model sends
===
from replies import read_reply
import view
r = {"good": ('{"answer": "25 days", "sources": [1]}', "end_turn"), "cut off": ('{"answer": "You get 25 days of le', "max_tokens"), "declined": ("I can't help with that.", "refusal"), "chatty": ("Sure! You get 25 days.", "end_turn"), "field missing": ('{"answer": "25 days"}', "end_turn")}[kind]
view.message("Model", f"{r[0]}   stop_reason: {r[1]}")
got = read_reply({"text": r[0], "stop_reason": r[1]})
plan = {"truncated": "Raise the output limit, then try again.", "refused": "Do not retry. Tell the person, and log the category.", "not_json": "Try once more with the error in the prompt.", "missing:sources": "Try once more with the error in the prompt."}
view.message("Your code", "Use it: " + str(got["data"]) if got["ok"] else f"{got['why']}. {plan.get(got['why'], '')}", "good" if got["ok"] else "bad")
```

```work Kofi, backend
"We retry on invalid JSON, and some requests cost us five calls. Set [[temperature]] to 0?"
- "Yes, then it's always valid." >> A low [[temperature]] makes output steadier, not correct. A truncated reply stays truncated. Some current models do not even accept the setting.
+ "First see why they're invalid. If it's truncation, retrying can't help." >> Five identical calls with the same limit give five identical failures.
- "Raise the retries to ten." >> Twice the cost, the same result.
```
