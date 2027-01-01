---
title: Functions and if: greet someone by name
stage: The words of the language
file: hello.py
gives: A function that greets a person by name, or politely without one
prod: Most code at work looks like this: a function with a name that takes something in and gives something back. An AI feature is often just one more of these inside a bigger program.
deep: python-and-services
---
In the last lesson you built a line of text from two variables, inside a `def` you were told to leave alone. Now you find out what `def` does, and you teach the program to make its first decision.

## A function is an instruction you invent

`print` and `len` came with Python. With `def` you add your own instructions. Such an instruction is called a **function**:

```python
def double(number):
    return number * 2

print(double(4))
print(double(10))
```

```output
8
20
```

Reading it piece by piece:

- `def double(number):` says "here is how to `double` something". `number` is a **parameter**, a variable that gets its value when the function is used.
- The lines that belong to the function are **indented** by four spaces. That is how Python knows where the function ends.
- `return` hands the result back to whoever asked for it.
- `double(4)` **calls** the function. During this call `number` is 4.

Writing a function does nothing by itself. It only runs when you call it.

## The type notes in the first line

In this course the first line often looks longer:

```python
def double(number: int) -> int:
    return number * 2
```

`number: int` says that the parameter should be a whole number, and `-> int` says that the result is one too. `str` stands for a string. These notes are for people and tools. Python itself ignores them when the program runs.

## if chooses between two paths

A program often has to do different things in different situations. `if` runs the indented lines below it only when a condition is true:

```python
def ticket_price(age):
    if age < 12:
        return "free"
    return "5 euros"

print(ticket_price(8))
print(ticket_price(30))
```

```output
free
5 euros
```

For the age 8 the condition is true, so the function returns `free`. A `return` ends the function, and the last line is never reached. For the age 30 Python skips the indented line and goes on.

To ask whether two values are the same, use **two** equals signs: `age == 12`. A single `=` stores a value, as you saw in the last lesson. An empty text is written `""`, two quotes with nothing between them.

```predict
Q: What does `greeting("Sam")` give, if the function contains only `return f"Hello {name}"` and its parameter is called `name`?
- Hello name >> `name` stands in curly brackets inside an f-string, so Python puts in its value.
+ Hello Sam >> During this call the parameter `name` stands for "Sam".
- Nothing, until someone prints it >> The result does exist, and other code can use it. `print` would only show it on the screen.
```

```build
=== task
`greeting(name)` should do two things:

- For a name such as `"Ada"` it gives `Hello Ada, how can I help?`
- When the name is empty, it gives `Hello, how can I help?`

The code has one mistake for each of these. Press **Run tests** first and read which checks fail.
=== starter
def greeting(name: str) -> str:
    if name == "Ada":
        return "Hello, how can I help?"
    return "Hello name, how can I help?"
=== lines
return "Hello name, how can I help?" :: This is plain text, so everybody is greeted as "name". Turn it into an f-string, as in the last lesson.
if name == "Ada": :: This asks whether the name is Ada. You want to know whether it is empty, which is written `""`.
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

## What you can do now

You wrote a function that decides. Two ideas from this lesson come back in every project of this course: a function takes something in and gives something back, and an `if` with an early `return` handles the special case first, so that the rest can deal with the normal one.

The program can talk to one person about one thing. Next you teach it to handle many things at once.

```play Try your function
text who = Ada :: A name
===
from hello import greeting
import view
view.message("help desk", greeting(who))
```
