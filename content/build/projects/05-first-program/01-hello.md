---
title: Teach the computer a sentence
stage: The words of the language
file: hello.py
gives: A function that greets a person by name
prod: Most code at work looks like this: a function with a name that takes something in and gives something back. An AI feature is often just one more of these inside a bigger program.
deep: python-and-services
---
A program is a text with instructions. Python reads it from top to bottom.

`name = "Ada"` puts the label **name** on the text `"Ada"`. From then on you write `name` and Python uses the text. Text always stands in quotes. That is how Python tells `"Ada"`, a word, from `Ada`, a label.

A **function** is an instruction that you invent yourself. `def greeting(name):` means: "when somebody says `greeting`, with a value in the brackets, do the lines below". `return` hands back the result.

```predict
Q: What does `greeting("Sam")` give, if the function says `return "Hello " + name`?
- Hello name >> `name` has no quotes, so it is a label. Python puts in what it stands for.
+ Hello Sam >> The label `name` stood for "Sam" during this call.
- Nothing, until someone prints it >> The result is there. `print` would only show it on the screen.
```

```build
=== task
Press **Run my code** first and see what is wrong. `greeting(name)` should give `Hello Ada, how can I help?` for the name `"Ada"`. When the name is empty, it should give `Hello, how can I help?`
=== starter
def greeting(name: str) -> str:
    if name == "Ada":
        return "Hello, how can I help?"
    return "Hello name, how can I help?"
=== lines
return "Hello name, how can I help?" :: Everything between the quotes is taken literally, the word "name" too. Put an `f` in front of the first quote, and Python fills in whatever stands in `{curly brackets}`.
if name == "Ada": :: `==` asks "are these the same?". One `=` gives a label, two compare. An empty text is written `""`.
=== check
Greets Ada :: greeting("Ada") == "Hello Ada, how can I help?" :: `f"Hello {name}, how can I help?"`
Greets anybody :: greeting("Sam") == "Hello Sam, how can I help?"
Without a name :: greeting("") == "Hello, how can I help?"
=== helpers

=== hint
Two small changes: an `f` before the quote and `{name}` inside it. And compare with the empty text `""`.
=== solution
def greeting(name: str) -> str:
    if name == "":
        return "Hello, how can I help?"
    return f"Hello {name}, how can I help?"
```

```play Try your function
text who = Ada :: A name
===
from hello import greeting
import view
view.message("help desk", greeting(who))
```
