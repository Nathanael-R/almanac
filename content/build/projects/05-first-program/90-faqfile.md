---
title: Read the answers from a text file
stage: A program that works
file: faqfile.py
gives: Knowledge that anyone can edit without touching your code
prod: Policies can change every day, while code might ship once a week. If the policy text sits in your code, every small wording change needs a release. That's why teams keep it in Postgres, S3 or a CMS and re-index when it changes.
deep: python-and-services | rag#Things that go wrong in the details
---
Your program works, but its answers are part of the code. A colleague from HR will not open a Python file to correct a sentence. They can edit a text file, though, so you agree on a simple format with them:

```text
Q: How do I ask for vacation?
A: Ask in the HR portal.
```

This lesson turns such a text into the list of dictionaries that the rest of the program already understands.

## From one long text to lines

A file reaches Python as one long string. The end of a line is stored as an invisible character, written `"\n"`. Cutting at that character gives you the lines. `enumerate` then walks through them and counts along:

```python
text = "Q: one?\nA: yes"
for number, line in enumerate(text.split("\n")):
    print(number, line)
for number, line in enumerate(text.split("\n"), start=1):
    print(number, line)
```

```output
0 Q: one?
1 A: yes
1 Q: one?
2 A: yes
```

People count lines from 1, and so does every text editor. That is what `start=1` is for.

## Taking a line apart

```python
line = "Q: one?  "
print(line.startswith("Q:"))
print(line[2:])
print(line[2:].strip())
```

```output
True
 one?  
one?
```

`line[2:]` is a **slice**: everything from position 2 to the end. Positions 0 and 1 are the letter and the colon, so they are cut off. `.strip()` removes the spaces at both ends.

## Pairing lines, and reporting mistakes

A question and its answer are on different lines, so the loop has to remember the question until the answer arrives. After it has stored the pair, it forgets the question again.

Files written by people contain mistakes, for example an answer without a question. `raise` stops the program with an error of your own. A helpful message says **where** the mistake is:

```python
def check_age(age):
    if age < 0:
        raise ValueError(f"{age} is not a possible age")
    return age

try:
    check_age(-3)
except ValueError as problem:
    print("Problem:", problem)
```

```output
Problem: -3 is not a possible age
```

```predict
Q: The file has one question followed by two `A:` lines. The program forgets the question after each stored pair. What happens at the second `A:`?
- It is added to the same question >> The question has been forgotten by then.
+ It raises the error "an answer without a question", with the line number >> So the author finds out at once that something is wrong, and where.
- It is silently ignored >> The author would never learn that their second answer is missing.
```

```build
=== task
`read_faq(text)` returns a list of `{"q": ..., "a": ...}`. A line that begins with `A:` belongs to the last `Q:` line. All other lines are skipped, so people can write notes.

The structure is finished. Three details are wrong:

1. The line number in the error message is one too low.
2. The stored answer still contains `A:` and the space after it.
3. The question is not forgotten after its answer was stored.
=== starter
def read_faq(text: str) -> list[dict]:
    found = []
    question = ""
    for number, line in enumerate(text.split("\n")):
        if line.startswith("Q:"):
            question = line[2:].strip()
        elif line.startswith("A:"):
            if question == "":
                raise ValueError(f"Line {number}: an answer without a question")
            found.append({"q": question, "a": line})
            question = question
    return found
=== lines
for number, line in enumerate(text.split("\n")): :: This counts from 0. Tell `enumerate` where to start.
question = question :: This changes nothing. Set the question back to an empty text, so that a stray second `A:` is noticed.
found.append({"q": question, "a": line}) :: The whole line is stored, with `A:` at the front. Cut it the same way as the question above.
=== check
Reads a pair :: read_faq("Q: one?\nA: yes") == [{"q": "one?", "a": "yes"}] :: `line[2:].strip()`
Reads several :: len(read_faq("Q: a\nA: b\n\nQ: c\nA: d\n")) == 2
Names the wrong line :: _err("Q: a\nA: b\nA: c") == "Line 3: an answer without a question"
An error on line 1 :: _err("A: c") == "Line 1: an answer without a question" :: `enumerate(…, start=1)`
Other lines are skipped :: read_faq("# my notes\nQ: a\nA: b") == [{"q": "a", "a": "b"}]
=== helpers
def _err(t):
    try: read_faq(t)
    except ValueError as e: return str(e)
=== hint
`enumerate(text.split("\n"), start=1)`, then `line[2:].strip()`, then `question = ""` after adding the pair.
=== solution
def read_faq(text: str) -> list[dict]:
    found = []
    question = ""
    for number, line in enumerate(text.split("\n"), start=1):
        if line.startswith("Q:"):
            question = line[2:].strip()
        elif line.startswith("A:"):
            if question == "":
                raise ValueError(f"Line {number}: an answer without a question")
            found.append({"q": question, "a": line[2:].strip()})
            question = ""
    return found
```

## What you can do now

Knowledge and code are separated. A colleague can change an answer without a programmer, and a typing mistake in the file produces a message they can act on. Companies do the same on a larger scale: the texts live in a database or a content system, because policies change more often than programs do.

Now back to the promise your program makes when it does not know an answer: "I have written it down for the team."
