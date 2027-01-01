---
title: Tool schemas: describe a function to a model
stage: The parts that do the work
file: schema.py
gives: Any Python function, turned into something a model can call
prod: SDKs do this for you with a `@tool` decorator. Take care over the description, because the model reads it to decide which tool to use. When a model picks the wrong one, a vague description is often why.
deep: tool-use#The model asks, your code acts | tool-use#Write tools for a reader, not a compiler
---
A language model can only write text. It cannot open a file or run a program. But it can **say** that it would like to: "please call `read_file` with this path". Your code reads that wish, does the work, and gives back the result. This is [[tool-calling]].

For this, the model has to know which tools there are. It needs three things about each: a name, what it is good for, and which arguments it takes. The last part is written as a JSON Schema, a standard way to describe data.

## Python already knows most of it

You could write these descriptions by hand. Then one day somebody renames an argument and forgets the description. It is better to create the description **from the function itself**. The module `inspect` looks into a function:

```python
import inspect

def send_mail(to: str, copies: int = 1) -> str:
    """Send a mail to one person."""
    return "sent"

print(send_mail.__name__, "|", inspect.getdoc(send_mail))
for name, p in inspect.signature(send_mail).parameters.items():
    print(name, p.annotation, "| required:", p.default is inspect.Parameter.empty)
```

```output
send_mail | Send a mail to one person.
to <class 'str'> | required: True
copies <class 'int'> | required: False
```

- The **docstring**, the text in three quotes under the first line, explains what the function does.
- The **annotation**, `: str`, says which type is expected.
- An argument **without a default** is required.

## Translate the types

JSON has different names for types than Python, so you need a small table. An unknown type raises a `KeyError` here, which is good. It is better to find out now than in a conversation with a customer.

```python
TYPES = {str: "string", int: "integer", float: "number", bool: "boolean"}
print({"type": TYPES[int]})
```

```output
{'type': 'integer'}
```

```predict
Q: A model has two tools, `search` and `find`, and keeps choosing the wrong one. Where do you look first?
+ At the descriptions of the two tools >> The model chooses by what it reads there. If they do not say when to use which, it has to guess.
- At the code inside the tools >> The model never sees that code.
- At the size of the model >> A larger one guesses a little better. A clear description helps every model.
```

```build
=== task
`describe(fn)` returns a dictionary with `name`, `description` and `input_schema`.

1. Read the docstring. If there is none, raise a `ValueError`.
2. For each argument, add an entry to `properties`, such as `{"type": "string"}`.
3. Put the names of all arguments without a default into the list `required`.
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

## What you have now

A way to turn any Python function into a tool. The official libraries do the same behind a decorator called `@tool`. Write the docstrings with care, because they are instructions for a reader who knows nothing else.

Next, you need tools worth describing. Three are enough to repair a program.
