---
title: Variables: give a value a name
stage: The words of the language
file: names.py
gives: A title line for your help desk, built from names you can change
prod: The settings of an AI application are mostly named values like these: the model to use, the longest allowed answer, the web address of a service. Naming a value once means you can change it in one place.
deep: python-and-services
---
Welcome. In this project you build a small help desk that answers questions from colleagues. It starts with one line of text, and by the last lesson it is a program you can run and use.

## A program is a list of instructions

Python reads a program from top to bottom and does one instruction at a time. The first instruction to know is `print`, which shows something on the screen:

```python
print("Welcome to the help desk")
```

```output
Welcome to the help desk
```

The words are in quotes. A piece of text in quotes is called a **string**. The quotes tell Python "this is text, do not try to follow it as an instruction", and they are not shown on the screen.

## A variable is a name for a value

You will need the same value more than once, so you give it a name. A name with a value behind it is a **variable**. The `=` sign connects them: name on the left, value on the right.

```python
team = "HR"
people = 4
print(team)
print(people)
```

```output
HR
4
```

Two things to notice:

- `people` holds a number, so it has no quotes. Strings need them, numbers do not.
- `print(team)` has no quotes around `team`, so Python looks up the name and shows `HR`. If you wrote `print("team")`, you would see the word `team` itself.

## An f-string puts variables inside text

To build a sentence from variables, write the letter `f` directly before the first quote. Inside such an **f-string**, everything in curly brackets `{ }` is replaced by its value:

```python
team = "HR"
people = 4
print(f"The {team} team has {people} people")
print("The {team} team has {people} people")
```

```output
The HR team has 4 people
The {team} team has {people} people
```

The second line forgot the `f`, so Python took the brackets literally. This is a very common slip, and now you know what it looks like.

```predict
Q: A program has the line `city = "Oslo"`. What does `print(f"We are in {city}")` show?
- We are in {city} >> That happens without the `f`. With it, the brackets are filled in.
+ We are in Oslo >> The `f` tells Python to replace `{city}` with the value behind that name.
- We are in "Oslo" >> The quotes only mark where the text begins and ends. They are not part of it.
```

```build
=== task
The editor already holds a small piece of code. Press **Run tests** first to see which checks fail.

The lines `def title_line(...)` and `return` wrap your text so that the checks can use it. The next lesson explains both, so leave them as they are for now.

Change the text after `return` so that it uses the variables `team` and `city`. For the team `"HR"` in the city `"Oslo"` the result must be `HR help desk, Oslo`.
=== starter
def title_line(team: str, city: str) -> str:
    return "team help desk, city"
=== lines
return "team help desk, city" :: Without an `f` in front of the first quote, this is plain text. Add the `f`, then put curly brackets around each of the two names.
=== check
Shows the team and the city :: title_line("HR", "Oslo") == "HR help desk, Oslo" :: `f"{team} help desk, {city}"`
Works for other values too :: title_line("IT", "Lagos") == "IT help desk, Lagos"
=== helpers

=== hint
You need the letter `f` before the first quote, `{team}` in place of `team`, and `{city}` in place of `city`.
=== solution
def title_line(team: str, city: str) -> str:
    return f"{team} help desk, {city}"
```

## What you can do now

You can store a value under a name and place it inside a sentence. Your line works for every team and city, not only one. What made that possible is the `def` line you left alone, and that is the subject of the next lesson.

```play Try your title line
text team = HR :: The team
text city = Oslo :: The city
===
from names import title_line
import view
view.message("help desk", title_line(team, city))
```
