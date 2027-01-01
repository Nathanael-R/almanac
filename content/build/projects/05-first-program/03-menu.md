---
title: Lists and loops: do something for every item
stage: The words of the language
file: menu.py
gives: A numbered list of the questions your help desk knows
prod: Loops over lists are everywhere in AI work: for every message in a conversation, for every document in a folder, for every question in a test set.
deep: python-and-services
---
Your program can greet one person. A help desk also has to deal with **many** things of the same kind: many questions, many answers, many words in a sentence. For that you need two tools that belong together, the list and the loop.

## A list keeps values in order

You write a **list** with square brackets and put commas between the values:

```python
questions = ["Where is the canteen?", "Who fixes my laptop?"]
print(len(questions))
print(questions[0])
```

```output
2
Where is the canteen?
```

`len(...)` tells you how many values there are. `questions[0]` picks one of them by its position, and Python counts positions from **0**. So the first item is number 0 and the second is number 1.

An empty list is `[]`. You add to the end of a list with `.append(...)`:

```python
names = []
names.append("Ada")
names.append("Sam")
print(names)
```

```output
['Ada', 'Sam']
```

## A loop repeats lines for every value

A `for` loop takes the values out of a list one after another. Each time, it puts the next value under the name you chose and runs the indented lines below it:

```python
for name in ["Ada", "Sam"]:
    print(f"Hello {name}")
print("Done")
```

```output
Hello Ada
Hello Sam
Done
```

`print("Done")` is not indented, so it is not part of the loop. It runs once, after the loop has finished.

## Building a new list inside a loop

The most useful pattern is this one: start with an empty list, go through the old list, and append something for each value. Here it also keeps a running number:

```python
number = 0
labels = []
for colour in ["red", "blue"]:
    number = number + 1
    labels.append(f"{number}-{colour}")
print(labels)
```

```output
['1-red', '2-blue']
```

`number = number + 1` would be nonsense in maths. In Python it is an instruction: take the old number, add one, and store the result under the same name.

```predict
Q: In the last example, what would happen if `labels = []` were inside the loop, as its first indented line?
- Nothing would change >> The line would run once per colour, and that matters.
+ Only `2-blue` would be left at the end >> Every round would start with a fresh empty list, so only the last label survives.
- Python would stop with an error >> The code is valid. It just does something else, which is harder to notice.
```

```build
=== task
`menu(questions)` receives a list of questions and returns a new list with a number in front of each one. `["Where?", "Who?"]` becomes `["1. Where?", "2. Who?"]`.

The loop is already there, but two lines in it are wrong. The number never goes up, and the text is added without its number. Fix both.
=== starter
def menu(questions: list[str]) -> list[str]:
    number = 0
    lines = []
    for question in questions:
        number = 1
        lines.append(question)
    return lines
=== lines
number = 1 :: This sets the number to 1 in every round. Add 1 to the old number instead.
lines.append(question) :: This adds only the question. Use an f-string with the number, a dot, a space and the question.
=== check
Numbers one question :: menu(["Where?"]) == ["1. Where?"] :: `lines.append(f"{number}. {question}")`
The number goes up :: menu(["Where?", "Who?", "When?"]) == ["1. Where?", "2. Who?", "3. When?"] :: `number = number + 1`
An empty list stays empty :: menu([]) == []
=== helpers

=== hint
The first line in the loop becomes `number = number + 1`. The second appends `f"{number}. {question}"`.
=== solution
def menu(questions: list[str]) -> list[str]:
    number = 0
    lines = []
    for question in questions:
        number = number + 1
        lines.append(f"{number}. {question}")
    return lines
```

## What you can do now

You can walk through any number of values and collect a result for each. Notice the last check: with an empty list the loop runs zero times and nothing breaks, without any special code. In the next lesson the same pattern takes a sentence apart, letter by letter.

```play Try your menu
text one = Where is the canteen? :: First question
text two = Who fixes my laptop? :: Second question
===
from menu import menu
import view
view.chunks(menu([one, two]))
```
