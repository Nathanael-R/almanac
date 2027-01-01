---
title: Check how the reply ended
stage: Answer, or say no
file: replies.py
node: model
gives: A cut-off or refused reply is never shown as an answer
prod: Every LLM API tells you why the model stopped, and a lot of teams never look. That's how half an answer ends up saved in the database or shown to a customer as if it were finished.
deep: model-apis#Every way a reply can end | structured-output#Valid is not correct | sampling#The controls | how-models-are-made#What each stage explains
---
Your program calls the model and gets the status 200, "OK". So everything went well? It only means that the transmission worked. The reply itself may be useless:

- It was **cut off**, because the maximum length was reached: `{"answer": "You get 25 days of le`
- The model **declined** to answer.
- It wrote ordinary text, although you asked for JSON.
- It returned JSON, but forgot a field.

Every one of these cases needs a different reaction. So first find out which one it is.

## Ask the reply why it ended

Every provider sends a [[stop-reason]] with it. Look at it **before** you read the text. Otherwise you get an error message that is true and does not help at all:

```python
import json

try:
    json.loads('{"answer": "You get 25 days of le')
except json.JSONDecodeError as e:
    print(e)
```

```output
Unterminated string starting at: line 1 column 12 (char 11)
```

An unterminated string? The real reason is that the maximum length was too small. With the same limit, the next attempt will fail as well.

## Find the JSON in the text

Models like to pack JSON into some friendly words. So look for the first opening and the last closing bracket:

```python
import json

text = 'Of course! Here it is: {"answer": "25 days", "sources": [1]} I hope this helps.'
start, end = text.find("{"), text.rfind("}")
print(json.loads(text[start:end + 1]))
print("no brackets".find("{"))
```

```output
{'answer': '25 days', 'sources': [1]}
-1
```

If there is no bracket, `find` returns -1. Check for that.

```predict
Q: You ask for JSON, and the reply is `{"answer": "You get 25 days of le`. What do you do?
- Send the same request again >> It has the same limit, so it will be cut off again.
+ Raise the maximum length, or ask for a shorter answer >> The stop reason tells you the cause, and the cause tells you the cure.
- Add the missing characters yourself >> Then you have valid JSON with half an answer in it.
```

```build
=== task
`read_reply(reply)` returns `{"ok": True, "data": ...}` or `{"ok": False, "why": ...}`. Check in this order:

1. The stop reason `max_tokens` gives `truncated`, and `refusal` gives `refused`.
2. Find the JSON between the first `{` and the last `}`. If there is none, if it cannot be read, or if it is not a dictionary, it is `not_json`.
3. If a field from `NEEDED` is missing, return `missing:` and its name.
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

## What you have now

The path from the question to a checked answer is complete, and the fifth stage is done. Your system answers, or says honestly that it cannot.

Do you think it is good? "I think so" is not enough when customers use it. In the next stage you will prove it.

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
