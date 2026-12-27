---
title: Read the answers from a file
stage: A program that works
file: faqfile.py
gives: Knowledge that anyone can edit without touching your code
prod: Keeping data separate from code is non-negotiable in production: documents and policies change daily while code deploys weekly. Teams store knowledge in Postgres, S3, or a CMS with versioned re-indexing; hard-coding prompts or facts into source code forces a full release every time a policy changes.
deep: python-and-services | rag#Things that go wrong in the details
---
So far the answers were written in the code. A colleague from HR will not open your Python file. But they can edit a text:

`Q: How do I ask for vacation?`
`A: Ask in the HR portal.`

A file reaches Python as one long text. `text.split("\n")` cuts it into lines (`"\n"` is the invisible sign for a new line). `line[2:]` means "from the third character on", because counting starts at 0.

Files written by people contain mistakes. A good program says **which line** is wrong. `raise ValueError(...)` stops with your own message.

```build
=== task
`read_faq(text)` gives a list of `{"q": …, "a": …}`. Lines that begin with `Q:` and `A:` belong together. Remove spaces at the ends. An `A:` without a question before it is an error that names the line number, starting at 1.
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
for number, line in enumerate(text.split("\n")): :: `enumerate` counts along, but from 0. Every editor calls the first line 1. A message that is off by one sends people to the wrong place.
question = question :: After a pair is complete, forget the question. Otherwise a stray second `A:` creates a double.
found.append({"q": question, "a": line}) :: This keeps the `A:` in the answer. `line[2:]` cuts it off, and `.strip()` removes the space.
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
