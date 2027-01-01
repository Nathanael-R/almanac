---
title: Parse one action without running it
stage: Eyes and hands
file: oneaction.py
gives: The model's text turned into an action, or into a useful complaint
prod: Never pass what the model wrote to `eval` or a shell. Hidden text on a web page could tell it to run a command and steal your passwords. Real browser agents accept only a fixed set of actions, and run in a container that can open only approved sites.
deep: tool-use#Validate, then dispatch | security#Design for a fooled model
---
The model answers with one line, such as `click(3)` or `type(2, "6")`. **One** action, and not five. After the first click there is a new page, and the other four were planned for one that no longer exists.

The line looks like Python. So one could simply let Python run it, with `eval(line)`. **Never do that.** The model has read a web page that strangers have written. If one of them gets it to answer with a line that deletes files, `eval` would carry it out.

## Read, but do not run

`ast.parse` takes a line of Python apart into its pieces **without running it**. You look at the pieces and take what you allow:

```python
import ast

call = ast.parse('type(2, "6 people")', mode="eval").body
print(call.func.id)
print([ast.literal_eval(a) for a in call.args])
try:
    ast.literal_eval('__import__("os").getcwd()')
except ValueError as e:
    print("refused")
```

```output
type
[2, '6 people']
refused
```

`literal_eval` accepts only simple values: numbers, texts, lists. A function call inside it is refused.

## Useful complaints

The model makes mistakes: it chooses a number that does not exist, or types into a button. Do not crash, and do not say just "wrong". The text goes back to the model, so write it so that the next attempt works:

```python
from oneaction import parse_action

numbers = {1: {"role": "link", "name": "Home"}, 2: {"role": "textbox", "name": "People"}}
for line in ["click(1)", "click(99)", 'type(1, "6")', "I will click now"]:
    print(line, "->", parse_action(line, numbers))
```

```output
click(1) -> {'do': 'click', 'args': [1]}
click(99) -> {'error': 'there is no element [99] on this page'}
type(1, "6") -> {'error': '[1] is a link, you can only type into a textbox'}
I will click now -> {'error': 'answer with one action only: click(3), type(2, "text") or done("what you found")'}
```

```predict
Q: A colleague says: "We use a very good model. It would never write something dangerous, so `eval` is fine." What is missing in this argument?
- Nothing, if the model is good enough >> The model does not have to be bad. It only has to believe a stranger once.
+ The text comes partly from the web page >> Whoever writes the page has an influence on the line. With `eval`, a stranger would be writing a program that runs on your computer.
- `eval` is too slow >> Speed is not the problem.
```

```build
=== task
1. The arguments are run with `eval`. Use `ast.literal_eval(a)` for each of them.
2. `click` and `type` need a number that exists in `numbers`. Otherwise return an `error` that names the number.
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

## What you have now

A line of text has become a checked action, or a helpful complaint. Only three things are possible: click, type, and done. Everything else does not exist for this agent.

The number is right. But is it still the same page?
