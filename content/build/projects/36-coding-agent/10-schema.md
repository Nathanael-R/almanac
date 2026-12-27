---
title: Describe a tool to a model
stage: The parts that do the work
file: schema.py
gives: Any Python function, turned into something a model can call
prod: SDKs do this for you with a `@tool` decorator. Take care over the description, because the model reads it to decide which tool to use. When a model picks the wrong one, a vague description is often why.
deep: tool-use#The model asks, your code acts | tool-use#Write tools for a reader, not a compiler
---
A model cannot run anything. It can only write: *I would like to call `read_file` with this path*. That is [[tool-calling]]. To do so it needs a description of each tool: a name, what it is for, and which arguments it takes, as JSON Schema.

```build
=== task
Build the description from the function itself: name, docstring, one property per argument with its type, and the list of required ones (those without a default). Refuse a function without a docstring.
=== starter
import inspect

TYPES = {str: "string", int: "integer", float: "number", bool: "boolean"}

def describe(fn) -> dict:
    return {"name": fn.__name__, "description": "", "input_schema": {"type": "object", "properties": {}, "required": []}}
=== lines
TYPES = :: The model writes JSON, which knows only a few types. A type outside this list should fail loudly here, not later in a conversation with a customer.
"description": "" :: `inspect.getdoc(fn)` gives the docstring. Raise `ValueError` when it is empty: to the model, a tool without description is a door without a sign.
"properties": {} :: `inspect.signature(fn).parameters` gives name, type (`.annotation`) and default. One source of truth: rename an argument and the description follows.
=== check
Name and text :: describe(_read)["name"] == "_read" and "one file" in describe(_read)["description"]
Types :: describe(_read)["input_schema"]["properties"] == {"path": {"type": "string"}, "lines": {"type": "integer"}}
Only what has no default is required :: describe(_read)["input_schema"]["required"] == ["path"]
Refuses a tool without a description :: _raises()
=== helpers
def _read(path: str, lines: int = 100) -> str:
    """Read one file from the project."""
def _raises():
    def x(a: str): pass
    try: describe(x)
    except ValueError: return True
    return False
=== hint
`params = inspect.signature(fn).parameters`. Required: `[n for n, p in params.items() if p.default is inspect.Parameter.empty]`.
=== solution
import inspect

TYPES = {str: "string", int: "integer", float: "number", bool: "boolean"}

def describe(fn) -> dict:
    doc = inspect.getdoc(fn)
    if not doc:
        raise ValueError(f"{fn.__name__} needs a docstring: it is what the model reads")
    params = inspect.signature(fn).parameters
    return {"name": fn.__name__, "description": doc, "input_schema": {
        "type": "object",
        "properties": {n: {"type": TYPES[p.annotation]} for n, p in params.items()},
        "required": [n for n, p in params.items() if p.default is inspect.Parameter.empty]}}
```
