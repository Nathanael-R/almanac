---
title: One action, and only a valid one
stage: Eyes and hands
file: oneaction.py
gives: The model's text turned into an action, or into a useful complaint
prod: Never execute raw model output with `eval` or a shell string: a single prompt injection hidden inside a webpage's HTML will immediately hijack your host and exfiltrate credentials. Production browser agents parse strictly typed action schemas inside an isolated Playwright container with domain allowlists.
deep: tool-use#Validate, then dispatch | security#Design for a fooled model
---
The model answers with one line, such as `click(3)` or `type(2, "6 people")`. **One** action, not five: after the first click the page has changed, and the other four were planned for a page that is gone.

The line looks like Python, so `eval(line)` is tempting. Don't. The page can influence the model, so the line may come from a stranger. `ast.parse` reads the line **without running it**, and you take out only what you allow.

```build
=== task
`parse_action(text, numbers)` returns `{"do", "args"}` or `{"error"}`. Allowed: `click(n)`, `type(n, text)`, `done(text)`. `n` has to exist, `type` works only on a textbox, and `click` not on a textbox. Error texts should help the model.
=== starter
import ast

SHAPES = {"click": [int], "type": [int, str], "done": [str]}

def parse_action(text: str, numbers: dict) -> dict:
    try:
        call = ast.parse(text.strip(), mode="eval").body
        name = call.func.id
        args = [eval(ast.unparse(a)) for a in call.args]
    except (SyntaxError, ValueError, AttributeError):
        return {"error": 'answer with one action only: click(3), type(2, "text") or done("what you found")'}
    if name not in SHAPES or [type(a) for a in args] != SHAPES[name]:
        return {"error": f"not a valid action: {text.strip()[:60]}"}
    if False:
        return {"error": f"there is no element [{args[0]}] on this page"}
    if name == "type" and numbers[args[0]]["role"] != "textbox":
        return {"error": f"[{args[0]}] is a {numbers[args[0]]['role']}, you can only type into a textbox"}
    if name == "click" and numbers[args[0]]["role"] == "textbox":
        return {"error": f"[{args[0]}] is a textbox, use type"}
    return {"do": name, "args": args}
=== lines
args = [eval(ast.unparse(a)) for a in call.args] :: `eval` runs whatever stands there. `ast.literal_eval` only accepts plain values such as numbers and texts.
if False: :: Element 99 does not exist. Say so now, with the number, instead of crashing in the browser.
=== check
Reads a click :: parse_action("click(1)", N) == {"do": "click", "args": [1]}
Reads typing :: parse_action('type(2, "6 people")', N) == {"do": "type", "args": [2, "6 people"]}
Refuses code :: "error" in parse_action('done(__import__("os").getcwd())', N) :: `ast.literal_eval`
Refuses other functions :: "error" in parse_action('open("secrets")', N)
Names the missing number :: "99" in parse_action("click(99)", N)["error"]
Typing needs a box :: "error" in parse_action('type(1, "x")', N)
Chatter is not an action :: "error" in parse_action("I will now click the button", N)
Wrong arguments :: "error" in parse_action('click("Search")', N)
=== helpers
N = {1: {"role": "button", "name": "Search"}, 2: {"role": "textbox", "name": "People"}}
=== hint
`ast.literal_eval(a)`, and check `args[0] not in numbers`.
=== solution
import ast

SHAPES = {"click": [int], "type": [int, str], "done": [str]}

def parse_action(text: str, numbers: dict) -> dict:
    try:
        call = ast.parse(text.strip(), mode="eval").body
        name = call.func.id
        args = [ast.literal_eval(a) for a in call.args]
    except (SyntaxError, ValueError, AttributeError):
        return {"error": 'answer with one action only: click(3), type(2, "text") or done("what you found")'}
    if name not in SHAPES or [type(a) for a in args] != SHAPES[name]:
        return {"error": f"not a valid action: {text.strip()[:60]}"}
    if name in ("click", "type") and args[0] not in numbers:
        return {"error": f"there is no element [{args[0]}] on this page"}
    if name == "type" and numbers[args[0]]["role"] != "textbox":
        return {"error": f"[{args[0]}] is a {numbers[args[0]]['role']}, you can only type into a textbox"}
    if name == "click" and numbers[args[0]]["role"] == "textbox":
        return {"error": f"[{args[0]}] is a textbox, use type"}
    return {"do": name, "args": args}
```
